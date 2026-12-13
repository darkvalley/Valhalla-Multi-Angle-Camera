"""One persistent, pose library per ComfyUI installation.

No user-controlled paths. Atomic replacement keeps the old file intact
when validation or writing fails. Legacy browser records have deterministic
IDs so retries/multiple tabs do not duplicate them.
"""
import hashlib
import json
import os
import shutil
import tempfile
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from .pose_core import parse_pose

PRESET_REVISION = "adult-standing-v1"
MAX_ENTRIES = 1000
MAX_BYTES = 48 * 1024 * 1024
_LOCK = threading.RLock()


def library_path():
    import folder_paths
    return Path(folder_paths.get_user_directory()) / "valhalla" / "pose_library.json"


def _text(value, label, limit=120):
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise ValueError(f"{label} must contain 1–{limit} characters")
    return value.strip()


def _category(value):
    category = _text(value, "Category", 80)
    if category.casefold() in {"all", "favorites"}:
        raise ValueError("Choose a real category or My poses")
    return category


def _presets():
    # The release's built-in poses also live in the single user library,
    # separate from editable records. The package seed is read-only.
    return json.loads(Path(__file__).with_name("pose_library_presets.json").read_text(encoding="utf-8"))


def _read(path, *, persist_presets=False):
    if not path.exists():
        return {"schema_version": 1, "preset_revision": PRESET_REVISION, "presets": _presets(), "poses": [], "favorites": [], "deleted_legacy_ids": []}
    if path.stat().st_size > MAX_BYTES:
        raise ValueError("Pose library is too large")
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("schema_version") != 1 or not isinstance(data.get("poses"), list):
        raise ValueError("Invalid pose library; original file was not changed")
    if len(data["poses"]) > MAX_ENTRIES:
        raise ValueError("Pose library has too many entries")
    if any(not isinstance(p, dict) or not isinstance(p.get("id"),str) or not isinstance(p.get("name"),str) or not isinstance(p.get("pose"),dict) for p in data["poses"]):
        raise ValueError("Invalid pose library record; original file was not changed")
    missing_catalog = "presets" not in data
    if missing_catalog:
        data["presets"] = []
    if not isinstance(data["presets"], list) or any(
        not isinstance(r, dict) or not isinstance(r.get("id"),str)
        or not isinstance(r.get("name"),str) or not isinstance(r.get("pose"),dict)
        for r in data["presets"]
    ):
        raise ValueError("Invalid preset catalog; original file was not changed")
    for key in ("favorites", "deleted_legacy_ids"):
        values = data.setdefault(key, [])
        if not isinstance(values, list) or any(not isinstance(v, str) for v in values):
            raise ValueError(f"Invalid {key}; original file was not changed")
    # Existing immutable built-ins are replaced by ID on the adult-rig
    # revision only. Preserve personal poses, metadata and favorite IDs.
    seed = _presets()
    migrated = data.get("preset_revision") != PRESET_REVISION
    if migrated:
        backup = path.with_name("pose_library.pre-adult-standing-v1.json")
        # Never destroy or overwrite the user's pre-migration library.
        if not backup.exists():
            fd, tmp = tempfile.mkstemp(prefix=".pose_library-backup-", suffix=".tmp", dir=path.parent)
            try:
                with os.fdopen(fd, "wb") as stream, path.open("rb") as original:
                    shutil.copyfileobj(original, stream)
                    stream.flush()
                    os.fsync(stream.fileno())
                os.replace(tmp, backup)
            finally:
                if os.path.exists(tmp):
                    os.unlink(tmp)
        replacements = {r["id"]: r for r in seed}
        data["presets"] = [replacements.get(r["id"], r) for r in data["presets"]]
        data["preset_revision"] = PRESET_REVISION
    known_ids = {r["id"] for r in data["presets"]}
    additions = [r for r in seed if r["id"] not in known_ids]
    data["presets"].extend(additions)
    if persist_presets and (missing_catalog or additions or migrated):
        _write(path, data)
    return data


def _write(path, data):
    encoded = json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2).encode("utf-8")
    if len(encoded) > MAX_BYTES:
        raise ValueError("Pose library size limit reached")
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".pose_library-", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(encoded)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def get_library(path=None):
    with _LOCK:
        path = Path(path) if path is not None else library_path()
        existed = path.exists()
        data = _read(path, persist_presets=True)
        if not existed:
            _write(path, data)
        return data


def append_pose(payload, path=None, legacy=False):
    if not isinstance(payload, dict):
        raise ValueError("Expected a pose library record")
    name = _text(payload.get("name"), "Pose name")
    category = _category(payload.get("category", "My poses"))
    parent = payload.get("parent_id")
    if parent is not None:
        parent = _text(parent, "Parent ID", 120)
    pose = _clean_pose(payload.get("pose"), name)
    description, tags = _metadata(payload)
    ident = ("legacy-" + hashlib.sha256(json.dumps([name, pose], sort_keys=True, ensure_ascii=False).encode()).hexdigest()) if legacy else uuid.uuid4().hex
    path = Path(path) if path is not None else library_path()
    with _LOCK:
        data = _read(path)
        if legacy and ident in data["deleted_legacy_ids"]:
            return {"id": ident, "deleted": True}
        existing = next((p for p in data["poses"] if p["id"] == ident), None)
        if existing:
            return existing
        if len(data["poses"]) >= MAX_ENTRIES:
            raise ValueError("Pose library has reached its limit (1000 poses)")
        candidate = _unique_name(data, name, category)
        pose["valhalla_pose"]["name"] = candidate
        record = {"id": ident, "name": candidate, "category": category,
                  "description": description, "tags": tags,
                  "parent_id": parent, "created_at": datetime.now(timezone.utc).isoformat(),
                  "pose": pose}
        data["poses"].append(record)
        _write(path, data)
        return record


def _clean_pose(pose, name):
    if not isinstance(pose, dict):
        raise ValueError("Expected an editable OpenPose object")
    parsed = parse_pose(pose)
    from .p2_metadata import ground_contacts
    from .pose_core import anatomy_options
    ground_contacts(anatomy_options(pose),len(parsed[2]))
    pose = json.loads(json.dumps(pose, allow_nan=False))
    meta = pose.setdefault("valhalla_pose", {})
    if not isinstance(meta, dict):
        raise ValueError("Invalid pose metadata")
    meta.pop("library_ref", None)
    # A front-lock session belongs only to its original workflow.
    meta.pop("target_camera", None)
    meta.pop("reference_frame", None)
    meta["name"] = name
    return pose


def _metadata(payload, existing=None):
    existing = existing or {}
    description = payload.get("description", existing.get("description", ""))
    tags = payload.get("tags", existing.get("tags", []))
    if not isinstance(description, str) or len(description.strip()) > 1000:
        raise ValueError("Description must contain at most 1000 characters")
    if not isinstance(tags, list) or len(tags) > 20:
        raise ValueError("Use at most 20 tags")
    cleaned = []
    for tag in tags:
        tag = _text(tag, "Tag", 40)
        if tag.casefold() not in {t.casefold() for t in cleaned}:
            cleaned.append(tag)
    return description.strip(), cleaned


def _unique_name(data, name, category, exclude=None):
    used = {p["name"].casefold() for p in [*data["presets"], *data["poses"]]
            if p["id"] != exclude and p.get("category", "").casefold() == category.casefold()}
    candidate, n = name, 2
    while candidate.casefold() in used:
        suffix = f" ({n})"
        candidate = name[:120-len(suffix)] + suffix
        n += 1
    return candidate


def _saved(data, ident):
    record = next((p for p in data["poses"] if p["id"] == ident), None)
    if record is None:
        raise ValueError("Saved pose not found; built-in presets cannot be edited or deleted")
    return record


def update_pose(payload, path=None):
    ident = _text(payload.get("id"), "Pose ID")
    path = Path(path) if path is not None else library_path()
    with _LOCK:
        data = _read(path)
        record = _saved(data, ident)
        name = _text(payload.get("name", record["name"]), "Pose name")
        category = _category(payload.get("category", record.get("category", "My poses")))
        description, tags = _metadata(payload, record)
        name = _unique_name(data, name, category, ident)
        # Keep the existing geometry and provenance for metadata-only edits.
        pose = _clean_pose(payload["pose"], name) if "pose" in payload else record["pose"]
        pose.setdefault("valhalla_pose", {})["name"] = name
        record.update(name=name, category=category, description=description, tags=tags,
                      pose=pose, updated_at=datetime.now(timezone.utc).isoformat())
        _write(path, data)
        return record


def delete_pose(payload, path=None):
    ident = _text(payload.get("id"), "Pose ID")
    path = Path(path) if path is not None else library_path()
    with _LOCK:
        data = _read(path)
        _saved(data, ident)
        data["poses"] = [p for p in data["poses"] if p["id"] != ident]
        data["favorites"] = [i for i in data["favorites"] if i != ident]
        # Keep the old browser library as a backup without resurrecting deleted poses.
        if ident.startswith("legacy-") and ident not in data["deleted_legacy_ids"]:
            data["deleted_legacy_ids"].append(ident)
        _write(path, data)
        return {"id": ident, "deleted": True}


def set_favorite(payload, path=None):
    ident = _text(payload.get("id"), "Pose ID")
    favorite = payload.get("favorite")
    if not isinstance(favorite, bool):
        raise ValueError("Favorite must be a boolean")
    path = Path(path) if path is not None else library_path()
    with _LOCK:
        data = _read(path)
        if not any(p["id"] == ident for p in [*data["presets"], *data["poses"]]):
            raise ValueError("Pose not found")
        data["favorites"] = [i for i in data["favorites"] if i != ident]
        if favorite:
            data["favorites"].append(ident)
        _write(path, data)
        return {"id": ident, "favorite": favorite}

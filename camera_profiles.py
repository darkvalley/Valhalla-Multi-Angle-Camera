"""Validated, model-independent camera prompt profiles."""
import json
import logging
import math
import re
from pathlib import Path
from string import Formatter
from .camera_height import read_height, shifted_basis, effective_elevation, target_text, height_text

PROFILE_PATH = Path(__file__).parent / "web" / "camera_lora_profiles.json"
FIELDS = {"trigger", "azimuth", "elevation", "framing"}
LOGGER = logging.getLogger(__name__)
VERSION_RE = re.compile(r"v?(\d+)\.(\d+)(?:\.(\d+))?")
VERSIONED_FILENAME_RE = re.compile(r"camera_lora_profiles_(v?\d+\.\d+(?:\.\d+)?)\.json")


def pose_key(azimuth, elevation, framing):
    return f"{azimuth}|{elevation}|{framing}"


def supports_pose(profile, azimuth, elevation, framing):
    if (type(azimuth) is not int or type(elevation) is not int
            or not isinstance(framing, str)
            or str(azimuth) not in profile["azimuth"]
            or str(elevation) not in profile["elevation"]
            or framing not in profile["framing"]):
        return False
    return "pose_prompts" not in profile or pose_key(azimuth, elevation, framing) in profile["pose_prompts"]


def available_poses(profile):
    return [(int(a), int(e), f)
            for a in profile["azimuth"] for e in profile["elevation"]
            for f in profile["framing"] if supports_pose(profile, int(a), int(e), f)]


def load_profiles(path=PROFILE_PATH):
    return validate_profiles(json.loads(Path(path).read_text(encoding="utf-8-sig")))


def validate_profiles(raw):
    if not isinstance(raw, dict) or raw.get("schema_version") != 1 or not isinstance(raw.get("profiles"), list) or not raw["profiles"]:
        raise ValueError("camera_lora_profiles.json requires schema_version 1 and at least one profile")
    ids, profiles = set(), {}
    for profile in raw["profiles"]:
        name, pid = profile["name"], profile["id"]
        if not name or not pid or name in profiles or pid in ids:
            raise ValueError(f"Duplicate or empty camera profile: {name!r}")
        ids.add(pid)
        # Old user-authored profiles may omit the new key. Keep them usable.
        # Their fallback is explicit, not a verified model recommendation.
        if "suggested_steps" not in profile:
            profile["suggested_steps"] = 40
            profile.setdefault("suggested_steps_note", "Generic fallback for legacy profile; not a model-specific recommendation")
        steps = profile["suggested_steps"]
        if type(steps) is not int or not 1 <= steps <= 10000:
            raise ValueError(f"{name}: suggested_steps must be an integer from 1 to 10000")
        for field, lower, upper in (("azimuth", 0, 359), ("elevation", -90, 90)):
            values = profile[field]
            if not values:
                raise ValueError(f"{name}: empty {field}")
            for key, descriptor in values.items():
                if str(int(key)) != key or not lower <= int(key) <= upper or not isinstance(descriptor, str) or not descriptor.strip():
                    raise ValueError(f"{name}: invalid {field} {key!r}")
        frames = profile["framing"]
        if profile["default_framing"] not in frames:
            raise ValueError(f"{name}: default_framing not in framing")
        for key, frame in frames.items():
            if not key or not isinstance(frame["text"], str) or not isinstance(frame["label"], str) or not math.isfinite(float(frame["distance"])) or float(frame["distance"]) <= 0:
                raise ValueError(f"{name}: invalid framing {key!r}")
        for _, field, spec, conversion in Formatter().parse(profile["prompt_template"]):
            if field is not None and (field not in FIELDS or spec or conversion):
                raise ValueError(f"{name}: unsupported template field {field!r}")
        if not isinstance(profile["trigger"], str):
            raise ValueError(f"{name}: trigger must be text")
        if "pose_prompts" in profile:
            prompts = profile["pose_prompts"]
            if not isinstance(prompts, dict) or not prompts:
                raise ValueError(f"{name}: pose_prompts must be a nonempty object")
            valid_keys = {pose_key(a,e,f) for a,e,f in available_poses(profile)}
            if valid_keys != set(prompts) or any(not isinstance(v,str) or not v.strip() for v in prompts.values()):
                raise ValueError(f"{name}: invalid pose_prompts key or prompt")
            if {f for _,_,f in available_poses(profile)} != set(frames):
                raise ValueError(f"{name}: every framing must have at least one supported pose")
        if "default_pose" in profile:
            d = profile["default_pose"]
            if not isinstance(d,dict) or not supports_pose(profile,d.get("azimuth"),d.get("elevation"),d.get("framing")):
                raise ValueError(f"{name}: invalid default_pose")
        profiles[name] = profile
    return profiles


def parse_version(value):
    match = VERSION_RE.fullmatch(str(value))
    if not match:
        raise ValueError(f"Invalid profile version: {value!r}")
    return tuple(int(part or 0) for part in match.groups())


def select_catalog(directory=PROFILE_PATH.parent):
    """Select the highest valid version; an equal-version sidecar wins ties.

    The filename versions a sidecar; profile_version versions the canonical
    file. Legacy unversioned files rank below all explicit releases.
    The selected data is validated once and shared with the UI via the API.
    """
    directory = Path(directory)
    candidates, warnings = [], []
    for path in sorted(directory.glob("camera_lora_profiles*.json")):
        named_version = VERSIONED_FILENAME_RE.fullmatch(path.name)
        canonical = path.name == PROFILE_PATH.name
        if not canonical and not named_version:
            continue
        try:
            raw = json.loads(path.read_text(encoding="utf-8-sig"))
            if named_version:
                version = parse_version(named_version.group(1))
            elif isinstance(raw, dict) and "profile_version" in raw:
                version = parse_version(raw["profile_version"])
            else:
                version = (-1, 0, 0)
            profiles = validate_profiles(raw)
            candidates.append((version, not canonical, path.stat().st_mtime_ns, path.name, raw, profiles))
        except (OSError, ValueError, TypeError, KeyError, AttributeError, OverflowError) as exc:
            warnings.append(f"{path.name}: {exc}")
    if not candidates:
        raise ValueError("No valid camera LoRA profile catalog in " + str(directory) +
                         (": " + "; ".join(warnings) if warnings else ""))
    version, _, _, filename, raw, profiles = max(candidates, key=lambda c: c[:4])
    # Do not mutate optional catalog fields or the files on disk. Return the
    # validated profile objects exactly as used for prompt generation.
    return {
        **raw,
        "schema_version": 1,
        "profile_version": ".".join(map(str, version)) if version[0] >= 0 else "legacy",
        "filename": filename,
        "profile_count": len(profiles),
        "profiles": list(profiles.values()),
        "warnings": warnings,
    }


PROFILE_CATALOG = select_catalog()
PROFILES = {p["name"]: p for p in PROFILE_CATALOG["profiles"]}
LOGGER.info("Valhalla camera profiles: %s (version %s, %s profiles)",
            PROFILE_CATALOG["filename"], PROFILE_CATALOG["profile_version"], len(PROFILES))
for warning in PROFILE_CATALOG["warnings"]:
    LOGGER.warning("Valhalla camera ignored invalid catalog: %s", warning)
FRAMINGS = list(dict.fromkeys(frame for p in PROFILES.values() for frame in p["framing"]))


def nearest_angle(value, options, circular=False):
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("Camera angle must be finite")
    if circular:
        value %= 360
    def distance(a):
        diff = abs(a - value)
        return min(diff, 360 - diff) if circular else diff
    # Deterministic lower-angle tie-break (also shared with frontend).
    return min(map(int, options), key=lambda a: (distance(a), a))




def resolve_camera(profile_name, azimuth, elevation, framing, pivot_x=0.5, pivot_y=0.5, steps_override=0, subject_description=""):
    p = PROFILES[profile_name]
    az = nearest_angle(azimuth, p["azimuth"], circular=True)
    el = nearest_angle(elevation, p["elevation"])
    frame_key = framing if framing in p["framing"] else p["default_framing"]
    # Some adapters publish independent commands, not a Cartesian grid. Retain
    # the requested framing and snap to the nearest exact supported pose.
    if "pose_prompts" in p:
        a_req, e_req = float(azimuth) % 360, float(elevation)
        candidates = [(a,e) for a,e,f in available_poses(p) if f == frame_key]
        def rank(pair):
            a,e = pair
            delta = abs(a-a_req)
            return (min(delta,360-delta)**2 + (e-e_req)**2, a,e)
        az, el = min(candidates, key=rank)
    frame = p["framing"][frame_key]
    if type(steps_override) is not int or not 0 <= steps_override <= 10000:
        raise ValueError("steps_override must be 0 (profile default) or an integer from 1 to 10000")
    suggested_steps = steps_override or p["suggested_steps"]
    prompt = p["prompt_template"].format(
        trigger=p["trigger"], azimuth=p["azimuth"][str(az)],
        elevation=p["elevation"][str(el)], framing=frame["text"],
    ).strip()
    if "pose_prompts" in p:
        prompt = p["pose_prompts"][pose_key(az, el, frame_key)]
    description = str(subject_description or "").strip() if p.get("requires_subject_description") else ""
    if description:
        prompt = f"{prompt} {description}"
    aim = target_text(float(pivot_y))
    if aim: prompt = f"{prompt} {aim}"
    return {
        "schema": "valhalla_multi_angle_camera_v1",
        "profile_id": p["id"], "profile_name": p["name"],
        "profile_catalog_filename": PROFILE_CATALOG["filename"],
        "profile_catalog_version": PROFILE_CATALOG["profile_version"],
        "base_model": p.get("base_model"),
        "profile_source": p.get("source"),
        "profile_note": p.get("profile_note"),
        "requires_rgba": bool(p.get("requires_rgba")),
        "requires_subject_description": bool(p.get("requires_subject_description")),
        "subject_description": description,
        "angle_reference": p.get("angle_reference", "source_reference"),
        "requested_azimuth": float(azimuth) % 360, "requested_elevation": float(elevation),
        "azimuth": az, "elevation": el,
        "azimuth_label": p["azimuth"][str(az)], "elevation_label": p["elevation"][str(el)],
        "framing": frame_key, "framing_label": frame["label"],
        "preview_distance_factor": float(frame["distance"]),  # legacy profile metadata; editor zoom is independent
        "pivot": {"x": max(0.0, min(1.0, float(pivot_x))), "y": max(0.0, min(1.0, float(pivot_y)))},
        "suggested_steps_default": p["suggested_steps"],
        "suggested_steps": suggested_steps,
        "suggested_steps_overridden": bool(steps_override),
        "suggested_steps_source": p.get("suggested_steps_source"),
        "prompt": prompt,
    }


def camera_height_config(profile_name, config, height):
    from .pose_core import camera_basis
    if not height:return config
    effective=effective_elevation(shifted_basis(camera_basis(config["azimuth"],config["elevation"]),height)[0])
    pivot=config.get("pivot",{})
    # The profile command is snapped to the closest supported effective angle.
    actual=resolve_camera(profile_name,config["azimuth"],effective,config["framing"],pivot.get("x",.5),pivot.get("y",.5),subject_description=config.get("subject_description",""))
    direction=lambda e: -1 if e<-2 else 1 if e>2 else 0
    compatible=direction(actual["elevation"])==direction(effective) and abs(actual["elevation"]-effective)<=15
    # Never append a conflicting free-form low/high-angle instruction to a
    # discrete eye-level (or otherwise incompatible) LoRA token.
    result={**config,"camera_height":height,"effective_elevation":effective,"profile_effective_elevation":actual["elevation"],"prompt":actual["prompt"]}
    if compatible:result["prompt"]+=" "+height_text(height,effective)
    else:result["camera_height_warning"]="Requested height is outside the profile's supported angle vocabulary; 2D uses the nearest supported command. 3D uses exact geometry."
    return result


def resolve_batch(profile_name, batch_angles, current):
    """The list order is the selection order. Never concatenate independent prompts."""
    p = PROFILES[profile_name]
    try:
        data = json.loads(batch_angles or "{}")
    except (TypeError, ValueError) as exc:
        raise ValueError("Invalid camera batch JSON; clear and reselect the batch.") from exc
    if not isinstance(data, dict):
        raise ValueError("Camera batch JSON must map profile IDs to angle lists.")
    entries = data.get(p["id"], [])
    if not isinstance(entries, list):
        raise ValueError("Invalid camera batch selection.")
    valid_count = len(available_poses(p))
    if len(entries) > valid_count:
        raise ValueError(f"Batch exceeds available profile combinations ({valid_count}).")
    height=read_height(batch_angles)
    selected = []
    seen = set()
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError("Invalid batch angle entry.")
        az, el, frame = entry.get("azimuth"), entry.get("elevation"), entry.get("framing")
        if not supports_pose(p, az, el, frame):
            raise ValueError("Batch contains unsupported angles or framing; reselect the batch.")
        key = (az, el, frame)
        if key in seen:
            continue
        seen.add(key)
        resolved = resolve_camera(profile_name,az,el,frame,current.get("pivot",{}).get("x",.5),current.get("pivot",{}).get("y",.5),subject_description=current.get("subject_description",""))
        prompt=camera_height_config(profile_name,resolved,height)["prompt"]
        selected.append(dict(azimuth=az,elevation=el,framing=frame,prompt=prompt,**({"camera_height":height} if height else {})))
    if not selected:
        resolved=current if not height or current.get("camera_height")==height else camera_height_config(profile_name,current,height)
        selected.append({key: resolved[key] for key in ("azimuth", "elevation", "framing", "prompt")})
        if height:selected[-1]["camera_height"]=height
    return selected

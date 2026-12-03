"""Read-only camera frontend diagnostic. Run while your ComfyUI server is open."""
import argparse
import json
import os
import re
import sys
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urljoin

VERSION = "2.15.11"
NATIVE = "ValhallaCameraNativeV3"
LEGACY = "ValhallaMultiAngleCamera"
OLD_LABEL = "Connect IMAGE, then execute node once"
CURRENT_EXT = "Valhalla.MultiAngleCamera.NativeV3.v21511"


def classify(source):
    if CURRENT_EXT in source and 'const FRONTEND_VERSION="2.15.11"' in source:
        return "CURRENT 2.15.11"
    if re.search(r"Valhalla\.MultiAngleCamera\.NativeV[23]\.v[0-9]+", source):
        return "LEGACY: different version of the native camera editor"
    if OLD_LABEL in source:
        return "LEGACY: exact old connect-screen wording"
    if re.search(r'name\s*:\s*["\']Valhalla\.MultiAngleCamera["\']', source) or (
        re.search(r'\bNODE\s*=\s*["\']ValhallaMultiAngleCamera["\']', source)
        and "registerExtension" in source
    ):
        return "LEGACY: old editor registration"
    return None


def get(base, path, *, limit=12_000_000):
    request = Request(urljoin(base.rstrip("/") + "/", path.lstrip("/")),
                      headers={"Cache-Control": "no-cache", "Pragma": "no-cache"})
    with urlopen(request, timeout=7) as response:
        return response.read(limit).decode("utf-8", errors="replace")


def get_json(base, path):
    return json.loads(get(base, path))


def local_candidates(directory):
    skip = {".git", "node_modules", "__pycache__", ".venv", "venv", "tests"}
    for current, dirs, names in os.walk(directory, followlinks=False):
        dirs[:] = [d for d in dirs if d not in skip]
        for name in names:
            if not name.lower().endswith(".js"):
                continue
            path = Path(current, name)
            try:
                if path.stat().st_size > 4_000_000:
                    continue
                kind = classify(path.read_text(encoding="utf-8", errors="replace"))
                if kind:
                    yield kind, path
            except OSError:
                continue


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8188",
                        help="Base URL of the active ComfyUI backend")
    parser.add_argument("--custom-nodes", type=Path, default=Path(__file__).resolve().parent.parent,
                        help="Directory to inspect for old frontend files (no files are modified)")
    args = parser.parse_args()
    base = args.url
    print("VALHALLA CAMERA FRONTEND CHECK - expected", VERSION)
    healthy = True
    try:
        for node in (NATIVE, LEGACY):
            info = get_json(base, "/object_info/" + node).get(node, {})
            print("Node:", node, "|", info.get("display_name", "NOT FOUND"),
                  "| module:", info.get("python_module", "?"),
                  "| deprecated:", info.get("deprecated", False))
            if node == NATIVE and (not info or VERSION not in info.get("display_name", "")):
                healthy = False
        profiles = get_json(base, "/valhalla/multi-angle-camera/v21511/profiles")
        print("Backend handshake:", profiles.get("node_version"), profiles.get("node_type"))
        healthy &= profiles.get("node_version") == VERSION and profiles.get("node_type") == NATIVE
    except Exception as exc:
        healthy = False
        print("Backend handshake FAILED:", exc)
    print("\nFrontend JS actually advertised by /extensions:")
    current, old = [], []
    try:
        entries = get_json(base, "/extensions")
        for path in entries:
            if not isinstance(path, str) or not path.lower().endswith(".js"):
                continue
            if not any(term in path.lower() for term in ("valhalla", "camera", "angle", "vmac")):
                continue
            try:
                kind = classify(get(base, path))
            except Exception as exc:
                print("UNREADABLE:", path, exc)
                continue
            if kind:
                print(kind, path)
                (current if kind.startswith("CURRENT") else old).append(path)
        if not current:
            print("ERROR: no current camera editor advertised")
            healthy = False
        if old:
            print("WARNING: legacy camera JavaScript is still advertised. Inspect the paths above.")
        if len(current) > 1:
            print("NOTICE: multiple URLs advertise the current release; its one-time registration guard prevents a second registration.")
    except Exception as exc:
        healthy = False
        print("Could not read /extensions:", exc)
    print("\nLocal candidate camera scripts (read-only):", args.custom_nodes)
    if args.custom_nodes.is_dir():
        for kind, path in local_candidates(args.custom_nodes):
            print(kind, path)
    else:
        print("Directory not found - use --custom-nodes to point to the active directory.")
    print("\nResult:", "Current backend and frontend entry found." if healthy else "Current version not fully verified.")
    print("In ComfyUI, add the non-legacy v2.15.11 node. Its native title and frontend console must include v2.15.11; the editor header intentionally omits the version.")
    print("The script did not modify, move or delete any files.")
    return 0 if healthy else 1


if __name__ == "__main__":
    sys.exit(main())

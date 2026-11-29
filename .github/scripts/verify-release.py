"""Verify approved v1.7.9 runtime and tests before distribution."""
import hashlib, json, tomllib
from pathlib import Path
root = Path(__file__).resolve().parents[2]
expected = {
    "LICENSE": "d914a08723f02c0c8cce6922ff5a0d5cfae7c2f2",
    "__init__.py": "26deafbfbd2d029f63990845c77cb5983cbb85bc",
    "camera_profiles.py": "f7a21b921eef35334f70019be1a7a601f12f9cbc",
    "node.py": "dc0efc8a912d058bc9ee66bade50282a038c183e",
    "package.json": "32f374cf92437975891d8d054680d681a9120a55",
    "tests/test_batch_range.mjs": "82853267fa6d772ffda4b19d785d1f71bdf85139",
    "tests/test_batch_renderer.mjs": "142ebc8b1fd49e2ea19f1682b800657978fa24f5",
    "tests/test_camera_info.mjs": "d21a96af6d88b1e770505648e3ba5ba2d53b8f7d",
    "tests/test_core.mjs": "0fee63fc527b2fa6ad3945ea814948b74de87149",
    "tests/test_node_size.mjs": "f1394d2c4108ad74d0a468faf11c62b7355d858f",
    "tests/test_profiles.py": "eaf6f19e3ab6e2cf5b925379e443ad0af34d720c",
    "tests/test_widget_width.mjs": "4159dc93400998c0150fc03207c42ca12ba0635d",
    "tests/test_workflow_ports.mjs": "a9bb0d3009ab1fd67b27242745306a9c955c45a2",
    "web/camera_core.js": "bd1c9980e9eec138a8191e9f32999a84ab8108c3",
    "web/camera_info.js": "8d0c58fa708b1c83df34d453d1d292f8e7895ff3",
    "web/camera_lora_profiles.json": "bd6c7c7065b54e40a4468b4857eace5dc01e3fc1",
    "web/camera_renderer.js": "2b1fbe6b92110694a28afd54dc81156173167492",
    "web/camera_workflow.js": "3992f592679e137dd347bad0a784524d0e2c57ff",
    "web/valhalla_multi_angle.js": "c5859baf974dd0a84e66cb8c6a84083d9c232e36"
}
for name, sha in expected.items():
    b = (root / name).read_bytes()
    assert hashlib.sha1(b"blob " + str(len(b)).encode() + b"\0" + b).hexdigest() == sha, f"Approved source mismatch: {name}"
meta = tomllib.loads((root / "pyproject.toml").read_text())
assert meta["project"]["version"] == "1.7.9"
assert meta["project"]["name"] == "valhalla-multi-angle-camera"
assert meta["project"]["urls"]["Repository"] == "https://github.com/darkvalley/Valhalla-Multi-Angle-Camera"
assert meta["tool"]["comfy"]["PublisherId"] == "darkvalley"
assert meta["tool"]["comfy"]["Banner"].endswith("/Valhalla-Multi-Angle-Camera/main/docs/branding/multi-angle-camera-banner.jpg")
assert json.loads((root / "package.json").read_text())["version"] == "1.7.9"
print(f"Verified {len(expected)} approved source files and standalone package identity.")

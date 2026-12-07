"""Backend validation without running an image model. python -m unittest discover -s .../tests"""
import json
import importlib.util
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES, PROFILE_CATALOG, resolve_camera, load_profiles, resolve_batch, available_poses, supports_pose, select_catalog
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera


class ProfileTests(unittest.TestCase):
    def setUp(self):
        if importlib.util.find_spec("torch") is None:
            import numpy, PIL.Image, PIL.ImageDraw
            class TensorStub:
                def __init__(self, value): self.value = value
                def unsqueeze(self, dim):
                    import numpy as np
                    return np.expand_dims(self.value, dim)
            mock = patch.dict(sys.modules, {"torch": SimpleNamespace(from_numpy=TensorStub)})
            mock.start()
            self.addCleanup(mock.stop)

    def test_catalog_version_selection(self):
        source = json.loads((Path(__file__).resolve().parents[1] / "web" / "camera_lora_profiles.json").read_text())
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            def save(name, version, count):
                raw = {**source, "profiles": source["profiles"][:count]}
                if version is None:
                    raw.pop("profile_version", None)
                else:
                    raw["profile_version"] = version
                (folder / name).write_text(json.dumps(raw), encoding="utf-8")
            # Exact user scenario: old default and full v1.3.0 sidecar.
            save("camera_lora_profiles.json", None, 3)
            self.assertEqual(select_catalog(folder)["profile_version"], "legacy")
            save("camera_lora_profiles_v1.3.0.json", None, 9)
            result = select_catalog(folder)
            self.assertEqual(result["filename"], "camera_lora_profiles_v1.3.0.json")
            self.assertEqual(result["profile_count"], 9)
            self.assertEqual(result["profile_version"], "1.3.0")
            # Numeric sorting, not alphabetical or modified date.
            save("camera_lora_profiles_v1.10.json", None, 8)
            save("camera_lora_profiles_v1.9.9.json", None, 7)
            self.assertEqual(select_catalog(folder)["profile_version"], "1.10.0")
            # Broken newest file is ignored with an explicit warning.
            (folder / "camera_lora_profiles_v2.0.0.json").write_text("{broken")
            result = select_catalog(folder)
            self.assertEqual(result["profile_count"], 8)
            self.assertIn("camera_lora_profiles_v2.0.0.json", result["warnings"][0])
            # An explicitly newer canonical version is used instead.
            save("camera_lora_profiles.json", "1.11.0", 9)
            self.assertEqual(select_catalog(folder)["filename"], "camera_lora_profiles.json")
            # Preserve user's same-version sidecar when upgrading the node.
            save("camera_lora_profiles_v1.11.0.json", None, 6)
            self.assertEqual(select_catalog(folder)["profile_count"], 6)
            # A malformed versioned schema must not supersede a valid file.
            (folder / "camera_lora_profiles_v3.0.0.json").write_text('{"schema_version":1,"profiles":[]}')
            self.assertEqual(select_catalog(folder)["profile_count"], 6)

    def test_catalog_matches_node(self):
        self.assertEqual(list(PROFILES.values()), PROFILE_CATALOG["profiles"])
        self.assertEqual(list(PROFILES), ValhallaMultiAngleCamera.INPUT_TYPES()["required"]["lora_profile"][0])
        data = resolve_camera(list(PROFILES)[0], 0, 0, "normal")
        self.assertEqual(data["profile_catalog_filename"], PROFILE_CATALOG["filename"])
        self.assertEqual(data["profile_catalog_version"], PROFILE_CATALOG["profile_version"])

    def test_mva(self):
        p = "Qwen 2.1 — Akhaliq MVA"
        self.assertEqual(resolve_camera(p, 60, 30, "normal")["prompt"],
                         "<mva> front-right quarter view, elevated shot")
        self.assertEqual(resolve_camera(p, 90, 60, "close_up")["prompt"],
                         "<mva> right side view, high-angle shot close-up")
        self.assertEqual(resolve_camera(p, 359, -30, "wide_shot")["prompt"],
                         "<mva> front view, eye-level shot")
        self.assertEqual(resolve_camera(p, 330, 90, "normal")["prompt"],
                         "<mva> front-left view, top-down shot")

    def test_qma(self):
        self.assertEqual(resolve_camera("Qwen 2.1 — Gribbliest QMA", 135, -30, "wide_shot")["prompt"],
                         "<qma> back-right quarter view low-angle shot wide shot")

    def test_sks(self):
        self.assertEqual(resolve_camera("Qwen Edit 2511 — FAL SKS", 270, 60, "close_up")["prompt"],
                         "<sks> left side view high-angle shot close-up")

    def test_all_supported(self):
        expected = [96,96,96,60,36,23,216,80,6]
        self.assertEqual([len(available_poses(p)) for p in PROFILES.values()], expected)
        for name, p in PROFILES.items():
            prompts = []
            for a,e,f in available_poses(p):
                x = resolve_camera(name, a, e, f)
                self.assertEqual((x["azimuth"],x["elevation"],x["framing"]),(a,e,f))
                self.assertTrue(x["prompt"].startswith(p["trigger"]))
                if "pose_prompts" in p:
                    self.assertEqual(x["prompt"],p["pose_prompts"][f"{a}|{e}|{f}"])
                prompts.append(x["prompt"])
            self.assertEqual(len(prompts),len(set(prompts)),name)
            # Every active profile must map a complete selection to independent strings.
            raw=json.dumps({p["id"]:[dict(azimuth=a,elevation=e,framing=f) for a,e,f in available_poses(p)]})
            self.assertEqual([entry["prompt"] for entry in resolve_batch(name,raw,resolve_camera(name,0,0,p["default_framing"]))],prompts)

    def test_new_profile_grammar(self):
        dx = "Qwen Edit 2509 — DX8152 Multi-Angles"
        self.assertEqual(resolve_camera(dx,90,0,"normal")["prompt"],"将镜头向右旋转90度 Rotate the camera 90 degrees to the right.")
        self.assertIn("Rotate the camera 45 degrees to the left.",resolve_camera(dx,315,90,"close_up")["prompt"])
        self.assertEqual(resolve_camera(dx,0,0,"normal")["prompt"],"no camera movement")
        rh = "Qwen Edit 2509 — RunningHub Camera Scheduling"
        self.assertEqual(resolve_camera(rh,70,0,"normal")["prompt"],"70 degree lens on the right")
        self.assertEqual(resolve_camera(rh,90,60,"extreme_close_up")["prompt"],"Push In to Extreme Close Up")
        ml = "Qwen 2.1 — ML-Intern RGBA Orbit"
        r=resolve_camera(ml,180,40,"normal")
        self.assertEqual(r["prompt"],"<orbit> rotate the camera 180 degrees, elevated. The image has alpha channel and the background is transparent.")
        self.assertTrue(r["requires_rgba"])
        self.assertEqual(resolve_camera(ml,0,-20,"normal")["prompt"],"<orbit> keep the camera angle, low angle. The image has alpha channel and the background is transparent.")
        self.assertEqual(resolve_camera("FLUX.2 Dev — Lovis93 Multi-Angles v2",180,75,"wide_shot")["prompt"],"<sks> back view overhead shot wide shot")
        self.assertEqual(resolve_camera("FLUX.3 Klein Base — Akhaliq MVA",45,-30,"close_up")["prompt"],"<mva> front-right quarter view, low-angle shot close-up")
        sint = "FLUX.3 Klein — Sint Angle (experimental)"
        r=resolve_camera(sint,90,0,"normal",subject_description="A red chair.")
        self.assertTrue(r["prompt"].startswith("<ref_image_1> Orbit the camera 90 degrees to the right"))
        self.assertTrue(r["prompt"].endswith("A red chair."))
        self.assertTrue(r["requires_subject_description"])
        p=PROFILES[sint]
        raw=json.dumps({p["id"]:[dict(azimuth=90,elevation=0,framing="normal"),dict(azimuth=0,elevation=90,framing="normal")]})
        self.assertTrue(all(e["prompt"].endswith("A red chair.") for e in resolve_batch(sint,raw,r)))
        self.assertFalse(supports_pose(p,90,90,"normal"))
        invalid=json.dumps({p["id"]:[dict(azimuth=90,elevation=90,framing="normal")]})
        with self.assertRaises(ValueError):resolve_batch(sint,invalid,r)
        # Unlisted combinations snap only to documented commands in the chosen framing.
        r=resolve_camera(sint,90,90,"wide_shot")
        self.assertEqual((r["azimuth"],r["elevation"],r["framing"]),(0,0,"wide_shot"))

    def test_node_image_identity_and_preview(self):
        import numpy as np
        from PIL import Image
        class Tensor:
            shape = (2, 24, 32, 3)
            def __init__(self, data=None):
                self.data = np.full((24,32,3), .5, dtype=np.float32) if data is None else data
            def __getitem__(self, idx): return self
            def detach(self): return self
            def cpu(self): return self
            def float(self): return self
            def numpy(self): return self.data
        img = Tensor()
        p = list(PROFILES)[0]
        with tempfile.TemporaryDirectory() as temp, patch.dict(sys.modules, {"folder_paths":SimpleNamespace(get_temp_directory=lambda:temp)}):
            result = ValhallaMultiAngleCamera().compose(img, p, 44, 19, "normal", .6, .4, False)
            value = result["result"]
            self.assertIs(value[0], img)
            self.assertEqual(len(value), 10)
            data = json.loads(result["ui"]["camera_config"][0])
            self.assertEqual((data["azimuth"], data["elevation"]), (30, 30))
            self.assertEqual(value[1], data["prompt"])
            self.assertEqual(value[3], [value[1]])
            self.assertEqual(value[4], PROFILES[p]["suggested_steps"])
            self.assertEqual(data["requested_azimuth"], 44)
            self.assertEqual(data["pivot"], {"x":.6,"y":.4})
            self.assertFalse(data["snap_to_lora"])
            meta = result["ui"]["camera_preview"][0]
            with Image.open(Path(temp)/meta["subfolder"]/meta["filename"]) as preview:
                self.assertEqual(preview.size, (32,24))
                self.assertEqual(preview.getpixel((0,0)), (128,128,128))

    def test_batch_is_string_list_and_order(self):
        name = list(PROFILES)[0]
        current = resolve_camera(name, 90, 0, "normal")
        p = PROFILES[name]
        entries = [
            {"azimuth": 180, "elevation": 0, "framing": "normal"},
            {"azimuth": 30, "elevation": 60, "framing": "close_up"},
            {"azimuth": 180, "elevation": 0, "framing": "normal"},
            {"azimuth": 270, "elevation": 30, "framing": "normal"},
        ]
        raw = json.dumps({p["id"]: entries, "other_profile": []})
        batch = resolve_batch(name, raw, current)
        expected = [
            "<mva> back view, eye-level shot",
            "<mva> front-right view, high-angle shot close-up",
            "<mva> left side view, elevated shot",
        ]
        self.assertEqual([x["prompt"] for x in batch], expected)
        self.assertEqual(resolve_batch(name, "{}", current)[0]["prompt"], current["prompt"])
        self.assertEqual(ValhallaMultiAngleCamera.RETURN_NAMES[:5], ("image", "prompt", "batch_image", "batch_prompt", "suggested_steps"))
        self.assertEqual(ValhallaMultiAngleCamera.RETURN_TYPES[:5], ("IMAGE", "STRING", "IMAGE", "STRING", "INT"))
        self.assertEqual(ValhallaMultiAngleCamera.OUTPUT_IS_LIST, (False, False, True, True, False, False, False, True, False, True))
        # Zero-image stand-in avoids I/O; only the new port is a string list.
        image = SimpleNamespace(shape=(0, 0, 0, 3))
        result = ValhallaMultiAngleCamera().compose(image, name, 90, 0, "normal", batch_angles=raw)
        out = result["result"]
        self.assertEqual(len(out), 10)
        self.assertIs(out[0], image)
        self.assertEqual(out[1], current["prompt"])
        self.assertEqual(out[3], expected)
        self.assertEqual(len(out[2]),len(out[3]))
        self.assertTrue(all(ref is image for ref in out[2]))
        self.assertEqual(out[4], p["suggested_steps"])
        data = json.loads(result["ui"]["camera_config"][0])
        self.assertEqual(data["batch_count"], 3)
        self.assertFalse(data["batch_uses_current_angle"])
        # Emulate the documented ComfyUI map: scalar reference repeated per prompt.
        calls = [(prompt, out[0]) for prompt in out[3]]
        self.assertEqual(len(calls), 3)
        self.assertTrue(all(ref is image for _, ref in calls))

    def test_steps_defaults_and_overrides(self):
        defaults = [40, 30, 40, 4, 40, 40, 50, 50, 16]
        image = SimpleNamespace(shape=(0, 0, 0, 3))
        for (name, profile), expected in zip(PROFILES.items(), defaults):
            self.assertEqual(profile["suggested_steps"], expected)
            for override, effective in ((0, expected), (12, 12), (1, 1)):
                result = ValhallaMultiAngleCamera().compose(
                    image, name, 90, 0, "normal", steps_override=override)
                config = json.loads(result["ui"]["camera_config"][0])
                result = result["result"]
                self.assertEqual(result[4], effective)
                self.assertIs(type(result[4]), int)
                self.assertEqual(config["suggested_steps"], effective)
                self.assertEqual(config["suggested_steps_default"], expected)
                self.assertEqual(config["suggested_steps_overridden"], bool(override))
                self.assertTrue(config["suggested_steps_source"].startswith("https://"))
                self.assertIs(result[0], image)
                self.assertEqual(result[1], resolve_camera(name, 90, 0, "normal")["prompt"])
                self.assertEqual(result[3], [result[1]])
        self.assertEqual(ValhallaMultiAngleCamera.RETURN_NAMES[4], "suggested_steps")
        self.assertEqual(ValhallaMultiAngleCamera.RETURN_TYPES[4], "INT")
        for invalid in (-1, 10001, 1.5, True, "30"):
            with self.assertRaises(ValueError):
                resolve_camera(list(PROFILES)[0], 0, 0, "normal", steps_override=invalid)

    def test_steps_with_legacy_profile(self):
        source = json.loads((Path(__file__).resolve().parents[1] / "web" / "camera_lora_profiles.json").read_text())
        source["profiles"] = source["profiles"][:1]
        del source["profiles"][0]["suggested_steps"]
        with tempfile.TemporaryDirectory() as temp:
            target = Path(temp) / "profiles.json"
            target.write_text(json.dumps(source))
            self.assertEqual(next(iter(load_profiles(target).values()))["suggested_steps"], 40)
            for invalid in (0, 10001, 2.5, True, "40"):
                source["profiles"][0]["suggested_steps"] = invalid
                target.write_text(json.dumps(source))
                with self.assertRaises(ValueError):
                    load_profiles(target)

    def test_invalid_batch(self):
        name = list(PROFILES)[0]
        current = resolve_camera(name, 0, 0, "normal")
        for raw in ('bad', '[]', json.dumps({PROFILES[name]["id"]:[{"azimuth":45,"elevation":0,"framing":"normal"}]})):
            with self.assertRaises(ValueError):
                resolve_batch(name, raw, current)

    def test_invalid_profile(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"invalid.json"
            p.write_text('{"schema_version":1,"profiles":[]}')
            with self.assertRaises(ValueError):
                load_profiles(p)


if __name__ == "__main__":
    unittest.main()

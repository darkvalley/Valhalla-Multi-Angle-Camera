"""Regression for cached legacy JS from an in-place custom-node upgrade."""
import sys
import unittest
from pathlib import Path
from urllib.parse import urljoin

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import Valhalla_Multi_Angle_Camera as package


class FrontendReleaseTests(unittest.TestCase):
    def test_release_uses_an_isolated_cache_busted_asset_tree(self):
        root = Path(package.__file__).resolve().parent
        directory = (root / package.WEB_DIRECTORY).resolve()
        self.assertEqual(package.VERSION, "2.15.19")
        self.assertEqual(directory, root / "frontend_21519")
        files = sorted(p.relative_to(directory).as_posix()
                       for p in directory.rglob("*.js"))
        self.assertIn("v21519/valhalla_multi_angle.js", files)
        self.assertTrue(all(f.startswith("v21519/") for f in files))
        self.assertFalse((root / "web").resolve().is_relative_to(directory))
        self.assertTrue((root / "web" / "camera_lora_profiles.json").is_file())
        entry = (directory / "v21519" / "valhalla_multi_angle.js").read_text()
        self.assertIn('const FRONTEND_VERSION="2.15.19"', entry)
        base = "http://localhost:8188/extensions/Valhalla_Multi_Angle_Camera/v21519/valhalla_multi_angle.js"
        for name in ("app", "api"):
            path = "../../../scripts/" + name + ".js"
            self.assertIn('from "' + path + '"', entry)
            self.assertEqual(urljoin(base, path), "http://localhost:8188/scripts/" + name + ".js")


    def test_clean_package_has_no_second_frontend_entrypoint(self):
        root = Path(package.__file__).resolve().parent
        self.assertFalse(list((root / "web").rglob("*.js")))
        self.assertTrue((root / "web" / "camera_lora_profiles.json").is_file())
        entry = (root / "frontend_21519" / "v21519" / "valhalla_multi_angle.js").read_text()
        self.assertIn("Valhalla.MultiAngleCamera.NativeV3.v21519", entry)
        self.assertIn("/valhalla/multi-angle-camera/v21519/profiles", entry)
        self.assertIn("data.node_version!==FRONTEND_VERSION||data.node_type!==NODE", entry)
        self.assertIn('element("div","vmac-native-v21519")', entry)
        self.assertNotIn('.vmac {', entry)
        self.assertNotIn("promptBox",entry)
        self.assertNotIn("promptText",entry)
        self.assertNotIn("vmac-prompt",entry)

    def test_native_id_is_isolated_and_legacy_api_remains_compatible(self):
        native = package.NODE_CLASS_MAPPINGS["ValhallaCameraNativeV3"]
        legacy = package.NODE_CLASS_MAPPINGS["ValhallaMultiAngleCamera"]
        self.assertNotEqual(native, legacy)
        self.assertTrue(legacy.DEPRECATED)
        self.assertFalse(getattr(native, "DEPRECATED", False))
        self.assertEqual(package.NODE_CLASS_MAPPINGS["ValhallaCameraNativeV2"].INPUT_TYPES(), legacy.INPUT_TYPES())
        self.assertIn("pose_data_format",native.INPUT_TYPES()["optional"])
        self.assertEqual(native.RETURN_TYPES[6],"STRING,POSE_KEYPOINT")
        self.assertEqual(native.RETURN_NAMES,("image","prompt","batch_image","batch_prompt","suggested_steps","pose_image","pose_data","batch_pose_image","desired_pose_prompt","batch_desired_pose_prompt"))
        self.assertEqual(package.NODE_CLASS_MAPPINGS["ValhallaCameraNativeV2"].RETURN_NAMES,legacy.RETURN_NAMES)
        self.assertEqual(native.OUTPUT_IS_LIST,(False,False,True,True,False,False,False,True,False,True))
        self.assertEqual(native.FUNCTION, legacy.FUNCTION)
        self.assertIn("v2.15.19", package.NODE_DISPLAY_NAME_MAPPINGS["ValhallaCameraNativeV3"])

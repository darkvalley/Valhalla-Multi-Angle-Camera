"""Disk-backed library, variants, migration, concurrency, integrity."""
import json
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_library import append_pose, get_library, update_pose, delete_pose, set_favorite


def pose(name="Test pose"):
    return {"canvas_width": 768, "canvas_height": 768,
            "people": [{"pose_keypoints_2d": [100, 200, 1] * 18}],
            "valhalla_pose": {"version": 1, "name": name, "depths": [[0] * 18]}}


class LibraryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "valhalla" / "pose_library.json"

    def tearDown(self):
        self.temp.cleanup()

    def save(self, name="Pose", category="Standing", parent=None, raw=None, legacy=False):
        return append_pose({"name": name, "category": category, "parent_id": parent,
                            "pose": raw or pose(name)}, self.path, legacy=legacy)

    def test_single_file_and_variant(self):
        self.assertEqual(get_library(self.path)["poses"], [])
        self.assertEqual(len(get_library(self.path)["presets"]), 371)
        from Valhalla_Multi_Angle_Camera.pose_core import parse_pose
        for r in get_library(self.path)["presets"]:
            parse_pose(r["pose"])
        self.assertTrue(self.path.exists())
        a = self.save()
        p = pose()
        p["people"][0]["pose_keypoints_2d"][0] = 123
        p["valhalla_pose"]["target_camera"] = {"session": "local", "azimuth": 0, "elevation": 0}
        b = self.save("Pose", parent=a["id"], raw=p)
        self.assertEqual(b["name"], "Pose (2)")
        self.assertEqual(b["parent_id"], a["id"])
        self.assertNotEqual(a["id"], b["id"])
        self.assertNotIn("target_camera", b["pose"]["valhalla_pose"])
        self.assertEqual(get_library(self.path)["poses"], [a, b])
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])
        self.assertEqual(a["pose"]["people"][0]["pose_keypoints_2d"][0], 100)
        self.assertEqual(b["pose"]["people"][0]["pose_keypoints_2d"][0], 123)
        # Re-read by filename; no browser or process-local catalog dependence.
        self.assertEqual(json.loads(self.path.read_text())["poses"], [a,b])

    def test_catalog_upgrade_preserves_user_data(self):
        saved = self.save("My custom pose", "Standing", parent="preset:standing")
        variant = self.save("My variant", "Standing", parent=saved["id"])
        set_favorite({"id": "preset:standing", "favorite": True}, self.path)
        set_favorite({"id": saved["id"], "favorite": True}, self.path)
        old = get_library(self.path)
        old["presets"] = old["presets"][:22]
        old["deleted_legacy_ids"] = ["legacy-deleted"]
        self.path.write_text(json.dumps(old), encoding="utf-8")
        upgraded = get_library(self.path)
        self.assertEqual(len(upgraded["presets"]), 371)
        self.assertEqual(upgraded["presets"][:22], old["presets"])
        self.assertEqual(upgraded["poses"], [saved, variant])
        self.assertEqual(upgraded["favorites"], old["favorites"])
        self.assertEqual(upgraded["deleted_legacy_ids"], old["deleted_legacy_ids"])
        self.assertEqual(json.loads(self.path.read_text()), upgraded)
        before = self.path.read_bytes()
        self.assertEqual(get_library(self.path), upgraded)
        self.assertEqual(self.path.read_bytes(), before)

    def test_specialty_catalog_upgrade_preserves_previous_release(self):
        old = get_library(self.path)
        old["presets"] = old["presets"][:169]
        old_id = old["presets"][-1]["id"]
        saved = self.save("My v2.10.0 pose", "Multi-person", parent=old_id)
        variant = self.save("My v2.10.0 variant", "Multi-person", parent=saved["id"])
        set_favorite({"id": old_id, "favorite": True}, self.path)
        set_favorite({"id": saved["id"], "favorite": True}, self.path)
        current = get_library(self.path)
        current["presets"] = old["presets"]
        self.path.write_text(json.dumps(current), encoding="utf-8")
        upgraded = get_library(self.path)
        self.assertEqual(len(upgraded["presets"]), 371)
        self.assertEqual(upgraded["presets"][:169], old["presets"])
        self.assertEqual(upgraded["poses"], [saved, variant])
        self.assertEqual(upgraded["favorites"], current["favorites"])
        self.assertEqual(json.loads(self.path.read_text()), upgraded)
        # A saved variant of a lifted pair keeps the scene grounding mode
        # and both skeletons at their original relative vertical positions.
        bird = next(r for r in upgraded["presets"] if r["id"] == "preset:original-acro-partner-bird")
        custom = self.save("My front bird", "Acrobatics & balance", parent=bird["id"], raw=bird["pose"])
        self.assertEqual(custom["pose"]["valhalla_pose"]["ground_mode"], "scene")
        self.assertEqual(custom["pose"]["people"], bird["pose"]["people"])

    def test_partner_catalog_upgrade_and_saved_lift(self):
        old = get_library(self.path)
        self.assertEqual(len(old["presets"]), 371)
        prev = old["presets"][:259]
        old_id = prev[-1]["id"]
        custom = self.save("My previous pose", "Sexy poses", parent=old_id)
        variant = self.save("My previous variant", "Sexy poses", parent=custom["id"])
        set_favorite({"id": old_id, "favorite": True}, self.path)
        set_favorite({"id": custom["id"], "favorite": True}, self.path)
        state = get_library(self.path)
        state["presets"] = prev
        self.path.write_text(json.dumps(state), encoding="utf-8")
        upgraded = get_library(self.path)
        self.assertEqual(len(upgraded["presets"]), 371)
        self.assertEqual(upgraded["presets"][:259], prev)
        self.assertEqual(upgraded["poses"], [custom, variant])
        self.assertEqual(upgraded["favorites"], state["favorites"])
        carry = next(r for r in upgraded["presets"] if r["id"] == "preset:original-partner-cradle-carry")
        saved = self.save("My cradle carry", "Partner poses", parent=carry["id"], raw=carry["pose"])
        self.assertEqual(saved["pose"]["valhalla_pose"]["ground_mode"], "scene")
        self.assertEqual(saved["pose"]["people"], carry["pose"]["people"])

    def test_activity_upgrade_preserves_280_preset_library(self):
        old = get_library(self.path)
        saved = self.save("My activity variant", "Movement", parent="preset:running")
        set_favorite({"id": "preset:running", "favorite": True}, self.path)
        state = get_library(self.path)
        old_presets = state["presets"][:280]
        state["presets"] = old_presets
        self.path.write_text(json.dumps(state), encoding="utf-8")
        upgraded = get_library(self.path)
        self.assertEqual(len(upgraded["presets"]), 371)
        self.assertEqual(upgraded["presets"][:280], old_presets)
        self.assertIn("preset:running", upgraded["favorites"])
        self.assertTrue(any(r["id"] == saved["id"] for r in upgraded["poses"]))
        self.assertEqual(len([r for r in upgraded["presets"] if r["category"] == "Sexy poses"]), 46)

    def test_adult_revision_migrates_builtin_geometry_only_with_backup(self):
        custom = self.save("Keep original proportions", parent="preset:standing")
        set_favorite({"id": "preset:standing", "favorite": True}, self.path)
        set_favorite({"id": custom["id"], "favorite": True}, self.path)
        old = get_library(self.path)
        old.pop("preset_revision")
        old["presets"][0]["pose"]["people"][0]["pose_keypoints_2d"][0] += 42
        original = json.dumps(old, ensure_ascii=False).encode("utf-8")
        self.path.write_bytes(original)
        revised = get_library(self.path)
        backup = self.path.with_name("pose_library.pre-adult-standing-v1.json")
        self.assertEqual(backup.read_bytes(), original)
        self.assertEqual(revised["preset_revision"], "adult-standing-v1")
        self.assertNotEqual(revised["presets"][0], old["presets"][0])
        self.assertEqual(revised["poses"], old["poses"])
        self.assertEqual(revised["favorites"], old["favorites"])
        self.assertEqual([r["id"] for r in revised["presets"]], [r["id"] for r in old["presets"]])
        after = self.path.read_bytes()
        self.assertEqual(get_library(self.path), revised)
        self.assertEqual(self.path.read_bytes(), after)
        self.assertEqual(backup.read_bytes(), original)

    def test_legacy_is_idempotent(self):
        a = self.save("Imported", "My poses", legacy=True)
        b = self.save("Imported", "My poses", legacy=True)
        self.assertEqual(a, b)
        self.assertEqual(len(get_library(self.path)["poses"]), 1)

    def test_concurrent_append_keeps_all_records(self):
        with ThreadPoolExecutor(max_workers=5) as pool:
            result = list(pool.map(lambda _: self.save(), range(10)))
        self.assertEqual(len({r["id"] for r in result}), 10)
        self.assertEqual(len({r["name"] for r in result}), 10)
        self.assertEqual(len(get_library(self.path)["poses"]), 10)

    def test_invalid_pose_and_corrupt_file_never_overwrite(self):
        self.save()
        before = self.path.read_bytes()
        with self.assertRaises(ValueError):
            self.save(raw={"people": []})
        self.assertEqual(before, self.path.read_bytes())
        self.path.write_text("not JSON")
        with self.assertRaises(ValueError):
            self.save()
        self.assertEqual(self.path.read_text(), "not JSON")

    def test_unicode_names_multi_category(self):
        a = self.save("Zittend – Elly", "Mijn poses")
        b = self.save("Zittend – Elly", "Andere poses")
        self.assertEqual(a["name"], b["name"])
        self.assertNotEqual(a["id"], b["id"])
        self.assertIn("Zittend – Elly", self.path.read_text(encoding="utf-8"))

    def test_metadata_edit_and_geometry_update(self):
        old = self.save("Standing 2", "My poses")
        child = self.save("Variant", "Standing", old["id"])
        preset = get_library(self.path)["presets"][0]
        updated = update_pose({"id":old["id"], "name":preset["name"], "category":preset["category"],
                               "description":" Relaxed stance ", "tags":["Portrait", "portrait", " standing "]}, self.path)
        self.assertEqual(updated["id"], old["id"])
        self.assertEqual(updated["created_at"], old["created_at"])
        self.assertEqual(updated["name"], preset["name"] + " (2)")
        self.assertEqual(updated["pose"]["valhalla_pose"]["name"], updated["name"])
        self.assertEqual(updated["pose"]["people"], old["pose"]["people"])
        self.assertEqual(updated["description"], "Relaxed stance")
        self.assertEqual(updated["tags"], ["Portrait", "standing"])
        self.assertIn("updated_at", updated)
        newer = pose()
        newer["people"][0]["pose_keypoints_2d"][0] = 123
        replaced = update_pose({"id": old["id"], "pose": newer}, self.path)
        self.assertEqual(replaced["pose"]["people"], newer["people"])
        self.assertEqual(replaced["tags"], updated["tags"])
        self.assertEqual(get_library(self.path)["poses"], [replaced, child])

    def test_favorites_delete_and_legacy_tombstone(self):
        # Load a version 2.9.4 file without management fields.
        legacy = self.save("Legacy", "My poses", legacy=True)
        child = self.save("Child", "Sitting", legacy["id"])
        data = get_library(self.path)
        del data["favorites"], data["deleted_legacy_ids"]
        self.path.write_text(json.dumps(data))
        preset = data["presets"][0]["id"]
        for ident in (preset, legacy["id"]):
            set_favorite({"id":ident, "favorite":True}, self.path)
            set_favorite({"id":ident, "favorite":True}, self.path)
        self.assertEqual(get_library(self.path)["favorites"], [preset, legacy["id"]])
        delete_pose({"id":legacy["id"]}, self.path)
        self.assertEqual(get_library(self.path)["poses"], [child])
        self.assertEqual(get_library(self.path)["favorites"], [preset])
        again = self.save("Legacy", "My poses", legacy=True)
        self.assertTrue(again["deleted"])
        self.assertEqual(get_library(self.path)["poses"], [child])
        set_favorite({"id":preset, "favorite":False}, self.path)
        self.assertEqual(get_library(self.path)["favorites"], [])
        self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def test_invalid_management_never_overwrites(self):
        record = self.save()
        ident = record["id"]
        preset = get_library(self.path)["presets"][0]["id"]
        before = self.path.read_bytes()
        for handler, payload in [
            (update_pose, {"id":preset,"name":"changed"}),
            (delete_pose, {"id":preset}),
            (update_pose, {"id":ident,"category":"Favorites"}),
            (update_pose, {"id":ident,"tags":"wrong"}),
            (update_pose, {"id":ident,"tags":["x"*41]}),
            (update_pose, {"id":ident,"description":"x"*1001}),
            (update_pose, {"id":ident,"pose":{"people":[]}}),
            (set_favorite, {"id":"missing","favorite":True}),
            (set_favorite, {"id":ident,"favorite":1}),
        ]:
            with self.assertRaises(ValueError):
                handler(payload, self.path)
            self.assertEqual(before, self.path.read_bytes())


class LibraryRouteTests(unittest.IsolatedAsyncioTestCase):
    async def test_real_aiohttp_get_post_and_restart(self):
        import importlib
        from types import SimpleNamespace
        from unittest.mock import patch
        from aiohttp import web
        from aiohttp.test_utils import TestClient, TestServer
        import Valhalla_Multi_Angle_Camera as package

        with tempfile.TemporaryDirectory() as tmp:
            routes = web.RouteTableDef()
            fake_modules = {"server": SimpleNamespace(PromptServer=SimpleNamespace(instance=SimpleNamespace(routes=routes))),
                            "folder_paths": SimpleNamespace(get_user_directory=lambda: tmp)}
            with patch.dict(sys.modules, fake_modules):
                try:
                    importlib.reload(package)
                    app = web.Application()
                    app.add_routes(routes)
                    url = "/valhalla/multi-angle-camera/v21542/pose-library"
                    async with TestClient(TestServer(app)) as client:
                        result = await client.get(url)
                        self.assertEqual(result.status, 200)
                        self.assertEqual(len((await result.json())["presets"]), 371)
                        result = await client.post(url, json={"name":"Elly seated","category":"Sitting","parent_id":"preset:seated","pose":pose()})
                        self.assertEqual(result.status, 200)
                        record = await result.json()
                        self.assertEqual(record["parent_id"], "preset:seated")
                        ident = record["id"]
                        for payload in [
                            {"action":"update","id":ident,"category":"Standing","tags":["test"],"description":"Updated"},
                            {"action":"favorite","id":ident,"favorite":True},
                        ]:
                            result = await client.post(url, json=payload)
                            self.assertEqual(result.status, 200)
                        result = await client.post(url, json={"action":"delete","id":"preset:standing"})
                        self.assertEqual(result.status, 400)
                        result = await client.post(url, json={"name":"bad","pose":{}})
                        self.assertEqual(result.status, 400)
                        data = await (await client.get(url)).json()
                        self.assertEqual(len(data["poses"]), 1)
                        self.assertEqual(data["poses"][0]["category"], "Standing")
                        self.assertEqual(data["favorites"], [ident])
                        self.assertEqual(data["poses"][0]["tags"], ["test"])
                        result = await client.post(url, json={"action":"delete","id":ident})
                        self.assertEqual(result.status, 200)
                        data = await (await client.get(url)).json()
                        self.assertEqual(data["poses"], [])
                        self.assertEqual(data["favorites"], [])
                        self.assertEqual(data, json.loads((Path(tmp)/"valhalla"/"pose_library.json").read_text()))
                finally:
                    # The mocked server is removed by patch.dict on exit.
                    pass
            importlib.reload(package)

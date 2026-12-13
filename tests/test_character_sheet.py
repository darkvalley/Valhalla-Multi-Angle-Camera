"""Character sheet geometry and node execution, without a GPU or ComfyUI."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.character_sheet import normalize_masks, select_view, pixel_bounds, crop_reference, explicit_masks_complete
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES

class Tensor:
    def __init__(self, value): self.data=value; self.shape=value.shape
    def __getitem__(self, key): return Tensor(self.data[key])
    def flip(self, dim): return Tensor(np.flip(self.data,axis=dim))

class CharacterSheetTests(unittest.TestCase):
    def setUp(self):
        self.sheet=Tensor(np.arange(2*9*21*3).reshape(2,9,21,3))
        self.config=normalize_masks()
    def test_select_all_views_boundaries_and_mirroring(self):
        expected={0:("front",False),22:("front",False),23:("three_quarter",False),
                  45:("three_quarter",False),67:("three_quarter",False),68:("side",False),
                  90:("side",False),135:("back",False),136:("back",False),180:("back",False),
                  225:("back",False),226:("side",True),270:("side",True),
                  315:("three_quarter",True),359:("front",False),-90:("side",True)}
        for a,pair in expected.items():
            view=select_view(self.config,a)
            self.assertEqual((view["view"],view["mirrored"]),pair,a)
        left=normalize_masks({"side":"left","mirror":False})
        self.assertFalse(select_view(left,90)["mirrored"])
        self.assertTrue(select_view(left,90)["opposite"])
        self.assertFalse(select_view(left,270)["opposite"])
        self.assertTrue(select_view(normalize_masks({"side":"left"}),45)["mirrored"])
    def test_legacy_and_optional_mask_normalization(self):
        old={"version":1,"side":"left","mirror":False,"masks":{"front":[.1,.1,.2,.9],"side":[.5,.1,.6,.9]}}
        legacy=normalize_masks(old)
        self.assertEqual(len(legacy["masks"]),4)
        self.assertEqual(legacy["masks"]["front"],old["masks"]["front"])
        self.assertEqual(legacy["masks"]["side"],old["masks"]["side"])
        self.assertFalse(legacy["mirror"])
        self.assertEqual(legacy["side"],"left")
        # Invalid optional boxes must not introduce fictitious sheet crops.
        invalid=normalize_masks({"masks":{"opposite_side":[0,0,0,1],"opposite_three_quarter":[0,0,2,1]}})
        self.assertEqual(len(invalid["masks"]),4)
        partial=normalize_masks({"masks":{"opposite_side":[.8,.1,.9,.9]}})
        self.assertEqual(len(partial["masks"]),5)
        self.assertEqual(select_view(partial,270)["view"],"opposite_side")
        self.assertTrue(select_view(partial,315)["mirrored"])
        self.assertEqual(partial,normalize_masks(json.dumps(partial)))

    def test_six_real_views_override_mirroring_in_both_orientations(self):
        boxes={"opposite_side":[.65,.1,.84,.9],"opposite_three_quarter":[.84,.1,1,.9]}
        for side in ("left","right"):
            for mirror in (True,False):
                config=normalize_masks({"side":side,"mirror":mirror,"masks":boxes})
                self.assertEqual(len(config["masks"]),6)
                dir=1 if side=="right" else -1
                for a,name in ((-90*dir,"opposite_side"),(-45*dir,"opposite_three_quarter")):
                    view=select_view(config,a)
                    self.assertEqual(view["view"],name)
                    self.assertEqual(view["mask"],boxes[name])
                    self.assertFalse(view["mirrored"])
                    self.assertFalse(view["opposite"])
                    x0,y0,x1,y1=pixel_bounds(boxes[name],21,9)
                    np.testing.assert_array_equal(crop_reference(self.sheet,view).data,self.sheet.data[:,y0:y1,x0:x1,:])
                self.assertEqual(config,normalize_masks(json.dumps(config)))
                if side=="right":
                    self.assertEqual(select_view(config,225)["view"],"back")
                    self.assertEqual(select_view(config,226)["view"],"opposite_side")
                    self.assertEqual(select_view(config,293)["view"],"opposite_three_quarter")

    @patch("Valhalla_Multi_Angle_Camera.node.pose_outputs",return_value=("pose","json","kps","batch",["{}"],"volume","combined"))
    def test_batch_image_order_sizes_mirroring_and_fallback(self, pose):
        camera=ValhallaMultiAngleCamera()
        camera.save_preview=lambda image: {}
        name=next(iter(PROFILES));profile=PROFILES[name]
        # Actual catalog uses 30-degree increments; six reference views
        # are nearest matches. Different framing preserves distinct items.
        angles=[(180,0,"normal"),(90,0,"normal"),(90,0,"close_up"),(270,30,"normal"),(0,0,"normal"),(330,0,"normal")]
        batch=json.dumps({profile["id"]:[dict(azimuth=a,elevation=e,framing=f) for a,e,f in angles]})
        masks=normalize_masks({"masks":{"front":[0,.1,.18,.9],"three_quarter":[.18,0,.4,1],"side":[.4,.2,.6,.8],"back":[.6,0,.85,1]}})
        for real in (False,True):
            if real:masks["masks"].update({"opposite_side":[.85,0,1,.8],"opposite_three_quarter":[.8,.1,.95,1]})
            result=camera._compose_full(character_sheet=self.sheet,character_masks=json.dumps(masks),batch_angles=batch,azimuth=90)["result"]
            self.assertEqual(len(result[2]),len(result[3]))
            self.assertEqual(len(result[2]),len(angles))
            for img,(a,e,f) in zip(result[2],angles):
                expected=crop_reference(self.sheet,select_view(masks,a))
                np.testing.assert_array_equal(img.data,expected.data)
            self.assertIs(result[2][1],result[2][2])
            self.assertIs(result[2][1],result[0])
            self.assertNotEqual(result[2][0].shape,result[2][1].shape)
            self.assertEqual([(entry["azimuth"],entry["elevation"],entry["framing"]) for entry in pose.call_args.args[3]],angles)
        fallback=camera._compose_full(character_sheet=self.sheet,character_masks=json.dumps(masks),azimuth=44)["result"]
        self.assertEqual(len(fallback[2]),1);self.assertIs(fallback[2][0],fallback[0])
        pending=camera._compose_full(character_sheet=self.sheet,character_masks="",batch_angles=batch)["result"]
        self.assertEqual(len(pending[2]),len(angles))
        self.assertTrue(all(img is self.sheet for img in pending[2]))

    @patch("Valhalla_Multi_Angle_Camera.node.pose_outputs",return_value=("pose","json","kps","batch",["{}"],"volume","combined"))
    def test_execution_uses_six_distinct_crops_and_saved_masks(self, pose):
        camera=ValhallaMultiAngleCamera()
        camera.save_preview=lambda image: {}
        names=["front","three_quarter","side","back","opposite_side","opposite_three_quarter"]
        mapping={name:[i/6,0,(i+1)/6,1] for i,name in enumerate(names)}
        config=normalize_masks({"masks":mapping})
        for i,angle in enumerate([0,45,90,180,270,315]):
            out=camera._compose_full(character_sheet=self.sheet,character_masks=json.dumps(config),azimuth=angle)
            view=json.loads(out["ui"]["character_sheet_view"][0])
            self.assertEqual(view["view"],names[i])
            self.assertFalse(view["mirrored"])
            l,t,r,b=pixel_bounds(mapping[names[i]],21,9)
            np.testing.assert_array_equal(out["result"][0].data,self.sheet.data[:,t:b,l:r,:])

    def test_crop_and_restore(self):
        raw={"side":"left","masks":{"front":[.01,.12,.19,.88],"side":[.54,.1,.79,.9],"back":[0,0,0,1]}}
        config=normalize_masks(json.dumps(raw))
        self.assertEqual(config["masks"]["back"],[.75,0,1,1])
        self.assertEqual(config,normalize_masks(json.dumps(config)))
        self.assertEqual(pixel_bounds([0,0,.25,1],21,9),(0,0,5,9))
        self.assertEqual(pixel_bounds([.99,.99,1,1],21,9),(20,8,21,9))
        side=select_view(config,90)
        x0,y0,x1,y1=pixel_bounds(side["mask"],21,9)
        actual=crop_reference(self.sheet,side)
        np.testing.assert_array_equal(actual.data,self.sheet.data[:,y0:y1,x0:x1,:][:,:,::-1,:])
    @patch("Valhalla_Multi_Angle_Camera.node.pose_outputs",return_value=("pose","json","kps","batch",["{}"],"volume","combined"))
    def test_node_sheet_only_and_existing_contract(self, pose):
        node=ValhallaMultiAngleCamera()
        node.save_preview=lambda image: {"shape":list(image.shape)}
        ports=node.INPUT_TYPES()
        self.assertEqual(ports["optional"]["image"][0],"IMAGE")
        self.assertEqual(ports["optional"]["character_sheet"][0],"IMAGE")
        with self.assertRaisesRegex(ValueError,"Connect image or character_sheet"): node._compose_full()
        for angle in [0,45,90,180,270,315]:
            output=node._compose_full(character_sheet=self.sheet,character_masks=json.dumps(self.config),azimuth=angle,elevation=-30)
            self.assertEqual(len(output["result"]),13)
            selected=select_view(self.config,angle)
            self.assertEqual(json.loads(output["ui"]["character_sheet_view"][0]),selected)
            self.assertEqual(output["ui"]["camera_preview"][0]["shape"],list(self.sheet.shape))
            np.testing.assert_array_equal(output["result"][0].data,crop_reference(self.sheet,selected).data)
            self.assertEqual(output["result"][5:8],("pose","json","batch"))
        ordinary=Tensor(np.zeros((1,2,3,3)))
        self.assertIs(node._compose_full(image=ordinary)["result"][0],ordinary)
        self.assertNotIn("character_sheet_view",node._compose_full(image=ordinary)["ui"])
        # Both sockets: sheet wins; a locked target camera never changes the
        # input azimuth that represents the Front/reference camera.
        out=node._compose_full(image=ordinary,character_sheet=self.sheet,character_masks=json.dumps(self.config),azimuth=45,
                         pose_enabled=True,pose_json=json.dumps({"people":[{"pose_keypoints_2d":[0,0,0]*18}],"valhalla_pose":{"target_camera":{"azimuth":180}}}))
        np.testing.assert_array_equal(out["result"][0].data,crop_reference(self.sheet,select_view(self.config,45)).data)
        self.assertEqual(pose.call_args.args[2]["azimuth"],45)
    @patch("Valhalla_Multi_Angle_Camera.node.pose_outputs",return_value=("pose","json","kps","batch",["{}"],"volume","combined"))
    @patch("Valhalla_Multi_Angle_Camera.node.normalize_input",side_effect=ValueError("test"))
    def test_detector_receives_front_crop(self, detector, _pose):
        camera=ValhallaMultiAngleCamera()
        camera.save_preview=lambda image: {}
        camera._compose_full(character_sheet=self.sheet,character_masks=json.dumps(self.config),azimuth=180,pose_input={})
        np.testing.assert_array_equal(detector.call_args.args[1].data,crop_reference(self.sheet,select_view(self.config,0)).data)

    @patch("Valhalla_Multi_Angle_Camera.node.pose_outputs",return_value=("pose","json","kps","batch",["{}"],"volume","combined"))
    def test_unmapped_sheet_returns_full_preview_without_guessing_a_crop(self, pose):
        node=ValhallaMultiAngleCamera()
        node.save_preview=lambda image: {"shape":list(image.shape)}
        for raw in ("", '{}', '{"masks":{"front":[0,0,.25,1]}}'):
            self.assertFalse(explicit_masks_complete(raw))
            output=node._compose_full(character_sheet=self.sheet,character_masks=raw,azimuth=90,pose_enabled=True)
            self.assertIs(output["result"][0],self.sheet)
            self.assertEqual(output["ui"]["character_sheet_pending"],[True])
            self.assertNotIn("character_sheet_view",output["ui"])
            self.assertFalse(pose.call_args.args[1])
        self.assertTrue(explicit_masks_complete(self.config))
        mask_options=node.INPUT_TYPES()["optional"]["character_masks"][1]
        self.assertTrue(mask_options["hidden"])
        self.assertTrue(mask_options["socketless"])

import importlib.util
import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose,project_pose,project_transfer_pose,render_pose_image,pose_outputs,render_pose_representations
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES
from Valhalla_Multi_Angle_Camera.pose_description import transfer_prompt

# Real torch is used when available; the standalone harness falls back to
# verifying the exact float32 array before the final tensor wrapper.
class TensorStub:
    def __init__(self,value): self.value=value
    def unsqueeze(self,dim): return np.expand_dims(self.value,dim)

def sample():
    points=[(384,100,1),(384,160,1),(300,180,1),(250,260,1),(225,350,1),
            (468,180,1),(518,260,1),(545,350,1),(340,390,1),(330,520,1),
            (325,660,1),(428,390,1),(438,520,1),(443,660,1),(370,90,1),
            (398,90,1),(350,105,1),(418,105,1)]
    depths=[0]*18;depths[4]=100;depths[7]=-80
    return {"canvas_width":768,"canvas_height":768,"people":[{
        "pose_keypoints_2d":[v for p in points for v in p],
        "hand_right_keypoints_2d":[225,350,1,230,355,1],
        "face_keypoints_2d":[384,100,1],
    }],"valhalla_pose":{"version":1,"name":"Test pose","depths":[depths]}}

class PoseTests(unittest.TestCase):
    def setUp(self):
        if importlib.util.find_spec("torch") is None:
            mock=patch.dict(sys.modules,{"torch":SimpleNamespace(from_numpy=TensorStub)})
            mock.start();self.addCleanup(mock.stop)
    def test_tiny_conditioning_projection_fits_and_stays_aligned(self):
        raw=sample()
        person=raw["people"][0]
        for key in ("pose_keypoints_2d","hand_right_keypoints_2d","face_keypoints_2d"):
            a=person[key]
            for j in range(0,len(a),3):
                a[j]=384+(a[j]-384)*.22
                a[j+1]=384+(a[j+1]-384)*.22
        raw["valhalla_pose"]["depths"][0]=[v*.22 for v in raw["valhalla_pose"]["depths"][0]]
        current={"azimuth":0,"elevation":0}
        image, as_json, payload, batch=pose_outputs(json.dumps(raw),True,current,[current],.5,.5)[:4]
        joints=payload["people"][0]["pose_keypoints_2d"]
        self.assertGreater((max(joints[1::3])-min(joints[1::3]))/768,.60)
        self.assertAlmostEqual((max(joints[1::3])+min(joints[1::3]))/2,384,places=3)
        self.assertEqual(joints[2::3],[1]*18)
        self.assertEqual(json.loads(as_json),payload)
        self.assertTrue(np.array_equal(image,render_pose_image(payload)))
        self.assertIs(image,batch[0])
        hand=payload["people"][0]["hand_right_keypoints_2d"]
        self.assertEqual(hand[:2],joints[12:14])
        self.assertAlmostEqual((joints[13]-joints[10])/(joints[12]-joints[9]),(person["pose_keypoints_2d"][13]-person["pose_keypoints_2d"][10])/(person["pose_keypoints_2d"][12]-person["pose_keypoints_2d"][9]),places=4)
        pair=json.loads(json.dumps(raw))
        pair["people"].append(pair["people"][0])
        self.assertEqual(project_transfer_pose(parse_pose(pair)),project_pose(parse_pose(pair)))
        self.assertEqual(project_transfer_pose(parse_pose(sample())),project_pose(parse_pose(sample())))

    def test_formats_and_projection(self):
        raw=sample();parsed=parse_pose(raw)
        front=project_pose(parsed,0,0)
        self.assertEqual(front["people"][0]["pose_keypoints_2d"],raw["people"][0]["pose_keypoints_2d"])
        self.assertEqual(project_pose(parsed,90,0)["people"][0]["pose_keypoints_2d"][12],284)
        self.assertEqual(project_pose(parsed,180,0)["people"][0]["pose_keypoints_2d"][12],543)
        self.assertEqual(project_pose(parsed,90,0)["people"][0]["hand_right_keypoints_2d"][0],284)
        self.assertNotEqual(project_pose(parsed,0,45),front)
        self.assertEqual(parse_pose([raw]),parsed)
        tensor=render_pose_image(front)
        self.assertEqual(tuple(tensor.shape),(1,768,768,3))
        arr=np.asarray(tensor)
        self.assertEqual(arr.dtype,np.float32)
        self.assertEqual(arr.min(),0)
        self.assertEqual(arr.max(),1)
        self.assertEqual(arr[0,100,384].tolist(),[1,1,1]) # face dot
    def test_coco17_and_validation(self):
        raw=sample();raw.pop("valhalla_pose")
        body=raw["people"][0]["pose_keypoints_2d"]
        raw["people"][0]["pose_keypoints_2d"]=body[:51]
        self.assertEqual(len(parse_pose(raw)[2][0][0]),18)
        for val in ({"people":[]},{"canvas_width":9000,"people":raw["people"]}, [raw,raw]):
            with self.assertRaises(ValueError):parse_pose(val)
    def test_custom_graph_conditioning(self):
        raw=sample()
        graph={"points":[{"id":0,"x":180,"y":240,"z":0},{"id":1,"x":70,"y":70,"z":0}],"links":[]}
        raw["valhalla_pose"]["custom_graph"]=[graph]
        rendered=np.asarray(render_pose_image(project_pose(parse_pose(raw),0,0)))
        self.assertFalse(rendered[0,240,180].any())
        self.assertFalse(rendered[0,70,70].any())
        graph["links"]=[["custom:0","pose_keypoints_2d:2"],["custom:0","pose_keypoints_2d:3"]]
        projected=project_pose(parse_pose(raw),0,0)
        rendered=np.asarray(render_pose_image(projected))
        self.assertTrue(rendered[0,240,180].any())
        self.assertFalse(rendered[0,70,70].any())
        self.assertFalse(rendered[0,220,275].any()) # original straight bone no longer drawn
        self.assertTrue(rendered[0,210,240].any()) # new line between shoulder and free point
        self.assertEqual(len(projected["people"][0]["pose_keypoints_2d"]),54)
        self.assertEqual(len(projected["people"][0]["valhalla_custom"]["links"]),2)
    def test_free_bottom_and_rotated_target_outputs(self):
        raw=sample()
        raw["valhalla_pose"]["rotation"]=[0,-1,0,1,0,0,0,0,1]
        name=next(iter(PROFILES));source=SimpleNamespace(shape=(0,0,0,3))
        camera=ValhallaMultiAngleCamera()
        at_front=camera._compose_full(source,name,0,0,"normal",pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(raw))["result"]
        below=camera._compose_full(source,name,0,-90,"normal",pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(raw))["result"]
        self.assertEqual(at_front[6],project_transfer_pose(parse_pose(raw),0,0,include_depth=True))
        self.assertEqual(below[6],project_transfer_pose(parse_pose(raw),0,-90,include_depth=True))
        self.assertNotEqual(at_front[6],below[6])
        self.assertEqual(at_front[6]["canvas_width"],at_front[6]["canvas_height"])
        self.assertTrue(all(c>0 for c in at_front[6]["people"][0]["pose_keypoints_2d"][2::3]))
        self.assertFalse(np.array_equal(at_front[5],below[7][0]))
        self.assertTrue(np.array_equal(below[5],below[7][0]))
        self.assertEqual(json.loads(camera._compose_full(source,name,0,-90,"normal",pose_enabled=True,pose_json=json.dumps(raw))["result"][6]),below[6])
        # Rotating only the target cannot alter the prompt or grouping.
        unrotated=sample()
        original=camera._compose_full(source,name,0,-90,"normal",pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(unrotated))["result"]
        self.assertEqual(original[1],original[8])
        self.assertEqual(below[1],below[8])
        self.assertNotEqual(original[1],below[1])
        self.assertNotEqual(original[6],below[6])
        raw["valhalla_pose"]["rotation"]=[2,0,0,0,1,0,0,0,1]
        with self.assertRaises(ValueError):parse_pose(raw)
    def test_independent_desired_camera_and_explicit_batch(self):
        raw=sample()
        raw["valhalla_pose"]["target_camera"]={"session":"test","view":"orbit","azimuth":270,"elevation":-25}
        raw["valhalla_pose"]["fit_rotation"]=True
        name=next(iter(PROFILES));source=SimpleNamespace(shape=(0,0,0,3))
        camera=ValhallaMultiAngleCamera()
        result=camera._compose_full(source,name,0,0,"normal",pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(raw))["result"]
        expected=project_transfer_pose(parse_pose(raw),270,-25,include_depth=True)
        self.assertEqual(result[6],expected)
        self.assertTrue(np.array_equal(render_pose_representations(expected)[2],result[7][0]))
        self.assertTrue(np.array_equal(result[5],result[7][0]))
        self.assertEqual(result[9],[transfer_prompt(raw,270,-25)])
        legacy=sample()
        legacy["valhalla_pose"]["target_camera"]={"session":"old","azimuth":270,"elevation":-25}
        original=camera._compose_full(source,name,0,0,"normal",pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(legacy))["result"]
        self.assertEqual(original[1],original[8])
        self.assertEqual(result[1],result[8])
        self.assertNotEqual(original[1],result[1]) # independent Desired camera prompt
        self.assertEqual(original[6],project_transfer_pose(parse_pose(legacy),0,0,include_depth=True))
        batch=[{"azimuth":0,"elevation":-30},{"azimuth":90,"elevation":30}]
        single,_,payload,images=pose_outputs(json.dumps(raw),True,dict(batch[0]),batch,.5,.5,depth_shading=True)[:4]
        self.assertEqual(payload,expected)
        for i,entry in enumerate(batch):
            # Explicit selected batch angles are independent and stable.
            self.assertTrue(np.array_equal(images[i],render_pose_representations(project_transfer_pose(parse_pose(raw),entry["azimuth"],entry["elevation"],include_depth=True))[2]))
    def test_desired_projection_uses_orbit_angles_not_inverse_title(self):
        raw=sample()
        source=SimpleNamespace(shape=(0,0,0,3))
        camera=ValhallaMultiAngleCamera()
        for a,e,da,de in [(30,30,330,-30),(330,-30,30,30),(0,0,0,0),(180,90,180,-90),(359,-90,1,90)]:
            result=camera._compose_full(source,azimuth=a,elevation=e,pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(raw))["result"]
            expected=project_transfer_pose(parse_pose(raw),a,e,include_depth=True)
            self.assertEqual(result[6],expected)
            self.assertTrue(np.array_equal(result[5],render_pose_representations(expected)[2]))
            self.assertTrue(np.array_equal(render_pose_representations(expected)[2],result[7][0]))
            self.assertEqual(result[9],[transfer_prompt(raw,a,e)])
            no_pose=camera._compose_full(source,azimuth=a,elevation=e)["result"]
            self.assertEqual(result[1],result[8])
            self.assertNotEqual(result[1],no_pose[1])
            self.assertEqual(result[3],result[9])
    def test_empty_batch_uses_independent_target_and_preserves_aim(self):
        raw=sample()
        raw["valhalla_pose"]["target_camera"]={"session":"test","view":"orbit","azimuth":270,"elevation":-25}
        raw["valhalla_pose"]["rotation"]=[0,-1,0,1,0,0,0,0,1]
        source=SimpleNamespace(shape=(0,0,0,3))
        camera=ValhallaMultiAngleCamera()
        for name,profile in PROFILES.items():
            with self.subTest(profile=name):
                home=profile.get("default_pose") or {"azimuth":0,"elevation":0}
                a,e=home["azimuth"],home["elevation"]
                args=dict(image=source,lora_profile=name,azimuth=90,elevation=35,pivot_x=.31,pivot_y=.67,pose_enabled=True,pose_json=json.dumps(raw),pose_data_format="KPS")
                result=camera._compose_full(**args)["result"]
                self.assertEqual(result[6],project_transfer_pose(parse_pose(raw),270,-25,.31,.67,include_depth=True))
                self.assertEqual(len(result[7]),1)
                self.assertTrue(np.array_equal(result[7][0],render_pose_representations(project_transfer_pose(parse_pose(raw),270,-25,.31,.67,include_depth=True))[2]))
                self.assertEqual(result[9],[transfer_prompt(raw,270,-25,pivot_x=.31,pivot_y=.67)])
                self.assertEqual(result[3],result[9])
                self.assertEqual(result[8],transfer_prompt(raw,270,-25,pivot_x=.31,pivot_y=.67))
                self.assertIs(result[2][0],source)
                self.assertIs(result[0],source)
                self.assertIn("target_camera",raw["valhalla_pose"])
                # Camera and pose are not actually reset.
                self.assertEqual(json.loads(args["pose_json"]),raw)
                # Same AZ/EL must retain the selected aim, including the default batch.
                unlocked=json.loads(args["pose_json"])
                del unlocked["valhalla_pose"]["target_camera"]
                args.update(azimuth=a,elevation=e,pose_json=json.dumps(unlocked))
                result=camera._compose_full(**args)["result"]
                self.assertTrue(np.array_equal(result[7][0],render_pose_representations(project_transfer_pose(parse_pose(unlocked),a,e,.31,.67,include_depth=True))[2]))
                self.assertEqual(result[6],project_transfer_pose(parse_pose(unlocked),a,e,.31,.67,include_depth=True))
    def test_empty_batch_for_other_profile_and_explicit_angles(self):
        raw=sample();name=next(iter(PROFILES));profile=PROFILES[name]
        camera=ValhallaMultiAngleCamera();source=SimpleNamespace(shape=(0,0,0,3))
        args=dict(image=source,lora_profile=name,azimuth=90,elevation=30,pose_enabled=True,pose_json=json.dumps(raw))
        for selection in ({profile["id"]:[]},{"other_profile":[{"azimuth":90,"elevation":30,"framing":"normal"}]}):
            result=camera._compose_full(**args,batch_angles=json.dumps(selection))["result"]
            self.assertTrue(np.array_equal(result[7][0],render_pose_representations(project_transfer_pose(parse_pose(raw),90,30,include_depth=True))[2]))
        explicit={profile["id"]:[{"azimuth":90,"elevation":30,"framing":"normal"}]}
        result=camera._compose_full(**args,batch_angles=json.dumps(explicit))["result"]
        self.assertTrue(np.array_equal(result[7][0],render_pose_representations(project_transfer_pose(parse_pose(raw),90,30,include_depth=True))[2]))
        self.assertEqual(result[9],[transfer_prompt(raw,90,30)])

    def test_batch_alignment_and_original_ports(self):
        raw=sample();name=next(iter(PROFILES));profile=PROFILES[name]
        angles=[{"azimuth":180,"elevation":0,"framing":"normal"},{"azimuth":90,"elevation":0,"framing":"normal"},{"azimuth":90,"elevation":0,"framing":"close_up"}]
        source=SimpleNamespace(shape=(0,0,0,3))
        result=ValhallaMultiAngleCamera()._compose_full(source,name,90,0,"normal",
            batch_angles=json.dumps({profile["id"]:angles}),pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(raw))["result"]
        self.assertIs(result[0],source)
        self.assertEqual(len(result),13)
        self.assertIn("<image1>",result[8])
        self.assertEqual(len(result[9]),len(result[7]))
        self.assertEqual(result[8],result[9][1])
        self.assertEqual(result[1],result[8])
        self.assertEqual(result[3],result[9])
        self.assertNotEqual(result[9][0],result[9][1])
        self.assertEqual(len(result[3]),len(result[7]))
        self.assertEqual(len(result[2]),len(result[3]))
        self.assertTrue(all(ref is source for ref in result[2]))
        self.assertEqual(result[6]["people"][0]["pose_keypoints_2d"][12],284)
        self.assertTrue(np.array_equal(result[5],result[7][1]))
        self.assertIs(result[7][1],result[7][2])
        self.assertFalse(np.array_equal(result[7][0],result[7][1]))
        disabled=ValhallaMultiAngleCamera()._compose_full(source,name,0,0,"normal",pose_data_format="KPS")["result"]
        self.assertEqual(disabled[6]["people"],[])
        self.assertEqual(disabled[8:10],("",[""]))
        self.assertTrue(disabled[1])
        pending=ValhallaMultiAngleCamera()._compose_full(source,name,0,0,"normal",pose_enabled=True)["result"]
        self.assertEqual(pending[1],"")
        self.assertEqual(pending[3],[""])
        self.assertEqual(len(disabled[7]),1)
        self.assertFalse(np.asarray(disabled[5]).any())
        self.assertEqual(ValhallaMultiAngleCamera.RETURN_NAMES,("batch_image","batch_prompt","suggested_steps","pose_data","batch_pose_image","batch_desired_pose_prompt"))

    def test_format_toggle_and_legacy_api(self):
        from Valhalla_Multi_Angle_Camera import NODE_CLASS_MAPPINGS
        source=SimpleNamespace(shape=(0,0,0,3))
        camera=ValhallaMultiAngleCamera()
        args=dict(image=source,azimuth=90,pose_enabled=True,pose_json=json.dumps(sample()))
        as_json=camera._compose_full(**args,pose_data_format="JSON")["result"]
        as_kps=camera._compose_full(**args,pose_data_format="KPS")["result"]
        self.assertIsInstance(as_json[6],str)
        self.assertIsInstance(as_kps[6],dict)
        self.assertEqual(json.loads(as_json[6]),as_kps[6])
        self.assertEqual(as_json[:5],as_kps[:5])
        self.assertTrue(np.array_equal(as_json[5],as_kps[5]))
        self.assertTrue(np.array_equal(as_json[7][0],as_kps[7][0]))
        with self.assertRaises(ValueError):camera._compose_full(**args,pose_data_format="invalid")
        for old_type in ("ValhallaCameraNativeV2","ValhallaMultiAngleCamera"):
            legacy=NODE_CLASS_MAPPINGS[old_type]().compose(**args)["result"]
            self.assertEqual(legacy[:4],(as_json[0],as_json[1],as_json[3],as_json[4]))
            self.assertEqual(legacy[5],as_json[6])
            self.assertEqual(legacy[6],as_kps[6])
            self.assertTrue(np.array_equal(legacy[4],as_json[5]))

if __name__=="__main__":unittest.main()

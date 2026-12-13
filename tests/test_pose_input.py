import importlib.util
import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_input import normalize_input, desired_from_source, input_signature
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose, project_pose, render_pose_image
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES

class TensorStub:
    def __init__(self,value): self.value=value
    def unsqueeze(self,dim): return np.expand_dims(self.value,dim)

def anima():
    points=[[200+i,200+i,.8] for i in range(133)]
    points[0]=[384,100,.9]
    points[9]=[120,350,.95] # left wrist
    points[10]=[648,350,.95] # right wrist
    points[91]=[120,350,.9];points[112]=[648,350,.9]
    points[100]=[125,350,.29] # missing
    return {"canvas":768,"points":points}

def dwpose():
    # Normalized source coordinates, as commonly emitted by aux DWPose.
    body=[.5,.2,1.]*18
    body[12:15]=[.2,.6,1.]
    return {"canvas_width":366,"canvas_height":1034,"people":[{
        "pose_keypoints_2d":body,
        "face_keypoints_2d":[.5,.2,1.]*70,
        "hand_left_keypoints_2d":[.4,.65,1.]*21,
        "hand_right_keypoints_2d":None}]}

class InputTests(unittest.TestCase):
    def setUp(self):
        if importlib.util.find_spec("torch") is None:
            mock=patch.dict(sys.modules,{"torch":SimpleNamespace(from_numpy=TensorStub)})
            mock.start();self.addCleanup(mock.stop)
    def test_anima_real_shape_and_mapping(self):
        source,label,n=normalize_input(anima(),SimpleNamespace(shape=(1,1034,366,3)))
        self.assertEqual(label,"Anima WholeBody-133")
        self.assertEqual(n,1)
        w,h=source["canvas_width"],source["canvas_height"]
        self.assertEqual((w,h),(272,768))
        p=source["people"][0]
        self.assertEqual(p["pose_keypoints_2d"][0:3],[w/2,100.,1.])
        self.assertAlmostEqual(p["pose_keypoints_2d"][21],120*w/768)
        self.assertAlmostEqual(p["pose_keypoints_2d"][12],648*w/768)
        self.assertEqual(len(p["face_keypoints_2d"]),68*3)
        self.assertEqual(len(p["hand_left_keypoints_2d"]),21*3)
        self.assertEqual(len(p["hand_right_keypoints_2d"]),21*3)
        self.assertEqual(p["hand_left_keypoints_2d"][27:30],[0,0,0])
        self.assertEqual(len(p["foot_left_keypoints_2d"]),9)
        self.assertAlmostEqual(p["foot_left_keypoints_2d"][0],217*w/768)
        self.assertAlmostEqual(p["foot_right_keypoints_2d"][0],220*w/768)
        self.assertFalse(any(source["valhalla_pose"]["depths"][0]))
        desired=desired_from_source(source)
        self.assertEqual(desired["canvas_width"],507)
        self.assertAlmostEqual(desired["people"][0]["pose_keypoints_2d"][0],507/2)
        self.assertEqual(source["canvas_width"],w)
        self.assertEqual(input_signature(source),input_signature(source))
    def test_dwpose_frames_pixels_and_multi_person(self):
        first=dwpose()
        first["people"].append(dict(first["people"][0]))
        source,label,n=normalize_input([first,dwpose()],SimpleNamespace(shape=(2,1034,366,3)))
        self.assertEqual(label,"OpenPose / DWPose");self.assertEqual(n,2)
        self.assertEqual(len(source["people"]),2)
        p=source["people"][0];w,h=source["canvas_width"],source["canvas_height"]
        self.assertEqual(p["pose_keypoints_2d"][12:15],[w*.2,h*.6,1.])
        self.assertEqual(len(p["face_keypoints_2d"]),210)
        self.assertEqual(p["hand_right_keypoints_2d"],[])
        raw=dwpose()
        raw["canvas_width"]=5000;raw["canvas_height"]=2000
        raw["people"][0]["pose_keypoints_2d"]=[2500,1000,1.]*18
        raw["people"][0]["face_keypoints_2d"]=None
        raw["people"][0]["hand_left_keypoints_2d"]=None
        p=normalize_input(raw)[0]
        self.assertEqual(p["canvas_width"],768)
        self.assertEqual(p["people"][0]["pose_keypoints_2d"][:3],[384.,153.5,1.])
    def test_body25_and_error_inputs(self):
        body=[[100+i,100+i,1.] for i in range(25)]
        raw={"canvas_width":512,"canvas_height":512,"people":[{"pose_keypoints_2d":[v for p in body for v in p]}]}
        source=normalize_input(raw)[0]["people"][0]
        self.assertEqual(len(source["pose_keypoints_2d"]),54)
        self.assertEqual(len(source["foot_left_keypoints_2d"]),9)
        for raw in ([],{"people":[]},{"canvas":768,"points":[]},{"people":[{"pose_keypoints_2d":[0,0,0]*18}]}):
            with self.assertRaises(ValueError):normalize_input(raw)
    def test_detail_depth_projection_and_backend(self):
        source=normalize_input(anima())[0]
        key="hand_left_keypoints_2d"
        source["valhalla_pose"]["detail_depths"]=[{key:[50]}]
        p=project_pose(parse_pose(source),90,0)
        self.assertEqual(p["people"][0][key][0],334)
        self.assertEqual(p["people"][0][key][1],350)
        a=np.asarray(render_pose_image(p))
        self.assertEqual(a.shape,(1,768,768,3))
        self.assertGreater(a.max(),0)
        name=next(iter(PROFILES))
        camera=ValhallaMultiAngleCamera()
        img=SimpleNamespace(shape=(0,1034,366,3))
        args=(img,name,0,0,"normal")
        auto=camera._compose_full(*args,pose_input=anima(),pose_enabled=True,pose_data_format="KPS",pose_auto=True,pose_json=json.dumps(source))
        packet=json.loads(auto["ui"]["pose_detection"][0])
        self.assertEqual(packet["label"],"Anima WholeBody-133")
        self.assertEqual(auto["result"][6]["canvas_width"],507)
        self.assertEqual(len(auto["result"]),13)
        self.assertIs(auto["result"][0],img)
        manual=camera._compose_full(*args,pose_enabled=True,pose_data_format="KPS",pose_json=json.dumps(source),pose_input=anima())
        self.assertEqual(manual["result"][6]["canvas_width"],768)
        self.assertEqual(manual["result"][6]["people"][0][key][0],120)
        invalid=camera._compose_full(*args,pose_data_format="KPS",pose_input={"people":[]})
        self.assertIn("pose_detection_error",invalid["ui"])
        self.assertEqual(invalid["result"][6]["people"],[])
        self.assertEqual(camera.INPUT_TYPES()["optional"]["pose_input"][0],"POSE_KEYPOINT")

if __name__=="__main__":unittest.main()

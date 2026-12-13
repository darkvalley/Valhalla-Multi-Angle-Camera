"""Regression tests for separate reference images, not ComfyUI lists."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.character_views import normalize_view_map, view_map_complete, select_batch_view, batch_frame
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES

class Tensor:
    def __init__(self, value): self.data=value; self.shape=value.shape
    def __getitem__(self, key): return Tensor(self.data[key])
    def flip(self, dim): return Tensor(np.flip(self.data,axis=dim))

class CharacterViewsTests(unittest.TestCase):
    def setUp(self):
        self.frames=Tensor(np.arange(6*5*7*3).reshape(6,5,7,3))
        self.four=self.frames[:4]
        self.map4={"count":4,"assignments":{"0":2,"45":3,"180":1,"270":0},"mirror":True}
        self.map6={"count":6,"assignments":{"0":1,"45":2,"90":3,"180":4,"270":5,"315":0},"mirror":True}
        self.node=ValhallaMultiAngleCamera()
        self.node.save_preview=lambda image: {"first":int(image.data.flat[0])}

    def test_map_validity(self):
        self.assertTrue(view_map_complete(self.map4,4))
        self.assertTrue(view_map_complete(json.dumps(self.map6),6))
        self.assertFalse(view_map_complete(self.map4,6))
        for bad in (None,"invalid",{"count":4,"assignments":{"0":0,"180":0,"45":1,"90":2}},{"count":4,"assignments":{"0":0,"180":1,"45":2,"315":3}}):
            self.assertFalse(view_map_complete(bad,4))

    def test_four_mirror_and_six_real(self):
        for mirror in (True,False):
            m=normalize_view_map({**self.map4,"mirror":mirror},4)
            for az,idx,opposite in [(0,2,False),(45,3,False),(90,0,True),(180,1,False),(270,0,False),(315,3,True)]:
                view=select_batch_view(m,az)
                self.assertEqual((view["index"],view["opposite"],view["mirrored"]),(idx,opposite,opposite and mirror))
                expected=self.four.data[idx:idx+1]
                if opposite and mirror: expected=np.flip(expected,axis=2)
                np.testing.assert_array_equal(batch_frame(self.four,view).data,expected)
        for az,idx in self.map6["assignments"].items():
            view=select_batch_view(normalize_view_map(self.map6,6),int(az))
            self.assertEqual(view["index"],idx)
            self.assertFalse(view["mirrored"])

    @patch("Valhalla_Multi_Angle_Camera.node.pose_outputs",return_value=("pose","json","kps","batch",["json"],"volume","combined"))
    def test_execution_priority_preview_batch_order(self,pose):
        profile=next(iter(PROFILES.values()))
        angles=[(180,0,"normal"),(90,0,"normal"),(90,0,"close_up"),(270,30,"normal"),(0,0,"normal"),(330,0,"normal")]
        batch=json.dumps({profile["id"]:[dict(azimuth=a,elevation=e,framing=f) for a,e,f in angles]})
        for frames,m in ((self.four,self.map4),(self.frames,self.map6)):
            result=self.node._compose_full(image=Tensor(np.zeros((1,5,7,3))),character_sheet=Tensor(np.zeros((1,5,7,3))),
                                     character_views=frames,character_view_map=json.dumps(m),azimuth=90,batch_angles=batch)
            ui,out=result["ui"],result["result"]
            self.assertEqual(ui["character_views_count"],[m["count"]])
            self.assertEqual([x["first"] for x in ui["character_view_previews"]],[int(f.flat[0]) for f in frames.data])
            self.assertNotIn("character_sheet_view",ui)
            self.assertEqual(len(out[2]),len(out[3]))
            self.assertEqual(len(out[2]),len(angles))
            config=normalize_view_map(m,m["count"])
            for img,(a,_,_) in zip(out[2],angles):
                np.testing.assert_array_equal(img.data,batch_frame(frames,select_batch_view(config,a)).data)
            self.assertIs(out[0],out[2][1])
            self.assertIs(out[2][1],out[2][2])
            self.assertEqual(out[0].shape,(1,5,7,3))
        pending=self.node._compose_full(character_views=self.four,character_view_map=json.dumps(self.map6),pose_enabled=True)
        self.assertEqual(pending["ui"]["character_views_pending"],[True])
        self.assertFalse(pose.call_args.args[1])
        np.testing.assert_array_equal(pending["result"][0].data,self.four.data[:1])
        for count in (1,2,3,5):
            with self.assertRaisesRegex(ValueError,"exactly 4 or 6"):
                self.node._compose_full(character_views=self.frames[:count])

if __name__=="__main__":unittest.main()

import json
import sys
import unittest
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose,project_transfer_pose,render_pose_image,pose_outputs,render_pose_representations

class DepthTests(unittest.TestCase):
    def test_crossing_limbs_reverse_depth(self):
        # Two disconnected forearms overlap in XY; near arm must win.
        points=[0,0,0]*18
        for i,x,y in [(3,20,64),(4,108,64),(6,64,20),(7,64,108)]:points[3*i:3*i+3]=[x,y,1]
        z=[0]*18;z[3]=z[4]=30;z[6]=z[7]=-30
        raw={'canvas_width':128,'canvas_height':128,'people':[{'pose_keypoints_2d':points}], 'valhalla_pose':{'version':1,'depths':[z]}}
        def render(a):
            p=project_transfer_pose(parse_pose(raw),a,0,include_depth=True)
            return np.asarray(render_pose_image(p))[0],p
        front,p=render(0);back,q=render(180)
        self.assertGreater(front[64,64,0],.7);self.assertGreater(front[64,64,1],.7)
        self.assertLess(front[64,64,2],.01)
        self.assertGreater(back[64,64,1],.7);self.assertLess(back[64,64,0],.5)
        self.assertGreater(p['valhalla_camera_depth']['rows'][0]['pose_keypoints_2d'][3],0)
        self.assertLess(q['valhalla_camera_depth']['rows'][0]['pose_keypoints_2d'][3],0)
        for a,b in [(0,0),(90,30),(180,0),(150,90)]:
            old=project_transfer_pose(parse_pose(raw),a,b)
            new=project_transfer_pose(parse_pose(raw),a,b,include_depth=True)
            new.pop('valhalla_camera_depth');self.assertEqual(new,old)
        current={'azimuth':0,'elevation':0};batch=[current,{'azimuth':180,'elevation':0}]
        result=pose_outputs(json.dumps(raw),True,current,batch,.5,.5,include_batch_data=True,depth_shading=True)
        self.assertEqual(len(result[4]),2)
        for image,serialized in zip(result[3],result[4]):
            self.assertTrue(np.array_equal(image,render_pose_representations(json.loads(serialized))[2]))
        self.assertFalse(np.array_equal(result[3][0],result[3][1]))
        self.assertTrue(np.isfinite(front).all())
        self.assertEqual(front.shape,(128,128,3))
        self.assertEqual(front.min(),0)

if __name__=='__main__':unittest.main()

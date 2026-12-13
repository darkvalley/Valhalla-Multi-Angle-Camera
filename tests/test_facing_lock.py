import json, math, sys, unittest
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_core import (camera_basis, matrix_multiply, relative_camera_basis, resolve_batch_facing, parse_pose, project_transfer_pose, pose_outputs, render_pose_representations)
from Valhalla_Multi_Angle_Camera.pose_description import pose_prompts, transfer_prompt
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from test_pose_backend import sample

class FacingLockTests(unittest.TestCase):
    def setUp(self):
        self.raw=sample();self.base={'azimuth':35,'elevation':50,'mode':'fixed'}
        self.raw['valhalla_pose']['batch_facing']=self.base
        self.entries=[{'azimuth':a,'elevation':e} for a,e in [(0,0),(90,0),(180,0),(180,30),(180,60),(180,90),(0,30),(270,-30)]]
    def test_matrix(self):
        base=np.array(camera_basis(35,50)).reshape(3,3)
        for entry in self.entries:
            a,e=entry.values(); m=np.array(relative_camera_basis(self.base,a,e)).reshape(3,3)
            np.testing.assert_allclose(m,np.array(camera_basis(a,0)).reshape(3,3)@np.array(camera_basis(0,e)).reshape(3,3)@base,atol=1e-12)
            np.testing.assert_allclose(m@m.T,np.eye(3),atol=1e-12)
            self.assertAlmostEqual(np.linalg.det(m),1)
    def test_fixed_facing_tilt_at_rear(self):
        # Screenshot base AZ 0 / EL -6 in Desired = actual camera EL +6.
        for base in ({'azimuth':0,'elevation':6,'mode':'fixed'},self.base):
            for e in (0,30,60,90):
                front=np.array(relative_camera_basis(base,0,e)).reshape(3,3)
                rear=np.array(relative_camera_basis(base,180,e)).reshape(3,3)
                # Y is invariant when azimuth changes: no reversal of the
                # facing arrow or any landmark vertical coordinate.
                np.testing.assert_allclose(front[1],rear[1],atol=1e-12)
                for a in range(0,360,30):
                    m=np.array(relative_camera_basis(base,a,e)).reshape(3,3)
                    np.testing.assert_allclose(m[1],front[1],atol=1e-12)
                    np.testing.assert_allclose(m@m.T,np.eye(3),atol=1e-12)
                    self.assertAlmostEqual(np.linalg.det(m),1)
        self.assertAlmostEqual(relative_camera_basis({'azimuth':0,'elevation':6,'mode':'fixed'},180,30)[5],math.sin(math.radians(36)))
    def test_batch_outputs(self):
        raw=json.dumps(self.raw)
        r=pose_outputs(raw,True,self.base,self.entries,.5,.5,include_batch_data=True,depth_shading=True)
        self.assertTrue(np.array_equal(r[0],r[3][0]));self.assertEqual(json.loads(r[1]),json.loads(r[4][0]))
        self.assertEqual(len(r[3]),len(self.entries));self.assertEqual(len(r[4]),len(self.entries))
        for entry,img,data in zip(self.entries,r[3],r[4]):
            a,e=entry.values(); p=project_transfer_pose(parse_pose(raw),a,e,include_depth=True,view_basis=relative_camera_basis(self.base,a,e))
            self.assertEqual(p,json.loads(data));self.assertTrue(np.array_equal(img,render_pose_representations(p)[2]))
        self.assertFalse(np.array_equal(r[3][0],r[3][1]))
        self.assertTrue(np.array_equal(r[0],r[6]))
    def test_unlock_and_prompts(self):
        raw=json.dumps(self.raw);p,b=pose_prompts(raw,True,self.base,self.entries)
        self.assertEqual(p,transfer_prompt(raw,35,50));self.assertTrue(b[0].startswith(p));self.assertNotEqual(b[0],b[1])
        del self.raw['valhalla_pose']['batch_facing']; raw=json.dumps(self.raw)
        self.assertIsNone(resolve_batch_facing(raw))
        p,b=pose_prompts(raw,True,self.base,self.entries)
        self.assertEqual(b[0],transfer_prompt(raw,0,0))
        self.raw['valhalla_pose']['batch_facing']={'azimuth':35,'elevation':91}
        self.assertIsNone(resolve_batch_facing(self.raw))
    def test_node_empty_batch_uses_current_absolute_view(self):
        import torch
        node=ValhallaMultiAngleCamera();node.save_preview=lambda image: {}
        raw=json.dumps(self.raw)
        r=node.compose(image=torch.zeros((1,64,64,3)),azimuth=110,elevation=15,pose_enabled=True,pose_json=raw)['result']
        self.assertEqual(len(r),6);self.assertEqual(len(r[4]),1);p=json.loads(r[3]);self.assertTrue(torch.equal(render_pose_representations(p)[2],r[4][0]))
if __name__=='__main__':unittest.main()

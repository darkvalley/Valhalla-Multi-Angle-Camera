import json, sys, unittest
from pathlib import Path
import torch
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES
from test_pose_backend import sample

class ReducedOutputTests(unittest.TestCase):
    def test_public_output_contract_and_render_parity(self):
        n=ValhallaMultiAngleCamera();n.save_preview=lambda image: {}
        profile=next(iter(PROFILES));raw=sample()
        raw['valhalla_pose']['batch_facing']={'azimuth':35,'elevation':50}
        angles=[{'azimuth':180,'elevation':e,'framing':'normal'} for e in (0,30,60,90)]
        args=dict(image=torch.zeros((1,64,64,3)),lora_profile=profile,azimuth=35,elevation=50,pose_enabled=True,pose_json=json.dumps(raw),batch_angles=json.dumps({PROFILES[profile]['id']:angles}))
        for format in ('JSON','KPS'):
            args['pose_data_format']=format
            old=n._compose_full(**args)['result'];new=n.compose(**args)['result']
            self.assertEqual(len(new),6);self.assertEqual(len(new[4]),4)
            self.assertEqual(new[1:4],(old[3],old[4],old[6]));self.assertEqual(new[5],old[9]);self.assertEqual(len(new[0]),4)
            for i,j in [(0,2),(4,7)]:
                for a,b in zip(new[i],old[j]):self.assertTrue(torch.equal(a,b))
        disabled=n.compose(image=args['image'])['result'];self.assertEqual(len(disabled),6);self.assertFalse(disabled[4][0].any())
if __name__=='__main__':unittest.main()

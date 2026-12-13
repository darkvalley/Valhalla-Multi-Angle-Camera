import json,unittest,copy,io,sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_core import camera_basis,relative_camera_basis,parse_pose,pose_outputs
from Valhalla_Multi_Angle_Camera.anatomical_renderer import geometry_from_pose
from Valhalla_Multi_Angle_Camera.anatomy_validation import measure_bones,validate_anatomy,enforce_bone_lock
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES
from test_pose_backend import sample

class P1Tests(unittest.TestCase):
    def test_orbit_relative_elevation_and_roll(self):
        f={'azimuth':35,'elevation':50,'mode':'orbit'};base=np.array(camera_basis(35,50)).reshape(3,3)
        for a in range(0,360,30):
            for e in (-90,0,30,60,90):
                m=np.array(relative_camera_basis(f,a,e)).reshape(3,3)
                np.testing.assert_allclose(m@m.T,np.eye(3),atol=1e-12)
                self.assertAlmostEqual(float(m[2]@base[1]),-np.sin(np.radians(e)))
                rolled=np.array(relative_camera_basis({**f,'roll':73},a,e)).reshape(3,3)
                np.testing.assert_allclose(rolled[2],m[2],atol=1e-12)
                np.testing.assert_allclose(rolled@rolled.T,np.eye(3),atol=1e-12)
        np.testing.assert_allclose(np.array(relative_camera_basis(f,0,0)).reshape(3,3),base)
    def test_volume_lock_and_batch_scale(self):
        raw=sample();snapshot=copy.deepcopy(raw);p=parse_pose(raw)
        expected=geometry_from_pose(p,{'widths':[120]})
        raw['people'][0]['pose_keypoints_2d'][3*3]+=10
        raw['valhalla_pose']['anatomy_options']={'widths':[75],'locked_widths':[120],'volume_reference':snapshot}
        p=parse_pose(raw);actual=geometry_from_pose(p,raw['valhalla_pose']['anatomy_options'])
        self.assertEqual([x[2] for x in actual[0]],[x[2] for x in expected[0]])
        self.assertNotEqual(actual[0],expected[0])
        entries=[{'azimuth':a,'elevation':e} for a,e in [(0,0),(90,30),(180,60),(270,90)]]
        r=pose_outputs(json.dumps(raw),True,entries[0],entries,.5,.5,include_batch_data=True,depth_shading=True)
        payloads=[json.loads(x) for x in r[4]]
        self.assertEqual(len(set((p['canvas_width'],p['canvas_height'],p['valhalla_camera_depth']['projection']['scale']) for p in payloads)),1)
        self.assertEqual(len(set(json.dumps(p['valhalla_camera_depth']['projection']['anatomical_masses']) for p in payloads)),1)
        self.assertTrue(all(float(np.asarray(img).max())>.5 for img in r[3]))
    def test_bone_validation(self):
        raw=sample();raw['valhalla_pose']['anatomy_options']={'bones':measure_bones(parse_pose(raw))}
        enforce_bone_lock(parse_pose(raw),raw['valhalla_pose']['anatomy_options'])
        raw['people'][0]['pose_keypoints_2d'][9*3]+=150
        self.assertTrue(any(x['part']=='Thigh' for x in validate_anatomy(parse_pose(raw))))
        with self.assertRaisesRegex(ValueError,'Bone Length Lock'):enforce_bone_lock(parse_pose(raw),raw['valhalla_pose']['anatomy_options'])
    def test_exact_preview_matches_node(self):
        import torch
        raw=sample();raw['valhalla_pose']['batch_facing']={'azimuth':35,'elevation':50,'mode':'orbit','roll':25}
        raw['valhalla_pose']['anatomy_options']={'widths':[130],'shading':False}
        name=next(iter(PROFILES));profile=PROFILES[name];f=profile['default_framing']
        # Valid profile angles, including one off-axis view.
        # First use virtual reset; explicit test uses a guaranteed Qwen profile.
        packet=dict(pose_json=json.dumps(raw),lora_profile=name,azimuth=0,elevation=0,pivot_x=.5,pivot_y=.5,framing=f,batch_angles='{}',index=0)
        node=ValhallaMultiAngleCamera();node.save_preview=lambda image:{}
        for angles,index in [('{}',0),(json.dumps({profile['id']:[{'azimuth':0,'elevation':0,'framing':f},{'azimuth':90,'elevation':30,'framing':f}]}),1)]:
            packet.update(batch_angles=angles,index=index)
            kw={k:v for k,v in packet.items() if k!='index'}
            result=node.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**kw)['result'][4][index]
            image=np.asarray(Image.open(io.BytesIO(preview_frame(packet))))
            np.testing.assert_array_equal(image,np.rint(np.asarray(result)[0]*255).astype(np.uint8))

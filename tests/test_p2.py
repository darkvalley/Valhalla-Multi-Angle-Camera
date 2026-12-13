import json,io,unittest,copy,sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose,project_pose,pose_outputs,render_pose_representations
from Valhalla_Multi_Angle_Camera.anatomical_renderer import perspective_front,coordinates,geometry_from_pose,render_anatomical
from Valhalla_Multi_Angle_Camera.p2_metadata import ground_contacts,projection_options
from Valhalla_Multi_Angle_Camera.pose_description import pose_prompts
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame_details,batch_report
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES
from test_pose_backend import sample


def seated():
    p=sample();body=p['people'][0]['pose_keypoints_2d'];z=p['valhalla_pose']['depths'][0]
    for j,y,d in ((8,440,0),(11,440,0),(9,420,150),(12,420,150),(10,450,280),(13,450,280)):
        body[3*j+1]=y;z[j]=d
    return p


class P2Tests(unittest.TestCase):
    def test_pinhole_surface_and_near_magnification(self):
        proj={'origin':[64,64,0],'distance':100.,'focal_px':100.}
        sizes=[]
        for center in ([64,64,-30.],[64,64,30.]):
            roi,mask,z=perspective_front(np.array(center),np.eye(3),np.array([8.,8.,8.]),128,128,proj)
            self.assertAlmostEqual(z[64-roi[0].start,64-roi[1].start],center[2]+8)
            sizes.append(mask.sum())
        self.assertGreater(sizes[1],sizes[0]*2)
    def test_perspective_occlusion(self):
        # Two crossing forearms; the closer yellow arm owns the intersection.
        points=[0,0,0]*18;z=[0]*18
        for j,x,y,d in ((3,20,64,30),(4,108,64,30),(6,64,20,-30),(7,64,108,-30)):
            points[j*3:j*3+3]=[x,y,1];z[j]=d
        raw={'canvas_width':128,'canvas_height':128,'people':[{'pose_keypoints_2d':points}], 'valhalla_pose':{'version':1,'depths':[z]}}
        for az in (0,180):
            p=project_pose(parse_pose(raw),az,0,include_depth=True,perspective_fov=50)
            _,image=render_anatomical(p);y=p['canvas_height']//2;x=p['canvas_width']//2;px=image[y,x]
            self.assertGreater(px[1],.5);self.assertLess(px[2],.01)
            if az==0:self.assertGreater(px[0],.5)
            else:self.assertAlmostEqual(float(px[0]/px[1]),85/255,places=5)
    def test_fixed_body_perspective_all_angles(self):
        p=seated();p['valhalla_pose']['batch_facing']={'azimuth':0,'elevation':6,'mode':'orbit','roll':21}
        p['valhalla_pose']['anatomy_options']={'projection_mode':'perspective','fov':50,'ground_contacts':[{'posture':'seated','support':'ground','contacts':['pelvis']}]}
        entries=[{'azimuth':a,'elevation':e} for a,e in [(0,0),(0,30),(0,60),(0,90),(90,90),(180,90),(270,90)]]
        before=copy.deepcopy(p);r=pose_outputs(json.dumps(p),True,entries[0],entries,.5,.5,include_batch_data=True,depth_shading=True,include_diagnostics=True)
        ds=[json.loads(x) for x in r[4]];projs=[x['valhalla_camera_depth']['projection'] for x in ds];diag=[x['valhalla_batch_diagnostics'] for x in ds]
        self.assertEqual(p,before);self.assertEqual(len(set((d['export_scale'],d['camera_distance'],tuple(d['canvas'])) for d in diag)),1)
        self.assertEqual(len(set(json.dumps(q['anatomical_masses']) for q in projs)),1)
        self.assertEqual(len(set(json.dumps(d['people'][0]['canonical_bone_lengths']) for d in diag)),1)
        for i,d in enumerate(diag):
            self.assertEqual(d['frame_index'],i);self.assertEqual(d['people'][0]['ground_contact']['contacts'],['pelvis'])
            self.assertLess(d['people'][0]['max_projection_roundtrip_error'],1e-4)
            self.assertTrue(d['foreground_bounds']);self.assertGreater(d['foreground_fraction'],0)
            self.assertTrue(np.isfinite(np.asarray(r[3][i])).all())
            np.testing.assert_array_equal(r[3][i],render_pose_representations(ds[i])[2])
        self.assertEqual(len(set(d['people'][0]['support_landmark_world_y']['pelvis'] for d in diag)),1)
        self.assertGreater(diag[0]['people'][0]['camera_depth']['ankles'],diag[0]['people'][0]['camera_depth']['head'])
        self.assertGreater(diag[3]['people'][0]['camera_depth']['head'],diag[3]['people'][0]['camera_depth']['ankles'])
    def test_contact_prompt_overrides_automatic_ground_inference(self):
        p=seated();p['valhalla_pose']['anatomy_options']={'ground_contacts':[{'posture':'seated','support':'ground','contacts':['pelvis']}]}
        entries=[{'azimuth':0,'elevation':e} for e in (0,30,60,90)]
        _,prompts=pose_prompts(json.dumps(p),True,entries[0],entries)
        for prompt in prompts:
            self.assertIn('maintains a seated posture',prompt);self.assertIn('the ground are: pelvis',prompt);self.assertIn('Do not establish foot-to-ground contact',prompt)
            self.assertNotIn('feet are near the ground',prompt)
        p['valhalla_pose']['anatomy_options']['ground_contacts']=[{'posture':'airborne'}]
        _,prompts=pose_prompts(json.dumps(p),True,entries[0],entries)
        self.assertTrue(all('no supporting surface contact' in t for t in prompts))
    def test_options_validation(self):
        for v in (float('nan'),0,100,'40'):
            with self.assertRaises(ValueError):projection_options({'projection_mode':'perspective','fov':v})
        with self.assertRaises(ValueError):ground_contacts({'ground_contacts':[{'support':'none','contacts':['pelvis']}]},1)
        self.assertIsNone(projection_options({}));self.assertEqual(ground_contacts({},1),[{'posture':'auto','support':'auto','contacts':[]}])
    def test_preview_report_and_actual_node_agree(self):
        import torch
        p=seated();p['valhalla_pose']['anatomy_options']={'projection_mode':'perspective','fov':40,'ground_contacts':[{'posture':'seated','support':'ground','contacts':['pelvis']}]}
        name=next(iter(PROFILES));profile=PROFILES[name];f=profile['default_framing'];entries=[{'azimuth':0,'elevation':e,'framing':f} for e in (0,30,60,90)]
        packet=dict(pose_json=json.dumps(p),lora_profile=name,azimuth=0,elevation=0,pivot_x=.5,pivot_y=.5,framing=f,batch_angles=json.dumps({profile['id']:entries}),index=2)
        node=ValhallaMultiAngleCamera();node.save_preview=lambda image:{}
        out=node.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**{k:v for k,v in packet.items() if k!='index'})
        self.assertEqual(len(out['result']),6)
        png,diag=preview_frame_details(packet);image=np.asarray(Image.open(io.BytesIO(png)))
        np.testing.assert_array_equal(image,np.rint(np.asarray(out['result'][4][2])[0]*255).astype(np.uint8))
        report=batch_report(packet);actual=json.loads(out['ui']['batch_diagnostics'][0]);self.assertEqual(report['frames'],actual);self.assertEqual(diag,actual[2])

if __name__=='__main__':unittest.main()

import json,sys,unittest
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.anatomical_renderer import (ellipsoid_front,build_geometry,coordinates,render_anatomical,basis)
from Valhalla_Multi_Angle_Camera.pose_core import (parse_pose,project_transfer_pose,project_pose,fit_transfer_pose,pose_outputs,relative_camera_basis)
from test_pose_backend import sample

class AnatomicalTests(unittest.TestCase):
    def test_axial_surface_near_end_and_reverse(self):
        c=np.array([32.,32.,0.]);a=basis(np.array([0.,0.,80.]));r=np.array([5.,43.,5.])
        for axes in (a,basis(np.array([0.,0.,-80.]))):
            roi,mask,z=ellipsoid_front(c,axes,r,64,64)
            self.assertTrue(mask[32-roi[0].start,32-roi[1].start])
            self.assertAlmostEqual(z[32-roi[0].start,32-roi[1].start],43.)
    def test_sphere_surface_not_center(self):
        roi,mask,z=ellipsoid_front(np.array([20.,20.,10.]),np.eye(3),np.array([6.,6.,6.]),64,64)
        self.assertAlmostEqual(z[20-roi[0].start,20-roi[1].start],16.)
        self.assertAlmostEqual(z[20-roi[0].start,26-roi[1].start],10.)
    def test_uniform_xyz_fit_including_custom_and_details(self):
        raw=sample();p=raw['people'][0]
        for key in ('pose_keypoints_2d','hand_right_keypoints_2d','face_keypoints_2d'):
            arr=p[key];arr[0::3]=[384+(v-384)*.2 for v in arr[0::3]];arr[1::3]=[384+(v-384)*.2 for v in arr[1::3]]
        raw['valhalla_pose']['custom_graph']=[{'points':[{'id':7,'x':370,'y':380,'z':20}],'links':[['custom:7','pose_keypoints_2d:4']]}]
        q=project_pose(parse_pose(raw),include_depth=True,clip=False)
        before=dict(next(coordinates(q))[0]);s0=q['valhalla_camera_depth']['projection']['scale']
        fit_transfer_pose(q);after=dict(next(coordinates(q))[0]);s1=q['valhalla_camera_depth']['projection']['scale']
        self.assertGreater(s1,s0)
        for key in before:
            np.testing.assert_allclose((after[key]-after['pose_keypoints_2d:1'])/(s1/s0),before[key]-before['pose_keypoints_2d:1'],atol=2e-5)
    def test_geometry_invariant_across_angles_and_facing(self):
        p=parse_pose(sample());expected=None
        for az in (0,90,180,270):
            for el in (0,30,60,90):
                b=relative_camera_basis({'azimuth':35,'elevation':50},az,el)
                q=project_transfer_pose(p,az,el,include_depth=True,view_basis=b)
                t=q['valhalla_camera_depth']['projection'];m=np.array(t['basis']).reshape(3,3);o=np.array(t['origin']);s=t['scale']
                coords,links=next(coordinates(q));canonical={k:m.T@((v-o)/s) for k,v in coords.items()}
                masses,span=build_geometry(canonical,links,t['canonical_height'])
                current=np.array([r for c,a,r,g in masses]);
                if expected is None:expected=current
                np.testing.assert_allclose(current,expected,atol=2e-5)
    def test_hidden_skeleton_and_saturated_foreground(self):
        # Two disconnected forearms; the near yellow forearm hides green.
        points=[0,0,0]*18;z=[0]*18
        for j,x,y,d in ((3,20,64,30),(4,108,64,30),(6,64,20,-30),(7,64,108,-30)):
            points[j*3:j*3+3]=[x,y,1];z[j]=d
        raw={'canvas_width':128,'canvas_height':128,'people':[{'pose_keypoints_2d':points}], 'valhalla_pose':{'version':1,'depths':[z]}}
        for az in (0,180):
            payload=project_transfer_pose(parse_pose(raw),az,0,include_depth=True)
            volume,rgb=render_anatomical(payload);px=rgb[64,64]
            self.assertGreater(volume[64,64,0],.25)
            self.assertGreater(px[1],.55);self.assertLess(px[2],.01)
            if az==0:self.assertGreater(px[0],.55)
            else:self.assertAlmostEqual(float(px[0]/px[1]),85/255,places=5)
    def test_seated_batch_output_same_world_distances(self):
        raw=sample();body=raw['people'][0]['pose_keypoints_2d'];z=raw['valhalla_pose']['depths'][0]
        for j,y,d in [(8,430,0),(11,430,0),(9,430,140),(12,430,140),(10,480,250),(13,480,250)]:body[3*j+1]=y;z[j]=d
        entries=[{'azimuth':0,'elevation':el} for el in (0,30,60,90)]
        result=pose_outputs(json.dumps(raw),True,entries[0],entries,.5,.5,include_batch_data=True,depth_shading=True)
        distances=[]
        for frame,data in zip(result[3],result[4]):
            p=json.loads(data);coords,_=next(coordinates(p));s=p['valhalla_camera_depth']['projection']['scale']
            distances.append(np.linalg.norm(coords['pose_keypoints_2d:8']-coords['pose_keypoints_2d:10'])/s)
            self.assertTrue(np.isfinite(np.asarray(frame)).all());self.assertGreater(np.asarray(frame).max(),.55)
        np.testing.assert_allclose(distances,[distances[0]]*4,atol=2e-5)

if __name__=='__main__':unittest.main()

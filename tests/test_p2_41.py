"""P2 regression: arm heights, guide-mass visibility and local sight rays."""
import copy,json,math,sys
from pathlib import Path
import numpy as np
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_description import (transfer_prompt,_local_ray,_region_frame,_bearing,_arm_height_cues,apply)
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose,project_pose,project_transfer_pose,camera_basis,relative_camera_basis
from Valhalla_Multi_Angle_Camera.camera_height import shifted_basis
from Valhalla_Multi_Angle_Camera.anatomical_renderer import geometry_from_pose
from Valhalla_Multi_Angle_Camera.regional_visibility import estimate_visibility,visibility_cues
from test_pose_description import standing

@pytest.mark.parametrize('az,el',[(0,0),(180,0),(90,45),(270,-35)])
def test_arm_height_separate_world_and_image(az,el):
    p=standing();b=p['people'][0]['pose_keypoints_2d'];z=p['valhalla_pose']['depths'][0]
    for j,x,y,d in ((3,185,180,90),(4,95,250,155),(6,570,110,40),(7,620,85,-50)):
        b[3*j:3*j+3]=[x,y,1];z[j]=d
    p['valhalla_pose']['anatomy_options']={'projection_mode':'perspective','fov':65}
    q=parse_pose(p);payload=project_transfer_pose(q,az,el,include_depth=True,perspective_fov=65)
    t=transfer_prompt(p,az,el,gaze_mode='freeze',projected_payload=payload)
    assert 'Anatomical right arm height' in t and 'elbow level with shoulder' in t and 'wrist below shoulder' in t
    assert 'Anatomical left arm height' in t and 'elbow above shoulder' in t and 'wrist above shoulder' in t
    assert 'at about shoulder height' not in t
    # Compare each cue to the independent numerical screen coordinates.
    from Valhalla_Multi_Angle_Camera.pose_description import _body_scale
    raw=payload['people'][0]['pose_keypoints_2d'];scale=payload['valhalla_camera_depth']['projection']['scale'];tol=max(2,_body_scale(q[2][0],q[0],q[1])*scale*.025)
    for side,shoulder,elbow,wrist in [('right',2,3,4),('left',5,6,7)]:
        cue=t.split('Anatomical '+side+' arm height',1)[1].split('.',1)[0]
        if 'world and image' in cue:screen=cue
        else:screen=cue.split('image:',1)[1]
        for joint,label in [(elbow,'elbow'),(wrist,'wrist')]:
            dy=raw[joint*3+1]-raw[shoulder*3+1]
            relation='below' if dy>tol else 'above' if dy<-tol else 'level with'
            assert f'{label} {relation} shoulder' in screen


def test_relaxed_arms_do_not_become_horizontal():
    assert 'at about shoulder height' not in transfer_prompt(standing())
    assert 'arm extends downward in the image' in transfer_prompt(standing())

@pytest.mark.parametrize('perspective',[False,True])
def test_region_visibility_depth_and_ties(perspective):
    def mass(z,owner,rad=12,x=0):return [[x,0,z],np.eye(3).tolist(),[rad]*3,owner]
    p={'basis':np.eye(3).ravel().tolist(),'pivot':[0,0,0],'scale':1,'origin':[64,64,0],
       'anatomical_masses':[[mass(30,'head',18)],[mass(-30,'rh',7)]]}
    if perspective:p.update(mode='perspective',distance=200,focal_px=180)
    payload={'canvas_width':128,'canvas_height':128,'valhalla_camera_depth':{'projection':p}}
    v=estimate_visibility(payload);assert v[0]['head']['visible_fraction']==1 and v[1]['rh']['visible_fraction']==0
    assert 'right hand' in ' '.join(visibility_cues(v[1]))
    # Equal surfaces must not be assigned arbitrary concealment.
    p['anatomical_masses']=[[mass(0,'head')],[mass(0,'rh')]]
    assert all(next(iter(v.values()))['visible_fraction']==1 for v in estimate_visibility(payload))
    # Side separation restores full visibility.
    p['anatomical_masses']=[[mass(0,'head',10,-25)],[mass(0,'rh',10,25)]]
    assert all(next(iter(v.values()))['visible_fraction']==1 for v in estimate_visibility(payload))
    # A clipped mass does not trigger a hidden anatomy claim.
    assert not visibility_cues({'rh':{'visible_fraction':0,'touches_frame_edge':True}})

@pytest.mark.parametrize('height',[-.35,0,.35])
@pytest.mark.parametrize('rot',[False,True])
def test_local_ray_matches_physical_camera(height,rot):
    p=standing();R=np.eye(3)
    if rot:
        R=np.array([[0,0,1],[0,1,0],[-1,0,0]],float);p['valhalla_pose']['rotation']=R.ravel().tolist()
    base=relative_camera_basis({'azimuth':325,'elevation':-20,'roll':15,'mode':'orbit'},45,20)
    camera,_=shifted_basis(base,height);q=parse_pose(p)
    out=project_pose(q,45,20,.43,.32,include_depth=True,view_basis=base,perspective_fov=75,camera_height=height)
    meta=out['valhalla_camera_depth']['projection'];B=np.asarray(meta['basis']).reshape(3,3)
    eye=R@np.asarray(meta['pivot'])+np.asarray(camera[6:])*meta['distance']/meta['scale']
    for center in [R@np.array([100.,90,120]),R@np.array([600.,650,-80])]:
        expected=eye-center;expected/=np.linalg.norm(expected)
        np.testing.assert_allclose(_local_ray(tuple(center),camera,meta),expected,atol=1e-12)
    assert _local_ray((0,0,0),camera,{})==camera[6:]

def test_local_ray_changes_regional_bearing_off_axis():
    frame=((0,0,1),(1,0,0),(0,-1,0));camera=camera_basis(0,0)
    proj={'mode':'perspective','basis':camera,'pivot':[0,0,0],'scale':1,'distance':100}
    assert _bearing(frame,_local_ray((0,0,0),camera,proj))=='front'
    assert _bearing(frame,_local_ray((70,0,0),camera,proj))=='three_quarter_front'
    assert _bearing(frame,_local_ray((70,0,0),camera,{}))=='front'

# Full library sweep: every preset, all principal azimuths and elevated views,
# in both projections, with the three gaze modes. The geometry is built once
# per pose and visibility once per frame to bound runtime.
LIB=json.loads((Path(__file__).resolve().parents[1]/'pose_library_presets.json').read_text())
@pytest.mark.parametrize('perspective',[False,True])
def test_full_library_spatial_invariants(perspective):
    views=[(az,0) for az in range(0,360,45)]+[(0,60),(0,-60),(180,60),(180,-60)]
    for record in LIB:
        p=record['pose'];q=parse_pose(p);m=geometry_from_pose(q)
        for az,el in views:
            out=project_transfer_pose(q,az,el,include_depth=True,anatomical_geometry=m,perspective_fov=60 if perspective else None)
            visibility=estimate_visibility(out);out['valhalla_batch_diagnostics']={'regional_visibility':visibility}
            assert all(0<=v['visible_fraction']<=1 for person in visibility for v in person.values())
            # Check count, isolation, obsolete contradictory wording and gaze constraints.
            for gaze in ('freeze','camera','legacy'):
                t=transfer_prompt(p,az,el,gaze_mode=gaze,projected_payload=out)
                assert 'front-facing low seated or kneeling-open pose' not in t,record['name']
                assert 'Keep both lower legs and feet in front' not in t,record['name']
                assert 'at about shoulder height' not in t,record['name']
                assert 'nan' not in t.lower().split() and 'inf' not in t.lower().split(),record['name']
                if len(q[2])==1:
                    assert 'exactly one person' in t
                    if 'Do not show hidden eyes' in t:assert 'direct the eyes toward the camera' not in t
                else:
                    assert f'Render exactly {len(q[2])} distinct people' in t
                    assert 'exactly one person' not in t
                assert 'Treat <image1> exclusively as an abstract spatial construction guide' in t


def test_missing_or_clipped_arm_does_not_invent_image_height():
    p=[None]*18;p[2]=(0,0,0);p[3]=(0,-30,10);p[4]=(0,-60,20)
    raw=[0,0,0]*18;raw[6:9]=[64,64,1];raw[9:12]=[64,30,1]
    t=' '.join(_arm_height_cues(p,100,{'pose_keypoints_2d':raw},{'scale':1},True))
    assert 'world: elbow above shoulder, wrist above shoulder' in t
    assert 'image: elbow above shoulder' in t and 'wrist' not in t.split('image:',1)[1]
    p[2]=None
    assert not list(_arm_height_cues(p,100,{'pose_keypoints_2d':raw},{'scale':1},True))

@pytest.mark.parametrize('name',['Floor · open V-sit portrait','Kneeling · clasped hands at chin','Yoga · Seated spinal twist'])
def test_pelvic_topology_constant_across_local_views(name):
    import re
    raw=next(x['pose'] for x in LIB if x['name']==name);p=copy.deepcopy(raw)
    p['valhalla_pose']['anatomy_options']={'projection_mode':'perspective','fov':75}
    pattern=r'The anatomical (?:right|left) (?:knee|foot|ankle) lies [^.]+ in the estimated pelvic frame\.'
    expected=None
    for a,e in [(0,0),(45,60),(90,0),(180,0),(270,-60)]:
        t=transfer_prompt(p,a,e,gaze_mode='freeze',camera_height=-.2)
        facts=re.findall(pattern,t)
        assert facts
        if expected is None:expected=facts
        else:assert facts==expected

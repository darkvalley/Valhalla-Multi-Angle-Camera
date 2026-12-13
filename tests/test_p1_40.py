"""v2.15.42: regressions for independent anatomy, gaze and camera position."""
import copy,io,json,math,sys
from pathlib import Path
import numpy as np
import pytest
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_description import transfer_prompt,_consistent_facts,_bearing,_region_frame
from Valhalla_Multi_Angle_Camera.pose_core import camera_basis,project_pose,parse_pose
from Valhalla_Multi_Angle_Camera.camera_height import shifted_basis, effective_elevation,HEIGHT_KEY
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES,resolve_camera,resolve_batch
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame_details
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from test_pose_description import standing
from test_batch_poses38 import small,setup_library,packet
LIB=json.loads((Path(__file__).resolve().parents[1]/'pose_library_presets.json').read_text())
def preset(name):return copy.deepcopy(next(i['pose'] for i in LIB if i['name']==name))

@pytest.mark.parametrize('gaze',['legacy','freeze','camera'])
def test_legs_do_not_flip_with_camera(gaze):
    p=preset('Floor · open V-sit portrait')
    f,r=[transfer_prompt(p,a,0,gaze_mode=gaze) for a in (0,180)]
    for t in (f,r):
        assert 'The anatomical right foot lies in front of its own hip' in t
        assert 'The anatomical left foot lies in front of its own hip' in t
    assert 'right foot is nearer than its own hip' in f
    assert 'right foot is farther than its own hip' in r
    assert 'pelvis is viewed from its back aspect' in r
    assert 'front of the pelvis, not its back' not in r
    assert 'direct the eyes toward the camera' not in r

@pytest.mark.parametrize('az,expected',[(0,'front'),(12,'front'),(35,'three-quarter front'),(90,'side/profile'),(135,'three-quarter rear'),(180,'back')])
def test_strict_camera_bearing(az,expected):
    t=transfer_prompt(standing(),az,0)
    assert f'chest is viewed from its {expected} aspect' in t
    assert f'pelvis is viewed from its {expected} aspect' in t

def test_chest_pelvis_and_head_independent():
    p=standing();b=p['people'][0]['pose_keypoints_2d'];z=p['valhalla_pose']['depths'][0]
    # Rotate chest around world Y by 90°, pelvis stays frontal. Turn face 180°.
    for j in (2,5):x=b[3*j]-384;b[3*j]=384+z[j];z[j]=-x
    for j in (0,14,15,16,17):b[3*j]=768-b[3*j];z[j]=-z[j]
    t=transfer_prompt(p,0,0,gaze_mode='camera')
    assert 'chest is viewed from its side/profile aspect' in t and 'pelvis is viewed from its front aspect' in t
    assert 'Preserve the relative rotation between chest and pelvis' in t
    assert 'Do not show hidden eyes' in t and 'direct the eyes toward the camera' not in t
    t=transfer_prompt(p,180,0,gaze_mode='camera')
    assert 'pelvis is viewed from its back aspect' in t and 'direct the eyes toward the camera' in t

def test_support_unknown_and_explicit():
    for name in ('Jump · tucked knees','Kneeling · clasped hands at chin','Yoga · Seated spinal twist'):
        p=preset(name)
        t=transfer_prompt(p,0,0,gaze_mode='freeze')
        assert 'Support contact is unspecified' in t and 'front-facing low seated or kneeling-open pose' not in t
        assert 'Keep both lower legs and feet in front' not in t
        assert 'at about shoulder height' not in t
    p=preset('Floor · open V-sit portrait');p['valhalla_pose']['anatomy_options']={'ground_contacts':[{'posture':'seated','support':'ground','contacts':['pelvis']}]}
    assert 'Preserve this front-facing seated posture' in transfer_prompt(p,0,0)
    assert 'Preserve this front-facing seated posture' not in transfer_prompt(p,35,0)
    assert 'Preserve this front-facing seated posture' not in transfer_prompt(p,180,0)
    p['valhalla_pose']['anatomy_options']['ground_contacts']=[{'posture':'airborne'}]
    assert 'no supporting surface contact' in transfer_prompt(p,0,0)
    assert 'Preserve this front-facing seated posture' not in transfer_prompt(p,0,0)

def test_semantic_guard_drops_conflicts_and_invalid_dependency():
    k=('pelvis','bearing','camera');c=('chest','bearing','camera');f=('posture','frontal','camera')
    assert _consistent_facts([(k,'rear','back'),(k,'front','front'),(c,'front','chest'),(f,'seated','frontal')])==['chest']
    assert _consistent_facts([(k,'rear','back'),(c,'front','chest'),(f,'seated','frontal')])==['back','chest']

@pytest.mark.parametrize('height',[-.35,0,.35])
@pytest.mark.parametrize('az,el',[(0,0),(90,40),(180,-40),(0,90),(270,-90)])
def test_physical_height_translation_and_aim(height,az,el):
    b=camera_basis(az,el);m,f=shifted_basis(b,height)
    np.testing.assert_allclose(np.array(m).reshape(3,3)@np.array(m).reshape(3,3).T,np.eye(3),atol=1e-12)
    np.testing.assert_allclose(np.array(m[6:])*f,np.array(b[6:])-[0,height,0],atol=1e-12)
    p=parse_pose(standing());a=project_pose(p,az,el,.5,.3,include_depth=True,perspective_fov=40,camera_height=height)
    g=a['valhalla_camera_depth']['projection'];assert g['pivot'][1]==p[1]*.3
    np.testing.assert_allclose(g['basis'],m,atol=1e-12)
    assert g.get('camera_height_offset',0)==height

def test_target_text_not_elevation_and_2d_default():
    p=standing();t=transfer_prompt(p,0,0,pivot_y=.2)
    assert 'higher part of the reference frame' in t and 'ground-up' not in t and 'looking parallel to the ground' in t
    t=transfer_prompt(p,0,0,pivot_y=.2,camera_height=-.35)
    assert 'looking upward from below' in t and 'looking parallel to the ground' not in t
    name='Qwen 2.1 — Gribbliest QMA';base=resolve_camera(name,0,0,PROFILES[name]['default_framing'])
    batch=resolve_batch(name,json.dumps({HEIGHT_KEY:-.35}),base)
    assert 'lowered relative to its nominal orbit' in batch[0]['prompt']
    assert resolve_batch(name,'{}',base)[0]['prompt']==base['prompt']
    name='Qwen 2.1 — Akhaliq MVA';base=resolve_camera(name,0,0,PROFILES[name]['default_framing'])
    assert 'looking upward' not in resolve_batch(name,json.dumps({HEIGHT_KEY:-.35}),base)[0]['prompt']

@pytest.mark.parametrize('angles',[(),(0,90,180)])
def test_pose_batch_height_preview_and_default_aim(setup_library,angles):
    import torch
    _,a,b=setup_library;req=packet([a,b],angles);data=json.loads(req['batch_angles']);data[HEIGHT_KEY]=-.25;req['batch_angles']=json.dumps(data);req['pivot_y']=.31
    n=ValhallaMultiAngleCamera();n.save_preview=lambda image:{}
    out=n.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**req);diags=json.loads(out['ui']['batch_diagnostics'][0]);guides=out['result'][4]
    assert len(guides)==len(diags)==2*max(1,len(angles))
    assert all(d['camera_height_offset']==-.25 for d in diags)
    assert all(abs(d['camera_target'][1]-192*.31)<1e-5 for d in diags)
    for i,img in enumerate(guides):
        png,d=preview_frame_details({**req,'index':i});assert d==diags[i]
        np.testing.assert_array_equal(np.asarray(Image.open(io.BytesIO(png))),np.rint(np.asarray(img)[0]*255).astype(np.uint8))
    assert all('lowered relative to its nominal orbit' in t for t in out['result'][1])

def test_all_presets_all_horizontal_views():
    for row in LIB:
        for az in range(0,360,45):
            t=transfer_prompt(row['pose'],az,0,gaze_mode='camera')
            assert 'front-facing low seated or kneeling-open pose' not in t, row['name']
            assert 'Keep both lower legs and feet in front' not in t, row['name']
            assert 'at about shoulder height' not in t,row['name']
            # Per-person regions are unique; no hidden-eye instruction alongside
            # an eye-contact directive within the same person's paragraphs.
            if len(row['pose']['people'])==1 and 'Do not show hidden eyes' in t:
                assert 'direct the eyes toward the camera' not in t,(row['name'],az)

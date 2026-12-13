"""Regression coverage for the five v2.15.36 documentation findings."""
import copy,json,math,re,sys
from pathlib import Path
import pytest
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_description import transfer_prompt,pose_prompts
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose,project_pose,relative_camera_basis,pose_outputs
from Valhalla_Multi_Angle_Camera.anatomical_renderer import geometry_from_pose
from Valhalla_Multi_Angle_Camera.anatomy_validation import validate_anatomy
from test_pose_description import standing

ANGLES=[(0,0),(45,0),(90,0),(180,0),(270,0),(0,60),(0,90),(0,-60)]
@pytest.mark.parametrize('count',[1,2,3])
@pytest.mark.parametrize('gaze',['legacy','camera','freeze'])
def test_cast_count_and_contacts_across_views(count,gaze):
    p=standing();p['people']*=count;p['valhalla_pose']['depths']*=count
    p['valhalla_pose']['anatomy_options']={'batch_gaze':gaze,'ground_contacts':[{'posture':'seated','support':'ground','contacts':['pelvis']} for _ in range(count)]}
    for az,el in ANGLES:
        t=transfer_prompt(p,az,el,gaze_mode=gaze)
        if count==1:assert 'exactly one person' in t
        else:
            assert f'Render exactly {count} distinct people' in t
            assert f'Render exactly {count} anatomically coherent people' in t
            assert 'exactly one person' not in t.lower() and 'single person' not in t.lower()
            assert all(f'Person {i+1}:' in t for i in range(count))
        assert t.count('the ground are: pelvis')==count
        if gaze=='freeze':assert 'Only the camera moves' in t
        if gaze=='camera':
            if az==0 and el==0:assert 'direct the eyes toward the camera' in t
            if az==180 and el==0:assert 'direct the eyes toward the camera' not in t and 'Do not show hidden eyes' in t

def axial_pose():
    p=standing();b=p['people'][0]['pose_keypoints_2d'];z=p['valhalla_pose']['depths'][0]
    for j,x,y,d in ((2,300,180,0),(3,300,180,150),(4,300,180,290),(5,468,180,0),(6,468,170,-150),(7,448,250,-270)):
        b[3*j:3*j+3]=[x,y,1];z[j]=d
    return p

def test_occlusion_and_per_segment_prose():
    p=axial_pose()
    t=transfer_prompt(p,0,0,gaze_mode='freeze');side=transfer_prompt(p,90,0,gaze_mode='freeze')
    assert 'right upper arm extends toward the camera and is seen almost end-on (transverse component 0%)' in t
    assert 'right forearm extends toward the camera and is seen almost end-on (transverse component 0%)' in t
    assert 'right upper arm' in side and 'transverse component 100%' in side
    assert t.count('transverse component ')>=8 and side.count('transverse component ')>=8
    assert 'right elbow retains an internal angle of approximately 180 degrees' in t
    assert 'right elbow retains an internal angle of approximately 180 degrees' in side
    assert 'with a visible upper arm' not in side and 'including an entire arm' in side
    assert 'Treat guide volumes as spatial construction cues' in side
    assert 'exactly one person' in side
    assert side!=t

def test_uses_effective_basis_and_pinhole_payload():
    p=axial_pose();m=p['valhalla_pose'];m['rotation']=[0,0,1,0,1,0,-1,0,0]
    m['batch_facing']={'azimuth':325,'elevation':-50,'roll':15,'mode':'orbit'}
    m['anatomy_options']={'batch_gaze':'freeze','projection_mode':'perspective','fov':55}
    raw=json.dumps(p);angles=[{'azimuth':a,'elevation':e} for a,e in [(0,0),(90,30),(180,60)]]
    q=parse_pose(raw);g=geometry_from_pose(q,m['anatomy_options']);payloads=[project_pose(q,a['azimuth'],a['elevation'],.45,.52,include_depth=True,view_basis=relative_camera_basis(m['batch_facing'],a['azimuth'],a['elevation']),anatomical_geometry=g,perspective_fov=55) for a in angles]
    _,texts=pose_prompts(raw,True,angles[0],angles,batch_payloads=payloads,pivot_x=.45,pivot_y=.52)
    _,fallback=pose_prompts(raw,True,angles[0],angles,pivot_x=.45,pivot_y=.52)
    assert texts==fallback and len(set(texts))==3
    assert all(t.count('transverse component ')>=8 for t in texts)
    assert all('Preserve the exact camera roll and horizon' in t for t in texts)
    assert 'low oblique angle' in texts[0] and 'camera looks upward from below' in texts[0].lower()

def test_joint_angle_checks_are_read_only_and_depth_aware():
    p=axial_pose();b=p['people'][0]['pose_keypoints_2d'];z=p['valhalla_pose']['depths'][0]
    # Fold right arm back onto its shoulder; both segments remain finite.
    b[12:15]=[310,181,1];z[4]=5
    original=copy.deepcopy(p);issues=validate_anatomy(parse_pose(p))
    assert p==original
    warning=next(x for x in issues if x.get('kind')=='extreme_flexion' and x['part']=='Right elbow')
    assert warning['angle_deg']<20 and warning['joints']==[2,3,4]
    p['valhalla_pose']['depths'][0]=[0]*18
    assert not any(x.get('kind')=='extreme_flexion' for x in validate_anatomy(parse_pose(p)))

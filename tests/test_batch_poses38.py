import copy, io, json, sys
from pathlib import Path
from unittest.mock import patch
import numpy as np
import pytest
import torch
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.batch_poses import KEY, pose_plan, fingerprint, selections
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame_details,batch_report
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES
from Valhalla_Multi_Angle_Camera.pose_library import append_pose, get_library, update_pose, delete_pose
from test_pose_backend import sample
from test_p2 import seated


def small(p):
    p=copy.deepcopy(p);p['canvas_width']=p['canvas_height']=192
    for person in p['people']:
        for k,a in person.items():
            if k.endswith('keypoints_2d'):
                for j in range(0,len(a),3):a[j]/=4;a[j+1]/=4
    p['valhalla_pose']['depths']=[[z/4 for z in row] for row in p['valhalla_pose']['depths']]
    return p

@pytest.fixture
def setup_library(tmp_path):
    path=tmp_path/'pose_library.json'
    a=small(sample());b=small(seated());b['valhalla_pose']['anatomy_options']={'ground_contacts':[{'posture':'seated','support':'ground','contacts':['pelvis']}], 'conditioning_mode':'skeleton_only','batch_gaze':'camera'}
    b['valhalla_pose']['batch_facing']={'azimuth':180,'elevation':0}
    first=append_pose({'name':'Standing test','category':'My poses','pose':a},path)
    second=append_pose({'name':'Seated test','category':'My poses','pose':b},path)
    with patch('Valhalla_Multi_Angle_Camera.batch_poses.get_library',side_effect=lambda:get_library(path)):
        yield path, first,second


def packet(records, angles=(0,90,180)):
    p=small(sample());p['valhalla_pose']['anatomy_options']={'projection_mode':'perspective','fov':40,'batch_gaze':'freeze','conditioning_mode':'neutral_combined','skeleton_opacity':50}
    p['valhalla_pose']['batch_facing']={'azimuth':15,'elevation':10,'mode':'orbit','roll':5}
    profile=next(iter(PROFILES.values()));f=profile['default_framing']
    data={profile['id']:[{'azimuth':a,'elevation':0,'framing':f} for a in angles],KEY:[{'id':r['id'],'name':r['name']} for r in records]}
    return dict(pose_json=json.dumps(p),lora_profile=profile['name'],azimuth=0,elevation=0,pivot_x=.5,pivot_y=.5,framing=f,batch_angles=json.dumps(data))


def test_pose_first_order_shared_settings_preview_and_report(setup_library):
    path,a,b=setup_library;before=path.read_bytes();p=packet([b,a]);node=ValhallaMultiAngleCamera();node.save_preview=lambda image:{}
    output=node.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**p)
    ref,text,steps,pose_data,guides,prompts=output['result']
    assert len(ref)==len(text)==len(guides)==len(prompts)==6 and text==prompts
    assert all(x is ref[0] for x in ref)
    assert 'maintains a seated posture' in prompts[0] and 'maintains a seated posture' not in prompts[3]
    assert all('Do not turn the head, eyes or body to follow the camera' in t for t in text)
    diags=json.loads(output['ui']['batch_diagnostics'][0]);assert [(d['pose_id'],d['camera_index'],d['frame_index']) for d in diags]==[(r['id'],i,k*3+i) for k,r in enumerate([b,a]) for i in range(3)]
    assert json.loads(pose_data)['valhalla_batch_diagnostics']['pose_id']==b['id']
    assert all(d['conditioning_mode']=='neutral_combined' and d['fov_deg']==40 for d in diags)
    assert not torch.equal(guides[0],guides[3])
    for i,guide in enumerate(guides):
        png,diag=preview_frame_details({**p,'index':i});np.testing.assert_array_equal(np.asarray(Image.open(io.BytesIO(png))),np.rint(np.asarray(guide)[0]*255).astype(np.uint8));assert diag==diags[i]
    report=batch_report(p);assert report['frame_count']==6 and report['frames']==diags
    assert path.read_bytes()==before


def test_empty_angles_and_pose_fallback(setup_library):
    path,a,b=setup_library;n=ValhallaMultiAngleCamera();n.save_preview=lambda image:{}
    p=packet([a,b],());out=n.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**p)['result'];assert len(out[4])==2
    for i in range(2):
        png,_=preview_frame_details({**p,'index':i});np.testing.assert_array_equal(np.asarray(Image.open(io.BytesIO(png))),np.rint(np.asarray(out[4][i])[0]*255).astype(np.uint8))
    p=packet([],());out=n.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**p)['result'];assert len(out[4])==1
    p=packet([a,b]);
    with pytest.raises(ValueError,match='require 3D'):n.compose(image=torch.zeros((1,64,64,3)),pose_enabled=False,**p)


def test_library_id_validation_cache_and_limit(setup_library):
    path,a,b=setup_library;p=packet([a,b]);h=fingerprint(p['batch_angles']);n=ValhallaMultiAngleCamera()
    assert n.IS_CHANGED(**p)==h
    update_pose({'id':a['id'],'name':'Renamed test'},path)
    assert fingerprint(p['batch_angles'])!=h
    plan=pose_plan(p['pose_json'],p['batch_angles'],3);assert plan[0][1]['name']=='Renamed test'
    with pytest.raises(ValueError,match='Maximum is 512'):pose_plan(p['pose_json'],p['batch_angles'],257)
    with pytest.raises(ValueError,match='duplicate'):selections(json.dumps({KEY:[{'id':'abc'},{'id':'abc'}]}))
    delete_pose({'id':a['id']},path)
    with pytest.raises(ValueError,match='no longer exists'):pose_plan(p['pose_json'],p['batch_angles'],3)


def test_mapped_references_repeat_in_pose_order(setup_library):
    path,a,b=setup_library;p=packet([a,b],(0,90,180));n=ValhallaMultiAngleCamera();n.save_preview=lambda image:{}
    # Four native mapped views. Values uniquely identify the real crop/frame.
    ref=torch.stack([torch.full((64,64,3),i/4) for i in range(4)])
    from Valhalla_Multi_Angle_Camera.character_views import normalize_view_map
    # The existing map schema is a mapping of view angle names to frame indices.
    m={"count":4,"assignments":{"0":2,"45":3,"180":1,"270":0},"mirror":True}
    out=n.compose(character_views=ref,character_view_map=json.dumps(m) if not isinstance(m,str) else m,pose_enabled=True,**p)['result']
    assert len(out[0])==6
    assert all(torch.equal(out[0][i],out[0][i+3]) for i in range(3))
    assert not torch.equal(out[0][0],out[0][1])

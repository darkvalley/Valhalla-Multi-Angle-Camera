import copy,io,json,sys
from pathlib import Path
import numpy as np
import pytest
from PIL import Image
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_core import pose_outputs,render_pose_representations
from Valhalla_Multi_Angle_Camera.conditioning import conditioning_options
from Valhalla_Multi_Angle_Camera.pose_description import transfer_prompt
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame_details
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from test_p2 import seated

def frames(p,mode=None,opacity=None):
    p=copy.deepcopy(p);o=p['valhalla_pose'].setdefault('anatomy_options',{})
    if mode is not None:o['conditioning_mode']=mode
    if opacity is not None:o['skeleton_opacity']=opacity
    e=[{'azimuth':a,'elevation':0} for a in (90,270)]
    return pose_outputs(json.dumps(p),True,e[0],e,.5,.5,include_batch_data=True,depth_shading=True,include_diagnostics=True)

@pytest.mark.parametrize('projection',['orthographic','perspective'])
def test_modes_and_opacity(projection):
    p=seated();p['valhalla_pose']['anatomy_options']={'projection_mode':projection,'fov':40}
    base=frames(p);explicit=frames(p,'colored_combined',100);neutral=frames(p,'neutral_combined');vol=frames(p,'volume_only');zero=frames(p,'colored_combined',0);half=frames(p,'colored_combined',50);skel=frames(p,'skeleton_only')
    for i in range(2):
        a=np.asarray(base[3][i]);v=np.asarray(vol[3][i]);n=np.asarray(neutral[3][i]);s=np.asarray(skel[3][i]);h=np.asarray(half[3][i])
        np.testing.assert_array_equal(a,explicit[3][i]);assert (a[...,0]!=a[...,1]).any();assert (s[...,0]!=s[...,1]).any()
        for b in (n,v):np.testing.assert_array_equal(b[...,0],b[...,1]);np.testing.assert_array_equal(b[...,1],b[...,2]);assert b.max()>0
        assert np.any(n!=v)
        np.testing.assert_array_equal(zero[3][i],v);np.testing.assert_allclose(h,.5*a+.5*v,atol=1e-7)
        for r in (neutral,vol,half,skel):
            payload=json.loads(r[4][i]);np.testing.assert_array_equal(r[3][i],render_pose_representations(payload)[2]);assert payload['people']==json.loads(base[4][i])['people'];assert 'conditioning_mode' in payload['valhalla_batch_diagnostics']

@pytest.mark.parametrize('mode',['colored_combined','neutral_combined','volume_only','skeleton_only'])
def test_preview_and_node(mode):
    import torch
    p=seated();p['valhalla_pose']['anatomy_options']={'conditioning_mode':mode,'skeleton_opacity':40}
    profile=next(iter(PROFILES.values()));f=profile['default_framing'];entries=[{'azimuth':a,'elevation':0,'framing':f} for a in (90,270)]
    packet=dict(pose_json=json.dumps(p),lora_profile=profile['name'],azimuth=90,elevation=0,pivot_x=.5,pivot_y=.5,framing=f,batch_angles=json.dumps({profile['id']:entries}))
    node=ValhallaMultiAngleCamera();node.save_preview=lambda image:{}
    out=node.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**packet)['result'];assert len(out)==6;assert len(out[4])==len(out[5])==2
    png,diag=preview_frame_details({**packet,'index':1,'representation':'combined'});np.testing.assert_array_equal(np.asarray(Image.open(io.BytesIO(png))),np.rint(np.asarray(out[4][1])[0]*255).astype(np.uint8));assert diag['conditioning_mode']==mode;assert diag['skeleton_opacity']==40

@pytest.mark.parametrize('count',[1,2])
@pytest.mark.parametrize('gaze',['legacy','freeze','camera'])
def test_isolation_prompt(count,gaze):
    p=seated();p['people']*=count;p['valhalla_pose']['depths']*=count
    t=transfer_prompt(p,90,0,gaze_mode=gaze);assert t.count('abstract spatial construction guide')==1;assert 'not appearance references' in t;assert 'Do not reproduce or reinterpret guide markings' in t
    assert 'use <image3>, if supplied, only for anatomical proportions' in t

def test_bad_options():
    assert conditioning_options({})==('colored_combined',1)
    assert conditioning_options({'conditioning_mode':[], 'skeleton_opacity':float('nan')})==('colored_combined',1)
    assert conditioning_options({'skeleton_opacity':-2})[1]==0
    assert conditioning_options({'skeleton_opacity':200})[1]==1

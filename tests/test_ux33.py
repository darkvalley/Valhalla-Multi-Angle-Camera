import io,json,tempfile
from pathlib import Path
from unittest.mock import patch
import numpy as np
from PIL import Image
from Valhalla_Multi_Angle_Camera.editor_settings import save_settings,load_settings
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame_details
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES
from Valhalla_Multi_Angle_Camera.pose_core import pose_outputs,render_pose_representations
from test_p2 import seated

def test_ux_generation_defaults_roundtrip():
    with tempfile.TemporaryDirectory() as t, patch('Valhalla_Multi_Angle_Camera.editor_settings.settings_path',return_value=Path(t)/'editor_settings.json'):
        d={'profile':next(iter(PROFILES)),'steps':12,'projection':'perspective','fov':55,'gaze':'freeze','orbit':'orbit','roll':25}
        assert save_settings({'generationDefaults':d,'axes':True,'pose_json':'private'})=={'generationDefaults':d,'axes':True}
        assert load_settings()['generationDefaults']==d
        assert save_settings({'generationDefaults':{'steps':-1,'fov':999,'roll':-500,'gaze':'invalid'}})=={'generationDefaults':{'steps':0,'fov':80,'roll':-180}}

def test_ux_inspection_modes_match_renderer():
    p=seated();p['valhalla_pose']['anatomy_options']={'projection_mode':'perspective','fov':55}
    profile=next(iter(PROFILES.values()));f=profile['default_framing'];entries=[{'azimuth':0,'elevation':30,'framing':f}]
    raw=json.dumps(p);packet=dict(pose_json=raw,lora_profile=profile['name'],azimuth=0,elevation=0,pivot_x=.5,pivot_y=.5,framing=f,batch_angles=json.dumps({profile['id']:entries}),index=0)
    result=pose_outputs(raw,True,{'azimuth':0,'elevation':0},entries,.5,.5,include_batch_data=True,depth_shading=True)
    reps=render_pose_representations(json.loads(result[4][0]));actual=np.rint(np.asarray(result[3][0])[0]*255).astype(np.uint8)
    for i,mode in enumerate(('skeleton','volume','combined')):
        png,_=preview_frame_details({**packet,'representation':mode});arr=np.asarray(Image.open(io.BytesIO(png)));np.testing.assert_array_equal(arr,np.rint(np.asarray(reps[i])[0]*255).astype(np.uint8))
        if mode=='combined':np.testing.assert_array_equal(arr,actual)

import json, tempfile, copy
from pathlib import Path
from unittest.mock import patch
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_library import append_pose, get_library, update_pose
from Valhalla_Multi_Angle_Camera.pose_description import pose_prompts
from Valhalla_Multi_Angle_Camera.editor_settings import save_settings, load_settings
from Valhalla_Multi_Angle_Camera.p2_metadata import ground_contacts
from test_pose_backend import sample

def test_library_exact_contact_roundtrip():
    p=sample();m=p['valhalla_pose'];m['anatomy_options']={'ground_contacts':[{'posture':'seated','support':'ground','contacts':['pelvis'],'landmarks':['pose_keypoints_2d:9','pose_keypoints_2d:11']}]}
    with tempfile.TemporaryDirectory() as t:
        path=Path(t)/'pose_library.json';r=append_pose({'name':'test contact','category':'My poses','pose':p},path)
        assert get_library(path)['poses'][0]['pose']['valhalla_pose']['anatomy_options']==m['anatomy_options']
        u=update_pose({'id':r['id'],'description':'unchanged'},path)
        assert u['pose']['valhalla_pose']['anatomy_options']==m['anatomy_options']
        assert json.loads(path.read_text())['poses'][0]['pose']['valhalla_pose']['anatomy_options']==m['anatomy_options']

def test_gaze_modes_and_support():
    p=sample();m=p['valhalla_pose'];m['anatomy_options']={'ground_contacts':[{'posture':'seated','support':'ground','contacts':[],'landmarks':['pose_keypoints_2d:8']}]}
    # Supply a measured front-facing facial normal; rear camera must not request eye contact.
    m['depths'][0][0]=35
    entries=[{'azimuth':0,'elevation':0},{'azimuth':180,'elevation':0}]
    legacy=pose_prompts(json.dumps(p),True,entries[0],entries)
    for mode in ('camera','freeze'):
        m['anatomy_options']['batch_gaze']=mode
        single,batch=pose_prompts(json.dumps(p),True,entries[0],entries)
        assert single==legacy[0]
        for text in batch:
            assert 'right hip' in text and 'Do not establish foot-to-ground contact' in text
            if mode=='freeze':assert 'Do not turn the head, eyes or body to follow the camera' in text
        if mode=='camera':
            assert 'direct the eyes toward the camera' not in batch[1]
            assert 'do not turn the body or invent a visible face' in batch[1]

def test_global_view_defaults():
    with tempfile.TemporaryDirectory() as t, patch('Valhalla_Multi_Angle_Camera.editor_settings.settings_path',return_value=Path(t)/'editor_settings.json'):
        assert load_settings()=={}
        expected={'axes':True,'depthShading':False,'orbitSensitivity':25,'sketchProfiles':{'0':{'color':'#ffffff','width':120}},'batchGaze':'freeze'}
        assert save_settings({**expected,'pose_json':'do not persist'})==expected
        assert load_settings()==expected
        assert json.loads((Path(t)/'editor_settings.json').read_text())['view']==expected

def test_exact_contacts_validation():
    import pytest
    with pytest.raises(ValueError):ground_contacts({'ground_contacts':[{'support':'ground','landmarks':['pose_keypoints_2d:99']}]},1)

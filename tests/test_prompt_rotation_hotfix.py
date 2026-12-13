"""Regression: fit_rotation adds a None rotation slot to the parse tuple."""
import copy,json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_description import transfer_prompt,pose_prompts
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose
from test_pose_description import standing
import pytest

@pytest.mark.parametrize('count',[1,2])
@pytest.mark.parametrize('rotation',[None,[1,0,0,0,1,0,0,0,1],[0,0,1,0,1,0,-1,0,0]])
def test_fit_rotation(count,rotation):
    p=standing();m=p['valhalla_pose']
    if count==2:p['people'].append(copy.deepcopy(p['people'][0]));m['depths'].append(m['depths'][0][:])
    if rotation is not None:m['rotation']=rotation
    original=copy.deepcopy(p);m['fit_rotation']=True
    assert len(parse_pose(p))==5
    for mode in (None,'legacy','camera','freeze'):
        for a,e in ((0,0),(90,0),(180,0),(270,0),(0,60),(0,90),(0,-60)):
            text=transfer_prompt(p,a,e,gaze_mode=mode)
            assert text and text==transfer_prompt(original,a,e,gaze_mode=mode)
    m['anatomy_options']={'batch_gaze':'freeze'}
    for locked in (False,True):
        if locked:m['batch_facing']={'azimuth':325,'elevation':-50,'mode':'orbit','roll':10}
        frames=[{'azimuth':a,'elevation':e} for a,e in ((0,0),(90,0),(180,30),(270,60),(0,90))]
        single,batch=pose_prompts(json.dumps(p),True,frames[0],frames)
        assert single and len(batch)==5 and all('Only the camera moves' in s for s in batch)

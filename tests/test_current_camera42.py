import io,json
import numpy as np
import pytest
import torch
from PIL import Image
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame_details,batch_report
from Valhalla_Multi_Angle_Camera.camera_height import HEIGHT_KEY
from test_batch_poses38 import setup_library,packet

@pytest.mark.parametrize('library_count',[0,2])
@pytest.mark.parametrize('locked_target',[False,True])
@pytest.mark.parametrize('facing',[False,True])
def test_current_camera_preview_and_pose_batch(setup_library,library_count,locked_target,facing):
    _,a,b=setup_library;req=packet([a,b][:library_count],());req.update(azimuth=112,elevation=19,pivot_y=.37)
    pose=json.loads(req['pose_json']);meta=pose['valhalla_pose']
    if not facing:meta.pop('batch_facing',None)
    if locked_target:meta['target_camera']={'view':'orbit','session':'test','azimuth':270,'elevation':-25}
    req['pose_json']=json.dumps(pose);data=json.loads(req['batch_angles']);data[HEIGHT_KEY]=-.15;req['batch_angles']=json.dumps(data)
    n=ValhallaMultiAngleCamera();n.save_preview=lambda image:{}
    out=n.compose(image=torch.zeros((1,64,64,3)),pose_enabled=True,**req);diags=json.loads(out['ui']['batch_diagnostics'][0]);result=out['result']
    assert all(len(result[i])==max(1,library_count) for i in [0,1,4,5])
    assert result[1]==result[5]
    az,el=(270,-25) if locked_target else (112,19)
    assert all(d['requested_azimuth']==az and d['requested_elevation']==el and not d['relative_facing'] for d in diags)
    assert all(d['camera_height_offset']==-.15 for d in diags)
    for i,guide in enumerate(result[4]):
        png,d=preview_frame_details({**req,'index':i});assert d==diags[i]
        np.testing.assert_array_equal(np.asarray(Image.open(io.BytesIO(png))),np.rint(np.asarray(guide)[0]*255).astype(np.uint8))
    assert batch_report(req)['frames']==diags

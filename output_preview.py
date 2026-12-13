"""Render exact batch conditioning previews and export read-only diagnostics."""
import io
import json
import math
from .camera_profiles import PROFILES, resolve_camera, resolve_batch
from .pose_core import pose_outputs, current_pose_entry
from .batch_poses import pose_plan, annotate
from .camera_height import read_height


def resolve_request(request):
    raw=request['pose_json']
    if not isinstance(raw,str) or len(raw)>1_500_000:raise ValueError('Invalid pose JSON')
    name=request['lora_profile'];profile=PROFILES[name]
    az,el,px,py=(float(request[k]) for k in ('azimuth','elevation','pivot_x','pivot_y'))
    if not all(map(math.isfinite,(az,el,px,py))) or not (0<=px<=1 and 0<=py<=1):raise ValueError('Invalid camera')
    current=resolve_camera(name,az,el,request.get('framing') or profile['default_framing'],px,py,0,request.get('subject_description',''))
    current={**current,'azimuth':az%360,'elevation':max(-90,min(90,el))}
    angles=request.get('batch_angles','{}'); batch=resolve_batch(name,angles,current)
    if not json.loads(angles or '{}').get(profile['id'],[]):
        batch=[current_pose_entry(raw,current)]
    height=read_height(angles)
    if height:
        current['camera_height']=height
        for entry in batch:entry['camera_height']=height
    return raw,current,batch,px,py


def _render_selected(raw,current,entry,px,py,index,representation="combined"):
    result=pose_outputs(raw,True,current,[entry],px,py,include_batch_data=True,depth_shading=True,include_diagnostics=True)
    diag=json.loads(result[4][0]).get('valhalla_batch_diagnostics',{})
    diag['frame_index']=index
    if representation == 'combined':return result[3][0],diag
    if representation not in ('skeleton','volume'):raise ValueError('Unknown preview representation')
    from .pose_core import render_pose_representations
    payload=json.loads(result[4][0]);frames=render_pose_representations(payload)
    return frames[0 if representation=='skeleton' else 1],diag


def preview_frame_details(request):
    import numpy as np
    from PIL import Image
    raw,current,batch,px,py=resolve_request(request)
    index=request.get('index',0)
    plan=pose_plan(raw,request.get('batch_angles','{}'),len(batch))
    if type(index) is not int or not 0<=index<len(batch)*len(plan):raise ValueError('Invalid batch frame')
    pi,ci=divmod(index,len(batch));pose,record=plan[pi]
    frame,diag=_render_selected(pose,current,batch[ci],px,py,index,request.get("representation","combined"))
    annotate({'valhalla_batch_diagnostics':diag},record,pi,ci,index)
    arr=np.asarray(frame)[0]
    stream=io.BytesIO();Image.fromarray(np.rint(np.clip(arr,0,1)*255).astype(np.uint8)).save(stream,format='PNG')
    return stream.getvalue(),diag


def preview_frame(request):
    return preview_frame_details(request)[0]


def batch_report(request):
    """One frame at a time: bound memory even for a large batch."""
    raw,current,batch,px,py=resolve_request(request)
    frames=[]
    for pi,(pose,record) in enumerate(pose_plan(raw,request.get('batch_angles','{}'),len(batch))):
        for ci,entry in enumerate(batch):
            i=len(frames)
            _,diag=_render_selected(pose,current,entry,px,py,i)
            annotate({'valhalla_batch_diagnostics':diag},record,pi,ci,i)
            frames.append(diag)
    return {'version':1,'node_version':'2.15.42','profile':request['lora_profile'],'frame_count':len(frames),'frames':frames,'notes':['Diagnostics describe the conditioning render, not the generated Qwen image.','Contact landmarks are declared support semantics, not a physical collision/contact solver.','Camera depths are in scaled camera-space units, not screen coordinates.']}

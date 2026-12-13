"""Explicit support semantics and measured, read-only batch diagnostics."""
import math
import re
import numpy as np

POSTURES=('auto','seated','standing','kneeling','reclining','lying','crouching','airborne','inverted','other')
SUPPORTS=('auto','ground','seat','other','none','unknown')
CONTACTS=('pelvis','back','chest','head','right_foot','left_foot','right_knee','left_knee','right_hand','left_hand','right_elbow','left_elbow')


def projection_options(options):
    mode=options.get('projection_mode','orthographic')
    if mode not in ('orthographic','perspective'):raise ValueError('Invalid projection mode')
    if mode=='orthographic':return None
    fov=options.get('fov',40)
    if type(fov) not in (int,float) or not math.isfinite(fov) or not 20<=fov<=80:raise ValueError('Perspective FOV must be 20–80 degrees')
    return float(fov)


BODY_NAMES=('nose','neck','right shoulder','right elbow','right wrist','left shoulder','left elbow','left wrist','right hip','right knee','right ankle','left hip','left knee','left ankle','right eye','left eye','right ear','left ear')
def contact_label(ref):
    key,j=ref.rsplit(':',1);j=int(j)
    if key=='pose_keypoints_2d':return BODY_NAMES[j]
    if key.startswith('hand_'):return key.split('_')[1]+' hand landmark '+str(j)
    if key.startswith('foot_'):return key.split('_')[1]+' foot '+('big toe','small toe','heel')[j]
    if key=='face_keypoints_2d':return 'face landmark '+str(j)
    return 'custom landmark '+str(j)
def valid_contact_ref(ref):
    if not isinstance(ref,str) or not re.fullmatch(r'(pose_keypoints_2d|hand_(?:left|right)_keypoints_2d|foot_(?:left|right)_keypoints_2d|face_keypoints_2d|custom):[0-9]{1,7}',ref):return False
    k,j=ref.rsplit(':',1);limit=18 if k=='pose_keypoints_2d' else 21 if k.startswith('hand_') else 3 if k.startswith('foot_') else 70 if k.startswith('face_') else 1000001
    return int(j)<limit

def ground_contacts(options,count):
    raw=options.get('ground_contacts',[])
    if not isinstance(raw,list) or len(raw)>16:raise ValueError('Invalid ground contact metadata')
    out=[]
    for i in range(count):
        entry=raw[i] if i<len(raw) else {}
        if not isinstance(entry,dict):raise ValueError('Invalid ground contact row')
        posture=entry.get('posture','auto');support=entry.get('support','auto');parts=entry.get('contacts',[])
        if posture not in POSTURES or support not in SUPPORTS or not isinstance(parts,list) or any(p not in CONTACTS for p in parts):raise ValueError('Invalid ground contact values')
        parts=list(dict.fromkeys(parts))
        refs=entry.get('landmarks',[])
        if not isinstance(refs,list) or len(refs)>256 or not all(valid_contact_ref(v) for v in refs):raise ValueError('Invalid contact landmarks')
        refs=list(dict.fromkeys(refs))
        if support in ('none','unknown','auto') and (parts or refs):raise ValueError('Choose a support surface before marking contacts')
        if posture=='airborne' and support not in ('auto','none','unknown'):raise ValueError('Airborne posture cannot have a support surface')
        if posture=='airborne':support='none'
        out.append({'posture':posture,'support':support,'contacts':parts,**({'landmarks':refs} if refs else {})})
    return out


def explicit_contact_prompt(entry):
    """None means legacy inference. Explicit metadata replaces inferred support."""
    if entry['posture']=='auto' and entry['support']=='auto':return None
    posture=entry['posture'];support=entry['support'];parts=entry['contacts']
    refs=entry.get('landmarks',[])
    labels=[p.replace('_',' ') for p in parts]+[contact_label(ref) for ref in refs]
    text=[]
    if posture!='auto':
        posture_labels={'seated':'a seated posture','standing':'a standing posture','kneeling':'a kneeling posture','reclining':'a reclining posture','lying':'a lying posture','crouching':'a crouching posture','airborne':'an airborne posture','inverted':'an inverted posture','other':'the specified target posture'}
        text.append('The person maintains '+posture_labels[posture]+'.')
    if support=='none':text.append('The person has no supporting surface contact.')
    elif support in ('ground','seat','other'):
        surface={'ground':'the ground','seat':'the seating support','other':'the specified support surface'}[support]
        if labels:
            text.append('The only specified support contacts with '+surface+' are: '+', '.join(labels)+'.')
            if not any('foot' in p or 'ankle' in p for p in labels):text.append('Do not establish foot-to-ground contact.')
        else:text.append('The support is '+surface+'; the exact contact points are unspecified.')
    else:text.append('Support contact is unspecified; do not infer foot-to-ground contact from the lowest image point.')
    text.append('Keep the physical posture and declared support contacts unchanged as the camera moves. Do not invent a support object or change the background.')
    return ' '.join(text)


def frame_diagnostics(payload,pose,image,entry,contacts,relative=False):
    from .anatomical_renderer import coordinates
    from .anatomy_validation import PAIRS,length,validate_anatomy
    w,h=payload['canvas_width'],payload['canvas_height'];proj=payload['valhalla_camera_depth']['projection']
    B=np.asarray(proj['basis'],float).reshape(3,3);scale=proj['scale']; origin=np.asarray(proj['origin']);pivot=np.asarray(proj['pivot'])
    rotation=np.asarray(pose[3],float).reshape(3,3) if len(pose)>3 and pose[3] is not None else np.eye(3)
    camera=B@rotation.T # remove the target body's own rigid rotation
    direction=camera[2];az=math.degrees(math.atan2(direction[0],direction[2]))%360
    elevation=math.degrees(math.asin(float(np.clip(-direction[1],-1,1))))
    rgb=np.asarray(image)[0];mask=np.any(rgb>0,axis=-1); ys=np.flatnonzero(mask.any(axis=1));xs=np.flatnonzero(mask.any(axis=0))
    bounds=[int(xs[0]),int(ys[0]),int(xs[-1]),int(ys[-1])] if len(xs) else None
    clipped=bool(bounds and (bounds[0]==0 or bounds[1]==0 or bounds[2]==w-1 or bounds[3]==h-1))
    issues=validate_anatomy(pose); people=[];depths=[]
    for i,(coords,_) in enumerate(coordinates(payload,camera_space=True)):
        row=pose[2][i];body,z,*_=row
        canonical={j:np.array([*p[:2],z[j]]) for j,p in enumerate(body) if p[2]>0}
        err=[]; visible={j:coords.get('pose_keypoints_2d:'+str(j)) for j in canonical}
        for j,c in canonical.items():
            q=visible[j]
            if q is not None:err.append(float(np.linalg.norm((q-origin)/scale-B@(c-pivot))))
        group_depth={}
        for name,ids in [('head',(0,)),('pelvis',(8,11)),('knees',(9,12)),('ankles',(10,13))]:
            vals=[float(visible[j][2]) for j in ids if j in visible and visible[j] is not None]
            group_depth[name]=round(sum(vals)/len(vals),5) if vals else None
        depths.extend(float(v[2]) for v in coords.values())
        bones={name:{'right':length(row,a,b),'left':length(row,c,d)} for name,a,b,c,d in PAIRS}
        contact_points={'pelvis':(8,11),'back':(1,8,11),'chest':(1,2,5),'head':(0,), 'right_foot':(10,), 'left_foot':(13,), 'right_knee':(9,), 'left_knee':(12,), 'right_hand':(4,), 'left_hand':(7,), 'right_elbow':(3,), 'left_elbow':(6,)}
        support_landmarks={}
        for part in contacts[i]['contacts']:
            values=[(rotation@(canonical[j]-pivot)+pivot)[1] for j in contact_points[part] if j in canonical]
            support_landmarks[part]=round(float(np.mean(values)),5) if values else None
        for ref in contacts[i].get('landmarks',[]):
            key,j=ref.rsplit(':',1);j=int(j);v=None
            if key=='pose_keypoints_2d':v=canonical.get(j)
            elif key=='custom':
                custom=next((p for p in row[4]['points'] if p['id']==j),None)
                if custom:v=np.array([custom['x'],custom['y'],custom['z']])
            else:
                from .pose_core import EXTRAS
                pts=row[2].get(key,[]);anchor=dict(EXTRAS).get(key)
                if anchor is not None and j<len(pts) and pts[j][2]>0:v=np.array([*pts[j][:2],z[anchor]+row[3][key][j]])
            support_landmarks[ref]=round(float((rotation@(v-pivot)+pivot)[1]),5) if v is not None else None
        people.append({'person':i+1,'canonical_bone_lengths':bones,'camera_depth':group_depth,'max_projection_roundtrip_error':max(err,default=0.),'in_frame_body_landmarks':sum(v is not None for v in visible.values()),'canonical_body_landmarks':len(canonical),'ground_contact':contacts[i],'support_landmark_world_y':support_landmarks})
    from .regional_visibility import estimate_visibility
    visibility=estimate_visibility(payload) if len(pose)>3 and pose[3] is not None or any(any(abs(z)>1e-4 for z in row[1]) for row in pose[2]) else []
    warnings=[]
    if clipped:warnings.append('Rendered foreground touches the canvas edge; possible clipping.')
    if not len(xs):warnings.append('No visible conditioning pixels.')
    if issues:warnings.append(f'{len(issues)} canonical anatomy warning(s).')
    if any(p['in_frame_body_landmarks']<p['canonical_body_landmarks'] for p in people):warnings.append('One or more projected body landmarks outside the canvas.')
    return {'version':1,'requested_azimuth':entry['azimuth'],'requested_elevation':entry['elevation'],'relative_facing':bool(relative),'effective_world_azimuth':round(az,5),'effective_world_elevation':round(elevation,5),'camera_basis':camera.tolist(),'projection':proj.get('mode','orthographic'),'fov_deg':proj.get('fov_deg'),'camera_distance':proj.get('distance'),'camera_height_offset':proj.get('camera_height_offset',0),'camera_target':proj.get('pivot'),'focal_px':proj.get('focal_px'),'export_scale':scale,'canvas':[w,h],'foreground_bounds':bounds,'foreground_fraction':float(mask.mean()),'depth_range':[min(depths),max(depths)] if depths else None,'people':people,'regional_visibility':visibility,'anatomy_warnings':issues,'warnings':warnings}

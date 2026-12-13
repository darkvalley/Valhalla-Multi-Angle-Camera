"""Read-only measurements of canonical 3D joints, and locked-length checks."""
import math
from .pose_core import EDGES
LOCK_EDGES=EDGES+((2,5),(8,11),(2,8),(5,11),(2,11),(5,8))
PAIRS=(('Upper arm',2,3,5,6),('Forearm',3,4,6,7),('Thigh',8,9,11,12),('Shin',9,10,12,13))

def length(row,a,b):
    body,z,*_=row
    if body[a][2]<=0 or body[b][2]<=0:return None
    return math.dist((*body[a][:2],z[a]),(*body[b][:2],z[b]))

def measure_bones(pose):
    return [[length(row,a,b) for a,b in LOCK_EDGES] for row in pose[2]]

# Conservative artistic guardrails, not clinical or patient-specific limits.
# OpenPose does not encode twist about a bone, so signed hyperextension and
# complete shoulder/hip range-of-motion cannot be inferred reliably.
ANGLE_LIMITS = (("Right elbow",2,3,4,20), ("Left elbow",5,6,7,20),
                ("Right knee",8,9,10,15), ("Left knee",11,12,13,15))

def _point(row,j):
    body,z,*_=row
    return (*body[j][:2],z[j]) if body[j][2]>0 else None

def _sub(a,b):return tuple(x-y for x,y in zip(a,b)) if a is not None and b is not None else None

def _unit(v):
    n=math.hypot(*v) if v is not None else 0
    return tuple(x/n for x in v) if n>1e-6 else None

def _dot(a,b):return sum(x*y for x,y in zip(a,b))

def _angle(a,b):
    u,v=_unit(a),_unit(b)
    return math.degrees(math.acos(max(-1,min(1,_dot(u,v))))) if u and v else None

def _mean(a,b):return tuple((x+y)/2 for x,y in zip(a,b)) if a is not None and b is not None else None

def joint_angle_issues(row,i):
    """Warnings only, based on canonical 3D directions, independent of camera."""
    body,z,extras,offsets,_=row
    # An unlifted 2D detector may make projected joints look fully folded.
    if not any(abs(v)>1e-4 for v in z) and not any(abs(v)>1e-4 for group in offsets.values() for v in group):return []
    p=[_point(row,j) for j in range(18)];issues=[]
    def warn(part,joints,value,limit,code):
        issues.append({'person':i+1,'part':part,'joints':joints,'kind':code,'angle_deg':value,'limit_deg':limit})
    for label,a,b,c,minimum in ANGLE_LIMITS:
        v=_angle(_sub(p[a],p[b]),_sub(p[c],p[b]))
        if v is not None and v<minimum:warn(label,[a,b,c],v,minimum,'extreme_flexion')
    shoulder=_mean(p[2],p[5]);hip=_mean(p[8],p[11]);up=_unit(_sub(shoulder,hip))
    head=_mean(p[16],p[17]);head=head if head is not None else p[0]
    v=_angle(_sub(head,p[1]),up)
    if v is not None and v>85:warn('Neck alignment',[0,1,16,17],v,85,'extreme_neck_bend')
    if up is not None:
        def lateral(a,b):
            v=_sub(a,b)
            if v is None:return None
            return tuple(x-_dot(v,up)*y for x,y in zip(v,up))
        v=_angle(lateral(p[5],p[2]),lateral(p[11],p[8]))
        if v is not None and v>105:warn('Shoulder/pelvis twist',[2,5,8,11],v,105,'extreme_torso_twist')
    for side,e,w in (("right",3,4),("left",6,7)):
        key=f"hand_{side}_keypoints_2d";hand=extras[key]
        if len(hand)>9 and hand[0][2]>0 and hand[9][2]>0:
            wrist=(*hand[0][:2],z[w]+offsets[key][0]);knuckle=(*hand[9][:2],z[w]+offsets[key][9]);v=_angle(_sub(p[w],p[e]),_sub(knuckle,wrist))
            if v is not None and v>105:warn(side.capitalize()+" wrist",[e,w],v,105,'extreme_wrist_bend')
    return issues


def validate_anatomy(pose):
    issues=[]
    for i,row in enumerate(pose[2]):
        for name,a,b,c,d in PAIRS:
            r,l=length(row,a,b),length(row,c,d)
            if r is not None and l is not None and max(r,l)>1e-6 and abs(r-l)/max(r,l)>.12:
                issues.append({'person':i+1,'part':name,'right':r,'left':l,'asymmetry':abs(r-l)/max(r,l),'joints':[a,b,c,d]})
        for a,b in LOCK_EDGES[:13]:
            v=length(row,a,b)
            if v is not None and v<1:issues.append({'person':i+1,'part':'Collapsed bone','joints':[a,b]})
        issues.extend(joint_angle_issues(row,i))
    return issues

def enforce_bone_lock(pose,options):
    expected=options.get('bones')
    if expected is None:return
    actual=measure_bones(pose)
    if not isinstance(expected,list) or len(expected)!=len(actual):raise ValueError('Bone Length Lock: invalid reference or changed cast')
    for saved,current in zip(expected,actual):
        if not isinstance(saved,list) or len(saved)!=len(current):raise ValueError('Bone Length Lock: invalid reference')
        for a,b in zip(saved,current):
            if a is None and b is None:continue
            if type(a) not in (int,float) or not math.isfinite(a) or a<0 or b is None or abs(a-b)>max(.05,a*.001):
                raise ValueError('Bone Length Lock: locked joint distances changed; unlock or undo the edit')

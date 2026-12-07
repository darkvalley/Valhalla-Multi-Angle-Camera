"""Deterministic anatomical descriptions from Valhalla's XYZ pose.
X: image right, Y: down, Z: toward viewer at azimuth 0.
No LLM, no model, no network. Head facing is estimated, not eye tracking.
"""
import json
import math
from .pose_core import parse_pose, EXTRAS, resolve_target_camera

def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def add(a,b): return tuple(x+y for x,y in zip(a,b))
def mul(a,s): return tuple(x*s for x in a)
def dot(a,b): return sum(x*y for x,y in zip(a,b))
def norm(a): return math.sqrt(dot(a,a))
def unit(a): return mul(a,1/norm(a)) if a is not None and norm(a)>1e-7 else None
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def mean(*pts):
    if any(p is None for p in pts): return None
    return tuple(sum(p[i] for p in pts)/len(pts) for i in range(3))
def diff(a,b): return sub(a,b) if a is not None and b is not None else None
def angle(a,b,c):
    u,v=unit(diff(a,b)),unit(diff(c,b))
    return math.degrees(math.acos(max(-1,min(1,dot(u,v))))) if u and v else None
def apply(m,p): return tuple(dot(m[3*i:3*i+3],p) for i in range(3))
def camera_matrix(a,e):
    a,e=map(math.radians,(a,e)); ca,sa,ce,se=math.cos(a),math.sin(a),math.cos(e),math.sin(e)
    return (ca,0,-sa,sa*se,ce,ca*se,sa*ce,-se,ca*ce)
def view_direction(v):
    """Describe projected XYZ directions relative to the final image/camera."""
    u=unit(v)
    if not u:return ""
    x,y,z=u
    horizontal=[]
    if abs(x)>=.30:horizontal.append("toward the right of the image" if x>0 else "toward the left of the image")
    if abs(z)>=.35:horizontal.append("toward the camera" if z>0 else "away from the camera")
    if abs(y)>=.30:horizontal.append("downward" if y>0 else "upward")
    return " and ".join(horizontal)

def bend(a):
    if a is None:return ""
    if a>=165:return "nearly straight"
    if a>=140:return "slightly bent"
    if a>=105:return "moderately bent"
    if a>=70:return "bent roughly at a right angle"
    return "deeply bent"

def _face_description(p,q,depths,extras,offsets,world,camera,scale,depth_known):
    lines=[]
    # Ear midpoint -> nose estimates facial normal. Remove lateral component,
    # use eye midpoint if ears missing. No invented pupil/eye gaze.
    ear=mean(p[16],p[17]); eyes=mean(p[14],p[15])
    head=diff(p[0],ear)
    head_lateral=unit(diff(p[17],p[16]))
    if head and head_lateral:head=sub(head,mul(head_lateral,dot(head,head_lateral)))
    if depth_known and head and norm(head)>scale*.006:
        look=view_direction(apply(camera,head))
        if look:lines.append("The face is oriented "+look+".")
    elif eyes is not None and q[0] is not None:
        v=diff(q[0],apply(camera,eyes))
        # With no reliable depth only express visible projected tilt.
        if v and abs(v[0])>scale*.012:lines.append("The face is directed toward image "+("right" if v[0]>0 else "left")+" as shown in the template.")
        else:lines.append("Match the head direction in the pose template.")
    else:lines.append("Match the visible head direction without inventing eye direction.")
    # The editor exposes conventional 68-point face geometry and optional
    # right/left pupils (68/69). Infer relative eye glance only if both pupils
    # and their eye contours are present and agree. Absolute fixation depth
    # cannot be recovered from OpenPose landmarks.
    face=extras["face_keypoints_2d"]; fz=offsets["face_keypoints_2d"]
    glances=[]
    if len(face)>=70 and p[0] is not None:
        for start,pupil in ((36,68),(42,69)):
            ids=range(start,start+6)
            if not all(face[j][2]>0 for j in (*ids,pupil)):continue
            eye=[world(face[j],depths[0]+fz[j]) for j in ids]
            center=mean(*eye); width=norm(sub(eye[0],eye[3]))
            if width<1e-4:continue
            delta=mul(sub(world(face[pupil],depths[0]+fz[pupil]),center),1/width)
            glances.append(apply(camera,delta))
    if len(glances)==2 and dot(glances[0],glances[1])>0:
        g=mean(*glances)
        if norm(g)>.12:
            # Eyes shift relative to the face, so describe the projected
            # direction rather than inventing a world-space fixation point.
            cues=[]
            if abs(g[0])>.09:cues.append("toward the right of the image" if g[0]>0 else "toward the left of the image")
            if abs(g[1])>.09:cues.append("downward" if g[1]>0 else "upward")
            if cues:lines.append("The eyes glance "+" and ".join(cues)+" relative to the head.")
        elif depth_known and head and norm(head)>scale*.006:
            lines.append("The gaze follows the head direction.")
    elif depth_known and head and norm(head)>scale*.006:
        lines.append("Match the apparent gaze to the head direction unless the pose shows otherwise.")
    return lines


def _describe_person(row, rotation, camera, scale, depth_known):
    body,depths,extras,offsets,_=row
    def world(p,z):
        xyz=(p[0],p[1],z)
        return apply(rotation,xyz) if rotation else xyz
    p=[world(b,z) if b[2]>0 else None for b,z in zip(body,depths)]
    q=[apply(camera,v) if v is not None else None for v in p]
    # Translation about a pivot is immaterial for all relative XYZ relations.
    pelvis=mean(p[8],p[11]); shoulders=mean(p[2],p[5]) or p[1]
    torso=diff(shoulders,pelvis)
    lateral=unit(diff(p[5],p[2])) or unit(diff(p[11],p[8]))
    back_to_front=unit(cross(lateral,mul(torso,-1))) if lateral and torso else None
    # Ground reference is inferred from lowest landmarks, not a physical contact solver.
    points=[v for v in p if v is not None]
    for key,anchor in EXTRAS:
        if key.startswith(("hand","foot")):
            points.extend(world(b,depths[anchor]+dz) for b,dz in zip(extras[key],offsets[key]) if b[2]>0)
    if not points:return "Follow the visible pose template."
    floor=max(v[1] for v in points)
    tol=max(5,scale*.055)
    near=lambda i:p[i] is not None and floor-p[i][1]<=tol
    knees=[i for i in (9,12) if near(i)]
    hip_high=pelvis is not None and floor-pelvis[1]>scale*.17
    tu=unit(torso)
    lean=math.degrees(math.acos(max(-1,min(1,-tu[1])))) if tu else None
    leg_angles=[angle(p[8],p[9],p[10]),angle(p[11],p[12],p[13])]
    both_bent=all(v is not None and v<150 for v in leg_angles)
    if len(knees)==2 and hip_high:
        pose="The person is kneeling on both knees with the hips elevated."
    elif len(knees)==1 and hip_high and both_bent:
        pose="The person is in a low kneeling pose with one knee close to the ground."
    elif pelvis and floor-pelvis[1]<scale*.12:
        if lean is not None and lean>65:
            if depth_known and back_to_front and back_to_front[1]<-.65:
                pose="The person is lying on their back close to the ground, with the front of the torso facing upward."
            elif depth_known and back_to_front and back_to_front[1]>.65:
                pose="The person is lying face down close to the ground."
            else:
                pose="The person is lying low to the ground."
        else:
            pose="The person is seated low to the ground." if lean is not None and lean<40 else "The person holds a low posture close to the ground."
    elif lean is not None and lean>65 and not hip_high:
        pose="The body is extended close to the ground."
    elif both_bent and hip_high:
        pose="The person has both knees bent in a lowered posture."
    elif both_bent:
        pose="The person holds a bent-knee posture."
    elif lean is not None and lean<30 and any(near(i) for i in (10,13)):
        pose="The person is upright, with at least one foot near the ground."
    else:pose="Match the person's overall posture to the pose reference."
    lines=[pose]
    if torso is not None and lean is not None:
        direction=view_direction(apply(camera,torso))
        forward=unit(cross(lateral,(0,1,0))) if lateral and depth_known else None
        prone_lean=dot(tu,forward) if forward and tu else 0
        if lean<20:
            lines.append("The torso is nearly upright.")
        elif prone_lean>.35 and tu[1]>.22:
            lines.append("The upper body leans forward and downward, from the hips toward the shoulders.")
            if direction:lines.append("In the image the shoulders extend "+direction+" relative to the hips.")
        elif 65<=lean<=115:
            lines.append("The torso is nearly horizontal, extending "+(direction or "along the pose")+" from the hips.")
        else:
            lines.append("The torso leans "+(direction or "at an angle")+" from the hips toward the shoulders.")
    if back_to_front and depth_known:
        cf=apply(camera,back_to_front)
        # Camera angle relative to body's anatomical front, distinct from head.
        if abs(cf[2])>.78: v="front" if cf[2]>0 else "rear"
        elif abs(cf[2])<.28 and abs(cf[0])>.45:v="side"
        elif abs(cf[0])>.35:v="three-quarter front" if cf[2]>0 else "three-quarter rear"
        else:v="oblique"
        lines.append("Show the body from a "+v+" view, following the template's actual orientation.")
    elif lateral and abs(lateral[0])>.6:
        lines.append("Keep the visible shoulder and hip orientation shown in the pose template.")
    if pelvis and p[0] and p[1] and p[0][1]>pelvis[1]+scale*.035:
        lines.append("The head is lower than the hips.")
    if pelvis and len(knees)==2 and all(p[i] is not None for i in (3,4,6,7)):
        forearms=[unit(diff(p[w],p[e])) for e,w in ((3,4),(6,7))]
        forward=unit(cross(lateral,(0,1,0))) if lateral and depth_known else None
        if forward and all(v and abs(v[1])<.35 and dot(v,forward)>.35 for v in forearms) and all(p[i][1]>pelvis[1] and floor-p[i][1]<scale*.17 for i in (3,4,6,7)):
            lines.append("Both forearms extend forward close to the ground in front of the knees.")
    for label,idx in (("right",(2,3,4,8,9,10)),("left",(5,6,7,11,12,13))):
        s,e,w,h,k,a=idx
        details=[]
        el=angle(p[s],p[e],p[w])
        kl=angle(p[h],p[k],p[a])
        if el is not None:
            arm=view_direction(diff(q[e],q[s])); fore=view_direction(diff(q[w],q[e]))
            text=f"The {label} elbow is {bend(el)}"
            if arm:text+=f", with the upper arm directed {arm}"
            if fore:text+=f" and forearm directed {fore}"
            if near(e) and near(w):text+=", both elbow and wrist close to the ground"
            elif near(w):text+=", wrist close to the ground"
            details.append(text+".")
        if kl is not None:
            thigh=view_direction(diff(q[k],q[h])); shin=view_direction(diff(q[a],q[k]))
            text=f"The {label} knee is {bend(kl)}"
            if thigh:text+=f", thigh directed {thigh}"
            if shin:text+=f" and lower leg directed {shin}"
            if near(k):text+=", knee close to the ground"
            if near(a):text+=", ankle close to the ground"
            details.append(text+".")
        lines.extend(details)
        # Foot direction only from actual toe/heel landmarks, never inferred from shin.
        feet=extras["foot_"+label+"_keypoints_2d"]; dzs=offsets["foot_"+label+"_keypoints_2d"]
        if len(feet)>=3 and all(v[2]>0 for v in feet[:3]):
            toes=[world(feet[j],depths[a]+dzs[j]) for j in (0,1)]
            heel=world(feet[2],depths[a]+dzs[2])
            direction=view_direction(apply(camera,sub(mean(*toes),heel)))
            if direction:lines.append(f"The {label} foot points {direction}.")
    lines.extend(_face_description(p,q,depths,extras,offsets,world,camera,scale,depth_known))
    if p[1] and p[0]:
        tilt=view_direction(diff(q[0],q[1]))
        if tilt:lines.append("The head extends "+tilt+" relative to the neck.")
    if sum(v[2]>0 for v in extras["face_keypoints_2d"][:68])>=40:
        lines.append("Match the visible facial expression and mouth shape in the pose template while preserving facial identity.")
    return " ".join(lines)

def _body_scale(row,w,h):
    body,depths,*_=row
    p=[(x,y,z) if c>0 else None for (x,y,c),z in zip(body,depths)]
    pelvis=mean(p[8],p[11]); shoulders=mean(p[2],p[5]) or p[1]
    lengths=[norm(d) for d in (diff(shoulders,pelvis),diff(p[8],p[9]),diff(p[9],p[10]),diff(p[11],p[12]),diff(p[12],p[13])) if d is not None]
    return max(30,sum(lengths)*.65) if lengths else max(w,h)*.6

def describe_pose(raw, azimuth=0, elevation=0):
    """Detailed diagnostic description in the rendered camera coordinate frame."""
    parsed=parse_pose(raw); w,h,rows,*tail=parsed
    rotation=tail[0] if tail else None
    cam=camera_matrix(azimuth,elevation)
    descriptions=[]
    for row in rows:
        scale=_body_scale(row,w,h)
        depth_known=any(abs(z)>1e-4 for z in row[1])
        descriptions.append(_describe_person(row,rotation,cam,scale,depth_known))
    heading="View from "+("above" if elevation>20 else "below" if elevation<-20 else "approximately eye level")+"."
    if len(descriptions)==1:return descriptions[0]+" "+heading
    return " ".join(f"Person {i+1}: {s}" for i,s in enumerate(descriptions))+" "+heading

def _relative_bearing(primary, lateral, positive, negative):
    """Describe the camera's bearing in a local anatomical plane.

    Both components are camera-facing dot products (positive = nearer).
    Lateral points anatomically left, regardless of image mirroring.
    The offset is measured in that plane, NOT the editor's world azimuth.
    """
    if math.hypot(primary,lateral)<.20:
        return ""
    side="left" if lateral>0 else "right"
    end=positive if primary>=0 else negative
    offset=math.degrees(math.atan2(abs(lateral),abs(primary)))
    degrees=int(5*round(offset/5))
    if offset<=12:
        return "from "+end
    if offset>=78:
        return "from the person's anatomical "+side+" side"
    if offset<=45:
        return f"from {end}, about {degrees} degrees toward the person's anatomical {side} side"
    from_side=90-degrees
    return f"from the person's anatomical {side} side, about {from_side} degrees toward {end}"

def _depth_order(q, scale, depth_known, feet=None):
    """Describe depth from actual camera Z, not a preset anatomical sequence.

    Combine bilateral landmarks, keep genuinely staggered knees/feet separate,
    and group effectively equal depths rather than inventing an order.
    Positive camera Z is toward the viewer (the orthographic pose camera).
    """
    if not depth_known:
        return ""
    shoulders=mean(q[2],q[5]) or q[1]
    pelvis=mean(q[8],q[11])
    head=mean(q[16],q[17]) or q[0]
    points=[("head",head),("shoulders",shoulders),
            ("torso",mean(shoulders,pelvis)),("pelvis",pelvis)]
    def pair(name, right, left, singular):
        if right is not None and left is not None and abs(right[2]-left[2])<=scale*.12:
            points.append((name,mean(right,left)))
        else:
            points.extend((("right "+singular,right),("left "+singular,left)))
    pair("knees",q[9],q[12],"knee")
    pair("lower legs",mean(q[9],q[10]),mean(q[12],q[13]),"lower leg")
    pair("feet",*(feet or (q[10],q[13])),"foot")
    valid=sorted(((name,p[2]) for name,p in points if p is not None),key=lambda x:-x[1])
    if len(valid)<3 or valid[0][1]-valid[-1][1]<scale*.22:
        return ""
    groups=[]
    for name,z in valid:
        if groups and groups[-1][0]-z<=scale*.075:
            groups[-1][1].append(name)
        else:
            groups.append((z,[name]))
    if len(groups)<3:
        return ""
    labels=[" and ".join(names) for _,names in groups]
    return "From nearest to farthest along the camera's viewing direction: "+", then ".join(labels)+"."

def _spatial_view(q, torso, lateral, front, camera, scale, horizontal, depth_known, elevation, feet=None):
    """Anatomical bearing, near/far and image arrangement from actual projection."""
    if elevation>=70: view="The camera looks almost straight down from overhead"
    elif elevation>10: view="The camera looks down from an elevated oblique angle"
    elif elevation>2: view="The camera looks slightly downward from a shallow angle"
    elif elevation<=-70: view="The camera looks almost straight up from below"
    elif elevation<-10: view="The camera looks up from a low oblique angle"
    elif elevation<-2: view="The camera looks slightly upward from a shallow angle"
    else: view="The camera views the person from a level angle, looking parallel to the ground"
    if depth_known and torso and lateral and front:
        # Gram-Schmidt: shoulders may be tilted independently of the hips.
        # Remove the along-torso component before evaluating anatomical sides.
        l=unit(sub(lateral,mul(torso,dot(lateral,torso))))
        if l:
            f=unit(cross(l,mul(torso,-1)))
            if f:
                along=apply(camera,torso)[2]
                across=apply(camera,l)[2]
                facing=apply(camera,f)[2]
                if horizontal:
                    bearing=_relative_bearing(along,across,"the head end","the foot end")
                    if bearing:
                        view+=", "+bearing
                    elif abs(facing)>.45:
                        view+=", toward the "+("chest" if facing>0 else "back")+" side of the body"
                else:
                    bearing=_relative_bearing(facing,across,"the front","the back")
                    if bearing:
                        if abs(across)<.17 and abs(facing)>.45:
                            view+=", showing the "+("front" if facing>0 else "back")+" of the body"
                        else:view+=", "+bearing
    view+="."
    relations=[]
    # Screen coordinates: +X = image right, +Y = image down, +Z = nearer.
    head=mean(q[16],q[17]) or q[0]
    pelvis=mean(q[8],q[11])
    feet_mid=mean(*(feet or (q[10],q[13])))
    if horizontal and head and feet_mid:
        dz=head[2]-feet_mid[2]
        dx=head[0]-feet_mid[0]
        dy=head[1]-feet_mid[1]
        if depth_known and abs(dz)>scale*.13:
            near_name,far_name=("head","feet") if dz>0 else ("feet","head")
            relations.append(f"The {near_name} {'are' if near_name=='feet' else 'is'} nearer the camera, with the {far_name} farther away.")
        # Relative screen arrangement is meaningful even without depth.
        if abs(dx)>scale*.20:
            side="left" if dx<0 else "right"
            opposite="right" if dx<0 else "left"
            relations.append(f"In the image, the head is on the {side} and the feet on the {opposite}.")
        elif abs(dy)>scale*.13:
            relations.append("In the image, the head is "+("above" if dy<0 else "below")+" the feet.")
    elif depth_known and pelvis and head and abs(head[2]-pelvis[2])>scale*.20:
        relations.append("The head is "+("nearer to" if head[2]>pelvis[2] else "farther from")+" the camera than the hips.")
    # Use one reliable bilateral cue when a side is visible. Shoulder and
    # hip axes must agree when both are available (twisted torso otherwise).
    sides=[]
    for r,l in ((2,5),(8,11)):
        if q[r] is not None and q[l] is not None:
            sides.append(q[l][2]-q[r][2])
    if depth_known and sides and all(v>scale*.07 for v in sides) and "anatomical left side" not in view:
        relations.append("The anatomical left side is closer to the camera.")
    elif depth_known and sides and all(v<-scale*.07 for v in sides) and "anatomical right side" not in view:
        relations.append("The anatomical right side is closer to the camera.")
    # Uneven knee depth is useful when the legs cross or are staggered.
    # Do not repeat the normal side-on separation of a symmetric stance.
    if depth_known and q[9] is not None and q[12] is not None and sides:
        knee_delta=q[12][2]-q[9][2]
        baseline=sum(sides)/len(sides)
        if abs(knee_delta)>scale*.16 and abs(knee_delta-baseline)>scale*.15:
            near_side="left" if knee_delta>0 else "right"
            far_side="right" if knee_delta>0 else "left"
            relations.append(f"The {near_side} knee is nearer the camera than the {far_side} knee.")
    order=_depth_order(q,scale,depth_known,feet)
    if order:relations.append(order)
    return " ".join([view,*relations])

def _arm_spatial_cues(p,q,scale,depth_known):
    """Brief, meaningful asymmetric arm cues; do not narrate every joint."""
    cues=[]
    for label,s,e,w in (("right",2,3,4),("left",5,6,7)):
        if any(p[i] is None for i in (s,e,w)):continue
        elbow=angle(p[s],p[e],p[w])
        delta=diff(q[w],q[e])
        arm=diff(q[e],q[s])
        if elbow is None or delta is None:continue
        # The strongest component is easier for image editors to obey than
        # a long string of simultaneous axis directions.
        def dominant(v):
            if v is None or norm(v)<scale*.06:return ""
            axes=[0,1,2] if depth_known else [0,1]
            ranked=sorted(axes,key=lambda j:-abs(v[j]))
            if abs(v[ranked[0]])<scale*.055:return ""
            directions=("toward image right" if v[0]>0 else "toward image left",
                        "downward in the image" if v[1]>0 else "upward in the image",
                        "toward the camera" if v[2]>0 else "away from the camera")
            selected=[j for j in ranked if abs(v[j])>=max(scale*.055,abs(v[ranked[0]])*.65)][:2]
            return " and ".join(directions[j] for j in selected)
        d=dominant(delta)
        a=dominant(arm)
        if elbow<150 and d:
            text=f"The {label} elbow is {bend(elbow)}"
            if a and a!=d:text+=f", upper arm extending {a}"
            text+=f", forearm extending {d}."
            cues.append(text)
        elif elbow>=150 and a and norm(arm)>scale*.13:
            cues.append(f"The {label} arm extends {a}.")
    return cues


def _hand_depth_cues(q,scale,depth_known):
    """Distinguish projected wrist/knee overlap from actual 3D contact."""
    if not depth_known:return []
    cues=[]
    for name,w in (("right",4),("left",7)):
        if q[w] is None:continue
        for knee,k in (("right",9),("left",12)):
            if q[k] is None:continue
            dx,dy,dz=sub(q[w],q[k])
            if math.hypot(dx,dy)<scale*.09 and abs(dz)>scale*.18:
                direction="closer to the camera than" if dz>0 else "farther from the camera than"
                cues.append(f"The {name} hand is {direction} the {knee} knee, with space between them.")
    return cues


def _compact_pose(row, rotation, azimuth, elevation, scale):
    """Select a few meaningful spatial facts, not a narrated joint inventory.

    Contacts are inferred from relative world-space landmark heights and
    body orientation; OpenPose is not a mesh or physical contact solver.
    Camera wording uses the same camera basis as project_pose.
    """
    body,depths,extras,offsets,_=row
    camera=camera_matrix(azimuth,elevation)
    depth_known=bool(rotation) or any(abs(z)>1e-4 for z in depths)
    def world(b,z):
        xyz=(b[0],b[1],z)
        return apply(rotation,xyz) if rotation else xyz
    p=[world(b,z) if b[2]>0 else None for b,z in zip(body,depths)]
    q=[apply(camera,v) if v is not None else None for v in p]
    pelvis=mean(p[8],p[11]); shoulders=mean(p[2],p[5]) or p[1]
    torso=unit(diff(shoulders,pelvis))
    lateral=unit(diff(p[5],p[2])) or unit(diff(p[11],p[8]))
    front=unit(cross(lateral,mul(torso,-1))) if lateral and torso else None
    points=[v for v in p if v is not None]
    feet={}; hands={}
    for key,anchor in EXTRAS:
        if key.startswith(("hand","foot")):
            detail=[world(b,depths[anchor]+dz) for b,dz in zip(extras[key],offsets[key]) if b[2]>0]
            points.extend(detail)
            if key.startswith("foot"):feet[anchor]=detail
            else:hands[anchor]=detail
    floor=max((v[1] for v in points),default=None)
    def near(v,tol=.10):
        return v is not None and floor is not None and floor-v[1]<=scale*tol
    def foot_near(anchor):
        return near(p[anchor]) or any(near(v,.06) for v in feet.get(anchor,[]))
    def higher(a,b,tol=.08):
        return a is not None and b is not None and b[1]-a[1]>scale*tol
    lean=math.degrees(math.acos(max(-1,min(1,-torso[1])))) if torso else None
    horizontal=lean is not None and 65<=lean<=115
    knees=[angle(p[h],p[k],p[a]) for h,k,a in ((8,9,10),(11,12,13))]
    bent=[a is not None and a<150 for a in knees]
    raised=[bent[j] and higher(p[k],pelvis) for j,k in enumerate((9,12))]
    floor_feet=[foot_near(i) for i in (10,13)]
    head=mean(p[16],p[17]) or p[0]
    low_hips=near(pelvis,.13)
    low_shoulders=near(shoulders,.16)
    support_knees=[near(p[i],.14) for i in (9,12)]
    support_wrists=[near(p[i],.12) or any(near(v,.06) for v in hands.get(i,[])) for i in (4,7)]
    support_elbows=[near(p[i],.12) for i in (3,6)]
    knees_below_hips=all(p[k] is not None and pelvis is not None and p[k][1]-pelvis[1]>scale*.10 for k in (9,12))
    supine=depth_known and horizontal and front and front[1]<-.65
    prone=depth_known and horizontal and front and front[1]>.65
    side=depth_known and horizontal and front and abs(front[1])<.45
    posture=[]
    # Distinguish a flat back from a recline, plank or inverted pose.
    if supine and low_hips and low_shoulders:
        if near(head,.20):
            posture.append("One person lies flat on their back on a horizontal surface, with their head, shoulders, back and pelvis supported by the ground.")
        else:
            posture.append("One person lies on their back with their shoulders and pelvis close to the ground and their head raised.")
        if all(raised):
            posture.append("Their chest faces upward, both knees are raised"+(" and their feet are near the ground." if all(floor_feet) else "."))
        else:
            posture.append("Their chest faces upward.")
    elif supine:
        posture.append("The person holds a nearly horizontal, face-up posture, following the height and support shown in the pose reference.")
    elif prone and not low_hips and knees_below_hips and all(bent) and all(near(p[i],.25) for i in (9,12)) and all(support_wrists):
        if all(support_elbows):
            posture.append("The person kneels with their hips elevated and their upper body lowered toward their forearms.")
        else:
            posture.append("The person is on hands and knees, with their torso held above the ground.")
    elif prone and low_hips and low_shoulders:
        posture.append("The person lies face down close to the ground, with their chest and pelvis facing the surface.")
    elif prone and all(support_elbows) and all(support_wrists):
        posture.append("The person lies face down, with their forearms close to the ground and their torso following the reference's height.")
    elif prone and all(support_wrists) and not low_shoulders:
        posture.append("The person faces downward with their upper body held above the ground and their hands low.")
    elif prone:
        posture.append("The person holds a horizontal, face-down posture, matching the reference's body height.")
    elif side and any(near(p[i],.16) for i in (8,11)) and any(near(p[i],.16) for i in (2,5)):
        posture.append("The person lies on their side, with the torso extending horizontally near the ground.")
    elif side:
        posture.append("The person holds a horizontal, side-facing posture.")
    elif not horizontal and not low_hips and all(support_knees) and all(bent):
        posture.append("The person kneels on both knees with their hips elevated.")
    elif not horizontal and not low_hips and any(support_knees) and all(bent):
        posture.append("The person adopts a low, one-knee kneeling posture.")
    elif low_hips and lean is not None and lean<65:
        posture.append("The person sits low near the ground.")
    elif horizontal:
        posture.append("The person holds a nearly horizontal body posture.")
    elif lean is not None and lean>135:
        posture.append("The person is inverted, with the head below the hips.")
    elif all(bent) and lean is not None and lean<60:
        # Distinguish a seated-height hip position from a deep crouch only
        # when the joint positions support it; no invented chair or prop.
        knee_mid=mean(p[9],p[12])
        if knee_mid is not None and pelvis is not None and abs(knee_mid[1]-pelvis[1])<scale*.12:
            posture.append("The person holds a seated-height posture with both knees bent.")
        else:
            posture.append("The person holds a lowered, bent-knee posture.")
    elif lean is not None and lean<30:
        posture.append("The person holds an upright posture.")
    elif torso:
        posture.append("The person's torso is inclined, following the body angle in the pose reference.")
    else:
        posture.append("Match the overall body posture in the pose reference.")
    if not horizontal and torso and 25<lean<65:
        direction=view_direction(apply(camera,torso))
        if direction:posture.append("Their upper body leans "+direction+".")
    if all(raised):
        if not (supine and low_hips and low_shoulders):
            posture.append("Both knees are raised"+(" and their feet are near the ground." if all(floor_feet) else "."))
    elif any(raised):
        side_name="right" if raised[0] else "left"
        posture.append("Their "+side_name+" knee is raised.")
    elif all(bent) and horizontal:
        posture.append("Both knees are bent.")
    elif horizontal and all(a is not None and a>=150 for a in knees):
        posture.append("Both legs are extended.")
    elif not all(bent) and any(bent):
        posture.append("Their "+("right" if bent[0] else "left")+" knee is bent.")
    if all(support_elbows) and all(support_wrists) and not supine and not low_shoulders and not prone:
        posture.append("Both forearms are close to the ground.")
    # Only an especially informative arm relationship is verbalized. The
    # actual skeleton supplies all lesser joint-by-joint details.
    raised_hands=[higher(p[w],p[s],.13) for s,w in ((2,4),(5,7))]
    if all(raised_hands) and not supine:
        posture.append("Both hands are raised above shoulder height.")
    elif any(raised_hands) and not supine:
        posture.append("Their "+("right" if raised_hands[0] else "left")+" hand is raised above shoulder height.")

    limbs=["Match the skeletal joint positions, limb directions, hand positions and head orientation shown in <image1>."]
    cues=_face_description(p,q,depths,extras,offsets,world,camera,scale,depth_known)
    # Include actual head/eye direction, not generic repetition or an
    # invented fixation. The template already instructs all landmarks.
    for cue in cues:
        if cue.startswith(("The face is oriented ","The face is directed ","The eyes glance ","The gaze follows ","Match the apparent gaze")):
            limbs.append(cue)
    if sum(v[2]>0 for v in extras["face_keypoints_2d"][:68])>=40:
        limbs.append("Match facial expression and mouth shape where visible.")

    # Render-space anatomy distinguishes mirrored and oblique views;
    # all geometry refers to the same actual export camera as pose_image.
    limbs.extend(_arm_spatial_cues(p,q,scale,depth_known))
    limbs.extend(_hand_depth_cues(q,scale,depth_known))
    # Use the actual foot landmarks if present; fall back to the ankle.
    projected_feet=tuple(apply(camera,mean(*feet[i])) if feet.get(i) else q[i] for i in (10,13))
    view=_spatial_view(q,torso,lateral,front,camera,scale,horizontal,depth_known,elevation,projected_feet)
    return " ".join(posture)," ".join(limbs),view


def transfer_prompt(raw,azimuth=0,elevation=0):
    """Guide-first native Qwen edit prompt; identity is always image2."""
    w,h,rows,*tail=parse_pose(raw)
    count=len(rows)
    if count==0:
        return ""
    occlusion=("Maintain natural anatomical foreshortening and occlusion. "
               "Allow nearer body parts to conceal more distant body parts.")
    if count!=1:
        people=[]
        for i,row in enumerate(rows):
            posture,limbs,view=_compact_pose(row,tail[0] if tail else None,azimuth,elevation,_body_scale(row,w,h))
            people.append(f"Person {i+1}: {posture} {limbs} {view}")
        return "\n\n".join((
            "Draw the characters from <image2> in the corresponding poses and camera perspective shown in <image1>.",
            "Use <image1> only for spatial arrangement and pose; use <image2> only for identity, appearance and illustration style.",
            *people,occlusion,
            f"Render exactly {count} people as specified by the pose reference, in one continuous illustration on a plain light cream background.",
        ))
    posture,limbs,view=_compact_pose(rows[0],tail[0] if tail else None,azimuth,elevation,_body_scale(rows[0],w,h))
    return "\n\n".join((
        "Draw the character from <image2> in the exact pose and camera perspective shown in <image1>.",
        "Use <image1> only for pose and spatial orientation.",
        posture,
        limbs,
        view,
        occlusion,
        "Preserve the character's identity, appearance and illustration style from <image2>.",
        "One continuous full-body illustration of a single person, centered on a plain light cream background.",
    ))

def pose_prompts(raw,enabled,current,batch):
    if not enabled or not raw or not raw.strip():return "",["" for _ in batch]
    target=resolve_target_camera(raw)
    def prompt(entry):return transfer_prompt(raw,entry["azimuth"],entry["elevation"])
    return prompt(target or current),[prompt(target if target and e is current else e) for e in batch]

"""Deterministic anatomical descriptions from Valhalla's XYZ pose.
X: image right, Y: down, Z: toward viewer at azimuth 0.
No LLM, no model, no network. Head facing is estimated, not eye tracking.
"""
import json
import math
from .pose_core import parse_pose, EXTRAS, resolve_target_camera, resolve_batch_facing, relative_camera_basis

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

def _face_description(p,q,depths,extras,offsets,world,camera,scale,depth_known, *, allow_eyes=True, projection=None):
    lines=[]
    # Ear midpoint -> nose estimates facial normal. Remove lateral component,
    # use eye midpoint if ears missing. No invented pupil/eye gaze.
    ear=mean(p[16],p[17]); eyes=mean(p[14],p[15])
    head=diff(p[0],ear)
    head_lateral=unit(diff(p[17],p[16]))
    if head and head_lateral:head=sub(head,mul(head_lateral,dot(head,head_lateral)))
    if depth_known and head and norm(head)>scale*.006:
        direction=apply(camera,head)
        if projection and projection.get("mode")=="perspective":
            direction=(*direction[:2],dot(head,_local_ray(ear or p[0],camera,projection)))
        look=view_direction(direction)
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
    if not allow_eyes:return lines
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
    head_normal=_head_normal(p,scale) if depth_known else None
    lines.extend(_face_description(p,q,depths,extras,offsets,world,camera,scale,depth_known,allow_eyes=head_normal is not None and dot(head_normal,camera[6:9])>.45))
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

def _spatial_view(q, torso, lateral, front, camera, scale, horizontal, depth_known, elevation, feet=None, *, regional=False, projected=None, perspective=False):
    """Anatomical bearing, near/far and image arrangement from actual projection."""
    if elevation>=70: view="The camera looks almost straight down from overhead"
    elif elevation>10: view="The camera looks down from an elevated oblique angle"
    elif elevation>2: view="The camera looks slightly downward from a shallow angle"
    elif elevation<=-70: view="The camera looks almost straight up from below"
    elif elevation<-10: view="The camera looks up from a low oblique angle"
    elif elevation<-2: view="The camera looks slightly upward from a shallow angle"
    else: view="The camera views the person from a level angle, looking parallel to the ground"
    if depth_known and torso and lateral and front and (not regional or horizontal):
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
                    elif abs(facing)>.45 and not regional:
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
        if perspective:
            screen=_screen_points(projected)
            hp=screen[0]; a,b=screen[10],screen[13]
            if hp is not None and a is not None and b is not None:
                dx=hp[0]-(a[0]+b[0])/2;dy=hp[1]-(a[1]+b[1])/2
            else:dx=dy=0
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


def _screen_points(projected):
    raw=(projected or {}).get("pose_keypoints_2d",[])
    return [tuple(raw[3*i:3*i+2]) if len(raw)>=3*i+3 and raw[3*i+2]>0 else None for i in range(18)]


def _arm_height_cues(p,scale,projected,projection,depth_known):
    """Per-joint heights, never inferred from wrist spread or camera azimuth.

    Omit ordinary lowered arms if both world and image agree; existing
    articulation text already handles them. Always report differing frames.
    """
    screen=_screen_points(projected);tol=max(2,scale*(projection or {}).get('scale',1)*.025)
    def relation(delta,t):return 'below' if delta>t else 'above' if delta<-t else 'level with'
    for side,s,e,w in [('right',2,3,4),('left',5,6,7)]:
        if p[s] is None:continue
        world={};image={}
        for j,label in [(e,'elbow'),(w,'wrist')]:
            if p[j] is None:continue
            if depth_known:world[label]=relation(p[j][1]-p[s][1],scale*.04)
            if screen[s] is not None and screen[j] is not None:image[label]=relation(screen[j][1]-screen[s][1],tol)
        if not (world or image):continue
        if len(world)==len(image)==2 and all(v=='below' for v in (*world.values(),*image.values())):continue
        def words(heights):return ', '.join(f'{joint} {v} shoulder' for joint,v in heights.items())
        if world and world==image:
            yield f"Anatomical {side} arm height (world and image): {words(world)}."
        else:
            yield f"Anatomical {side} arm height: "+'; '.join(v for v in ('world: '+words(world) if world else '', 'image: '+words(image) if image else '') if v)+'.'


def _segment_projection_cues(p,q,scale,projected,projection,camera=None):
    """Describe physical angles separately from image-plane displacement.

    Angular foreshortening is sin(angle to sight ray), not visible area or
    pixel length. For perspective the ray is evaluated at the segment midpoint.
    Exact rendered screen positions take precedence over orthographic deltas.
    """
    projection=projection or {}
    raw=(projected or {}).get("pose_keypoints_2d",[])
    screen=[tuple(raw[3*i:3*i+2]) if len(raw)>=3*i+3 and raw[3*i+2]>0 else None for i in range(18)]
    export_scale=projection.get("scale",1)
    distance=projection.get("distance")
    def segment(a,b,endpoint,anchor):
        if p[a] is None or p[b] is None:return None
        delta=sub(q[b],q[a]);direction=unit(delta)
        if direction is None:return None
        ray=(0,0,1)
        if camera is not None:
            ray=apply(camera,_local_ray(mean(p[a],p[b]),camera,projection))
        elif projection.get("mode")=="perspective" and distance is not None:
            basis=projection.get("basis");pivot=projection.get("pivot")
            if basis and pivot:
                origin=apply(basis,pivot)
                center=mean(q[a],q[b]); ray=unit(sub((origin[0],origin[1],origin[2]+distance/export_scale),center)) or ray
        axial=dot(direction,ray);factor=math.sqrt(max(0,1-axial*axial))
        if raw and (screen[a] is None or screen[b] is None):xy=None
        elif screen[a] is not None and screen[b] is not None:xy=sub(screen[b],screen[a]);tol=max(2,scale*export_scale*.025)
        else:xy=delta[:2];tol=scale*.025
        words=[]
        if xy is not None:
            dx,dy=xy
            if abs(dx)>tol:words.append(("to the right" if dx>0 else "to the left"))
            if abs(dy)>tol:words.append("below" if dy>0 else "above")
        depth="toward the camera" if axial>.35 else "away from the camera" if axial<-.35 else "largely across the view"
        short=("almost end-on" if factor<.25 else "strongly foreshortened" if factor<.50 else "moderately foreshortened" if factor<.80 else "mostly across the image plane")
        # Percent is the angular transverse component, not visible surface area.
        text=f"extends {depth} and is seen {short} (transverse component {round(factor*100)}%)"
        if xy is None:return text+f"; retain the guide's {endpoint} placement and any natural clipping or occlusion"
        relation=" and ".join(words)+f" relative to the {anchor}" if words else f"close to the {anchor} in projection"
        if abs(xy[1])<=tol and words:relation+=", at roughly the same image height"
        return text+f", with the {endpoint} {relation}"
    lines=[]
    for side,s,e,w,h,k,a in (("right",2,3,4,8,9,10),("left",5,6,7,11,12,13)):
        for name,first,joint,last,prox,dist,root,middle,end in (("arm",s,e,w,"upper arm","forearm","shoulder","elbow","wrist"),("leg",h,k,a,"thigh","shin","hip","knee","ankle")):
            x,y=segment(first,joint,middle,root),segment(joint,last,end,middle)
            theta=angle(p[first],p[joint],p[last]); parts=[]
            if x:parts.append(f"The anatomical {side} {prox} {x}.")
            if y:parts.append(f"The {side} {dist} {y}.")
            if not parts:continue
            if theta is not None:parts.append(f"The {side} {middle} retains an internal angle of approximately {round(theta)} degrees ({bend(theta)}).")
            lines.append(" ".join(parts))

    return lines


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


def _region_frame(p, right, left, up):
    """Approximate regional anterior from labelled bilateral landmarks and trunk axis.
    No pelvic tilt or axial bone twist can be uniquely recovered from COCO-18.
    """
    lateral=unit(diff(p[left],p[right]))
    if lateral is None or up is None:return None
    u=unit(sub(up,mul(lateral,dot(up,lateral))))
    if u is None:return None
    return (unit(cross(lateral,mul(u,-1))),lateral,u)


def _head_normal(p,scale):
    normal=diff(p[0],mean(p[16],p[17]));axis=unit(diff(p[17],p[16]))
    if normal is None or axis is None:return None
    normal=sub(normal,mul(axis,dot(normal,axis)))
    return unit(normal) if norm(normal)>scale*.006 else None


def _local_ray(center,camera,projection):
    """World-space ray from regional center to the actual camera; parallel for ortho.
    Projection basis includes model rotation; pivot is stored in canonical space.
    """
    ray=tuple(camera[6:9]);projection=projection or {}
    if center is None or projection.get('mode')!='perspective':return ray
    basis,pivot=projection.get('basis'),projection.get('pivot')
    scale,distance=projection.get('scale'),projection.get('distance')
    if not basis or not pivot or not scale or distance is None:return ray
    origin=apply(basis,pivot)
    q=apply(camera,center)
    local=unit(sub((origin[0],origin[1],origin[2]+distance/scale),q))
    if local is None:return ray
    return tuple(sum(camera[3*j+i]*local[j] for j in range(3)) for i in range(3))


def _bearing(frame,ray):
    if frame is None:return 'unknown'
    f,l,_=frame;forward,side=dot(f,ray),dot(l,ray)
    # Near the head/foot axis, do not claim a frontal/rear anatomical surface.
    if math.hypot(forward,side)<.40:return 'oblique'
    a=math.degrees(math.atan2(abs(side),forward))
    if a<=12:return 'front'
    if a<78:return 'three_quarter_front'
    if a<=102:return 'side'
    if a<168:return 'three_quarter_rear'
    return 'rear'


def _view_kind(torso,lateral,front,camera,depth_known):
    if not depth_known or not all((torso,lateral,front)):return 'generic'
    return _bearing((front,lateral,torso),camera[6:9])


def _view_specific_rules(view_kind,elevation,gaze_mode=None):
    rules=[]
    if view_kind=="side":
        rules.append("Preserve true arm articulation and projected joint positions. Allow nearer surfaces to hide farther segments, including an entire arm; never reposition a limb for readability.")
    if elevation>=55:
        rules.append("The camera is high above its aim point. Preserve the overhead foreshortening, not an eye-level reconstruction.")
    elif elevation>=20:rules.append("The camera looks downward from above. Keep the same elevated viewing angle and resulting foreshortening.")
    elif elevation<=-55:rules.append("The camera looks sharply upward from below. Preserve the low-angle foreshortening, not an eye-level reconstruction.")
    elif elevation<=-20:rules.append("The camera looks upward from below. Keep the same low viewing angle and resulting foreshortening.")
    return " ".join(rules)


def _consistent_facts(facts):
    """Typed semantic guard: one value per region/property/frame. Contradictions
    are omitted, not reconciled by guessing. Different regions and coordinate
    frames intentionally use different keys. This is not a general NLP checker.
    """
    groups={}
    for key,value,text in facts:groups.setdefault(key,{}).setdefault(value,text)
    valid={k:next(iter(v.items())) for k,v in groups.items() if len(v)==1}
    # Reject a frontal whole-posture constraint unless both independent
    # regional facts agree. The conservative fallback is the guide itself.
    key=('posture','frontal','camera')
    if key in valid and any(valid.get((region,'bearing','camera'),(None,None))[0]!='front' for region in ('chest','pelvis')):
        valid.pop(key)
    return [text for value,text in valid.values()]


def _anatomical_facts(p,q,scale,camera,projection,depth_known,feet,contact):
    """One set of local orientation and leg-topology facts per person."""
    if not depth_known:return [],'generic',None
    pelvis=mean(p[8],p[11]);chest=mean(p[2],p[5]) or p[1]
    up=unit(diff(chest,pelvis));cf=_region_frame(p,2,5,up);pf=_region_frame(p,8,11,up)
    ck=_bearing(cf,_local_ray(chest,camera,projection));pk=_bearing(pf,_local_ray(pelvis,camera,projection))
    facts=[]
    labels={'front':'front','rear':'back','side':'side/profile','three_quarter_front':'three-quarter front','three_quarter_rear':'three-quarter rear','oblique':'oblique end-on'}
    for name,k in [('chest',ck),('pelvis',pk)]:
        if k in labels:
            text=f"The {name} is viewed from its {labels[k]} aspect; preserve this orientation."
            if k=='front':text+=f" The anatomical front of the {name}, not its back, faces this view."
            facts.append(((name,'bearing','camera'),k,text))
    if cf and pf and dot(cf[0],pf[0])<math.cos(math.radians(15)):
        facts.append((('torso','twist','world'),'preserve','Preserve the relative rotation between chest and pelvis; do not align or twist them to face the camera together.'))
    if pf:
        for side,h,k,a in [('right',8,9,10),('left',11,12,13)]:
            if p[h] is None:continue
            foot=mean(*feet[a]) if feet.get(a) else p[a]
            for name,point in [('knee',p[k]),('foot' if feet.get(a) else 'ankle',foot)]:
                if point is None:continue
                d=sub(point,p[h]); anatomical=dot(d,pf[0]);depth=dot(d,camera[6:9]);threshold=scale*.08
                if abs(anatomical)>threshold:
                    v='front' if anatomical>0 else 'back'
                    t=f"The anatomical {side} {name} lies {'in front of' if anatomical>0 else 'behind'} its own hip in the estimated pelvic frame."
                    facts.append(((side,name,'pelvis'),v,t))
                if abs(depth)>threshold:
                    v='near' if depth>0 else 'far'
                    t=f"In camera depth the {side} {name} is {'nearer than' if depth>0 else 'farther than'} its own hip."
                    facts.append(((side,name,'camera_depth'),v,t))
            if p[k] is not None:
                lateral=dot(sub(p[k],p[h]),pf[1]);out=lateral*(-1 if side=='right' else 1)
                if abs(out)>threshold:
                    v='outward' if out>0 else 'inward'
                    facts.append(((side,'thigh','pelvis'),v,f"The {side} thigh extends {v} from its own hip; preserve that hip-to-knee attachment and the actual knee bend."))
    # Do not infer a seated posture from bent knees / spread alone. A frontal
    # seated clarification is permitted only with explicit seated metadata and
    # independently verified front-facing chest AND pelvis.
    if contact and contact.get('posture')=='seated' and ck==pk=='front':
        facts.append((('posture','frontal','camera'),'seated','Preserve this front-facing seated posture. Keep the anterior torso and pelvis facing this camera and each leg attached to its own hip, with no inverted or backwards leg attachment.'))
    face=_head_normal(p,scale)
    face_facing=dot(face,_local_ray(mean(p[16],p[17]) or p[0],camera,projection)) if face else None
    return _consistent_facts(facts),ck,face_facing


def _conditioning_isolation():
    return ("Treat <image1> exclusively as an abstract spatial construction guide. "
            "Its skeleton lines, joint markers, simplified volumes, depth shading and guide colors are not appearance references. "
            "Do not reproduce or reinterpret guide markings as clothing, straps, accessories, seams, body markings, skin discoloration, outlines or surface textures. "
            "Preserve the actual appearance and clothing from <image2>; use <image3>, if supplied, only for anatomical proportions. "
            "Reconstruct natural surfaces consistent with the appearance reference, without introducing visual elements derived from the pose guide.")


def _anatomy_rules(count=1):
    return (
        "Use <image3>, if provided, as the anatomical proportion reference for body build, limb lengths, shoulder width, torso length, pelvis size, hand size and foot size. "
        "Keep the anatomy natural, proportionate and coherent. "
        + ("Render exactly one person with one head, one torso, two arms, two hands, two legs and two feet. " if count==1 else f"Render exactly {count} distinct people, each with one head, one torso, two arms, two hands, two legs and two feet. ") +
        "Maintain believable bone lengths, realistic joint articulation and natural body volume. Do not shorten, merge, detach, duplicate or replace limbs. "
        "Preserve full upper-arm and forearm length even under strong foreshortening. A short or hidden projection does not mean a short physical limb. Treat guide volumes as spatial construction cues, not final body contours; use the natural anatomy of the appearance reference. "
        "Keep the neck, shoulders, ribcage, waist, pelvis, thighs, calves, hands and feet in realistic proportion to each other."
    )


def _compact_pose(row, rotation, azimuth, elevation, scale, view_basis=None, contact=None, gaze_mode=None, projected=None, projection=None, visibility=None):
    """Select a few meaningful spatial facts, not a narrated joint inventory.

    Contacts are inferred from relative world-space landmark heights and
    body orientation; OpenPose is not a mesh or physical contact solver.
    Camera wording uses the same camera basis as project_pose.
    """
    body,depths,extras,offsets,_=row
    camera=view_basis if view_basis is not None else camera_matrix(azimuth,elevation)
    if view_basis is not None:elevation=math.degrees(math.asin(max(-1,min(1,-camera[7]))))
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
    from .p2_metadata import explicit_contact_prompt
    explicit=explicit_contact_prompt(contact) if contact is not None else None
    posture=[explicit] if explicit else []
    if explicit is None:
        # The lowest joint is not proof of a floor or chair. A tucked jump
        # and a seated pose may have exactly the same relative joint heights.
        if supine:posture.append("The torso remains nearly horizontal, with the chest facing upward.")
        elif prone:posture.append("The torso remains nearly horizontal, with the chest facing downward.")
        elif side:posture.append("The torso remains nearly horizontal and side-facing.")
        elif lean is not None and lean>135:posture.append("The body remains inverted, with the head below the hips.")
        elif low_hips and lean is not None and lean<65:posture.append("The pelvis stays low relative to the other joints; preserve the exact body configuration.")
        elif horizontal:posture.append("The torso remains nearly horizontal.")
        elif lean is not None and lean<=12:posture.append("The torso remains nearly vertical in world space, not necessarily vertical in the image.")
        else:posture.append("Keep the exact physical orientation of the torso and pelvis.")
        posture.append("Support contact is unspecified. Do not infer a floor or new contact from the lowest visible landmark.")
    if all(raised):posture.append("Both knees are raised relative to the pelvis in world space.")
    if all(a is not None and a>=150 for a in knees):posture.append("Both legs are nearly extended.")
    if torso is not None and lean is not None and 12<lean<65 and lateral is not None:
        horizontal_front=unit(cross(lateral,(0,1,0)))
        tilt=dot(torso,horizontal_front) if horizontal_front is not None else 0
        direction=" forward" if tilt>.18 else " backward" if tilt<-.18 else ""
        posture.append(f"The torso remains inclined{direction} by approximately {round(lean)} degrees from world vertical.")
    for side_name,knee in zip(("right","left"),knees):
        if knee is not None:posture.append(f"The anatomical {side_name} knee remains {bend(knee)} (same physical joint angle as the target).")
    regional,kind,face_facing=_anatomical_facts(p,q,scale,camera,projection,depth_known,feet,contact)
    # Eye direction is not a visibility override. Do not give a two-eye
    # direction to a hidden/profile face, or infer visibility without depth.
    head_visibility=(visibility or {}).get("head",{})
    head_occluded=not head_visibility.get("touches_frame_edge",True) and head_visibility.get("visible_fraction",1)<=.05
    eyes_visible=face_facing is not None and face_facing>.45 and not head_occluded
    limbs=["Match the skeletal joint positions, limb directions, hand positions and head orientation shown in <image1>."]
    cues=_face_description(p,q,depths,extras,offsets,world,camera,scale,depth_known,allow_eyes=eyes_visible and gaze_mode!="camera",projection=projection)
    # Include actual head/eye direction, not generic repetition or an
    # invented fixation. The template already instructs all landmarks.
    for cue in cues:
        if cue.startswith(("The face is oriented ","The face is directed ","The eyes glance ","The gaze follows ","Match the apparent gaze")):
            if gaze_mode != "camera" or not cue.startswith(("The eyes glance ","The gaze follows ","Match the apparent gaze")):
                if gaze_mode == "freeze" and cue.startswith("The face is oriented ") and ("upward" in cue or "downward" in cue or "of the image" in cue):
                    cue=cue[:-1]+" in the camera-relative view (not a change in world-space head tilt)."
                limbs.append(cue)
    if gaze_mode == "freeze" and depth_known:
        ear=mean(p[16],p[17]); normal=diff(p[0],ear)
        axis=unit(diff(p[17],p[16]))
        if normal is not None and axis is not None:normal=sub(normal,mul(axis,dot(normal,axis)))
        f=unit(normal)
        if f is not None and norm(normal)>scale*.006:
            pitch=math.degrees(math.asin(max(-1,min(1,-f[1]))))
            if abs(pitch)>=10:
                limbs.append(f"The facial plane remains angled approximately {round(abs(pitch))} degrees {'upward, with the chin raised' if pitch>0 else 'downward, with the chin lowered'} relative to the world horizon; do not turn it toward the camera.")
    if face_facing is not None and face_facing<-.20:
        limbs.append("The face is turned away from this camera; retain natural concealment of facial features. Do not show hidden eyes or turn the head for visibility.")
    elif face_facing is not None and face_facing<=.45:
        limbs.append("The facial plane is viewed obliquely or near profile; show only naturally visible features.")
    elif face_facing is None:
        limbs.append("Face visibility is uncertain; preserve the guide's head orientation without inventing visible eyes.")
    if gaze_mode=="camera" and eyes_visible:
        limbs.append("Where the eyes are naturally visible, direct the eyes toward the camera without moving the head or body.")
    if eyes_visible and sum(v[2]>0 for v in extras["face_keypoints_2d"][:68])>=40:
        limbs.append("Match facial expression and mouth shape where visible.")

    # Render-space anatomy distinguishes mirrored and oblique views;
    # all geometry refers to the same actual export camera as pose_image.
    if gaze_mode == "freeze" and depth_known:
        limbs.append("The following limb directions and transverse components describe the projection of fixed-length bones, not the amount of visible anatomy.")
        limbs.extend(_segment_projection_cues(p,q,scale,projected,projection,camera))
    else:
        if (projection or {}).get("mode")=="perspective" and depth_known:
            limbs.extend(_segment_projection_cues(p,q,scale,projected,projection,camera))
        else:limbs.extend(_arm_spatial_cues(p,q,scale,depth_known))
    limbs.extend(_arm_height_cues(p,scale,projected,projection,depth_known))
    from .regional_visibility import visibility_cues
    if depth_known:limbs.extend(visibility_cues(visibility or {}))
    limbs.extend(_hand_depth_cues(q,scale,depth_known))
    # Use the actual foot landmarks if present; fall back to the ankle.
    projected_feet=tuple(apply(camera,mean(*feet[i])) if feet.get(i) else q[i] for i in (10,13))
    view=_spatial_view(q,torso,lateral,front,camera,scale,horizontal,depth_known,elevation,projected_feet,regional=True,projected=projected,perspective=(projection or {}).get("mode")=="perspective")
    return " ".join(posture)," ".join(limbs)," ".join([view,*regional,_view_specific_rules(kind,elevation,gaze_mode)]).strip()


def transfer_prompt(raw,azimuth=0,elevation=0, *, view_basis=None, gaze_mode=None, projected_payload=None, pivot_x=.5, pivot_y=.5, camera_height=0):
    """Guide-first native Qwen edit prompt; identity is always image2."""
    w,h,rows,*tail=parse_pose(raw)
    rotation=tail[0] if tail else None
    from .pose_core import anatomy_options
    from .p2_metadata import ground_contacts, projection_options
    options=anatomy_options(raw);contacts=ground_contacts(options,len(rows));fov=projection_options(options)
    count=len(rows)
    if count==0:
        return ""
    occlusion=("Maintain natural anatomical foreshortening and self-occlusion. "
               "Allow nearer body parts to conceal more distant body parts. "
               "Do not flatten the three-dimensional pose or reposition limbs just to make them all visible.")
    if fov is not None:
        occlusion+=" Preserve the perspective and relative apparent sizes shown in <image1>; only the viewpoint changes, never the physical pose."
    if gaze_mode == "camera":
        occlusion += " Keep the head, torso, limb positions and all joint angles exactly as shown; do not turn the body or invent a visible face when the face is hidden."
    elif gaze_mode == "freeze":
        occlusion += " Only the camera moves around a fixed three-dimensional body. Freeze the physical posture, three-dimensional body proportions, bone lengths, joint angles, pelvis and support contacts, head orientation and original gaze in world space. Keep shoulders connected to arms ending in hands, and hips connected to legs ending in feet. Do not turn the head, eyes or body to follow the camera. Do not change limb articulation or body height, or establish new foot-to-ground contact. Preserve the target viewing angle, foreshortening and natural self-occlusion, including hidden facial features."
    anatomy=_anatomy_rules(count)
    from .camera_height import shifted_basis, effective_elevation, target_text, height_text
    nominal_basis=view_basis if view_basis is not None else camera_matrix(azimuth,elevation)
    camera,_=shifted_basis(nominal_basis,camera_height)
    if projected_payload is None:
        from .pose_core import project_transfer_pose, project_pose
        from .anatomical_renderer import geometry_from_pose
        parsed=(w,h,rows,*tail)
        masses=geometry_from_pose(parsed,options)
        kwargs=dict(include_depth=True,view_basis=nominal_basis,anatomical_geometry=masses,perspective_fov=fov,camera_height=camera_height)
        if options.get("volume_reference") is not None:
            projected_payload=project_pose((w,h,rows,rotation,True),azimuth,elevation,pivot_x,pivot_y,stable_volume_frame=True,**kwargs)
        else:projected_payload=project_transfer_pose(parsed,azimuth,elevation,pivot_x,pivot_y,**kwargs)
    payload=projected_payload if isinstance(projected_payload,dict) else {}
    proj=payload.get("valhalla_camera_depth",{}).get("projection",{})
    # Use the exact scaled camera-space ray inferred from rendered keypoints.
    projected_people=payload.get("people",[])
    from .regional_visibility import estimate_visibility
    regions=payload.get("valhalla_batch_diagnostics",{}).get("regional_visibility")
    if regions is None:
        regions=estimate_visibility(payload) if rotation is not None or any(any(abs(z)>1e-4 for z in row[1]) for row in rows) else []
    def projected_for(i):return projected_people[i] if i<len(projected_people) else None
    elevation=effective_elevation(camera)
    framing=" ".join(v for v in (target_text(pivot_y),height_text(camera_height,elevation)) if v)
    def person(i,row):
        return _compact_pose(row,rotation,azimuth,elevation,_body_scale(row,w,h),camera,contacts[i],gaze_mode,projected_for(i),proj,regions[i] if i<len(regions) else {})
    if count!=1:
        people=[f"Person {i+1}: "+" ".join(person(i,row)) for i,row in enumerate(rows)]
        return "\n\n".join(v for v in (
            "Edit the characters from <image2> so their bodies match the exact poses and camera perspective shown in <image1>.",
            "Use <image1> only for body pose, joint placement, head orientation, camera viewpoint, spatial depth and anatomical foreshortening. " + _conditioning_isolation(),
            "Use <image2> only for identity, face, hair, clothing, footwear and illustration style.",
            anatomy,*people,framing,occlusion,
            f"Render exactly {count} anatomically coherent people as specified by the pose reference, in one continuous illustration on a plain light cream background.",
        ) if v)
    posture,limbs,view=person(0,rows[0])
    return "\n\n".join((
        "Edit the character in <image2> so the body takes the exact pose and camera perspective shown in <image1>.",
        "Use <image1> only for body pose, joint placement, hand position, head orientation, camera viewpoint, spatial depth and anatomical foreshortening. " + _conditioning_isolation(),
        "Use <image2> only for identity, face, hair, clothing, footwear and illustration style.",
        anatomy,posture,limbs,view,
        " ".join(v for v in ("Preserve each limb attachment, articulation and natural visibility.",framing) if v),
        occlusion,
        "Preserve the character's identity, appearance and illustration style from <image2>.",
        "One continuous full-body illustration of a single person, "+("framed as in <image1>" if framing else "centered")+" on a plain light cream background.",
    ))

def pose_prompts(raw,enabled,current,batch, *, single_payload=None,batch_payloads=None,pivot_x=.5,pivot_y=.5):
    if not enabled or not raw or not raw.strip():return "",["" for _ in batch]
    target=resolve_target_camera(raw)
    facing=resolve_batch_facing(raw)
    from .pose_core import anatomy_options
    gaze=anatomy_options(raw).get("batch_gaze","legacy")
    def prompt(entry,relative=False,batch_mode=False,payload=None):
        a,e=entry["azimuth"],entry["elevation"]
        basis=relative_camera_basis(facing,a,e) if relative and facing else None
        pivot=entry.get("pivot",{})
        text=transfer_prompt(raw,a,e,view_basis=basis,gaze_mode=gaze if batch_mode else None,projected_payload=payload,pivot_x=pivot.get("x",pivot_x),pivot_y=pivot.get("y",pivot_y),camera_height=entry.get("camera_height",current.get("camera_height",0)))
        return text + ("\n\nPreserve the exact camera roll and horizon shown in <image1>." if basis is not None else "")
    payloads=batch_payloads if batch_payloads is not None else [None]*len(batch)
    if len(payloads)!=len(batch):raise ValueError("Pose prompt payload count does not match batch")
    return prompt(target or current,payload=single_payload),[prompt(e,True,True,payload=payloads[i]) if facing and not e.get("absolute_current") else prompt(target if target and e is current else e,batch_mode=True,payload=payloads[i]) for i,e in enumerate(batch)]

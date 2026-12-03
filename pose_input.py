"""Adapter for Anima WholeBody-133 and OpenPose/DWPose POSE_KEYPOINT.
No detector/ML dependency: the connected detector owns inference.
"""
import json
import math
import hashlib
from .pose_core import EXTRAS, COCO17_MAP, _flatten, _number, parse_pose

BODY = "pose_keypoints_2d"
GROUPS = (BODY, *(key for key, _ in EXTRAS))
LIMITS = {BODY:18, "face_keypoints_2d":70, "hand_left_keypoints_2d":21,
          "hand_right_keypoints_2d":21, "foot_left_keypoints_2d":3, "foot_right_keypoints_2d":3}
# Anima's renderer uses the same visibility threshold. OpenPose output uses
# binary presence, so downstream DWPose decoders can recognize imported joints.
ANIMA_THRESHOLD = .3


def _dimensions(w,h):
    w,h=_number(w),_number(h)
    if not (w.is_integer() and h.is_integer() and 1<=w<=65536 and 1<=h<=65536):
        raise ValueError("Invalid detector canvas dimensions")
    return int(w),int(h)


def _canvas(w,h):
    scale=768/max(w,h)
    return max(64,round(w*scale)),max(64,round(h*scale))


def _flat_points(raw):
    if raw is None:
        return []
    if not isinstance(raw,list) or len(raw)%3 or len(raw)>3000:
        raise ValueError("Invalid detector keypoint array")
    return [tuple(_number(v) for v in raw[i:i+3]) for i in range(0,len(raw),3)]


def _reference_dims(image):
    try:
        h,w=int(image.shape[1]),int(image.shape[2])
        if min(w,h)>0:
            return w,h
    except (AttributeError,IndexError,ValueError,TypeError):
        pass
    return None


def normalize_input(raw, image=None):
    """Return (canonical editable source pose, source label, frame count).
    Anima stretches to a square before detection; undo by normalized mapping
    to the original IMAGE. DWPose emits one OpenPose dictionary per frame.
    The inline editor displays frame 0, as does the IMAGE preview.
    """
    data=json.loads(raw) if isinstance(raw,str) else raw
    frames=1
    if isinstance(data,list):
        frames=len(data)
        if not data:
            raise ValueError("Detector returned no pose frames")
        data=data[0]
    if not isinstance(data,dict):
        raise ValueError("Expected Anima WholeBody or OpenPose keypoint data")
    anima="canvas" in data and "points" in data
    if anima:
        sw,sh=_dimensions(data["canvas"],data["canvas"])
        rows=data["points"]
        if not isinstance(rows,list) or len(rows)!=133 or any(not isinstance(p,list) or len(p)!=3 for p in rows):
            raise ValueError("Anima WholeBody must contain 133 XYZ-confidence triples (x, y, score)")
        pts=[tuple(_number(v) for v in row) for row in rows]
        people=[{
            BODY:_flatten(pts[:17]),
            "foot_left_keypoints_2d":_flatten(pts[17:20]),
            "foot_right_keypoints_2d":_flatten(pts[20:23]),
            "face_keypoints_2d":_flatten(pts[23:91]),
            "hand_left_keypoints_2d":_flatten(pts[91:112]),
            "hand_right_keypoints_2d":_flatten(pts[112:133]),
        }]
        label="Anima WholeBody-133"
    else:
        people=data.get("people")
        sw,sh=_dimensions(data.get("canvas_width",768),data.get("canvas_height",768))
        label="OpenPose / DWPose"
    if not isinstance(people,list) or not 1<=len(people)<=16:
        raise ValueError("No person detected, or too many people (max 16)")
    rw,rh=_reference_dims(image) or (sw,sh)
    w,h=_canvas(rw,rh)
    meta=data.get("valhalla_pose",{}) if not anima else {}
    if not isinstance(meta,dict):
        raise ValueError("Invalid pose metadata")
    converted=[]
    for person in people:
        if not isinstance(person,dict):
            raise ValueError("Invalid detector person")
        groups={key:_flat_points(person.get(key)) for key in GROUPS}
        all_active=[point for group in groups.values() for point in group if point[2]>0]
        normalized=not anima and not meta.get("version") and bool(all_active) and all(0<=x<=1 and 0<=y<=1 for x,y,_ in all_active)
        threshold=ANIMA_THRESHOLD if anima else 0
        def convert(points):
            out=[]
            for x,y,c in points:
                nx=x if normalized else x/sw
                ny=y if normalized else y/sh
                # Points outside the actual detection canvas are missing.
                if c<=0 or c<threshold or not (0<=nx<=1 and 0<=ny<=1):
                    out.append((0.,0.,0.))
                else:
                    out.append((min(w-1,nx*w),min(h-1,ny*h),1.))
            return out
        groups={k:convert(v) for k,v in groups.items()}
        body=groups[BODY]
        if len(body)==25:
            if not groups["foot_left_keypoints_2d"]:groups["foot_left_keypoints_2d"]=body[19:22]
            if not groups["foot_right_keypoints_2d"]:groups["foot_right_keypoints_2d"]=body[22:25]
            body=body[:8]+body[9:19]
        if len(body)==17:
            dst=[(0.,0.,0.)]*18
            for src,j in enumerate(COCO17_MAP):dst[j]=body[src]
            a,b=dst[2],dst[5]
            if a[2] and b[2]:dst[1]=((a[0]+b[0])/2,(a[1]+b[1])/2,1.)
            body=dst
        if not body:
            body=[(0.,0.,0.)]*18
        if len(body)!=18:
            raise ValueError("Expected COCO-17, COCO-18 or BODY-25 body joints")
        groups[BODY]=body
        for key,points in groups.items():
            if len(points)>LIMITS[key]:
                raise ValueError("Too many keypoints in "+key)
        if any(c>0 for points in groups.values() for _,_,c in points):
            converted.append({k:_flatten(v) for k,v in groups.items()})
    if not converted:
        raise ValueError("No visible human keypoints detected")
    # Detectors are 2D; don't fabricate depth from a confidence score.
    pose={"canvas_width":w,"canvas_height":h,"people":converted,
          "valhalla_pose":{"version":1,"name":label+" · Current","depths":[[0]*18 for _ in converted]}}
    parse_pose(pose)
    return pose,label,frames


def desired_from_source(source):
    """Mirror frontend padding: a narrow portrait needs room for rotation."""
    pose=json.loads(json.dumps(source))
    old=pose["canvas_width"]
    w=max(old,round(pose["canvas_height"]*.66))
    dx=(w-old)/2
    for person in pose["people"]:
        for key in GROUPS:
            raw=person.get(key,[])
            for i in range(0,len(raw),3):
                if raw[i+2]>0:raw[i]+=dx
    pose["canvas_width"]=w
    return pose


def input_signature(source,image=None):
    """Stable for the same pose/reference, including different images with
    identical detector results. Sample image pixels to avoid full-device copy."""
    digest=hashlib.sha256(json.dumps(source,sort_keys=True,separators=(",",":")).encode())
    try:
        h,w=int(image.shape[1]),int(image.shape[2])
        sample=image[0,::max(1,h//32),::max(1,w//32),:].detach().cpu().float().numpy()
        digest.update(str(tuple(image.shape)).encode())
        digest.update(sample.tobytes())
    except (AttributeError,IndexError,TypeError,ValueError):
        pass
    return digest.hexdigest()

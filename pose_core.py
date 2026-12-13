"""Portable OpenPose COCO-18 pose data and orthographic camera projection.

OpenPose topology/color convention and POSE_KEYPOINT contract informed by
andreszs/ComfyUI-OpenPose-Studio (MIT; see LICENSE.OpenPoseStudio).
No dependency on OpenPose Studio or OpenCV.
"""
import json
import math

EDGES = ((0,1),(1,2),(2,3),(3,4),(1,5),(5,6),(6,7),(1,8),(8,9),(9,10),
         (1,11),(11,12),(12,13),(14,0),(14,16),(15,0),(15,17))
COLORS = ((255,0,0),(255,85,0),(255,170,0),(255,255,0),(170,255,0),(85,255,0),
          (0,255,0),(0,255,85),(0,255,170),(0,255,255),(0,170,255),(0,85,255),
          (0,0,255),(85,0,255),(170,0,255),(255,0,255),(255,0,170),(255,0,85))
LIMB_COLORS = (COLORS[12], COLORS[0], COLORS[2], COLORS[3], COLORS[1], COLORS[4],
               COLORS[5], COLORS[6], COLORS[7], COLORS[8], COLORS[9], COLORS[10],
               COLORS[11], COLORS[13], COLORS[14], COLORS[15], COLORS[16])
EXTRAS = (("face_keypoints_2d", 0), ("hand_left_keypoints_2d", 7), ("hand_right_keypoints_2d", 4),
          ("foot_left_keypoints_2d", 13), ("foot_right_keypoints_2d", 10))
COCO17_MAP = (0,15,14,17,16,5,2,6,3,7,4,11,8,12,9,13,10)


def _number(value):
    if isinstance(value, bool):
        raise ValueError("Invalid pose coordinate")
    value = float(value)
    if not math.isfinite(value):
        raise ValueError("Non-finite pose coordinate")
    return value


def _triples(raw, w, h, pixel=False):
    if raw is None:
        return []
    if not isinstance(raw, list) or len(raw) % 3 or len(raw) > 3000:
        raise ValueError("Invalid OpenPose keypoint array")
    pts = [tuple(_number(x) for x in raw[i:i+3]) for i in range(0,len(raw),3)]
    # DWPose may emit normalized coordinates. Detect the whole array, never
    # individual pixels close to the origin.
    active = [p for p in pts if p[2] > 0]
    normalized = not pixel and bool(active) and all(0 <= p[0] <= 1 and 0 <= p[1] <= 1 for p in active)
    return [(x*w if normalized else x, y*h if normalized else y, min(1,c))
            if c > 0 else (0.,0.,0.) for x,y,c in pts]


def _flatten(points):
    return [v for p in points for v in p]


def parse_pose(raw):
    """Validate standardized OpenPose JSON; keep optional Valhalla depth."""
    data = json.loads(raw) if isinstance(raw, str) else raw
    if isinstance(data, list):
        if len(data) != 1:
            raise ValueError("Import one pose frame at a time")
        data = data[0]
    if not isinstance(data, dict):
        raise ValueError("Expected an OpenPose JSON object")
    w = _number(data.get("canvas_width", 768))
    h = _number(data.get("canvas_height", 768))
    if not (w.is_integer() and h.is_integer() and 64 <= w <= 2048 and 64 <= h <= 2048):
        raise ValueError("Pose canvas dimensions must be integers between 64 and 2048")
    w,h = int(w),int(h)
    people = data.get("people")
    if not isinstance(people,list) or not 1 <= len(people) <= 16:
        raise ValueError("Pose must contain 1–16 people")
    meta = data.get("valhalla_pose", {})
    if not isinstance(meta,dict):
        raise ValueError("Invalid Valhalla pose metadata")
    depths = meta.get("depths", [])
    if not isinstance(depths,list):
        raise ValueError("Invalid Valhalla depth array")
    result = []
    custom_rows = meta.get("custom_graph", [])
    if not isinstance(custom_rows, list) or len(custom_rows)>len(people):
        raise ValueError("Invalid custom graph")
    for i,person in enumerate(people):
        if not isinstance(person,dict):
            raise ValueError("Invalid OpenPose person")
        body = _triples(person.get("pose_keypoints_2d"),w,h,pixel=bool(meta.get("version")))
        mapped_feet = {}
        if len(body) == 25:
            if person.get("foot_left_keypoints_2d") is None:mapped_feet["foot_left_keypoints_2d"]=body[19:22]
            if person.get("foot_right_keypoints_2d") is None:mapped_feet["foot_right_keypoints_2d"]=body[22:25]
            body = body[:8]+body[9:19]
        if len(body) == 17:
            converted = [(0.,0.,0.)]*18
            for src,dst in enumerate(COCO17_MAP):
                converted[dst] = body[src]
            a,b = converted[2],converted[5]
            if a[2] and b[2]:
                converted[1] = ((a[0]+b[0])/2,(a[1]+b[1])/2,min(a[2],b[2]))
            body = converted
        if len(body) != 18:
            raise ValueError("Expected 18 COCO-18 (or 17 COCO-17) body joints")
        z = depths[i] if i < len(depths) else [0]*18
        if not isinstance(z,list) or len(z)!=18:
            raise ValueError("Expected 18 joint depths")
        z = [max(-max(w,h),min(max(w,h),_number(v))) for v in z]
        extras = {key:_triples(person.get(key),w,h,pixel=bool(meta.get("version"))) for key,_ in EXTRAS}
        extras.update(mapped_feet)
        detail_rows = meta.get("detail_depths", [])
        if not isinstance(detail_rows,list):
            raise ValueError("Invalid detail depth array")
        detail = detail_rows[i] if i < len(detail_rows) else {}
        if not isinstance(detail,dict):
            raise ValueError("Invalid detail depths")
        offsets = {}
        for key,_ in EXTRAS:
            vals = detail.get(key, [])
            if not isinstance(vals,list) or len(vals)>len(extras[key]):
                raise ValueError("Invalid detail point depth array")
            offsets[key] = [max(-2*max(w,h),min(2*max(w,h),_number(v))) for v in vals] + [0]*(len(extras[key])-len(vals))
        row=custom_rows[i] if i<len(custom_rows) else {"points":[],"links":[]}
        if not isinstance(row,dict) or not isinstance(row.get("points"),list) or not isinstance(row.get("links"),list) or len(row["points"])>256 or len(row["links"])>1024:
            raise ValueError("Invalid custom graph")
        custom=[]; ids=set()
        for q in row["points"]:
            if not isinstance(q,dict) or type(q.get("id")) is not int or not 0<=q["id"]<=1000000 or q["id"] in ids:
                raise ValueError("Invalid custom landmark")
            ids.add(q["id"])
            custom.append({"id":q["id"],"x":max(0,min(w-1,_number(q["x"]))),"y":max(0,min(h-1,_number(q["y"]))),"z":max(-max(w,h),min(max(w,h),_number(q["z"])))})
        points_by_key={"pose_keypoints_2d":body,**extras}
        valid={"custom:"+str(j) for j in ids}
        valid.update(key+":"+str(j) for key,points in points_by_key.items() for j,p in enumerate(points) if p[2]>0)
        links=[]; seen=set()
        for edge in row["links"]:
            if not isinstance(edge,list) or len(edge)!=2 or not all(isinstance(v,str) and v in valid for v in edge) or edge[0]==edge[1]:
                continue
            pair=tuple(sorted(edge))
            if pair not in seen:
                links.append(edge);seen.add(pair)
        result.append((body,z,extras,offsets,{"points":custom,"links":links}))
    rotation=meta.get("rotation")
    if rotation is not None:
        if not isinstance(rotation,list) or len(rotation)!=9:
            raise ValueError("Invalid pose rotation")
        rotation=[_number(v) for v in rotation]
        identity=[1,0,0,0,1,0,0,0,1]
        m=rotation
        det=m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6])
        if abs(det-1)>1e-5 or any(abs(sum(m[3*r+k]*m[3*c+k] for k in range(3))-identity[3*r+c])>1e-5 for r in range(3) for c in range(3)):
            raise ValueError("Invalid pose rotation")
        if all(abs(a-b)<1e-8 for a,b in zip(m,identity)):
            rotation=None
    if meta.get("fit_rotation") is True:
        return w,h,result,rotation,True
    return (w,h,result,rotation) if rotation is not None else (w,h,result)


def camera_basis(azimuth, elevation):
    a,e=map(math.radians,(azimuth,elevation))
    ca,sa,ce,se=math.cos(a),math.sin(a),math.cos(e),math.sin(e)
    return (ca,0,-sa,sa*se,ce,ca*se,sa*ce,-se,ca*ce)


def matrix_multiply(a,b):
    return tuple(sum(a[3*r+k]*b[3*k+c] for k in range(3)) for r in range(3) for c in range(3))


def resolve_batch_facing(raw):
    """The saved absolute orbit view is the relative batch's zero camera."""
    data=json.loads(raw) if isinstance(raw,str) else raw
    if isinstance(data,list) and len(data)==1:data=data[0]
    facing=data.get("valhalla_pose",{}).get("batch_facing") if isinstance(data,dict) else None
    if not isinstance(facing,dict):return None
    a,e=facing.get("azimuth"),facing.get("elevation")
    if type(a) not in (int,float) or type(e) not in (int,float) or not math.isfinite(a) or not math.isfinite(e) or not -90<=e<=90:return None
    return {"azimuth":a%360,"elevation":e,**({"mode":facing["mode"]} if facing.get("mode") in ("orbit","fixed") else {}),**({"roll":max(-180,min(180,facing["roll"]))} if type(facing.get("roll")) in (int,float) and math.isfinite(facing["roll"]) else {})}


def relative_camera_basis(facing, azimuth, elevation):
    base=camera_basis(facing["azimuth"],facing["elevation"])
    relative=matrix_multiply(camera_basis(azimuth,0),camera_basis(0,elevation)) if facing.get("mode")=="fixed" else camera_basis(azimuth,elevation)
    r=math.radians(facing.get("roll",0)); c,s=math.cos(r),math.sin(r)
    return matrix_multiply((c,-s,0,s,c,0,0,0,1),matrix_multiply(relative,base))


def project_pose(pose, azimuth=0, elevation=0, pivot_x=.5, pivot_y=.5, *, clip=True, include_depth=False, view_basis=None, anatomical_geometry=None, stable_volume_frame=False, perspective_fov=None, camera_height=0):
    """Project the canonical 3D landmarks, including rigid target rotation."""
    w,h,people,*tail = pose
    rotation=tail[0] if tail else None
    fit_rotation=len(tail)>1 and tail[1] is True
    a,e = math.radians(azimuth),math.radians(elevation)
    ca,sa,ce,se = math.cos(a),math.sin(a),math.cos(e),math.sin(e)
    cx,cy=w*pivot_x,h*pivot_y
    basis=list(view_basis) if view_basis is not None else [ca,0,-sa,sa*se,ce,ca*se,sa*ce,-se,ca*ce]
    from .camera_height import shifted_basis
    basis,distance_factor=shifted_basis(basis,camera_height)
    basis=list(basis) # JSON/KPS preserve the existing list schema
    scale=1
    if rotation is not None:
        basis=[sum(basis[3*r+k]*rotation[3*k+c] for k in range(3)) for r in range(3) for c in range(3)]
    if perspective_fov is not None and (not math.isfinite(perspective_fov) or not 20<=perspective_fov<=80):
        raise ValueError("Perspective FOV must be 20–80 degrees")
    if perspective_fov is not None and anatomical_geometry is None:
        from .anatomical_renderer import geometry_from_pose
        anatomical_geometry=geometry_from_pose(pose)
    radius=0
    if rotation is not None or fit_rotation or perspective_fov is not None:
        for body,depths,extras,offsets,custom in people:
            points=[(p,z) for p,z in zip(body,depths)]
            for key,anchor in EXTRAS:
                points.extend((p,depths[anchor]+dz) for p,dz in zip(extras[key],offsets[key]))
            points.extend(((q["x"],q["y"],1),q["z"]) for q in custom["points"])
            for (x,y,c),z in points:
                if c>0: radius=max(radius,math.hypot(x-cx,y-cy,z))
        if (stable_volume_frame or perspective_fov is not None) and anatomical_geometry is not None:
            for masses in anatomical_geometry:
                for center,axes,radii,owner in masses:
                    radius=max(radius,math.hypot(center[0]-cx,center[1]-cy,center[2])+max(radii))
        w=h=min(2048,max(w,h,math.ceil(2*radius+16)))
        scale=min(1,(w-16)/max(1,2*radius))
    # Fit a camera-independent bounding sphere with a perspective lens.
    # The optical axis points toward the pivot; positive Z is nearer.
    focal=distance=None
    if perspective_fov is not None:
        focal=min(w,h)/2/math.tan(math.radians(perspective_fov)/2)
        R=max(1.,radius*scale)
        distance=math.hypot(R,focal*R/max(1.,min(w,h)/2-12))*1.015*distance_factor
    def point(p,z):
        x,y,c=p
        if c<=0:
            return (0.,0.,0.)
        x,y=x-cx,y-cy
        u=scale*(basis[0]*x+basis[1]*y+basis[2]*z)
        v=scale*(basis[3]*x+basis[4]*y+basis[5]*z)
        if focal is not None:
            camera_z=scale*(basis[6]*x+basis[7]*y+basis[8]*z)
            if distance-camera_z<=1e-6:return (0.,0.,0.)
            magnification=focal/(distance-camera_z)
            u*=magnification;v*=magnification
        u+=w/2;v+=h/2
        if clip and not (0<=u<w and 0<=v<h):
            return (0.,0.,0.)
        return (round(u,5),round(v,5),c)
    def camera_depth(p,z):
        x,y,c=p
        return scale*(basis[6]*(x-cx)+basis[7]*(y-cy)+basis[8]*z)
    output=[]
    depth_rows=[]
    for body,depths,extras,offsets,custom in people:
        person={"pose_keypoints_2d":_flatten([point(p,z) for p,z in zip(body,depths)])}
        for key,anchor in EXTRAS:
            person[key]=_flatten([point(p,depths[anchor]+dz) for p,dz in zip(extras[key],offsets[key])]) or None
        if custom["points"] or custom["links"]:
            person["valhalla_custom"]={"points":[{"id":q["id"],"point":point((q["x"],q["y"],1),q["z"])} for q in custom["points"]],"links":custom["links"]}
        output.append(person)
        if include_depth:
            row={"pose_keypoints_2d":[camera_depth(p,z) for p,z in zip(body,depths)]}
            for k,anchor in EXTRAS:
                row[k]=[camera_depth(p,depths[anchor]+dz) for p,dz in zip(extras[k],offsets[k])]
            row["custom"]={str(q["id"]):camera_depth((q["x"],q["y"],1),q["z"]) for q in custom["points"]}
            depth_rows.append(row)
    payload={"canvas_width":w,"canvas_height":h,"people":output}
    if include_depth:
        if anatomical_geometry is None:
            from .anatomical_renderer import geometry_from_pose
            anatomical_geometry=geometry_from_pose(pose)
        payload["valhalla_camera_depth"]={"version":1,"near_is_larger":True,"rows":depth_rows,"projection":{"basis":basis,"scale":scale,"origin":[w/2,h/2,0],"canonical_height":pose[1],"pivot":[cx,cy,0],"anatomical_masses":anatomical_geometry}}
        if camera_height:payload["valhalla_camera_depth"]["projection"]["camera_height_offset"]=camera_height
        if focal is not None:
            payload["valhalla_camera_depth"]["projection"].update(mode="perspective",fov_deg=perspective_fov,focal_px=focal,distance=distance)
    return payload


def fit_transfer_pose(payload, preserve_aim=False):
    """Enlarge tiny single-character projections without distorting XYZ angles.

    Keep normal-sized projections unchanged. Transform every active landmark
    (including connected custom points) together so IMAGE and pose_data agree.
    Intentional multi-person compositions retain their existing framing.
    """
    if payload.get("valhalla_camera_depth",{}).get("projection",{}).get("mode")=="perspective":return payload
    if len(payload["people"]) != 1:
        return payload
    w,h = payload["canvas_width"],payload["canvas_height"]
    person = payload["people"][0]
    arrays = [person.get(key) for key in ["pose_keypoints_2d"]+[key for key,_ in EXTRAS]]
    graph = person.get("valhalla_custom",{})
    linked = {endpoint for edge in graph.get("links",[]) for endpoint in edge}
    custom = [q for q in graph.get("points",[]) if "custom:"+str(q["id"]) in linked]
    points = [(a[i],a[i+1]) for a in arrays if a for i in range(0,len(a),3) if a[i+2]>0]
    points.extend(q["point"][:2] for q in custom if q["point"][2]>0)
    if not points:
        return payload
    left,right = min(p[0] for p in points),max(p[0] for p in points)
    top,bottom = min(p[1] for p in points),max(p[1] for p in points)
    coverage=max((right-left)/w,(bottom-top)/h)
    outside=left<8 or top<8 or right>w-8 or bottom>h-8
    if not outside and coverage>=.60:
        return payload
    if coverage<1e-6:
        return payload
    factor=min(.82/coverage,4.0)
    cx,cy=(left+right)/2,(top+bottom)/2
    if preserve_aim:
        cx,cy=w/2,h/2
        extent=max(abs(left-cx)/w,abs(right-cx)/w,abs(top-cy)/h,abs(bottom-cy)/h)
        factor=min(factor,.45/max(extent,1e-6))
    def transform(x,y,c):
        if c<=0:
            return (0.,0.,0.)
        x,y=round(w/2+(x-cx)*factor,5),round(h/2+(y-cy)*factor,5)
        return (x,y,c) if 0<=x<w and 0<=y<h else (0.,0.,0.)
    for key in ["pose_keypoints_2d"]+[key for key,_ in EXTRAS]:
        a=person.get(key)
        if a:
            person[key]=_flatten([transform(*a[i:i+3]) for i in range(0,len(a),3)])
    for q in graph.get("points",[]):
        q["point"]=transform(*q["point"])
    # One similarity transform in XYZ, including detail and custom depths.
    depth=payload.get("valhalla_camera_depth")
    if depth:
        for row in depth["rows"]:
            for key,values in row.items():
                row[key]={k:v*factor for k,v in values.items()} if isinstance(values,dict) else [v*factor for v in values]
        projection=depth.get("projection")
        if projection:
            ox,oy,oz=projection["origin"]
            projection["origin"]=[w/2+(ox-cx)*factor,h/2+(oy-cy)*factor,oz*factor]
            projection["scale"]*=factor
    return payload

def project_transfer_pose(pose, azimuth=0, elevation=0, pivot_x=.5, pivot_y=.5, *, include_depth=False, view_basis=None, anatomical_geometry=None, perspective_fov=None, camera_height=0):
    """Project one subject for image-edit conditioning, avoiding tiny guides."""
    single=len(pose[2])==1
    payload=project_pose(pose,azimuth,elevation,pivot_x,pivot_y,clip=not single,include_depth=include_depth,view_basis=view_basis,anatomical_geometry=anatomical_geometry,perspective_fov=perspective_fov,camera_height=camera_height)
    return fit_transfer_pose(payload,preserve_aim=(pivot_x!=.5 or pivot_y!=.5)) if single and perspective_fov is None else payload


def _tensor_from_rgb_array(array):
    import numpy as np
    import torch
    return torch.from_numpy(np.asarray(array,dtype=np.float32)).unsqueeze(0)


def render_pose_image(payload):
    """Return a CPU float32 BHWC ComfyUI IMAGE. Draw standard RGB skeleton."""
    import numpy as np
    from PIL import Image, ImageDraw
    if payload.get("valhalla_camera_depth"):
        from .depth_renderer import render_depth_pose
        return _tensor_from_rgb_array(render_depth_pose(payload))
    w,h = payload["canvas_width"],payload["canvas_height"]
    im=Image.new("RGB",(w,h),(0,0,0))
    draw=ImageDraw.Draw(im)
    def points(raw):
        return [tuple(raw[i:i+2]) if raw[i+2]>0 else None for i in range(0,len(raw or []),3)]
    def dot(p,r,color):
        if p is not None:
            x,y=p
            draw.ellipse((x-r,y-r,x+r,y+r),fill=color)
    for person in payload["people"]:
        body=points(person["pose_keypoints_2d"])
        graph=person.get("valhalla_custom",{})
        links=graph.get("links",[])
        def split(a,b):
            return any(all(any("custom:"+str(q["id"]) in edge and endpoint in edge for edge in links) for endpoint in (a,b)) for q in graph.get("points",[]))
        for (i,j),color in zip(EDGES,LIMB_COLORS):
            if split("pose_keypoints_2d:"+str(i),"pose_keypoints_2d:"+str(j)):
                continue
            p,q=body[i],body[j]
            if p is None or q is None:
                continue
            dx,dy=q[0]-p[0],q[1]-p[1]
            length=math.hypot(dx,dy)
            if length<1e-6:
                continue
            nx,ny=-dy/length*4,dx/length*4
            m=((p[0]+q[0])/2,(p[1]+q[1])/2)
            polygon=[(m[0]+dx/2*math.cos(t)+nx*math.sin(t),
                      m[1]+dy/2*math.cos(t)+ny*math.sin(t))
                     for t in (k*math.tau/32 for k in range(32))]
            draw.polygon(polygon,fill=tuple(int(c*.6) for c in color))
        for p,color in zip(body,COLORS):
            dot(p,4,color)
        for p in points(person.get("face_keypoints_2d")):
            dot(p,2,(255,255,255))
        for key in ("hand_left_keypoints_2d","hand_right_keypoints_2d"):
            hand=points(person.get(key))
            for finger in range(5):
                chain=[0]+list(range(1+finger*4,5+finger*4))
                color=COLORS[(finger*3)%len(COLORS)]
                for i,j in zip(chain,chain[1:]):
                    if j<len(hand) and hand[i] is not None and hand[j] is not None and not split(key+":"+str(i),key+":"+str(j)):
                        draw.line([hand[i],hand[j]],fill=color,width=2)
            for p in hand:
                dot(p,2,(0,0,255))
        for key,anchor in EXTRAS[-2:]:
            toes=points(person.get(key))
            for j,p in enumerate(toes):
                if p is not None and body[anchor] is not None and not split("pose_keypoints_2d:"+str(anchor),key+":"+str(j)):
                    draw.line([body[anchor],p],fill=(90,210,210),width=2)
                dot(p,2,(90,210,210))
        coords={}
        for key in ["pose_keypoints_2d"]+[key for key,_ in EXTRAS]:
            for j,p in enumerate(points(person.get(key))):
                if p is not None:coords[key+":"+str(j)]=p
        for q in graph.get("points",[]):
            if q["point"][2]>0:coords["custom:"+str(q["id"])]=tuple(q["point"][:2])
        for a,b in links:
            if a in coords and b in coords:
                def color_for(ref):
                    if ref.startswith("pose_keypoints_2d:"):return COLORS[int(ref.split(":")[1])]
                    return (170,205,225)
                color=color_for(a if a.startswith("pose_keypoints_2d:") else b)
                draw.line([coords[a],coords[b]],fill=color,width=5)
                for endpoint in (a,b):
                    if endpoint.startswith("custom:"):dot(coords[endpoint],3,color)
    return _tensor_from_rgb_array(np.asarray(im,dtype=np.float32)/255)


def render_pose_representations(payload):
    from .depth_renderer import render_depth_pose
    from .anatomical_renderer import render_anatomical
    if not payload.get("valhalla_camera_depth"):
        # Preserve classic OpenPose for non-depth API callers.
        image=render_pose_image(payload)
        import numpy as np
        return image,_tensor_from_rgb_array(np.zeros((payload["canvas_height"],payload["canvas_width"],3),np.float32)),image
    pose=render_depth_pose(payload)
    from .conditioning import conditioning_options
    mode,opacity=conditioning_options(payload["valhalla_camera_depth"].get("projection",{}))
    volume,combined=render_anatomical(payload)
    if mode=="skeleton_only":combined=pose if opacity==1 else pose*opacity
    return tuple(_tensor_from_rgb_array(a) for a in (pose,volume,combined))


def resolve_target_camera(raw):
    """Read the actual orbit camera, not the inverse displayed title."""
    target=None
    data=json.loads(raw)
    if isinstance(data,list) and len(data)==1:data=data[0]
    camera=data.get("valhalla_pose",{}).get("target_camera") if isinstance(data,dict) else None
    if isinstance(camera,dict) and camera.get("view")=="orbit":
        try:
            a,e=float(camera["azimuth"]),float(camera["elevation"])
            if math.isfinite(a) and math.isfinite(e):
                target={"azimuth":a%360,"elevation":max(-90,min(90,e))}
        except (KeyError,TypeError,ValueError,OverflowError):
            pass
    return target


def current_pose_entry(raw, current):
    """One absolute generation view when no explicit batch angle is selected.

    Resolve the independently edited Desired camera, if present, before the
    pose-library plan strips per-pose camera metadata. Facing Lock defines
    relative angles only for explicit batch selections.
    """
    target=resolve_target_camera(raw) if raw and raw.strip() else None
    return {**current, **(target or {}), "absolute_current": True}


def anatomy_options(raw):
    data=json.loads(raw) if isinstance(raw,str) else raw
    if isinstance(data,list):data=data[0]
    options=data.get("valhalla_pose",{}).get("anatomy_options",{})
    return options if isinstance(options,dict) else {}

def pose_outputs(raw, enabled, current, batch, pivot_x, pivot_y, *, include_batch_data=False, depth_shading=False, include_diagnostics=False):
    if not enabled or not raw or not raw.strip():
        empty={"canvas_width":512,"canvas_height":512,"people":[]}
        raw_pose_image, volume_image, pose_volume_image = render_pose_representations(empty)
        pose_image = pose_volume_image
        batch_pose_images = [pose_image for _ in batch]
        if include_batch_data:
            batch_json = [json.dumps(empty) for _ in batch]
            return (pose_image, json.dumps(empty), empty, batch_pose_images, batch_json, volume_image, pose_volume_image)
        return (pose_image, json.dumps(empty), empty, batch_pose_images, volume_image, pose_volume_image)
    pose=parse_pose(raw)
    from .anatomy_validation import enforce_bone_lock
    enforce_bone_lock(pose,anatomy_options(raw))
    anatomical_geometry=None
    if depth_shading:
        from .anatomical_renderer import geometry_from_pose
        anatomical_geometry=geometry_from_pose(pose, anatomy_options(raw))
    options=anatomy_options(raw)
    from .p2_metadata import projection_options, ground_contacts, frame_diagnostics
    fov=projection_options(options) if depth_shading else None
    contacts=ground_contacts(options,len(pose[2]))
    if depth_shading and options.get("volume_reference") is not None:
        # A fixed sphere encloses the same volumes at every camera angle.
        pose=(*pose[:3],pose[3] if len(pose)>3 else None,True)
    target=resolve_target_camera(raw)
    facing=resolve_batch_facing(raw)
    cache={}
    def view(entry, relative=False):
        pivot = entry.get("pivot", {})
        px, py = pivot.get("x", pivot_x), pivot.get("y", pivot_y)
        key = (entry["azimuth"] % 360, entry["elevation"], px, py)
        basis=relative_camera_basis(facing,*key[:2]) if relative and facing else None
        height=entry.get("camera_height",current.get("camera_height",0))
        cache_key=(*key,basis,height)
        if cache_key not in cache:
            kwargs=dict(include_depth=depth_shading,view_basis=basis,anatomical_geometry=anatomical_geometry,perspective_fov=fov,camera_height=height)
            if depth_shading and options.get("volume_reference") is not None:
                payload=project_pose(pose,*key,**kwargs,stable_volume_frame=True)
            else:
                payload=project_transfer_pose(pose,*key,**kwargs)
            if depth_shading and options.get("shading") is False:
                payload["valhalla_camera_depth"]["projection"]["shading"]=False
            if depth_shading:
                from .conditioning import conditioning_options
                mode,opacity=conditioning_options(options)
                projection=payload["valhalla_camera_depth"]["projection"]
                # Store explicit non-default settings in exported metadata for replay.
                if mode!="colored_combined":projection["conditioning_mode"]=mode
                if opacity!=1:projection["skeleton_opacity"]=opacity*100
            raw_pose_image, volume_image, pose_volume_image = render_pose_representations(payload)
            if "ground_contacts" in options:
                payload["valhalla_ground_contacts"]=contacts
            cache[cache_key] = (raw_pose_image, volume_image, pose_volume_image, payload)
        return cache[cache_key]
    raw_pose_image, volume_image, pose_volume_image, payload = view(target or current)
    frames=[view(entry,True) if facing and not entry.get("absolute_current") else view(target if target and entry is current else entry) for entry in batch]
    batch_pose_images=[frame[2] for frame in frames]
    pose_image = pose_volume_image
    if include_batch_data:
        batch_json=[]
        for index,(frame,entry) in enumerate(zip(frames,batch)):
            data=dict(frame[3])
            if include_diagnostics and depth_shading:
                diag=frame_diagnostics(data,pose,frame[2],entry,contacts,relative=bool(facing and not entry.get("absolute_current")))
                from .conditioning import conditioning_options
                mode,opacity=conditioning_options(options)
                data["valhalla_batch_diagnostics"]={**diag,"frame_index":index,"framing":entry.get("framing"),"conditioning_mode":mode,"skeleton_opacity":opacity*100}
            batch_json.append(json.dumps(data,separators=(",",":")))
        return (pose_image, json.dumps(payload,separators=(",",":")), payload, batch_pose_images, batch_json, volume_image, pose_volume_image)
    return (pose_image, json.dumps(payload,separators=(",",":")), payload, batch_pose_images, volume_image, pose_volume_image)


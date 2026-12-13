"""Conservative in-frame visibility estimates from the actual guide ellipsoids.

Uses the renderer's own ray intersections at bounded diagnostic resolution.
These are projected guide-mass areas, not visible skin, mesh normals or eye tracking.
"""
import numpy as np
from .anatomical_renderer import ellipsoid_front, perspective_front

LABELS={'head':'head and neck','chest':'chest','abdomen':'abdomen','pelvis':'pelvis','torso':'torso',
        **{side[0]+k:side+' '+v for side in ('right','left') for k,v in
           [('u','upper arm'),('f','forearm'),('h','hand'),('t','thigh'),('s','lower leg'),('foot','foot')]}}

def estimate_visibility(payload, resolution=128):
    p=payload.get('valhalla_camera_depth',{}).get('projection',{})
    masses=p.get('anatomical_masses')
    if masses is None:return []
    w,h=payload['canvas_width'],payload['canvas_height']; factor=min(1.,resolution/max(w,h))
    W,H=max(1,round(w*factor)),max(1,round(h*factor))
    scale=float(p['scale'])*factor; origin=np.asarray(p['origin'],float)*factor
    basis=np.asarray(p['basis'],float).reshape(3,3);pivot=np.asarray(p['pivot'],float)
    perspective=p.get('mode')=='perspective'; lens={**p,'origin':origin}
    if perspective:lens.update(distance=p['distance']*factor,focal_px=p['focal_px']*factor)
    buffers={}
    for i,person in enumerate(masses):
        torso_count=sum(m[3]=='torso' for m in person); torso_index=0
        for c,a,r,g in person:
            if g=='torso' and torso_count==3:
                g=('chest','abdomen','pelvis')[torso_index];torso_index+=1
            center=origin+scale*(basis@(np.asarray(c)-pivot)); axes=basis@np.asarray(a); radii=scale*np.asarray(r)
            hit=perspective_front(center,axes,radii,W,H,lens) if perspective else ellipsoid_front(center,axes,radii,W,H)
            if hit is None:continue
            roi,mask,z=hit
            if not mask.any():continue
            buf=buffers.setdefault((i,g),np.full((H,W),-np.inf))
            target=buf[roi];np.maximum(target,np.where(mask,z,-np.inf),out=target)
    result=[{} for _ in masses]
    if not buffers:return result
    nearest=np.maximum.reduce(list(buffers.values())); tol=max(1e-5,scale*.001)
    for (i,g),buf in buffers.items():
        mask=np.isfinite(buf); area=int(mask.sum())
        if area<8:continue # insufficient samples, not proof of invisibility
        visible=int((mask & (buf>=nearest-tol)).sum()); ratio=visible/area
        # Crop edges make out-of-frame visibility unknowable, not occlusion.
        clipped=bool(mask[0].any() or mask[-1].any() or mask[:,0].any() or mask[:,-1].any())
        result[i][g]={'samples':area,'visible_fraction':ratio,'touches_frame_edge':clipped}
    return result

def visibility_cues(regions):
    hidden=[];partial=[]
    for g,v in regions.items():
        if v['touches_frame_edge'] or g not in LABELS:continue
        f=v['visible_fraction']
        if f==0:hidden.append(LABELS[g])
        elif f<=.35:partial.append(LABELS[g])
    out=[]
    if hidden:out.append('In the simplified guide the following regions are fully overlapped by nearer geometry: '+', '.join(hidden)+'. Preserve natural concealment rather than exposing or relocating them.')
    if partial:out.append('The simplified guide shows substantial occlusion of the '+', '.join(partial)+'. Keep the naturally exposed portions and original limb attachments.')
    return out

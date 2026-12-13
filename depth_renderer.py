"""Standalone camera-space RGB OpenPose guide (legacy diagnostic).
The active combined guide uses anatomical_renderer, with actual surface depth.
"""
import numpy as np
from .pose_core import EDGES, COLORS, LIMB_COLORS, EXTRAS


def render_depth_pose(payload):
    w,h=payload['canvas_width'],payload['canvas_height']
    rgb=np.zeros((h,w,3),np.float32)
    zbuf=np.full((h,w),-np.inf,np.float32)
    people=[]
    for person,row in zip(payload['people'],payload['valhalla_camera_depth']['rows']):
        coords={}
        for key in ['pose_keypoints_2d']+[k for k,_ in EXTRAS]:
            raw=person.get(key) or []
            for j,z in enumerate(row[key]):
                x,y,c=raw[3*j:3*j+3]
                if c>0: coords[f'{key}:{j}']=(x,y,z)
        graph=person.get('valhalla_custom',{})
        links=graph.get('links',[])
        linked={ref for edge in links for ref in edge}
        for q in graph.get('points',[]):
            ref='custom:'+str(q['id'])
            if ref in linked and q['point'][2]>0:
                coords[ref]=(*q['point'][:2],row['custom'][str(q['id'])])
        people.append((coords,links))
    zs=[p[2] for coords,_ in people for p in coords.values()]
    if not zs:return rgb
    lo,hi=min(zs),max(zs)
    span=hi-lo
    def stroke(a,b,color,r,base=1.,ellipse=False):
        if a is None or b is None:return
        ax,ay,az=a;bx,by,bz=b
        x0=max(0,int(np.floor(min(ax,bx)-r-1)));x1=min(w,int(np.ceil(max(ax,bx)+r+1)))
        y0=max(0,int(np.floor(min(ay,by)-r-1)));y1=min(h,int(np.ceil(max(ay,by)+r+1)))
        if x1<=x0 or y1<=y0:return
        yy,xx=np.ogrid[y0:y1,x0:x1];dx,dy=bx-ax,by-ay;length2=dx*dx+dy*dy
        if length2>1e-8:
            t=np.clip(((xx-ax)*dx+(yy-ay)*dy)/length2,0,1)
            if ellipse:
                along=((xx-ax)*dx+(yy-ay)*dy)/length2
                cross=((xx-ax)*dy-(yy-ay)*dx)/np.sqrt(length2)
                mask=(2*along-1)**2+(cross/r)**2<=1
            else:mask=(xx-ax-t*dx)**2+(yy-ay-t*dy)**2<=r*r
        else:
            t=1. if bz>az else 0.
            mask=(xx-ax)**2+(yy-ay)**2<=r*r
        z=az+(bz-az)*t
        near=np.clip((z-lo)/span,0,1) if span>1e-6 else 1.
        brightness=base*(.40+.60*near)
        region=zbuf[y0:y1,x0:x1]; update=mask & (z>=region)
        region[update]=np.broadcast_to(z,region.shape)[update]
        colors=np.broadcast_to(np.asarray(color,np.float32)/255*np.asarray(brightness)[...,None],(*region.shape,3))
        rgb[y0:y1,x0:x1][update]=colors[update]
    for coords,links in people:
        def split(a,b):
            return any(ref.startswith('custom:') and any(ref in edge and a in edge for edge in links) and any(ref in edge and b in edge for edge in links) for ref in coords)
        def line(a,b,color,r,base=1.,ellipse=False):
            if not split(a,b):stroke(coords.get(a),coords.get(b),color,r,base,ellipse)
        def dot(ref,color,r):
            p=coords.get(ref);stroke(p,p,color,r)
        body='pose_keypoints_2d:'
        for (i,j),color in zip(EDGES,LIMB_COLORS):line(body+str(i),body+str(j),color,4,.85,True)
        for i,color in enumerate(COLORS):dot(body+str(i),color,4)
        for ref in coords:
            if ref.startswith('face_keypoints_2d:'):dot(ref,(255,255,255),2)
        for key in ('hand_left_keypoints_2d','hand_right_keypoints_2d'):
            prefix=key+':'
            for finger in range(5):
                chain=[0]+list(range(1+finger*4,5+finger*4))
                for i,j in zip(chain,chain[1:]):line(prefix+str(i),prefix+str(j),COLORS[(finger*3)%len(COLORS)],1)
            for ref in coords:
                if ref.startswith(prefix):dot(ref,(0,0,255),2)
        for key,anchor in EXTRAS[-2:]:
            for ref in coords:
                if ref.startswith(key+':'):
                    line(body+str(anchor),ref,(90,210,210),1);dot(ref,(90,210,210),2)
        for a,b in links:
            ref=a if a.startswith(body) else b
            color=COLORS[int(ref.split(':')[1])] if ref.startswith(body) else (170,205,225)
            stroke(coords.get(a),coords.get(b),color,2.5)
            for ref in (a,b):
                if ref.startswith('custom:'):dot(ref,color,3)
    return rgb


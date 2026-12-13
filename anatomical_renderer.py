"""Orthographic and pinhole anatomical surface renderer, based on pose_sketch.js.

Each ellipsoid is defined in canonical XYZ, then transformed into camera
space. A ray/ellipsoid intersection determines the actual front surface
per pixel. OpenPose strokes are projected onto their own visible anatomical
surface (semantic owner), never added to the gray image. CPU / NumPy only.
"""
import numpy as np
import math
from .pose_core import EDGES, COLORS, LIMB_COLORS, EXTRAS

BODY = 'pose_keypoints_2d'


def unit(v, fallback=(0.,1.,0.)):
    if v is not None:
        n = np.linalg.norm(v)
        if n > 1e-8:
            return np.asarray(v) / n
    return np.asarray(fallback, dtype=float)


def mid(a,b):
    return (a+b)*.5 if a is not None and b is not None else (a if a is not None else b)


def basis(axis, preferred=(1.,0.,0.)):
    y=unit(axis); alt=np.asarray(preferred,dtype=float)
    alt=unit(alt,(1,0,0))
    if abs(y@alt)>.94:
        alt=np.eye(3)[np.argmin(np.abs(y))]
    x=unit(alt-y*(alt@y),(1,0,0)); z=unit(np.cross(x,y),(0,0,1))
    return np.column_stack((x,y,z))


def coordinates(payload, *, camera_space=False):
    meta=payload.get('valhalla_camera_depth',{});rows=meta.get('rows',[])
    proj=meta.get('projection',{})
    def xyz(x,y,z):
        if camera_space and proj.get('mode')=='perspective':
            ox,oy,oz=proj['origin']; k=(proj['distance']-(z-oz))/proj['focal_px']
            return np.array([ox+(x-ox)*k,oy+(y-oy)*k,z],float)
        return np.array([x,y,z],float)
    for i,person in enumerate(payload['people']):
        row=rows[i] if i<len(rows) else {}
        coords={}
        for key in [BODY]+[k for k,_ in EXTRAS]:
            raw=person.get(key) or []; depths=row.get(key) or []
            for j in range(len(raw)//3):
                x,y,c=raw[j*3:j*3+3]
                if c>0: coords[f'{key}:{j}']=xyz(x,y,depths[j] if j<len(depths) else 0.)
        graph=person.get('valhalla_custom',{})
        links=graph.get('links',[]); linked={r for e in links for r in e}
        for q in graph.get('points',[]):
            ref='custom:'+str(q['id'])
            if ref in linked and q['point'][2]>0:
                coords[ref]=xyz(*q['point'][:2],row.get('custom',{}).get(str(q['id']),0.))
        yield coords,links


def edge_group(i,j):
    pair=frozenset((i,j))
    for group,edges in [('head',[(0,1),(14,0),(14,16),(15,0),(15,17)]),
                        ('torso',[(1,2),(1,5),(1,8),(1,11)]),
                        ('ru',[(2,3)]),('rf',[(3,4)]),('lu',[(5,6)]),('lf',[(6,7)]),
                        ('rt',[(8,9)]),('rs',[(9,10)]),('lt',[(11,12)]),('ls',[(12,13)])]:
        if pair in map(frozenset,edges):return group
    return 'torso'


JOINT_GROUPS={0:('head',),1:('head','torso'),2:('torso','ru'),3:('ru','rf'),4:('rf','rh'),5:('torso','lu'),6:('lu','lf'),7:('lf','lh'),8:('torso','rt'),9:('rt','rs'),10:('rs','rfoot'),11:('torso','lt'),12:('lt','ls'),13:('ls','lfoot'),14:('head',),15:('head',),16:('head',),17:('head',)}


def build_geometry(coords, links, height, width=100):
    """Port of the anatomical masses in frontend pose_sketch.js (width=100).
    All radii and lengths are in the canonical frame, not screen bounds.
    Returns center, orthonormal axes, radii, anatomical owner.
    """
    masses=[]
    p=lambda j:coords.get(f'{BODY}:{j}')
    neck,sr,sl,hr,hl=map(p,(1,2,5,8,11)); shoulders=mid(sr,sl)
    if shoulders is None: shoulders=neck
    hips=mid(hr,hl)
    down=unit(hips-shoulders if shoulders is not None and hips is not None else None)
    lateral=unit(sl-sr if sr is not None and sl is not None else None,(1,0,0))
    axes=basis(down,lateral)
    span=max(height*.055,np.linalg.norm(sl-sr) if sr is not None and sl is not None else height*.18)
    hipwidth=np.linalg.norm(hl-hr) if hr is not None and hl is not None else span*.56
    length=max(span*.8,np.linalg.norm(hips-shoulders) if shoulders is not None and hips is not None else height*.22)
    def mass(center,axes,radii,owner,joint=False):
        if center is not None and min(radii)>0:
            factor=width/100.
            masses.append((center,axes,np.asarray(radii)*[factor,factor if joint else 1.,factor],owner))
    def segment(a,b,r,depth,owner,extend=.6):
        if a is None or b is None:return
        mass(mid(a,b),basis(b-a,lateral),(r,max(r,np.linalg.norm(b-a)/2+r*extend),depth),owner)
    def bone(i,j,r,d,owner):
        a,b=p(i),p(j)
        if a is None or b is None:return
        A,B=f'{BODY}:{i}',f'{BODY}:{j}'
        bend=next((v for k,v in coords.items() if k.startswith('custom:') and all(any(k in e and ref in e for e in links) for ref in (A,B))),None)
        if bend is not None:segment(a,bend,r,d,owner);segment(bend,b,r,d,owner)
        else:segment(a,b,r,d,owner)
    if shoulders is not None and hips is not None:
        delta=hips-shoulders
        mass(shoulders+delta*.25,axes,(span*.46,length*.39,span*.24),'torso')
        mass(shoulders+delta*.59,axes,(span*.29,length*.28,span*.19),'torso')
        mass(shoulders+delta*.94,axes,(max(hipwidth*.65,span*.45),length*.23,span*.27),'torso')
    hp=[p(i) for i in (0,14,15,16,17) if p(i) is not None]
    if hp:
        head=np.mean(hp,axis=0); up=unit(head-neck if neck is not None else None,-down)
        center=head+up*span*.085
        mass(center,basis(up,lateral),(span*.245,span*.36,span*.27),'head')
        segment(neck,center-up*span*.22,span*.095,span*.11,'head')
    for side,s,e,w,h,k,a in [('right',2,3,4,8,9,10),('left',5,6,7,11,12,13)]:
        c=side[0]; bone(s,e,span*.135,span*.12,c+'u');bone(e,w,span*.10,span*.085,c+'f')
        for j,r,owner in [(s,.145,c+'u'),(e,.095,c+'f'),(w,.07,c+'f'),(k,.12,c+'s'),(a,.075,c+'s')]:
            mass(p(j),axes,(span*r,)*3,owner,True)
        bone(h,k,span*.205,span*.17,c+'t');bone(k,a,span*.125,span*.115,c+'s')
        hand=lambda j:coords.get(f'hand_{side}_keypoints_2d:{j}')
        wrist=hand(0) if hand(0) is not None else p(w)
        palm=hand(9) if hand(9) is not None else hand(5)
        if wrist is not None:
            if palm is None: palm=wrist+unit(wrist-p(e) if p(e) is not None else None,down)*span*.14
            segment(wrist,palm,span*.081,span*.048,c+'h')
            for f in range(5):
                last=wrist if f==0 else palm
                for j in range(1+f*4,5+f*4):
                    q=hand(j)
                    if q is not None:segment(last,q,span*(.025 if f==0 else .020),span*.018,c+'h');last=q
        ankle=p(a); toe=mid(coords.get(f'foot_{side}_keypoints_2d:0'),coords.get(f'foot_{side}_keypoints_2d:1'))
        heel=coords.get(f'foot_{side}_keypoints_2d:2')
        if ankle is not None:
            shin=unit(ankle-p(k) if p(k) is not None else None,down)
            pelvic_right=unit(hr-hl if hr is not None and hl is not None else -lateral,(-1,0,0))
            front=unit(np.cross(shin,pelvic_right),(0,0,1))
            if shin[1]>.90:front=unit([front[0],0,front[2]],front)
            segment(ankle if heel is None else heel,toe if toe is not None else ankle+front*span*.20,span*.09,span*.07,c+'foot')
            if heel is not None:segment(ankle,heel,span*.075,span*.07,c+'foot')
    return masses,span


def geometry_from_pose(pose, options=None):
    """Build immutable-in-use canonical masses once, from original landmarks.

    Keep masses even if their joint centers later fall outside the image.
    Serialize numeric lists so pose_data can reproduce the identical render.
    """
    options=options or {}
    widths=options.get("widths",[])
    if not isinstance(widths,list):widths=[]
    result=[]
    for pi,(body,depths,extras,offsets,custom) in enumerate(pose[2]):
        coords={f'{BODY}:{j}':np.array([x,y,depths[j]]) for j,(x,y,c) in enumerate(body) if c>0}
        for key,anchor in EXTRAS:
            for j,(x,y,c) in enumerate(extras[key]):
                if c>0:coords[f'{key}:{j}']=np.array([x,y,depths[anchor]+offsets[key][j]])
        links=custom['links']; linked={r for e in links for r in e}
        for q in custom['points']:
            ref='custom:'+str(q['id'])
            if ref in linked:coords[ref]=np.array([q['x'],q['y'],q['z']])
        width=widths[pi] if pi<len(widths) else 100
        width=max(75,min(170,width)) if type(width) in (int,float) and math.isfinite(width) else 100
        masses,_=build_geometry(coords,links,pose[1],width)
        result.append([[c.tolist(),a.tolist(),r.tolist(),g] for c,a,r,g in masses])
    reference=options.get("volume_reference")
    if reference is not None:
        from .pose_core import parse_pose
        # Same landmark topology and mass ordering are mandatory; do not
        # silently apply a hand radius to an unrelated newly added landmark.
        old=parse_pose(reference)
        def signature(p):
            return [([v[2]>0 for v in b],{k:[v[2]>0 for v in a] for k,a in e.items()},[q['id'] for q in c['points']],c['links']) for b,z,e,o,c in p[2]]
        if signature(old)!=signature(pose):raise ValueError("Volume Lock: unlock before changing pose topology")
        locked=geometry_from_pose(old,{"widths":options.get("locked_widths",[])})
        for now,prior in zip(result,locked):
            if [m[3] for m in now]!=[m[3] for m in prior]:raise ValueError("Volume Lock: anatomical mass topology changed")
            for m,ref in zip(now,prior):m[2]=ref[2]
    return result


def ellipsoid_front(center, axes, radii, width,height):
    """Exact front intersection of orthographic rays with solid ellipsoid.
    Covariance Q = A diag(r^2) A^T. Conditional Z at each XY is an interval.
    Returns cropped slices, valid mask and near surface (positive Z nearer).
    """
    q=(axes*radii**2)@axes.T
    x,y,z=center
    rx,ry=np.sqrt(np.maximum(np.diag(q)[:2],0))
    x0=max(0,math.floor(x-rx-1));x1=min(width,math.ceil(x+rx+1))
    y0=max(0,math.floor(y-ry-1));y1=min(height,math.ceil(y+ry+1))
    if x0>=x1 or y0>=y1:return None
    u,v=np.meshgrid(np.arange(x0,x1,dtype=float)-x,np.arange(y0,y1,dtype=float)-y)
    inv=np.linalg.inv(q[:2,:2]); slope=q[2,:2]@inv
    radial=inv[0,0]*u*u+2*inv[0,1]*u*v+inv[1,1]*v*v
    residual=max(0.,q[2,2]-slope@q[:2,2]); mask=radial<=1.
    front=z+slope[0]*u+slope[1]*v+np.sqrt(residual*np.maximum(0.,1.-radial))
    return (slice(y0,y1),slice(x0,x1)),mask,front


def perspective_front(center,axes,radii,width,height,projection):
    """Ray/ellipsoid intersections for a pinhole camera, in camera-space units.
    Conservative projected bounds limit work; nearest positive ray root wins.
    """
    origin=np.asarray(projection['origin'],float)
    D=float(projection['distance']); f=float(projection['focal_px'])
    c=np.asarray(center)-origin
    q=(axes*radii**2)@axes.T
    rx,ry,rz=np.sqrt(np.maximum(np.diag(q),0.))
    near=D-c[2]-rz;far=D-c[2]+rz
    if near<=1e-7:return None  # sphere-framed camera is always outside geometry
    def bounds(v,r,o,limit):
        candidates=[o+f*n/d for n in (v-r,v+r) for d in (near,far)]
        return max(0,math.floor(min(candidates)-1)),min(limit,math.ceil(max(candidates)+1))
    x0,x1=bounds(c[0],rx,origin[0],width);y0,y1=bounds(c[1],ry,origin[1],height)
    if x0>=x1 or y0>=y1:return None
    u,v=np.meshgrid((np.arange(x0,x1)-origin[0])/f,(np.arange(y0,y1)-origin[1])/f)
    inv=np.linalg.inv(q); o=np.array([0.,0.,D])-c; k=inv@o
    A=inv[0,0]*u*u+2*inv[0,1]*u*v+inv[1,1]*v*v-2*inv[0,2]*u-2*inv[1,2]*v+inv[2,2]
    B=k[0]*u+k[1]*v-k[2];C=o@k-1.
    disc=B*B-A*C
    t=(-B-np.sqrt(np.maximum(0.,disc)))/A
    mask=(disc>=0)&(t>0)
    return (slice(y0,y1),slice(x0,x1)),mask,origin[2]+D-t


def _paint_surface(zbuf,owners,center,axes,radii,owner,projection=None):
    hit=perspective_front(center,axes,radii,zbuf.shape[1],zbuf.shape[0],projection) if projection and projection.get('mode')=='perspective' else ellipsoid_front(center,axes,radii,zbuf.shape[1],zbuf.shape[0])
    if hit is None:return
    roi,mask,z=hit; local=zbuf[roi]; visible=mask & (z>=local)
    local[visible]=z[visible];owners[roi][visible]=owner


def render_anatomical(payload):
    """Return volume + combined RGB arrays. Shared surface depth/owner buffer.
    Skeleton pigment on its own visible surface replaces RGB, never adds it.
    For missing body masses, thin 3D strokes can still appear in empty space.
    """
    w,h=payload['canvas_width'],payload['canvas_height']
    zbuf=np.full((h,w),-np.inf,np.float32);owners=np.zeros((h,w),np.int32)
    meta=payload.get('valhalla_camera_depth',{}); projection=meta.get('projection',{})
    matrix=np.asarray(projection.get('basis',np.eye(3)),float).reshape(3,3)
    scale=float(projection.get('scale',1.)); origin=np.asarray(projection.get('origin',[w/2,h/2,0]),float)
    height=float(projection.get('canonical_height',h))
    groups={}; people=list(coordinates(payload,camera_space=True)); face_visible=[]
    def gid(pi,g):
        key=(pi,g)
        if key not in groups:groups[key]=len(groups)+1
        return groups[key]
    canonical_masses=projection.get('anatomical_masses')
    pivot=np.asarray(projection.get('pivot',[0.,0.,0.]),float)
    for pi,(coords,links) in enumerate(people):
        if canonical_masses is not None:
            masses=[(np.asarray(c)-pivot,np.asarray(a),np.asarray(r),g) for c,a,r,g in canonical_masses[pi]]
        else:
            # Backward compatibility for already-exported camera-depth JSON.
            canonical={k:matrix.T@((v-origin)/scale) for k,v in coords.items()}
            masses,_=build_geometry(canonical,links,height)
        for c,a,r,g in masses:
            _paint_surface(zbuf,owners,origin+scale*(matrix@c),matrix@a,scale*r,gid(pi,g),projection)
        nose=coords.get(f'{BODY}:0'); ears=mid(coords.get(f'{BODY}:16'),coords.get(f'{BODY}:17'))
        face_visible.append(nose is None or ears is None or nose[2]>=ears[2]-1e-4)
    covered=np.isfinite(zbuf); volume=np.zeros((h,w,3),np.float32)
    all_z=[v[2] for coords,_ in people for v in coords.values()]
    lo=min(all_z,default=0.);hi=max(all_z,default=1.)
    if covered.any():
        lo=min(lo,float(zbuf[covered].min()));hi=max(hi,float(zbuf[covered].max()))
    def shade(z):return .35+.65*np.clip((z-lo)/max(hi-lo,1e-6),0.,1.) if projection.get("shading",True) and hi-lo>1e-6 else np.ones_like(z)
    volume[covered]=(.82*shade(zbuf[covered]))[:,None]
    from .conditioning import conditioning_options
    mode,opacity=conditioning_options(projection)
    if mode=="volume_only" or opacity==0: return volume,volume.copy()
    combined=volume.copy()
    # Freeze surface ownership. Use one working depth buffer for actual
    # visibility, with a tiny bias for pigment applied to the visible surface.
    surface=zbuf.copy(); pigment_depth=np.full((h,w),-np.inf,np.float32)
    def stroke(a,b,color,r,allowed):
        if a is None or b is None:return
        d=b-a; length=np.linalg.norm(d)
        radii=np.array([r,max(r,length/2+r*.6),r])
        hit=perspective_front(mid(a,b),basis(d),radii,w,h,projection) if projection.get('mode')=='perspective' else ellipsoid_front(mid(a,b),basis(d),radii,w,h)
        if hit is None:return
        roi,mask,z=hit; own=owners[roi]; surf=surface[roi]
        # Anatomy-aware decal: only on its own visible mass or if the
        # skeleton really is in front of the surface. Other parts occlude it.
        on_own=np.isin(own,allowed) & (own>0)
        visible=mask & (on_own | (z>=surf))
        # On-own pigment shares the surface depth; ties use actual bone
        # depth so frontmost strokes win within a single anatomical mass.
        effective=np.where(on_own,np.maximum(z,surf),z)
        region=zbuf[roi]; tie=pigment_depth[roi]
        update=visible & ((effective>region+1e-4)|((effective>=region-1e-4)&(z>=tie)))
        if not update.any():return
        region[update]=effective[update];tie[update]=z[update]
        strength=np.maximum(.55,shade(effective[update]))
        pigment=np.asarray((230,230,230) if mode=="neutral_combined" else color,dtype=np.float32)/255.
        painted=pigment[None,:]*strength[:,None]
        # Blend against the original surface, not previous overlapping strokes.
        # This prevents opacity accumulating at joints or repeated edges.
        combined[roi][update]=painted if opacity==1 else (1-opacity)*volume[roi][update]+opacity*painted
    for pi,(coords,links) in enumerate(people):
        def line(a,b,color,r,gs,skip_split=True):
            if skip_split and any(k.startswith('custom:') and all(any(k in e and ref in e for e in links) for ref in (a,b)) for k in coords):return
            stroke(coords.get(a),coords.get(b),color,r,[gid(pi,g) for g in gs])
        for (i,j),color in zip(EDGES,LIMB_COLORS):
            if (i>=14 or j>=14 or i==0) and not face_visible[pi]:continue
            line(f'{BODY}:{i}',f'{BODY}:{j}',color,3.,(edge_group(i,j),))
        for i,col in enumerate(COLORS):
            if (i==0 or i>=14) and not face_visible[pi]:continue
            ref=f'{BODY}:{i}';line(ref,ref,col,4.,JOINT_GROUPS[i],False)
        for ref in coords:
            if ref.startswith('face_keypoints_2d:') and face_visible[pi]:line(ref,ref,(255,255,255),1.6,('head',),False)
        for side,anchor in [('left',13),('right',10)]:
            c=side[0];key=f'hand_{side}_keypoints_2d:'
            for f in range(5):
                chain=[0]+list(range(1+f*4,5+f*4))
                for i,j in zip(chain,chain[1:]):line(key+str(i),key+str(j),COLORS[(f*3)%len(COLORS)],1.,(c+'h',))
            for ref in coords:
                if ref.startswith(key):line(ref,ref,(0,0,255),1.7,(c+'h',),False)
                if ref.startswith(f'foot_{side}_keypoints_2d:'):
                    line(f'{BODY}:{anchor}',ref,(90,210,210),1.2,(c+'foot',));line(ref,ref,(90,210,210),1.7,(c+'foot',),False)
        for a,b in links:
            ref=a if a.startswith(BODY+':') else b
            idx=int(ref.split(':')[1]) if ref.startswith(BODY+':') else None
            gs=JOINT_GROUPS[idx] if idx is not None else ()
            col=COLORS[idx] if idx is not None else (170,205,225)
            # Custom bends inherit the owner of the two linked body anchors.
            for custom in (a,b):
                if custom.startswith('custom:'):
                    ends=[int(other.split(':')[1]) for edge in links if custom in edge for other in edge if other.startswith(BODY+':')]
                    if len(ends)==2:gs=(edge_group(*ends),)
            line(a,b,col,2.5,gs,False)
            for ref in (a,b):
                if ref.startswith('custom:'):line(ref,ref,col,3.,gs,False)
    return volume,combined

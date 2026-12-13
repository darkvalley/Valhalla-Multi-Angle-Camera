// Canonical, directed anatomical selection. Never follow an undirected
// skeleton backwards from a wrist/knee into the shoulder, torso or other limb.
import {BODY,GROUPS,EXTRAS,FACE_CONTOURS,posePoint,pointDepth} from "./pose_core.js";
import {CUSTOM,ref,graphRow} from "./pose_graph.js";
import {inverseDelta,cameraBasis,multiply,transpose,transform} from "./pose_rotation.js";
import {groundY,snapDelta} from "./pose_ground.js";

export const selectionId=(pi,key,j)=>pi+"|"+ref(key,j);
export function splitSelection(id){
  const [pi,r]=id.split("|"),[key,j]=r.split(":");
  return {pi:Number(pi),key,j:Number(j)};
}
const split=r=>{const [key,j]=r.split(":");return {key,j:Number(j)};};
const FACE="face_keypoints_2d",HAND_R="hand_right_keypoints_2d",HAND_L="hand_left_keypoints_2d",FOOT_R="foot_right_keypoints_2d",FOOT_L="foot_left_keypoints_2d";
const children={1:[0,2,5,8,11],0:[14,15],2:[3],3:[4],5:[6],6:[7],8:[9],9:[10],11:[12],12:[13],14:[16],15:[17]};
const anchorByGroup=new Map(EXTRAS);
const range=(start,end)=>Array.from({length:Math.max(0,end-start+1)},(_,i)=>start+i);
function canonicalBranch(key,j){
  const refs=new Set();
  function addBody(n){
    refs.add(ref(BODY,n));
    for(const child of children[n]||[])addBody(child);
    const detail={4:HAND_R,7:HAND_L,10:FOOT_R,13:FOOT_L,0:FACE}[n];
    if(detail)for(const d of range(0,detail===FACE?69:detail.startsWith("hand")?20:2))refs.add(ref(detail,d));
    // Eye/ear branches are limited to that side's facial detail.
    const facial={14:[...range(17,21),...range(36,41),68],15:[...range(22,26),...range(42,47),69],16:[0],17:[16]}[n]||[];
    for(const d of facial)refs.add(ref(FACE,d));
  }
  if(key===BODY)addBody(j);
  else if(key===HAND_R||key===HAND_L){
    if(j===0)addBody(anchorByGroup.get(key));
    else if(j>=1&&j<=20){const end=4+4*Math.floor((j-1)/4);for(const n of range(j,end))refs.add(ref(key,n));}
  }else if(key===FACE){
    // Closed eye/lip rings have no single terminal; select the entire ring.
    const contour=FACE_CONTOURS.find(([a,b])=>j>=a&&j<=b);
    if(contour)for(const n of range(contour[2]?contour[0]:j,contour[1]))refs.add(ref(key,n));
    else refs.add(ref(key,j));
  }else if(key===FOOT_R||key===FOOT_L)refs.add(ref(key,j));
  return refs;
}
export function landmarkXYZ(pose,pi,key,j){
  if(!pose.people[pi])return null;
  if(key===CUSTOM){const p=graphRow(pose,pi).points.find(q=>q.id===j);return p?[p.x,p.y,p.z]:null;}
  const p=posePoint(pose.people[pi],j,key);
  return p[2]>0?[p[0],p[1],pointDepth(pose,pi,key,j)]:null;
}
export function personSelection(pose,pi){
  const p=pose.people[pi];if(!p)return [];
  const ids=[];
  for(const {key} of GROUPS)for(let j=0;j<(p[key]?.length||0)/3;j++)if(p[key][j*3+2]>0)ids.push(selectionId(pi,key,j));
  for(const q of graphRow(pose,pi).points)ids.push(selectionId(pi,CUSTOM,q.id));
  return ids;
}
// Include every existing landmark, regardless of the visible detail filter.
export function poseSelection(pose){
  return pose.people.flatMap((_,pi)=>personSelection(pose,pi));
}

// Ground the entire scene with one vertical displacement in canonical
// coordinates. Never ground people independently, rescale limbs, or use
// projected screen Y: the ground grid shares the canonical coordinate system.
export function groundEntirePose(pose){
  const members=poseSelection(pose).map(id=>{
    const {pi,key,j}=splitSelection(id);
    return {pi,key,j,y:landmarkXYZ(pose,pi,key,j)[1]};
  });
  if(!members.length)return null;
  let lowest=-Infinity,highest=Infinity;
  for(const {y} of members){lowest=Math.max(lowest,y);highest=Math.min(highest,y);}
  const floor=groundY(pose),delta=floor-lowest;
  if(delta===0)return 0;
  // Custom points are normalized to canvas bounds on commit. Refuse an
  // impossible fit before mutating anything rather than clipping the shape.
  if(highest+delta < -1e-8)throw Error("Pose is taller than its canvas; cannot ground without changing its shape");
  for(const {pi,key,j,y} of members){
    const next=y===lowest?floor:Math.max(0,y+delta);
    if(key===CUSTOM)graphRow(pose,pi).points.find(q=>q.id===j).y=next;
    else pose.people[pi][key][j*3+1]=next;
  }
  return delta;
}
export function selectionExists(pose,id){
  const {pi,key,j}=splitSelection(id);return landmarkXYZ(pose,pi,key,j)!==null;
}
// Explicit user-added bends and terminal chains are undirected in OpenPose.
// Inspect whole custom components and their real canonical boundary anchors;
// do not let an extra cross-link between unrelated limbs select both sides.
function customComponents(pose,pi){
  const row=graphRow(pose,pi),ids=new Set(row.points.map(p=>ref(CUSTOM,p.id))),adj=new Map();
  const valid=r=>{const {key,j}=split(r);return key===CUSTOM?ids.has(r):Boolean(landmarkXYZ(pose,pi,key,j));};
  for(const [a,b] of row.links)if(valid(a)&&valid(b)){
    if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);adj.get(a).push(b);adj.get(b).push(a);
  }
  const seen=new Set(),components=[];
  for(const id of ids){
    if(seen.has(id))continue;
    const points=new Set([id]),anchors=new Set(),queue=[id];seen.add(id);
    for(let i=0;i<queue.length;i++)for(const r of adj.get(queue[i])||[]){
      if(ids.has(r)){if(!seen.has(r)){seen.add(r);points.add(r);queue.push(r);}}
      else anchors.add(r);
    }
    components.push({points,anchors,adj});
  }
  return components;
}
export function distalRefs(pose,pi,key,j){
  if(!landmarkXYZ(pose,pi,key,j))return [];
  const root=ref(key,j),components=customComponents(pose,pi);
  let selected=key===CUSTOM?new Set([root]):canonicalBranch(key,j);
  if(key===CUSTOM){
    const c=components.find(c=>c.points.has(root));
    if(c){
      if(!c.anchors.size){for(const r of c.points)selected.add(r);}
      else{
        // Determine the proximal anchors using the known anatomical direction.
        // For a detached/ambiguous multi-anchor graph, do not cross into an
        // unrelated side; only the terminal custom branch is selected.
        const branches=new Map([...c.anchors].map(r=>{const {key,j}=split(r);return [r,canonicalBranch(key,j)];}));
        const proximal=[...c.anchors].filter(r=>![...c.anchors].some(a=>a!==r&&branches.get(a).has(r)&&!branches.get(r).has(a)));
        const distance=new Map(proximal.map(r=>[r,0])),queue=[...proximal];
        for(let i=0;i<queue.length;i++)for(const n of c.adj.get(queue[i])||[]){
          if(c.points.has(n)&&!distance.has(n)){distance.set(n,distance.get(queue[i])+1);queue.push(n);}
        }
        const walk=[root];
        for(let i=0;i<walk.length;i++){
          const a=walk[i];
          for(const n of c.adj.get(a)||[]){
            if(c.points.has(n)&&!selected.has(n)&&(distance.get(n)??0)>(distance.get(a)??0)){
              selected.add(n);walk.push(n);
            }else if(c.anchors.has(n)&&!proximal.includes(n)){
              for(const r of branches.get(n))selected.add(r);
            }
          }
        }
      }
    }
  }
  for(const c of components){
    // A branch belongs to the selected anatomy only if all of its boundary
    // anchors belong to it. Do not select upstream or cross-body bridges.
    if(c.anchors.size&&[...c.anchors].every(a=>selected.has(a)))for(const r of c.points)selected.add(r);
  }
  return [...selected].filter(r=>{const {key,j}=split(r);return landmarkXYZ(pose,pi,key,j)!==null;});
}
export function distalSelection(pose,pi,key,j){return distalRefs(pose,pi,key,j).map(r=>pi+"|"+r);}

// One rigid delta in world space for an arbitrary set of points, including
// different people. Write each selected coordinate once, preserve all
// confidence scores and graph links, and constrain the entire group at floor.
export function translateSelection(pose,ids,du,dv,geometry,{snap=false,anchor=null,groundOnly=false}={}){
  if(!geometry||![du,dv].every(Number.isFinite))return [0,0,0];
  const members=[],chosen=new Set();
  for(const id of new Set(ids)){
    const {pi,key,j}=splitSelection(id),xyz=landmarkXYZ(pose,pi,key,j);
    if(xyz){members.push({id,pi,key,j,xyz});chosen.add(id);}
  }
  if(!members.length)return [0,0,0];
  const root=members.find(q=>q.id===anchor)||members[0];
  let delta=inverseDelta(geometry,du,dv,root.xyz);if(groundOnly)delta[1]=0;
  if(snap){const root=members.find(q=>q.id===anchor)||members[0];delta=snapDelta(pose,root.xyz,delta);}
  const maxDepth=Math.max(pose.canvas_width,pose.canvas_height),meta=pose.valhalla_pose;
  let fraction=1;
  function bound(value,d,lo,hi){
    // Respect an imported point already beyond the canvas without allowing
    // it to move even farther outside; don't snap/flatten the whole group.
    lo=Math.min(lo,value);hi=Math.max(hi,value);
    if(d>0)fraction=Math.min(fraction,(hi-value)/d);
    else if(d<0)fraction=Math.min(fraction,(lo-value)/d);
  }
  for(const {key,xyz} of members){
    bound(xyz[0],delta[0],0,pose.canvas_width-1);bound(xyz[1],delta[1],0,groundY(pose));
    if(key===BODY||key===CUSTOM)bound(xyz[2],delta[2],-maxDepth,maxDepth);
  }
  // Body anchors store detail Z relatively. Compensate for an anchor moving
  // without its hand/foot/face or a detail moving without its anchor, so
  // manual Ctrl-click really moves only selected points in 3D.
  const offsets=[];
  for(const pi of new Set(members.map(q=>q.pi)))for(const [key,body] of EXTRAS){
    const anchorMoved=chosen.has(selectionId(pi,BODY,body)),raw=pose.people[pi][key]||[];
    for(let j=0;j<raw.length/3;j++)if(raw[j*3+2]>0){
      const detailMoved=chosen.has(selectionId(pi,key,j)),sign=Number(detailMoved)-Number(anchorMoved);
      if(!sign)continue;
      const old=meta.detail_depths?.[pi]?.[key]?.[j]||0;
      bound(old,delta[2]*sign,-2*maxDepth,2*maxDepth);
      offsets.push({pi,key,j,old,sign});
    }
  }
  const d=delta.map(v=>v*Math.max(0,Math.min(1,fraction)));
  if(Math.hypot(...d)<1e-10)return [0,0,0];
  for(const {pi,key,j,xyz} of members){
    if(key===CUSTOM){const q=graphRow(pose,pi).points.find(q=>q.id===j);[q.x,q.y,q.z]=xyz.map((v,i)=>v+d[i]);continue;}
    const raw=pose.people[pi][key];raw[3*j]=xyz[0]+d[0];raw[3*j+1]=xyz[1]+d[1];
    if(key===BODY)meta.depths[pi][j]=xyz[2]+d[2];
  }
  if(Math.abs(d[2])>1e-10)for(const {pi,key,j,old,sign} of offsets){
    const rows=meta.detail_depths??=pose.people.map(()=>({}));
    while(rows.length<=pi)rows.push({});
    const row=rows[pi]??={},arr=row[key]??=[];
    while(arr.length<=j)arr.push(0);
    arr[j]=old+sign*d[2];
  }
  return d;
}

// A whole character (or scene) has no upstream anatomical joint. Rotate
// rigidly about the centroid of its actual 3D skeleton, not an arbitrary hip.
// Only complete-person selections may move to stay above the floor.
export function wholeRotationPivot(pose,ids){
  const chosen=new Set(ids),points=[],body=[];
  for(let pi=0;pi<pose.people.length;pi++){
    const all=personSelection(pose,pi),selected=all.filter(id=>chosen.has(id));
    if(selected.length&&selected.length!==all.length)return null;
    for(const id of selected){const {key,j}=splitSelection(id);const xyz=landmarkXYZ(pose,pi,key,j);points.push(xyz);if(key===BODY)body.push(xyz);}
  }
  if(points.length<2)return null;
  const center=body.length?body:points;
  return [0,1,2].map(k=>center.reduce((sum,q)=>sum+q[k],0)/center.length);
}

// Whole-body orbit is a rigid transform; the floor is a translation
// constraint, not an angular stop. Pad the canvas symmetrically in X and
// above the scene in Y only when needed, without rescaling any person.
// World X relative to the canvas center and Y relative to the floor stay
// unchanged for unselected people. Detail depths are recomputed exactly.
function rotateWhole(pose,members,pivot,geometry,{axis,angle,yaw,pitch,roll}){
  const b=geometry.basis,bt=transpose(b),rad=roll*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
  // Free horizontal drag turns about the vertical world axis even when
  // viewed from above/below. A tilted camera cannot tip the feet into Y=0.
  const horizontal=[b[0],0,b[2]],len=Math.hypot(...horizontal);
  const horizontalAxis=len>1e-8?horizontal.map(v=>v/len):[1,0,0];
  const m=axis?axisRotation(axis,angle):roll?multiply(multiply(bt,[c,-s,0,s,c,0,0,0,1]),b):
    multiply(axisRotation(horizontalAxis,-pitch),axisRotation([0,1,0],-yaw));
  const no={changed:false,limited:false,fraction:0};
  const moved=new Map([...members].map(([id,q])=>[id,transform(m,q.xyz.map((x,k)=>x-pivot[k])).map((x,k)=>x+pivot[k])]));
  if(![...members].some(([id,q])=>Math.hypot(...moved.get(id).map((v,k)=>v-q.xyz[k]))>1e-7))return no;
  const bottom=Math.max(...[...moved.values()].map(q=>q[1]));
  const originalBottom=Math.max(...[...members.values()].map(q=>q.xyz[1]));
  const lift=originalBottom>=groundY(pose)-1e-6?bottom-groundY(pose):Math.max(0,bottom-groundY(pose));
  for(const q of moved.values())q[1]-=lift;
  const all=poseSelection(pose).map(id=>{const {pi,key,j}=splitSelection(id);return {id,pi,key,j,xyz:moved.get(id)||landmarkXYZ(pose,pi,key,j)};});
  const oldW=pose.canvas_width,oldH=pose.canvas_height;
  const padX=Math.ceil(Math.max(0,...all.map(q=>Math.max(-q.xyz[0],q.xyz[0]-(oldW-1))))-1e-8);
  const padY=Math.ceil(Math.max(0,...all.map(q=>-q.xyz[1]))-1e-8);
  const maxDepth=Math.max(...all.map(q=>Math.abs(q.xyz[2])));
  const w=Math.max(oldW+2*padX,maxDepth>oldH+padY?Math.ceil(maxDepth):0),h=oldH+padY;
  if(w>2048||h>2048)return {...no,limited:true};
  const dx=(w-oldW)/2,meta=pose.valhalla_pose;
  pose.canvas_width=w;pose.canvas_height=h;
  const rows=meta.detail_depths??=pose.people.map(()=>({}));
  // First body/custom, then detail offsets relative to their new anchors.
  for(const {pi,key,j,xyz} of all){
    const x=xyz[0]+dx,y=xyz[1]+padY,z=xyz[2];
    if(key===CUSTOM){const q=graphRow(pose,pi).points.find(q=>q.id===j);Object.assign(q,{x,y,z});continue;}
    const raw=pose.people[pi][key];raw[3*j]=x;raw[3*j+1]=y;
    if(key===BODY)meta.depths[pi][j]=z;
  }
  for(const {pi,key,j,xyz} of all){
    if(key===BODY||key===CUSTOM)continue;
    const anchor=anchorByGroup.get(key),row=rows[pi]??={},arr=row[key]??=[];
    while(arr.length<=j)arr.push(0);
    arr[j]=xyz[2]-meta.depths[pi][anchor];
  }
  meta.fit_rotation=true;
  return {changed:true,limited:false,fraction:1};
}

// Rotate a selected branch rigidly around a real landmark, in the current
// screen-camera basis. No camera state, global pose matrix or confidence
// changes. Stop the complete rotation at the first floor/canvas/depth bound
// rather than clipping individual nodes or changing their mutual distances.
// Rodrigues axis-angle matrix in canonical pose coordinates.
function axisRotation([x,y,z],degrees){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),t=1-c;
  return [t*x*x+c,t*x*y-s*z,t*x*z+s*y,t*x*y+s*z,t*y*y+c,t*y*z-s*x,t*x*z-s*y,t*y*z+s*x,t*z*z+c];
}
export function rotateSelection(pose,ids,pivotId,geometry,{yaw=0,pitch=0,roll=0,axis=null,angle=0}={}){
  const no={changed:false,limited:false,fraction:0};
  if(!geometry?.basis||!pivotId||![yaw,pitch,roll,angle].every(Number.isFinite))return no;
  if(axis!==null){if(!Array.isArray(axis)||axis.length!==3||!axis.every(Number.isFinite)||Math.hypot(...axis)<1e-9)return no;const n=Math.hypot(...axis);axis=axis.map(v=>v/n);}
  const root=splitSelection(pivotId),pivot=landmarkXYZ(pose,root.pi,root.key,root.j);
  if(!pivot)return no;
  const members=new Map();
  for(const id of new Set(ids)){
    const {pi,key,j}=splitSelection(id),xyz=landmarkXYZ(pose,pi,key,j);
    if(xyz)members.set(id,{pi,key,j,xyz});
  }
  if(members.size<2||(axis?Math.abs(angle):Math.max(Math.abs(yaw),Math.abs(pitch),Math.abs(roll)))<1e-9)return no;
  const whole=wholeRotationPivot(pose,members.keys());
  if(whole)return rotateWhole(pose,members,whole,geometry,{yaw,pitch,roll,axis,angle});
  // Partial branches remain constrained by ground and canvas. One turn is
  // enough to detect every blocking point of a periodic rotation.
  yaw=Math.max(-360,Math.min(360,yaw));pitch=Math.max(-360,Math.min(360,pitch));roll=Math.max(-360,Math.min(360,roll));angle=Math.max(-360,Math.min(360,angle));
  const depth=Math.max(pose.canvas_width,pose.canvas_height),meta=pose.valhalla_pose;
  const details=[];
  for(const pi of new Set([...members.values()].map(q=>q.pi)))for(const [key,anchor] of EXTRAS){
    const anchorId=selectionId(pi,BODY,anchor),raw=pose.people[pi][key]||[];
    for(let j=0;j<raw.length/3;j++)if(raw[j*3+2]>0){
      const id=selectionId(pi,key,j);
      if(!members.has(id)&&!members.has(anchorId))continue;
      details.push({pi,key,j,id,anchorId,z:pointDepth(pose,pi,key,j),anchorZ:meta.depths[pi][anchor],old:meta.detail_depths?.[pi]?.[key]?.[j]||0});
    }
  }
  const b=geometry.basis,bt=transpose(b),eps=1e-8;
  const inside=(v,old,min,max)=>v>=Math.min(old,min)-eps&&v<=Math.max(old,max)+eps;
  function candidate(f){
    const rad=roll*f*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
    const m=axis?axisRotation(axis,angle*f):multiply(multiply(bt,multiply([c,-s,0,s,c,0,0,0,1],cameraBasis(yaw*f,pitch*f))),b),positions=new Map(),offsets=[];
    for(const [id,q] of members){
      const xyz=id===pivotId?[...pivot]:transform(m,q.xyz.map((x,k)=>x-pivot[k])).map((x,k)=>x+pivot[k]);
      if(!inside(xyz[0],q.xyz[0],0,pose.canvas_width-1)||!inside(xyz[1],q.xyz[1],0,groundY(pose))||
        ((q.key===BODY||q.key===CUSTOM)&&!inside(xyz[2],q.xyz[2],-depth,depth)))return null;
      positions.set(id,xyz);
    }
    for(const q of details){
      const offset=(positions.get(q.id)?.[2]??q.z)-(positions.get(q.anchorId)?.[2]??q.anchorZ);
      if(!inside(offset,q.old,-2*depth,2*depth))return null;
      offsets.push({...q,offset});
    }
    return {positions,offsets};
  }
  // Sample the motion path so a full turn cannot jump through the floor.
  const steps=Math.max(1,Math.ceil((axis?Math.abs(angle):Math.abs(yaw)+Math.abs(pitch)+Math.abs(roll))/3));
  let f=0,result=candidate(0),limited=false;
  for(let i=1;i<=steps;i++){
    const t=i/steps,next=candidate(t);
    if(next){f=t;result=next;continue;}
    limited=true;let lo=f,hi=t;
    for(let n=0;n<24;n++){const mid=(lo+hi)/2,q=candidate(mid);if(q){lo=mid;result=q;}else hi=mid;}
    f=lo;break;
  }
  if(!result||f<1e-7||![...members].some(([id,q])=>Math.hypot(...result.positions.get(id).map((v,k)=>v-q.xyz[k]))>1e-7))return {...no,limited};
  for(const [id,{pi,key,j}] of members){
    const xyz=result.positions.get(id);
    if(key===CUSTOM){const q=graphRow(pose,pi).points.find(q=>q.id===j);[q.x,q.y,q.z]=xyz;continue;}
    const raw=pose.people[pi][key];raw[3*j]=xyz[0];raw[3*j+1]=xyz[1];
    if(key===BODY)meta.depths[pi][j]=xyz[2];
  }
  for(const {pi,key,j,offset,old} of result.offsets){
    if(Math.abs(offset-old)<1e-10)continue;
    const rows=meta.detail_depths??=pose.people.map(()=>({}));
    while(rows.length<=pi)rows.push({});
    const row=rows[pi]??={},arr=row[key]??=[];
    while(arr.length<=j)arr.push(0);
    arr[j]=offset;
  }
  return {changed:true,limited,fraction:f};
}

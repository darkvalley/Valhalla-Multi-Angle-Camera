// Canonical adult dimensions are taken directly from the original Standing
// preset. Pixel coordinates are world units, not normalized canvas fractions.
import {BODY,GROUPS,EXTRAS,presetPose,normalizePose,pointDepth,setPointDepth} from "./pose_core.js";
import {graphRow} from "./pose_graph.js";
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,n)=>a.map(v=>v*n);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a),unit=(a,f=[0,1,0])=>norm(a)>1e-8?mul(a,1/norm(a)):f,mid=(a,b)=>mul(add(a,b),.5);
const standing=presetPose("standing");
export const MASTER=standing.people[0][BODY].reduce((a,v,i,r)=>{if(i%3===0)a.push([v,r[i+1],standing.valhalla_pose.depths[0][i/3]]);return a;},[]);
const length=(a,b)=>norm(sub(MASTER[a],MASTER[b]));
export const ADULT={unit:768,upperArm:length(2,3),forearm:length(3,4),thigh:length(8,9),shin:length(9,10),
  hipSpan:length(8,11),shoulderSpan:length(2,5),
  torso:norm(sub(mid(MASTER[8],MASTER[11]),mid(MASTER[2],MASTER[5]))),
  neck:norm(sub(MASTER[1],mid(MASTER[2],MASTER[5])))};
export const ADULT_SEGMENTS=[[2,3,ADULT.upperArm],[5,6,ADULT.upperArm],[3,4,ADULT.forearm],[6,7,ADULT.forearm],[8,9,ADULT.thigh],[11,12,ADULT.thigh],[9,10,ADULT.shin],[12,13,ADULT.shin],[2,5,ADULT.shoulderSpan],[8,11,ADULT.hipSpan]];
// A scene grows around its world geometry. Never shrink a rig to squeeze
// into the original 768-square preview. Preserve all relative XYZ offsets.
export function adultScene(groups,name,{scene=false,meta={},ground=true,custom=[]}={}){
  const all=groups.flatMap((g,pi)=>[...Object.values(g).flat().filter(Boolean).map(vec),...(custom[pi]?.points||[]).map(q=>[q.x,q.y,q.z])]);
  if(!all.length)throw Error("No pose landmarks");
  const lo=[0,1,2].map(i=>Math.min(...all.map(q=>q[i]))),hi=[0,1,2].map(i=>Math.max(...all.map(q=>q[i])));
  const w=Math.max(768,Math.ceil(hi[0]-lo[0]+30),Math.ceil(hi[2]-lo[2]+30)),h=Math.max(768,Math.ceil(hi[1]-lo[1]+16));
  if(w>2048||h>2048)throw Error("Adult pose exceeds the 2048-unit canvas; reduce person separation first.");
  const ox=w/2-(hi[0]+lo[0])/2,oz=-(hi[2]+lo[2])/2,oy=ground?h-1-hi[1]:h/2-(hi[1]+lo[1])/2;
  const people=[],depths=[],details=[];
  groups.forEach((g,pi)=>{
    const row={},z={};
    for(const {key} of GROUPS){const a=g[key]||[];row[key]=a.flatMap(q=>q?[q[0]+ox,q[1]+oy,q[3]??1]:[0,0,0]);z[key]=a.map(q=>q?q[2]+oz:0);}
    people.push(row);depths.push(z[BODY]);details.push(z);
  });
  const graph=custom.map(r=>({...r,points:r.points.map(q=>({...q,x:q.x+ox,y:q.y+oy,z:q.z+oz}))}));
  const p=normalizePose({canvas_width:w,canvas_height:h,people,valhalla_pose:{...meta,version:1,name,depths,detail_depths:undefined,custom_graph:graph.length?graph:undefined,ground_mode:scene?"scene":undefined}});
  details.forEach((g,pi)=>{for(const {key} of GROUPS)if(key!==BODY)g[key].forEach((z,j)=>{if(people[pi][key][j*3+2]>0)setPointDepth(p,pi,key,j,z);});});
  return {pose:p,offset:[ox,oy,oz]};
}
function rotateBetween(v,a,b){
  a=unit(a);b=unit(b);const n=cross(a,b),s=norm(n),c=Math.max(-1,Math.min(1,dot(a,b)));
  if(s<1e-8){if(c>0)return v;const ax=unit(cross(a,Math.abs(a[0])<.9?[1,0,0]:[0,1,0]));return sub(mul(ax,2*dot(v,ax)),v);}
  const ax=mul(n,1/s);return add(add(mul(v,c),mul(cross(ax,v),s)),mul(ax,dot(ax,v)*(1-c)));
}
const read=(p,pi,key,j)=>{const a=p.people[pi][key];return a[j*3+2]>0?[a[j*3],a[j*3+1],pointDepth(p,pi,key,j),a[j*3+2]]:null;};
const vec=q=>q.slice(0,3);
// Retarget the legacy hand-authored presets and opt-in custom copies.
// Preserve each limb direction, joint label, head pose and detail shape.
// Multi-person contact correction is not inferred for arbitrary user poses.
export function normalizeAdultPose(raw){
  const p=normalizePose(raw),groups=[],custom=[];
  p.people.forEach((person,pi)=>{
    const orig=Array.from({length:18},(_,j)=>read(p,pi,BODY,j));
    if(orig.some(q=>!q))throw Error("Adult normalization requires all 18 body joints per person.");
    const a=orig.map(vec),b=Array(18),hip=mid(a[8],a[11]),top=mid(a[2],a[5]),up=unit(sub(top,hip),[0,-1,0]);
    const hs=unit(sub(a[11],a[8]),[1,0,0]),ss=unit(sub(a[5],a[2]),[1,0,0]);
    b[8]=add(hip,mul(hs,-ADULT.hipSpan/2));b[11]=add(hip,mul(hs,ADULT.hipSpan/2));
    const shoulder=add(hip,mul(up,ADULT.torso));
    b[2]=add(shoulder,mul(ss,-ADULT.shoulderSpan/2));b[5]=add(shoulder,mul(ss,ADULT.shoulderSpan/2));
    b[1]=add(shoulder,mul(unit(sub(a[1],top),up),ADULT.neck));
    const oldHead=sub(a[0],a[1]),headLen=length(0,1);
    b[0]=add(b[1],mul(unit(oldHead,up),headLen));
    // Fit the head in its own local frame (including roll and yaw).
    const oldSide=unit(sub(a[17],a[16]),ss),oldAxis=unit(oldHead,up);
    const side=unit(sub(oldSide,mul(oldAxis,dot(oldSide,oldAxis))),ss),normal=unit(cross(side,oldAxis),[0,0,-1]);
    const baseAxis=unit(sub(MASTER[0],MASTER[1])),baseSide=[1,0,0],baseNormal=unit(cross(baseSide,baseAxis));
    for(const j of [14,15,16,17]){
      const v=sub(MASTER[j],MASTER[0]);b[j]=add(b[0],add(add(mul(side,dot(v,baseSide)),mul(oldAxis,dot(v,baseAxis))),mul(normal,dot(v,baseNormal))));
    }
    for(const [root,end,len] of ADULT_SEGMENTS.slice(0,8))b[end]=add(b[root],mul(unit(sub(a[end],a[root])),len));
    const g={[BODY]:b.map((q,j)=>[...q,orig[j][3]])};
    const parents={4:3,7:6,10:9,13:12,0:1};
    const move=(q,j)=>{
      const parent=parents[j],v=sub(q,a[j]);
      if(parent===undefined)return add(b[j],v);
      const old=sub(a[j],a[parent]),next=sub(b[j],b[parent]);
      return add(b[j],rotateBetween(mul(v,norm(next)/Math.max(1e-8,norm(old))),old,next));
    };
    for(const [key,j] of EXTRAS)g[key]=Array.from({length:person[key].length/3},(_,k)=>{const q=read(p,pi,key,k);return q?[...move(vec(q),j),q[3]]:null;});
    const row=graphRow(p,pi);
    custom.push({...row,points:row.points.map(q=>{const v=[q.x,q.y,q.z],j=a.reduce((best,n,i)=>norm(sub(v,n))<norm(sub(v,a[best]))?i:best,0);const [x,y,z]=move(v,j);return {...q,x,y,z};})});
    groups.push(g);
  });
  // A single common translation keeps the multi-person arrangement intact.
  return adultScene(groups,p.valhalla_pose.name,{scene:p.people.length>1,meta:p.valhalla_pose,custom}).pose;
}

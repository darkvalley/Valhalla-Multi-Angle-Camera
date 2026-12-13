import assert from "node:assert/strict";
import {BODY,GROUPS,presetPose,normalizePose,pointDepth,setPointDepth} from "../frontend_21542/v21542/pose_core.js";
import {applyRegionPreset,regionOptions,worldPoint,add,sub,mul,dot,cross,norm,unit} from "../frontend_21542/v21542/pose_presets.js";
import {detailPreviewData} from "../frontend_21542/v21542/pose_detail_gallery.js";
import {cameraBasis,transform,multiply} from "../frontend_21542/v21542/pose_rotation.js";
const T=1e-6,near=(a,b,m="numeric mismatch",tol=T)=>assert(Math.abs(a-b)<tol,m+": "+a+" != "+b);
const same=(a,b,m)=>a.forEach((v,i)=>near(v,b[i],m));
const pt=(p,j,key=BODY)=>worldPoint(p,0,key,j);
const dist=(a,b)=>norm(sub(a,b));
const angle=(u,v)=>Math.acos(Math.max(-1,Math.min(1,dot(unit(u),unit(v)))))*180/Math.PI;
const root=(p,k,j)=>[...p.people[0][k].slice(j*3,j*3+2),pointDepth(p,0,k,j)];
const rhs=(p,leg)=>unit(sub(pt(p,leg?8:2),pt(p,leg?11:5)));
const ground=(p)=>{for(const {key,count} of GROUPS)for(let j=0;j<count;j++){const q=pt(p,j,key);if(q)assert(q[0]>=-T&&q[0]<=p.canvas_width-1+T&&q[1]>=-T&&q[1]<=p.canvas_height-1+T&&Number.isFinite(q[2]));}};
function padded(kind="standing"){
  const p=presetPose(kind);p.canvas_width=p.canvas_height=1700;
  for(let i=0;i<18;i++){p.people[0][BODY][i*3]+=466;p.people[0][BODY][i*3+1]+=386;}
  return p;
}
function rotateRaw(p,basis,only=null,center=[850,820,0]){
  const source=structuredClone(p);
  for(const {key,count} of GROUPS){
    const points=[];
    for(let j=0;j<count;j++){
      const q=pt(source,j,key);if(!q||only&&!only.includes(j)&&key===BODY)continue;
      points.push([j,add(center,transform(basis,sub(q,center)))]);
    }
    for(const [j,q] of points){p.people[0][key][j*3]=q[0];p.people[0][key][j*3+1]=q[1];setPointDepth(p,0,key,j,q[2]);}
  }
  return p;
}
const roll=a=>{const c=Math.cos(a*Math.PI/180),s=Math.sin(a*Math.PI/180);return [c,-s,0,s,c,0,0,0,1];};
const frames=[[0,0,0],[90,0,0],[180,0,0],[270,0,0],[47,32,-21],[218,-30,37],[0,85,0],[45,0,180]].map(([a,e,r])=>multiply(roll(r),cameraBasis(a,e)));
const allRegions=["right_arm","left_arm","right_leg","left_leg","right_hand","left_hand","right_foot","left_foot","head","face"];
const total=allRegions.reduce((n,r)=>n+regionOptions(r).length,0);assert.equal(total,119); // 30 limbs + 16 hands + 12 feet + 29 head + 32 expressions
let limbCases=0;
for(const kind of ["standing","seated","kneeling"])for(const matrix of frames){
 const base=rotateRaw(padded(kind),matrix);
 for(const side of ["right","left"])for(const kind of ["arm","leg"]){
   const leg=kind==="leg",ids=leg?(side==="right"?[8,9,10]:[11,12,13]):(side==="right"?[2,3,4]:[5,6,7]),region=side+"_"+kind;
   for(const {id} of regionOptions(region)){
     const p=structuredClone(base),initial=ids.map(j=>pt(p,j));
     applyRegionPreset(p,0,side+(leg?"_foot":"_hand"),leg?"flat":"open");
     const key=(leg?"foot_":"hand_")+side+"_keypoints_2d",details=p.people[0][key].length/3;
     const originalDetail=Array.from({length:details},(_,j)=>pt(p,j,key));
     const before=structuredClone(p);applyRegionPreset(p,0,region,id);
     const [a,b,c]=ids.map(j=>pt(p,j)),u=unit(sub(b,a)),v=unit(sub(c,b)),right=rhs(p,leg);
     same(a,initial[0],region+" fixed root");
     near(dist(a,b),dist(initial[0],initial[1]),region+" upper bone length");
     near(dist(b,c),dist(initial[1],initial[2]),region+" lower bone length");
     for(let j=0;j<18;j++)if(!ids.includes(j))same(pt(p,j),pt(before,j),region+" unrelated joint");
     const bend=leg?cross(right,u):cross(u,right);
     if(leg&&norm(bend)>1e-4){assert(dot(v,unit(bend))>=-1e-6,region+" "+id+" reversed knee");assert(angle(u,v)<115,region+" excessive knee flexion");}
     if(id==="bent"){
       same(b,initial[1],region+" fixed knee/elbow");
       near(angle(u,v),leg?78:90,region+" bend angle");
       if(norm(bend)>1e-4)assert(dot(v,unit(bend))>.94,region+" wrong hinge");
     }
     if(id==="straight"||id==="side"&&!leg||id==="raised"&&!leg)near(angle(u,v),0,region+" extended bone",1e-4);
     for(let j=0;j<details;j++){
       near(dist(pt(p,j,key),c),dist(originalDetail[j],initial[2]),region+" detail anchored");
       for(let k=0;k<j;k++)near(dist(pt(p,j,key),pt(p,k,key)),dist(originalDetail[j],originalDetail[k]),region+" detail rigid");
     }
     ground(p);limbCases++;
   }
 }
}
// A rotated chest must not rotate either knee hinge with it.
for(const yaw of [95,145,180,245]){
 const base=padded(),upper=[0,1,2,3,4,5,6,7,14,15,16,17];
 rotateRaw(base,cameraBasis(yaw,22),upper,[850,700,0]);
 for(const side of ["left","right"]){
   const p=structuredClone(base),[a,b,c]=side==="right"?[8,9,10]:[11,12,13];
   const before=pt(p,b);
   applyRegionPreset(p,0,side+"_leg","bent");
   same(pt(p,b),before,"twisted chest fixed knee");
   const u=unit(sub(pt(p,b),pt(p,a))),v=unit(sub(pt(p,c),pt(p,b)));
   assert(dot(v,unit(cross(rhs(p,true),u)))>.95,"twisted torso reversed the knee");
 }
}
// Compare both hands after real coordinate rotations, not just camera views.
// All gestures use the same handed palmar bend; knuckle and phalanx lengths
// are fixed, including opposition (pinch contact).
for(const matrix of frames)for(const side of ["right","left"]){
 const base=rotateRaw(padded(),matrix),key="hand_"+side+"_keypoints_2d",region=side+"_hand",w=side==="right"?4:7;
 applyRegionPreset(base,0,region,"open");
 const wrist=pt(base,w),forward=unit(sub(pt(base,9,key),wrist)),radial=unit(sub(sub(pt(base,5,key),pt(base,17,key)),mul(forward,dot(sub(pt(base,5,key),pt(base,17,key)),forward))));
 const palmar=mul(unit(cross(forward,radial)),side==="right"?1:-1);
 for(const {id} of regionOptions(region)){
   const p=structuredClone(base);applyRegionPreset(p,0,region,id);
   same(pt(p,0,key),wrist,"wrist");
   assert.deepEqual(p.people[0][BODY],base.people[0][BODY]);
   for(let f=0;f<5;f++){
     const start=1+4*f;
     for(let j=start;j<start+3;j++)near(dist(pt(p,j,key),pt(p,j+1,key)),dist(pt(base,j,key),pt(base,j+1,key)),"finger length "+id);
   }
   if(["fist","point","peace","grasp","thumb","relaxed"].includes(id)){
     const j=id==="peace"?13:9;
     assert(dot(sub(pt(p,j+3,key),pt(p,j,key)),palmar)>0.1,"finger curls to dorsal side "+id);
   }
   if(id==="pinch")near(dist(pt(p,4,key),pt(p,8,key)),0,"pinch contact",1e-5);
   const again=structuredClone(p);applyRegionPreset(again,0,region,id);
   for(let j=0;j<21;j++)same(pt(again,j,key),pt(p,j,key),"hand idempotence "+id);
   ground(p);
 }
}
// Feet follow the lower leg; the sole on a vertical shank is horizontal.
// Inward/outward is defined in subject coordinates on BOTH sides.
for(const side of ["right","left"])for(const kind of ["standing","kneeling"]){
 const base=padded(kind),region=side+"_foot",key="foot_"+side+"_keypoints_2d",j=side==="right"?10:13;
 const q=pt(base,j),shin=unit(sub(q,pt(base,j-1))),right=rhs(base,true),front=unit(cross(shin,right)),out=mul(right,side==="right"?1:-1);
 let inward,outward;
 for(const {id} of regionOptions(region)){
  const p=structuredClone(base);applyRegionPreset(p,0,region,id);assert.deepEqual(p.people[0][BODY],base.people[0][BODY]);
  const toe=mul(add(pt(p,0,key),pt(p,1,key)),.5),heel=pt(p,2,key),axis=sub(toe,heel);
  assert(dot(axis,front)>0,"foot points backward "+side+" "+kind+" "+id);
  if(id==="inward")inward=dot(axis,out);
  if(id==="outward")outward=dot(axis,out);
  if(kind==="standing"&&id==="flat")near(toe[1],heel[1],"flat sole");
  if(kind==="standing"&&(id==="tiptoe"||id==="pointed"))assert(toe[1]>heel[1],"toe must be below heel");
  if(kind==="standing"&&id==="toes_up")assert(toe[1]<heel[1],"toes should lift");
  ground(p);
 }
 assert(outward>inward,"inward/outward reversed");
}
// A head preset is a rigid rotation around the neck. The ear midpoint is
// used to establish head up, so the nose is NOT treated as the vertical axis.
for(const matrix of frames){
 const base=rotateRaw(padded(),matrix);
 applyRegionPreset(base,0,"face","neutral");
 const neck=pt(base,1),refs=[0,14,15,16,17].map(j=>[BODY,j]).concat(Array.from({length:70},(_,j)=>["face_keypoints_2d",j]));
 const right=rhs(base,false),down=unit(sub(mul(add(pt(base,8),pt(base,11)),.5),mul(add(pt(base,2),pt(base,5)),.5))),front=unit(cross(down,right));
 for(const {id} of regionOptions("head")){
   const p=structuredClone(base);applyRegionPreset(p,0,"head",id);same(pt(p,1),neck,"neck");
   for(const [k,j] of refs)near(dist(pt(p,j,k),neck),dist(pt(base,j,k),neck),"head shape");
   const earUp=unit(sub(mul(add(pt(p,16),pt(p,17)),.5),neck));
   if(id==="left")assert(dot(earUp,right)<-.25,"left tilt reversed");
   if(id==="right")assert(dot(earUp,right)>.25,"right tilt reversed");
   if(id==="down")assert(dot(earUp,front)>.25,"chin down reversed");
   if(id==="up")assert(dot(earUp,front)<-.25,"chin up reversed");
   ground(p);
 }
}
// Verify that every facial template keeps pupils inside eyelids and the inner
// lip contour inside the outer contour, measured in the face plane.
function inside(point,poly){
 let hit=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const [x,y]=poly[i],[u,v]=poly[j];
  if((y>point[1])!==(v>point[1])&&point[0]<(u-x)*(point[1]-y)/(v-y)+x)hit=!hit;
 }
 return hit;
}
const face="face_keypoints_2d";
for(const {id} of regionOptions("face")){
 const p=padded();applyRegionPreset(p,0,"face",id);
 const xy=j=>pt(p,j,face).slice(0,2);
 for(const [start,pupil] of [[36,68],[42,69]])assert(inside(xy(pupil),Array.from({length:6},(_,i)=>xy(start+i))),"pupil outside lids "+id);
 const outer=Array.from({length:12},(_,i)=>xy(48+i));
 for(let j=60;j<68;j++)assert(inside(xy(j),outer),"inner lip crosses outer contour "+id);
}
// Main UI cards also use the corrected geometry for all 95 options.
for(const region of allRegions)for(const {id} of regionOptions(region))assert(detailPreviewData(region,id).pts.size>0,region+" "+id);
// If an anatomical pose cannot fit at an edge, don't silently shorten a
// limb or partially overwrite the user pose.
const impossible=presetPose();impossible.people[0][BODY][2*3]=0;impossible.people[0][BODY][2*3+1]=0;
const original=structuredClone(impossible);
assert.throws(()=>applyRegionPreset(impossible,0,"right_arm","raised"),/Not enough space/);
assert.deepEqual(impossible,original);
console.log("PASS: "+total+" Quick Poses; "+limbCases+" articulated limb cases in standing, seated, kneeling and eight actual 3D orientations; twisted torso, bones, mirrored hands, foot direction, face contours, rigid head and atomic boundary rejection.");

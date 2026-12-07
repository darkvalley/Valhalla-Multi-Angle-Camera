import assert from "node:assert/strict";
import {BODY,EXTRAS,presetPose,normalizePose,posePoint,pointDepth,addDetailGuide,removePoint} from "../frontend_21519/v21519/pose_core.js";
import {CUSTOM,ref,graphRow,addFreePoint,connectPoints} from "../frontend_21519/v21519/pose_graph.js";
import {distalRefs,distalSelection,selectionId,landmarkXYZ,translateSelection,splitSelection,poseSelection,groundEntirePose} from "../frontend_21519/v21519/pose_selection.js";
import {projectionGeometry,inverseDelta,rotateTarget} from "../frontend_21519/v21519/pose_rotation.js";
import {groundY,snapCoordinate} from "../frontend_21519/v21519/pose_ground.js";
const handR="hand_right_keypoints_2d",handL="hand_left_keypoints_2d",footR="foot_right_keypoints_2d",footL="foot_left_keypoints_2d",face="face_keypoints_2d";
const range=(key,start,end)=>Array.from({length:end-start+1},(_,i)=>ref(key,start+i));
const equalSet=(got,want)=>assert.deepEqual(new Set(got),new Set(want));
const eps=(a,b)=>assert(Math.abs(a-b)<1e-7,a+" != "+b);
function detailed(){const p=presetPose("standing");for(const [key] of EXTRAS)addDetailGuide(p,0,key);return normalizePose(p);}
let p=detailed();
equalSet(distalRefs(p,0,BODY,3),[ref(BODY,3),ref(BODY,4),...range(handR,0,20)]);
equalSet(distalRefs(p,0,BODY,6),[ref(BODY,6),ref(BODY,7),...range(handL,0,20)]);
equalSet(distalRefs(p,0,BODY,9),[ref(BODY,9),ref(BODY,10),...range(footR,0,2)]);
equalSet(distalRefs(p,0,BODY,12),[ref(BODY,12),ref(BODY,13),...range(footL,0,2)]);
equalSet(distalRefs(p,0,BODY,2),[...range(BODY,2,4),...range(handR,0,20)]);
equalSet(distalRefs(p,0,BODY,8),[...range(BODY,8,10),...range(footR,0,2)]);
equalSet(distalRefs(p,0,handR,6),range(handR,6,8));
equalSet(distalRefs(p,0,handR,0),[ref(BODY,4),...range(handR,0,20)]);
equalSet(distalRefs(p,0,footR,1),[ref(footR,1)]);
equalSet(distalRefs(p,0,face,38),range(face,36,41));
equalSet(distalRefs(p,0,face,11),range(face,11,16));
assert(distalRefs(p,0,BODY,1).length===18+70+42+6);
removePoint(p,0,BODY,4);
assert(!distalRefs(p,0,BODY,3).includes(ref(BODY,4)));
assert(distalRefs(p,0,BODY,3).includes(ref(handR,20)));
assert.deepEqual(distalRefs(p,0,BODY,4),[]);
// Free bends and chains belong to a limb only if their full canonical
// boundary belongs to that limb. Crosslinks never pull the other limb in.
p=detailed();
const a=addFreePoint(p,0,250,460),b=addFreePoint(p,0,260,470),bend=addFreePoint(p,0,244,370),cross=addFreePoint(p,0,380,420),upstream=addFreePoint(p,0,270,280);
const C=id=>ref(CUSTOM,id),B=j=>ref(BODY,j);
connectPoints(p,0,B(4),C(a));connectPoints(p,0,C(a),C(b));
connectPoints(p,0,B(3),C(bend));connectPoints(p,0,C(bend),B(4));
connectPoints(p,0,ref(handR,8),C(cross));connectPoints(p,0,C(cross),ref(handL,8));
connectPoints(p,0,B(2),C(upstream));connectPoints(p,0,C(upstream),B(3));
equalSet(distalRefs(p,0,BODY,3),[B(3),B(4),...range(handR,0,20),C(a),C(b),C(bend)]);
equalSet(distalRefs(p,0,CUSTOM,a),[C(a),C(b)]);
const between=distalRefs(p,0,CUSTOM,bend);
assert(between.includes(B(4))&&between.includes(ref(handR,20))&&!between.includes(B(3))&&!between.includes(B(2)));
equalSet(distalRefs(p,0,CUSTOM,cross),[C(cross)]);
// Verify exact coordinates of every present point, not just selected ones.
function allXYZ(p){
  const out=new Map();
  p.people.forEach((person,pi)=>{
    for(const key of [BODY,...EXTRAS.map(([k])=>k)])for(let j=0;j<person[key].length/3;j++){
      const q=landmarkXYZ(p,pi,key,j);if(q)out.set(selectionId(pi,key,j),[...q,posePoint(person,j,key)[2]]);
    }
    for(const q of graphRow(p,pi).points)out.set(selectionId(pi,CUSTOM,q.id),[q.x,q.y,q.z,1]);
  });
  return out;
}
function check(before,after,ids,d){
  const a=allXYZ(before),b=allXYZ(after),chosen=new Set(ids);
  assert.deepEqual([...a.keys()],[...b.keys()]);
  for(const [id,v] of a){const q=b.get(id);v.forEach((x,i)=>eps(q[i],i<3&&chosen.has(id)?x+d[i]:x));}
  assert.deepEqual(after.valhalla_pose.custom_graph,before.valhalla_pose.custom_graph?.map((row,pi)=>({...row,points:row.points.map(q=>{const v=b.get(selectionId(pi,CUSTOM,q.id));return {...q,x:v[0],y:v[1],z:v[2]};})})));
  const normalized=allXYZ(normalizePose(after));for(const [id,v] of b)v.forEach((x,i)=>eps(normalized.get(id)[i],x));
}
p.people.push(structuredClone(p.people[0]));p.valhalla_pose.depths.push([...p.valhalla_pose.depths[0]]);p.valhalla_pose.custom_graph.push({points:[],links:[]});p=normalizePose(p);
p.people[0][BODY][4*3+2]=.87;p.people[0][handR][8*3+2]=.65;
for(const [az,el,rotated] of [[0,0,false],[90,0,false],[180,0,false],[45,30,false],[40,-30,true]]){
  // Arbitrary pair of shoulders/hips, separate person, wrist without all its
  // fingers: hidden unselected detail depth must be compensated correctly.
  const pose=rotated?rotateTarget(p,0,0,40,25,17):structuredClone(p);
  const original=structuredClone(pose),g=projectionGeometry(pose,az,el);
  const ids=[selectionId(0,BODY,2),selectionId(0,BODY,5),selectionId(0,BODY,4),selectionId(0,handR,8),selectionId(1,BODY,11)];
  const d=translateSelection(pose,ids,8,-9,g);inverseDelta(g,8,-9).forEach((v,i)=>eps(d[i],v));check(original,pose,ids,d);
}
for(const joint of [3,9,12]){
  const pose=structuredClone(p),original=structuredClone(pose),ids=distalSelection(pose,0,BODY,joint),g=projectionGeometry(pose,45,20);
  const d=translateSelection(pose,ids,6,-5,g);check(original,pose,ids,d);
}
let pose=structuredClone(p),original=structuredClone(pose),ids=[selectionId(0,BODY,9),selectionId(1,BODY,13)],g=projectionGeometry(pose);
let d=translateSelection(pose,ids,100,1500,g,{snap:true,anchor:ids[1]});
assert.equal(posePoint(pose.people[1],13)[1],groundY(pose));check(original,pose,ids,d);
pose=structuredClone(p);original=structuredClone(pose);ids=[selectionId(0,BODY,8),selectionId(0,BODY,11)];g=projectionGeometry(pose);
d=translateSelection(pose,ids,33,-29,g,{snap:true,anchor:ids[0]});const {pi,key,j}=splitSelection(ids[0]);const a0=landmarkXYZ(original,pi,key,j),a1=landmarkXYZ(pose,pi,key,j);
eps(a1[0],snapCoordinate(pose,0,a0[0]+33));eps(a1[1],snapCoordinate(pose,1,a0[1]-29));check(original,pose,ids,d);
const unchanged=JSON.stringify(pose);assert.deepEqual(translateSelection(pose,ids,0,0,g,{snap:true}),[0,0,0]);assert.equal(JSON.stringify(pose),unchanged);
console.log("PASS: directional body/finger/face branches, graph bends and tails without cross-limb leakage, missing nodes, exact multi-person rigid translation, relative depth, grid snap, floor bounds and JSON roundtrip");

// Ground a whole scene, including missing landmarks, hidden details and
// custom points, without changing different people's relative heights.
{
  const floating=detailed();
  const id=addFreePoint(floating,0,350,730);
  graphRow(floating,0).points.find(q=>q.id===id).z=17;
  connectPoints(floating,0,ref(BODY,10),ref(CUSTOM,id));
  floating.people.push(structuredClone(floating.people[0]));
  floating.valhalla_pose.depths.push(floating.valhalla_pose.depths[0].map(z=>z+3));
  floating.valhalla_pose.custom_graph.push({points:[],links:[]});
  for(const key of [BODY,...EXTRAS.map(([k])=>k)]){
    const row=floating.people[1][key];
    for(let i=0;i<row.length;i+=3)if(row[i+2]>0)row[i+1]-=36;
  }
  removePoint(floating,1,BODY,4);
  const scene=normalizePose(rotateTarget(floating,0,0,31,-12,7)),before=structuredClone(scene);
  const ids=poseSelection(scene);assert.equal(ids.length,allXYZ(scene).size);
  const maxY=Math.max(...[...allXYZ(before).values()].map(q=>q[1]));
  const delta=groundEntirePose(scene);
  assert(delta>0);eps(delta,groundY(scene)-maxY);check(before,scene,ids,[0,delta,0]);
  assert.equal(Math.max(...[...allXYZ(scene).values()].map(q=>q[1])),groundY(scene));
  assert.deepEqual(scene.valhalla_pose.rotation,before.valhalla_pose.rotation);
  assert.deepEqual(posePoint(scene.people[1],4),[0,0,0]);
  const normalized=normalizePose(scene);assert.equal(groundEntirePose(normalized),0);
  assert.deepEqual(normalized,scene);
  // Import one landmark below the floor: lift the whole scene instead.
  const below=structuredClone(scene);
  below.people[0][BODY][10*3+1]=groundY(below)+20;
  const snapshot=structuredClone(below);
  assert.equal(groundEntirePose(below),-20);check(snapshot,below,poseSelection(below),[0,-20,0]);
  const oversize=structuredClone(below);oversize.people[0][BODY][0*3+1]=-1000;
  oversize.people[0][BODY][10*3+1]=groundY(oversize)+50;
  const invalid=structuredClone(oversize);
  assert.throws(()=>groundEntirePose(oversize),/taller than its canvas/);assert.deepEqual(oversize,invalid);
  const empty=normalizePose({people:[{}]});assert.equal(groundEntirePose(empty),null);assert.deepEqual(poseSelection(empty),[]);
}
console.log("PASS: whole-scene ground displacement, exact floor, details/custom points, missing points, rotated geometry, relative people positions, below-floor imports and non-destructive oversize rejection");

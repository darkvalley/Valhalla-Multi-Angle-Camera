import assert from "node:assert/strict";
import {BODY,EXTRAS,presetPose,normalizePose,posePoint,pointDepth,addDetailGuide,removePoint} from "../frontend_21519/v21519/pose_core.js";
import {regionRefs,translateRegion,applyRegionPreset,worldPoint} from "../frontend_21519/v21519/pose_presets.js";
import {CUSTOM,ref,graphRow,addFreePoint,connectPoints} from "../frontend_21519/v21519/pose_graph.js";
import {splitRef} from "../frontend_21519/v21519/pose_anatomy.js";
import {inverseDelta,rotateTarget,projectionGeometry,screenPoint} from "../frontend_21519/v21519/pose_rotation.js";
const tol=(a,b)=>assert(Math.abs(a-b)<1e-7,a+" != "+b);
const vec=(a,b)=>a.forEach((v,i)=>tol(v,b[i]));
const allKeys=[BODY,...EXTRAS.map(([k])=>k)];
const right="hand_right_keypoints_2d",left="hand_left_keypoints_2d";
const regions=["right_hand","left_hand","right_arm","left_arm","right_leg","left_leg","head"];
function full(){
  const p=presetPose("standing");
  for(const [key] of EXTRAS)addDetailGuide(p,0,key);
  applyRegionPreset(p,0,"right_hand","relaxed");
  applyRegionPreset(p,0,"left_hand","fist");
  // Include non-integer detection confidences and absent individual points.
  p.people[0][BODY][4*3+2]=.87;p.people[0][right][5*3+2]=.73;
  removePoint(p,0,right,19);
  const a=addFreePoint(p,0,234,420),b=addFreePoint(p,0,230,430),c=addFreePoint(p,0,500,450);
  connectPoints(p,0,ref(CUSTOM,a),ref(right,8));connectPoints(p,0,ref(CUSTOM,b),ref(CUSTOM,a));
  // An unrelated bend linked between opposite hands must not move.
  connectPoints(p,0,ref(CUSTOM,c),ref(right,1));connectPoints(p,0,ref(CUSTOM,c),ref(left,1));
  p.people.push(structuredClone(p.people[0]));
  p.valhalla_pose.depths.push([...p.valhalla_pose.depths[0]]);p.valhalla_pose.detail_depths.push(structuredClone(p.valhalla_pose.detail_depths[0]));
  return normalizePose(p);
}
function coordinates(p,pi){
  const m=new Map();
  for(const k of allKeys)for(let j=0;j<p.people[pi][k].length/3;j++){
    const q=posePoint(p.people[pi],j,k);
    if(q[2]>0)m.set(ref(k,j),[q[0],q[1],pointDepth(p,pi,k,j),q[2]]);
  }
  for(const q of graphRow(p,pi).points)m.set(ref(CUSTOM,q.id),[q.x,q.y,q.z,1]);
  return m;
}
function verify(before,after,region,delta){
  const a=coordinates(before,0),b=coordinates(after,0),rs=new Set(regionRefs(before,0,region));
  assert.deepEqual([...a.keys()],[...b.keys()]);
  for(const [r,v] of a){
    const q=b.get(r);if(rs.has(r))vec(q,[v[0]+delta[0],v[1]+delta[1],v[2]+delta[2],v[3]]);
    else vec(q,v);
  }
  assert.deepEqual(graphRow(after,0).links,graphRow(before,0).links);
  assert.deepEqual(coordinates(after,1),coordinates(before,1));
  assert.deepEqual(after.valhalla_pose.detail_depths?.[1],before.valhalla_pose.detail_depths?.[1]);
  const normalized=normalizePose(after);
  for(const [r,v] of b)vec(coordinates(normalized,0).get(r),v);
}
for(const region of regions)for(const [az,el,rotated] of [[0,0,false],[90,0,false],[180,0,false],[40,30,false],[40,-45,true],[90,-90,true]]){
  const p=rotated?rotateTarget(full(),20,-30,42,18,17):full();
  const original=structuredClone(p),g=projectionGeometry(p,az,el,.4,.6);
  const d=translateRegion(p,0,region,6,-5,g);
  vec(d,inverseDelta(g,6,-5));
  verify(original,p,region,d);
  // In the captured camera geometry every selected point has the same
  // screen displacement, even on a rolled target or from below.
  for(const r of regionRefs(original,0,region)){
    const a=coordinates(original,0).get(r),b=coordinates(p,0).get(r);if(!a)continue;
    const u=screenPoint(g,...a.slice(0,3)),v=screenPoint(g,...b.slice(0,3));vec([v[0]-u[0],v[1]-u[1]],[6,-5]);
  }
}
// Canvas limits constrain the whole vector, never a single landmark.
const edge=full(),start=structuredClone(edge),g=projectionGeometry(edge,0,0);
const rs=regionRefs(edge,0,"right_hand"),minX=Math.min(...rs.map(r=>coordinates(edge,0).get(r)?.[0]).filter(v=>v!=null));
const d=translateRegion(edge,0,"right_hand",-2000,300,g);
tol(d[0],-minX);tol(d[1],300*minX/2000);verify(start,edge,"right_hand",d);
assert.deepEqual(translateRegion(edge,0,"right_hand",-10,0,g),[0,0,0]);
// Missing anchor: move only present details and keep their independent depth.
const noWrist=full();removePoint(noWrist,0,BODY,4);const old=structuredClone(noWrist);
const dz=translateRegion(noWrist,0,"right_hand",9,-3,projectionGeometry(noWrist,90,0));
verify(old,noWrist,"right_hand",dz);assert.equal(posePoint(noWrist.people[0],4)[2],0);
const still=JSON.stringify(noWrist);assert.deepEqual(translateRegion(noWrist,0,"right_hand",0,0,projectionGeometry(noWrist)),[0,0,0]);assert.equal(JSON.stringify(noWrist),still);
console.log("PASS: seven regions, six camera angles/rotations, rigid world/projected offsets, depth, detector confidence, attached free chains, no cross-person effects, missing joints, bounds and JSON roundtrip");

import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {BODY,presetPose,normalizePose,projectPose,posePoint} from "../frontend_21542/v21542/pose_core.js";
import {applyRegionPreset,anatomicalRegion,regionRefs,regionOptions,worldPoint,norm,sub} from "../frontend_21542/v21542/pose_presets.js";
import {addFreePoint,connectPoints,graphRow} from "../frontend_21542/v21542/pose_graph.js";
import {rotateTarget} from "../frontend_21542/v21542/pose_rotation.js";
const hand="hand_right_keypoints_2d",left="hand_left_keypoints_2d";
const base=presetPose("standing"),wrist=worldPoint(base,0,BODY,4),other=JSON.stringify(base.people[0]);
assert.equal(anatomicalRegion(base,0,hand,8),"right_hand");
assert.equal(anatomicalRegion(base,0,left,8),"left_hand");
assert.equal(anatomicalRegion(base,0,BODY,3),"right_arm");assert.equal(anatomicalRegion(base,0,BODY,9),"right_leg");
assert.equal(anatomicalRegion(base,0,"foot_left_keypoints_2d",1),"left_leg");assert.equal(anatomicalRegion(base,0,"face_keypoints_2d",5),"head");
const variants=new Set();
for(const side of ["right","left"])for(const {id} of regionOptions(side+"_hand")){
  const p=structuredClone(base),k="hand_"+side+"_keypoints_2d",b=side==="right"?4:7;
  applyRegionPreset(p,0,side+"_hand",id);
  assert.deepEqual(p.people[0][BODY],base.people[0][BODY],"hand gesture keeps body coordinates");
  assert.equal(p.people[0][k].length,63);assert.equal(p.people[0][k].filter((_,i)=>i%3===2&&_>0).length,21);
  assert.deepEqual(worldPoint(p,0,k,0),worldPoint(p,0,BODY,b));
  assert.deepEqual(p.people[0][side==="right"?left:hand],[]);
  assert.doesNotThrow(()=>normalizePose(p));
  if(side==="right")variants.add(JSON.stringify([p.people[0][k],p.valhalla_pose.detail_depths]));
}
assert.equal(variants.size,8,"eight genuinely different hand gestures");
const stable=structuredClone(base);applyRegionPreset(stable,0,"right_hand","open");
const once=structuredClone(stable);applyRegionPreset(stable,0,"right_hand","open");
for(let j=0;j<21;j++)assert(norm(sub(worldPoint(once,0,hand,j),worldPoint(stable,0,hand,j)))<1e-6,"reapplying preset cannot drift");
const ids=[];
for(const [region,bones] of [["right_arm",[2,3,4]],["left_arm",[5,6,7]],["right_leg",[8,9,10]],["left_leg",[11,12,13]]]){
  for(const {id} of regionOptions(region)){
    const p=structuredClone(base),initial=bones.map(j=>worldPoint(p,0,BODY,j));
    if(region.endsWith("arm"))applyRegionPreset(p,0,region.replace("arm","hand"),"open");
    applyRegionPreset(p,0,region,id);
    assert.deepEqual(worldPoint(p,0,BODY,bones[0]),initial[0]);
    for(let i=0;i<18;i++)if(!bones.includes(i))assert.deepEqual(worldPoint(p,0,BODY,i),worldPoint(base,0,BODY,i));
    const a=worldPoint(p,0,BODY,bones[1]),b=worldPoint(p,0,BODY,bones[2]);
    assert(norm(sub(a,initial[0]))<=norm(sub(initial[1],initial[0]))+1e-4);
    assert(norm(sub(b,a))>2);
    if(region.endsWith("arm")){
      const key="hand_"+region.split("_")[0]+"_keypoints_2d";
      assert.deepEqual(worldPoint(p,0,key,0),b);
    }
    assert.doesNotThrow(()=>normalizePose(p));
    ids.push([region,id]);
  }
}
const p=structuredClone(base);applyRegionPreset(p,0,"right_hand","open");
const q=addFreePoint(p,0,wrist[0]+5,wrist[1]+4);connectPoints(p,0,"custom:"+q,hand+":8");
assert.equal(anatomicalRegion(p,0,"custom",q),"right_hand");assert(regionRefs(p,0,"right_hand").includes("custom:"+q));
const oldExtra=structuredClone(graphRow(p,0).points[0]);applyRegionPreset(p,0,"right_hand","pinch");
assert.notDeepEqual(graphRow(p,0).points[0],oldExtra);assert.equal(graphRow(p,0).links.length,1);
const old=JSON.stringify(p.people[0]);
p.people.push(structuredClone(base.people[0]));p.valhalla_pose.depths.push([...base.valhalla_pose.depths[0]]);p.valhalla_pose.detail_depths.push({});
applyRegionPreset(p,1,"left_arm","raised");assert.equal(JSON.stringify(p.people[0]),old,"other person unchanged");
const rotated=rotateTarget(normalizePose(p),25,-30,42,18,17);
const views=[[0,0],[180,0],[90,30],[20,-90]];
const proc=spawnSync("python",["-c","import json,sys;from pose_core import parse_pose,project_pose;p=json.load(sys.stdin);print(json.dumps([project_pose(parse_pose(p['pose']),a,e) for a,e in p['views']]))"],{cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify({pose:rotated,views}),encoding:"utf8"});
assert.equal(proc.status,0,proc.stderr);
const output=JSON.parse(proc.stdout);
for(let i=0;i<views.length;i++){const expected=projectPose(rotated,...views[i]);for(let j=0;j<2;j++){assert.deepEqual(output[i].people[j][BODY],expected.people[j][BODY]);if(expected.people[j][hand].length)assert.deepEqual(output[i].people[j][hand],expected.people[j][hand]);}}
for(const {id} of regionOptions("head")){const p=structuredClone(base);applyRegionPreset(p,0,"head",id);assert.deepEqual(worldPoint(p,0,BODY,1),worldPoint(base,0,BODY,1));}
console.log("PASS: 8 hand types for both hands, "+ids.length+" arm/leg variants, head, pad/anchor preservation, local region, attached details and extras, multi-person, repeat stability and Python parity");

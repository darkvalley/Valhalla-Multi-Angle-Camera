import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {normalizePose,presetPose,projectPose,moveJoint,posePoint} from "../frontend_21519/v21519/pose_core.js";

const pose=presetPose("seated");
pose.valhalla_pose.name="My pose";
assert.deepEqual(normalizePose(JSON.stringify(pose)),pose);
assert.deepEqual(normalizePose([pose]),pose);
const original=posePoint(pose.people[0],4);
const x=original[0],y=original[1];
moveJoint(pose,0,4,x+40,y+20,false);
assert.deepEqual(posePoint(pose.people[0],4),[x+40,y+20,1]);
moveJoint(pose,0,4,pose.canvas_width/2+90,y+20,true);
assert.equal(pose.valhalla_pose.depths[0][4],90);
assert.equal(posePoint(pose.people[0],4)[0],x+40);
const front=projectPose(pose,0,0),side=projectPose(pose,90,0),back=projectPose(pose,180,0);
assert.deepEqual(front.people[0].pose_keypoints_2d,pose.people[0].pose_keypoints_2d);
assert.equal(side.people[0].pose_keypoints_2d[12],384-90);
assert.equal(back.people[0].pose_keypoints_2d[12],768-(x+40));
assert.notDeepEqual(projectPose(pose,0,60),front);
assert.notDeepEqual(projectPose(pose,0,0,.4,.6),front);
// Cross-language parity: the camera-look preview and actual backend must agree.
const angles=[[0,0],[90,0],[180,0],[270,0],[45,30],[0,90],[315,-30]];
const proc=spawnSync("python",["-c",
 "import sys,json;from pose_core import parse_pose,project_pose; d=json.load(sys.stdin); print(json.dumps([project_pose(parse_pose(d['pose']),a,e,.5,.5) for a,e in d['angles']]))"],
 {cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify({pose,angles}),encoding:"utf8"});
assert.equal(proc.status,0,proc.stderr);
const results=JSON.parse(proc.stdout);
for(let i=0;i<angles.length;i++){
  const expected=projectPose(pose,...angles[i]);
  assert.deepEqual(results[i].people[0].pose_keypoints_2d,expected.people[0].pose_keypoints_2d);
  assert.equal(results[i].canvas_width,expected.canvas_width);
}
const normalized=structuredClone(pose);
delete normalized.valhalla_pose;
normalized.people[0].pose_keypoints_2d=normalized.people[0].pose_keypoints_2d.map((v,i)=>i%3===2?v:v/768);
assert.deepEqual(normalizePose(normalized).people[0].pose_keypoints_2d,pose.people[0].pose_keypoints_2d);
assert.throws(()=>normalizePose({people:[]}));
assert.throws(()=>normalizePose({canvas_width:5000,people:pose.people}));
console.log("PASS: named JSON round-trip, front/side depth editing, front/side/back/elevated/pivot projection, JS/Python parity, normalized coordinates, invalid JSON validation");

// Detail depth offsets must match in the front end and output renderer,
// across azimuth, elevation and anchor changes.
{
  const {addDetailGuide,moveProjectedPoint,pointDepth,moveJoint}=await import("../frontend_21519/v21519/pose_core.js");
  const p=presetPose("standing"),face="face_keypoints_2d",hand="hand_right_keypoints_2d",foot="foot_left_keypoints_2d";
  for(const key of [face,hand,foot])addDetailGuide(p,0,key);
  moveProjectedPoint(p,0,face,8,42,-5,90,0);
  moveProjectedPoint(p,0,hand,5,-12,9,45,30);
  moveProjectedPoint(p,0,foot,1,6,-3,180,0);
  const old=pointDepth(p,0,hand,5);
  moveJoint(p,0,4,p.canvas_width/2+30,posePoint(p.people[0],4)[1],true);
  assert.equal(pointDepth(p,0,hand,5),old+30);
  const stable=normalizePose(JSON.stringify(p));
  assert.deepEqual(stable,p);
  const proc=spawnSync("python",["-c",
    "import sys,json;from pose_core import parse_pose,project_pose; d=json.load(sys.stdin); print(json.dumps([project_pose(parse_pose(d['pose']),a,e,.5,.5) for a,e in d['angles']]))"],
    {cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify({pose:p,angles}),encoding:"utf8"});
  assert.equal(proc.status,0,proc.stderr);
  for(const [i,payload] of JSON.parse(proc.stdout).entries()){
    const js=projectPose(p,...angles[i]);
    for(const key of ["pose_keypoints_2d",face,hand,foot])assert.deepEqual(payload.people[0][key],js.people[0][key]);
  }
  console.log("PASS: body, face, hand and foot per-point depth in JSON and JS/Python projection parity");
}

// Additional nonstandard points and links survive the canonical editor
// format and project identically in JS and Python without altering COCO-18.
{
  const {CUSTOM,ref,addFreePoint,connectPoints,graphRow,isSplit}=await import("../frontend_21519/v21519/pose_graph.js");
  const {BODY,removePoint,fitPoseToImage,desiredFromReference}=await import("../frontend_21519/v21519/pose_core.js");
  const p=presetPose("standing"),body=structuredClone(p.people[0][BODY]);
  const j=addFreePoint(p,0,350,380,90,0,.5,.5);
  connectPoints(p,0,ref(CUSTOM,j),ref(BODY,2));connectPoints(p,0,ref(CUSTOM,j),ref(BODY,3));
  assert(isSplit(graphRow(p,0),ref(BODY,2),ref(BODY,3)));
  assert.equal(connectPoints(p,0,ref(BODY,3),ref(CUSTOM,j)),false);
  assert.deepEqual(normalizePose(p),p);
  assert.deepEqual(p.people[0][BODY],body);
  const proc=spawnSync("python",["-c","import sys,json;from pose_core import parse_pose,project_pose; d=json.load(sys.stdin); print(json.dumps([project_pose(parse_pose(d['pose']),a,e,.5,.5) for a,e in d['angles']]))"],{cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify({pose:p,angles}),encoding:"utf8"});
  assert.equal(proc.status,0,proc.stderr);
  for(const [i,payload] of JSON.parse(proc.stdout).entries())assert.deepEqual(payload.people[0].valhalla_custom,projectPose(p,...angles[i]).people[0].valhalla_custom);
  const photo={naturalWidth:360,naturalHeight:1024};
  const source=fitPoseToImage(p,photo),desired=desiredFromReference(p,photo);
  const delta=(desired.canvas_width-source.canvas_width)/2;
  assert.equal(graphRow(desired,0).points[0].x,graphRow(source,0).points[0].x+delta);
  removePoint(p,0,BODY,2);assert.equal(graphRow(p,0).links.length,1);
  removePoint(p,0,CUSTOM,j);assert.equal(graphRow(p,0).points.length,0);assert.equal(graphRow(p,0).links.length,0);
  console.log("PASS: custom graph persistence, real bend, fixed COCO contract, Python projection parity, crop-copy geometry and deletion");
}

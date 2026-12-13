import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {normalizePose,presetPose,desiredFromReference,projectPose,moveProjectedPoint,pointDepth,addDetailGuide,posePoint} from "../frontend_21542/v21542/pose_core.js";
import {projectionGeometry,rotateTarget,orbitTarget,rebaseTargetCamera,cameraBasis,multiply,transpose} from "../frontend_21542/v21542/pose_rotation.js";
import {addFreePoint,moveFreePoint,connectPoints,graphRow} from "../frontend_21542/v21542/pose_graph.js";
const body="pose_keypoints_2d",hand="hand_right_keypoints_2d";
const p=desiredFromReference(presetPose("standing"),{naturalWidth:366,naturalHeight:1034});
addDetailGuide(p,0,hand);
const id=addFreePoint(p,0,p.canvas_width/2,p.canvas_height/2+12);
connectPoints(p,0,"custom:"+id,body+":4");
const before=JSON.stringify(p);
const rolled=rotateTarget(p,0,0,0,0,90);
assert.equal(JSON.stringify(p),before,"rotation is not a destructive canonical edit");
const projected=projectPose(rolled,0,0);
assert.equal(projected.canvas_width,projected.canvas_height);
const pts=projected.people[0][body];
assert(Math.abs(pts[1]-pts[31])<100,"head and ankle have approximately same height when lying");
assert(Math.abs(pts[0]-pts[30])>p.canvas_height*.5,"head and ankle spread horizontally");
assert(pts.filter((_,i)=>i%3===2).every(c=>c===1),"all landmarks survive portrait-to-landscape rotation");
assert.deepEqual(normalizePose(JSON.stringify(rolled)),rolled);
assert.deepEqual(rotateTarget(rolled,0,0,0,0,-90),p);
const tilted=rotateTarget(p,37,-45,72,-90,25);
const angles=[[0,0],[90,0],[180,-90],[37,-45],[280,90]];
const proc=spawnSync("python",["-c","import sys,json;from pose_core import parse_pose,project_pose; d=json.load(sys.stdin);print(json.dumps([project_pose(parse_pose(d['pose']),a,e,.5,.5) for a,e in d['angles']]))"],
 {cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify({pose:tilted,angles}),encoding:"utf8"});
assert.equal(proc.status,0,proc.stderr);
const results=JSON.parse(proc.stdout);
for(let i=0;i<angles.length;i++){
  const expected=projectPose(tilted,...angles[i]);
  assert.equal(results[i].canvas_width,expected.canvas_width);
  for(const key of [body,hand])assert.deepEqual(results[i].people[0][key],expected.people[0][key]);
  assert.deepEqual(results[i].people[0].valhalla_custom,expected.people[0].valhalla_custom);
}
const g=projectionGeometry(rolled,0,0),original=projectPose(rolled,0,0,.5,.5,g);
moveProjectedPoint(rolled,0,body,3,7,-4,0,0,g);
const after=projectPose(rolled,0,0,.5,.5,g);
assert(Math.abs(after.people[0][body][9]-original.people[0][body][9]-7)<.0001);
assert(Math.abs(after.people[0][body][10]-original.people[0][body][10]+4)<.0001);
moveFreePoint(rolled,0,id,3,5,0,0,false,g);
const moved=projectPose(rolled,0,0,.5,.5,g).people[0].valhalla_custom.points[0].point;
const old=original.people[0].valhalla_custom.points[0].point;
assert(Math.abs(moved[0]-old[0]-3)<.0001);assert(Math.abs(moved[1]-old[1]-5)<.0001);
const invalid=structuredClone(rolled);invalid.valhalla_pose.rotation=[2,0,0,0,1,0,0,0,1];
assert.throws(()=>normalizePose(invalid),/rotation/);
console.log("PASS: rigid 90-degree roll, below-camera projection, portrait framing, landmarks/hand/custom graph, inverse edits, normalization, JS/Python parity");

// Exact active marker -> desired camera basis, even after prior roll and
// near the poles. The backend still projects against the frozen input camera.
const base={azimuth:65,elevation:20},from=base,to={azimuth:251,elevation:-90};
const session="test-lock";
const orbitPose=orbitTarget(p,base,from,to,session);
const expectedBasis=cameraBasis(to.azimuth,to.elevation);
const actualBasis=multiply(cameraBasis(base.azimuth,base.elevation),orbitPose.valhalla_pose.rotation);
assert(actualBasis.every((x,i)=>Math.abs(x-expectedBasis[i])<1e-10));
assert.deepEqual(normalizePose(orbitPose).valhalla_pose.target_camera,{session,...to});
assert.deepEqual(orbitPose.people,p.people);
const backToBase=orbitTarget(orbitPose,base,to,base,session);
assert.equal(backToBase.valhalla_pose.rotation,undefined);
const rollFirst=rotateTarget(p,base.azimuth,base.elevation,0,0,90);
const newView=orbitTarget(rollFirst,base,from,to,session);
const rollKept=orbitTarget(newView,base,to,from,session);
assert(rollKept.valhalla_pose.rotation.every((x,i)=>Math.abs(x-rollFirst.valhalla_pose.rotation[i])<1e-10));
console.log("PASS: absolute camera-to-target projection, session metadata, reversing camera movement, roll preservation");

// Transfer the active camera to both editors on unlock. With or without a
// separate roll, the reflected OpenPose projection must remain identical.
const rebased=rebaseTargetCamera(orbitPose,base,to);
assert.equal(rebased.valhalla_pose.rotation,undefined);
assert.equal(rebased.valhalla_pose.fit_rotation,true);
assert.equal(rebased.valhalla_pose.target_camera,undefined);
assert.deepEqual(normalizePose(rebased),rebased);
assert.deepEqual(projectPose(rebased,to.azimuth,to.elevation),projectPose(orbitPose,base.azimuth,base.elevation));
const rebasedRoll=rebaseTargetCamera(newView,base,to);
assert.deepEqual(projectPose(rebasedRoll,to.azimuth,to.elevation),projectPose(newView,base.azimuth,base.elevation));
const syncProc=spawnSync("python",["-c","import json,sys;from pose_core import parse_pose,project_pose;p=json.load(sys.stdin);print(json.dumps(project_pose(parse_pose(p['pose']),p['az'],p['el'])))"],{cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify({pose:rebased,az:to.azimuth,el:to.elevation}),encoding:"utf8"});
assert.equal(syncProc.status,0,syncProc.stderr);
assert.deepEqual(JSON.parse(syncProc.stdout).people[0].pose_keypoints_2d,projectPose(rebased,to.azimuth,to.elevation).people[0].pose_keypoints_2d);
assert.equal(JSON.parse(syncProc.stdout).canvas_width,projectPose(rebased,to.azimuth,to.elevation).canvas_width);
console.log("PASS: unlock rebasing with and without roll, retained fit, JS/Python output parity");

import assert from "node:assert/strict";
import {BODY,normalizePose,presetPose,projectPose} from "../frontend_21542/v21542/pose_core.js";
import {projectionGeometry,setTargetOrbit,releaseTargetOrbit,migrateTargetOrbit,orbitTarget,rotateTarget} from "../frontend_21542/v21542/pose_rotation.js";
import {poseSelection,personSelection,wholeRotationPivot,rotateSelection,landmarkXYZ,selectionId,splitSelection,groundEntirePose} from "../frontend_21542/v21542/pose_selection.js";
import {applyRegionPreset} from "../frontend_21542/v21542/pose_presets.js";
import {fitPoseToImage} from "../frontend_21542/v21542/pose_core.js";
import {buildRotationGizmo,beginRotationRing,moveRotationRing} from "../frontend_21542/v21542/pose_orbit_gizmo.js";
import {poseViewport} from "../frontend_21542/v21542/pose_core.js";
const near=(a,b)=>assert(Math.abs(a-b)<1e-5,`${a} != ${b}`);
const xyz=(p,id)=>{const a=splitSelection(id);return landmarkXYZ(p,a.pi,a.key,a.j);};
const world=(p,id)=>{const q=xyz(p,id);return [q[0]-p.canvas_width/2,q[1]-(p.canvas_height-1),q[2]];};
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const pose=fitPoseToImage(normalizePose(presetPose("standing")),{naturalWidth:180,naturalHeight:800});
applyRegionPreset(pose,0,"right_hand","fist");
applyRegionPreset(pose,0,"left_foot","flat");
groundEntirePose(pose);
const ids=poseSelection(pose),pivot=selectionId(0,BODY,8);
const base=structuredClone(pose),g=projectionGeometry(base,45,42);
assert(wholeRotationPivot(base,ids));assert.equal(wholeRotationPivot(base,[pivot,selectionId(0,BODY,9)]),null);
for(const [axis,angles] of [[[0,1,0],[45,90,135,180,225,270,315,359,361,719]],[[1,0,0],[90,180,270,359]],[[0,0,1],[90,180,270,359]]]){
 for(const angle of angles){
  const p=structuredClone(base),r=rotateSelection(p,ids,pivot,g,{axis,angle});
  assert(r.changed&&!r.limited&&r.fraction===1,`axis ${axis} / angle ${angle}`);
  const normalized=normalizePose(p);
  for(const a of ids){
    assert(xyz(p,a)[1]<=p.canvas_height-1+1e-7);
    near(dist(xyz(base,a),xyz(base,pivot)),dist(xyz(normalized,a),xyz(normalized,pivot)));
    assert.deepEqual(xyz(normalized,a),xyz(p,a));
  }
  near(Math.max(...ids.map(id=>xyz(p,id)[1])),p.canvas_height-1);
 }
}
// From a high camera, a horizontal drag must not pitch the model or move its feet through ground.
// Repeated quarter turns return to the same 3D world position, even after padding the portrait canvas.
let p=structuredClone(base);
for(let k=0;k<4;k++){
 const r=rotateSelection(p,ids,pivot,projectionGeometry(p,137,-55),{yaw:90});
 assert(r.changed&&!r.limited);
 for(const id of ids)near(world(p,id)[1],world(base,id)[1]);
}
for(const id of ids)world(p,id).forEach((v,k)=>near(v,world(base,id)[k]));
// Ring rotation is unwrapped, including the seam and multiple turns.
const v={projection:g,g:poseViewport(600,550,projectPose(base,45,42,.5,.5,g)),w:600,h:550};
const gizmo=buildRotationGizmo(v,wholeRotationPivot(base,ids));
const ring=gizmo.rings.find(q=>q.id==="Roll");
const session=beginRotationRing({ring,tangent:[0,1]},ring.points[0]);
let last;
for(let i=1;i<=145;i++)last=moveRotationRing(session,ring.points[i%72]);
assert(last.roll>720);
const edge=gizmo.rings[1];const tangent=beginRotationRing({ring:{...edge,u:[40,0],v:[30,0]},tangent:[40,0]},[0,0]);
assert(moveRotationRing(tangent,[420,0]).angle>360);
// Four complete camera orbits never change world data. Legacy baked lock
// migration preserves the projected view and explicit roll, but no longer
// has to bake future camera movement.
let cameraPose=structuredClone(base);
for(let a=0;a<=720;a+=15){
 cameraPose=setTargetOrbit(cameraPose,{azimuth:a,elevation:40},"test");
 const {target_camera,...meta}=cameraPose.valhalla_pose;
 assert.deepEqual({...cameraPose,valhalla_pose:meta},base);
}
assert.deepEqual(releaseTargetOrbit(cameraPose,{azimuth:0,elevation:0},"test"),base);
const from={azimuth:0,elevation:0},to={azimuth:55,elevation:-20};
const legacy=orbitTarget(rotateTarget(base,0,0,0,0,10),from,from,to,"legacy");
const migrated=migrateTargetOrbit(legacy,from,"legacy");
assert.equal(migrated.valhalla_pose.target_camera.view,"orbit");
assert.deepEqual(projectPose(migrated,to.azimuth,to.elevation),projectPose(legacy,0,0));
console.log("PASS: grounded portrait pose, all XYZ axes past 360°, repeated yaw at tilted camera, rigid hand/foot, unwrapped rings, independent fixed-world camera and legacy migration");

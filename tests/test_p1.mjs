import assert from 'node:assert/strict';
import {presetPose,normalizePose} from '../frontend_21542/v21542/pose_core.js';
import {captureBones,anatomyIssues,lockViolation,constrainDrag,volumeSnapshot} from '../frontend_21542/v21542/pose_constraints.js';
import {relativeCameraBasis,cameraBasis,transpose,multiply} from '../frontend_21542/v21542/pose_rotation.js';
import {batchCamera} from '../frontend_21542/v21542/camera_renderer.js';
const p=presetPose('standing');p.valhalla_pose.anatomy_options={bones:captureBones(p),volume_reference:volumeSnapshot(p),locked_widths:[120],widths:[120],shading:false};
assert.deepEqual(normalizePose(p).valhalla_pose.anatomy_options,p.valhalla_pose.anatomy_options);
const q=structuredClone(p);q.people[0].pose_keypoints_2d[9*3]+=100;
assert.ok(lockViolation(p,q));assert.ok(anatomyIssues(q).length>0);
const r=structuredClone(p);r.people[0].pose_keypoints_2d[4*3]+=8;r.valhalla_pose.depths[0][4]+=12;
assert.ok(constrainDrag(p,r,0,4));assert.equal(lockViolation(p,r),'');assert.notDeepEqual(r.people,p.people);
const f={azimuth:35,elevation:50,mode:'orbit'},base=cameraBasis(35,50);
for(let az=0;az<360;az+=30)for(const el of [0,30,60,90]){
  const m=relativeCameraBasis(f,az,el),b=multiply(m,transpose(base));assert.ok(Math.abs(b[7]+Math.sin(el*Math.PI/180))<1e-12);
  const rr=relativeCameraBasis({...f,roll:60},az,el);for(let i=6;i<9;i++)assert.ok(Math.abs(rr[i]-m[i])<1e-12);
  const c=batchCamera({azimuth:az,elevation:el},f,2.6,[0,0,0]);assert.ok(Math.abs(c.position[1]+2.6*m[7])<1e-12);
}
console.log('PASS: locked pose roundtrip, drag constraints, validation, orbit and schematic camera parity');

import assert from "node:assert/strict";
import {BODY,normalizePose,presetPose,poseViewport,projectPose} from "../frontend_21511/v21511/pose_core.js";
import {projectionGeometry} from "../frontend_21511/v21511/pose_rotation.js";
import {applyRegionPreset} from "../frontend_21511/v21511/pose_presets.js";
import {selectionId,splitSelection,landmarkXYZ,distalSelection,rotateSelection,personSelection} from "../frontend_21511/v21511/pose_selection.js";
import {buildRotationGizmo,hitRotationGizmo,beginRotationRing,moveRotationRing} from "../frontend_21511/v21511/pose_orbit_gizmo.js";
const pose=normalizePose(presetPose("standing"));applyRegionPreset(pose,0,"right_hand","open");
const pivot=selectionId(0,BODY,4),ids=distalSelection(pose,0,BODY,4);
const xyz=(p,id)=>{const a=splitSelection(id);return landmarkXYZ(p,a.pi,a.key,a.j);};
const near=(x,y)=>assert(Math.abs(x-y)<1e-5,`${x} vs ${y}`);
function view(az,el){
  const projection=projectionGeometry(pose,az,el),g=poseViewport(600,550,projectPose(pose,az,el,.5,.5,projection));
  return {projection,g,w:600,h:550};
}
for(const [az,el] of [[37,28],[0,0],[90,0],[0,90],[180,0]]){
  const v=view(az,el),g=buildRotationGizmo(v,xyz(pose,pivot));
  assert.equal(g.rings.length,4);assert(g.rings.every(r=>r.points.length===73&&r.points.flat().every(Number.isFinite)));
  assert.equal(hitRotationGizmo(g,[g.center[0]-g.radius*2,g.center[1]-g.radius*2]),null);
  for(const ring of g.rings){
    const i=ring.points.findIndex(q=>hitRotationGizmo(g,q)?.ring.id===ring.id);if(i<0)continue;
    const hit=hitRotationGizmo(g,ring.points[i]),session=beginRotationRing(hit,ring.points[i]);
    const angles=moveRotationRing(session,ring.points[(i+6)%72]);
    if(session.elliptic)near(angles.angle??angles.roll,30);
    else assert(Number.isFinite(angles.angle??angles.roll));
  }
}
// Canonical-axis motion must give the same pose from different orbit angles,
// keep the fixed pivot and preserve distances/unselected coordinates.
for(const axis of [[1,0,0],[0,1,0],[0,0,1]]){
  const a=structuredClone(pose),b=structuredClone(pose);
  assert(rotateSelection(a,ids,pivot,view(37,28).projection,{axis,angle:35}).changed);
  assert(rotateSelection(b,ids,pivot,view(142,-21).projection,{axis,angle:35}).changed);
  assert.deepEqual(a,b);assert.deepEqual(xyz(a,pivot),xyz(pose,pivot));
  for(const id of ids){
    const j=axis.findIndex(v=>v===1);near(xyz(a,id)[j],xyz(pose,id)[j]);
    near(Math.hypot(...xyz(a,id).map((v,i)=>v-xyz(a,pivot)[i])),Math.hypot(...xyz(pose,id).map((v,i)=>v-xyz(pose,pivot)[i])));
  }
  for(const id of personSelection(pose,0).filter(id=>!ids.includes(id)))assert.deepEqual(xyz(a,id),xyz(pose,id));
}
// The same rigid path sampling constrains explicit axis rotations.
const foot=normalizePose(presetPose("standing"));applyRegionPreset(foot,0,"right_foot","flat");
const root=selectionId(0,BODY,10),branch=distalSelection(foot,0,BODY,10);
rotateSelection(foot,branch,root,projectionGeometry(foot,0,0),{axis:[1,0,0],angle:180});
for(const id of branch)assert(xyz(foot,id)[1]<=foot.canvas_height-1+1e-7);
console.log("PASS: projected XYZ / view-roll rings, ellipse angular drag and edge-on fallback, camera-independent axis transforms, rigid pivot and floor");

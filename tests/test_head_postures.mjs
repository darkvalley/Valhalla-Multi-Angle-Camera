import assert from "node:assert/strict";
import {BODY,normalizePose,presetPose,setPointDepth} from "../frontend_21519/v21519/pose_core.js";
import {HEAD_POSTURE_CATEGORIES} from "../frontend_21519/v21519/pose_head_presets.js";
import {applyRegionPreset,regionOptions,regionRefs,worldPoint,add,sub,mul,dot,cross,unit,norm} from "../frontend_21519/v21519/pose_presets.js";
import {detailPreviewData} from "../frontend_21519/v21519/pose_detail_gallery.js";
import {mutableGraph,graphRow,connectPoints,ref,CUSTOM} from "../frontend_21519/v21519/pose_graph.js";
import {splitRef} from "../frontend_21519/v21519/pose_anatomy.js";
import {cameraBasis,transform} from "../frontend_21519/v21519/pose_rotation.js";
const F="face_keypoints_2d",pt=(p,j,k=BODY)=>worldPoint(p,0,k,j),neck=p=>pt(p,1);
const same=(a,b,m)=>a.forEach((v,i)=>assert(Math.abs(v-b[i])<1e-6,`${m}: ${v} != ${b[i]}`));
const xyz=(p,r)=>{const {key,j}=splitRef(r);if(key===CUSTOM){const q=graphRow(p,0).points.find(q=>q.id===j);return q&&[q.x,q.y,q.z];}return pt(p,j,key);};
const options=regionOptions("head");
assert.equal(options.length,29);
assert.deepEqual([...new Set(options.map(p=>p.category))],HEAD_POSTURE_CATEGORIES);
assert.equal(new Set(options.map(p=>p.id)).size,29);
for(const id of ["upright","left","right","up","down","tilt_backward","turn_left","turn_right","profile_left","profile_right"])assert(options.some(p=>p.id===id));
const base=normalizePose(presetPose("standing"));
applyRegionPreset(base,0,"face","joy");
applyRegionPreset(base,0,"right_hand","peace");
// Fractional confidence and attached extra detail must survive rotation.
base.people[0][F][2]=.44;base.people[0][BODY][16*3+2]=.7;
const pupil=pt(base,68,F);
mutableGraph(base,0).points.push({id:9,x:pupil[0]+4,y:pupil[1]-2,z:pupil[2]+3},{id:10,x:250,y:300,z:0});
connectPoints(base,0,ref(CUSTOM,9),ref(F,68));connectPoints(base,0,ref(CUSTOM,9),ref(BODY,14));
connectPoints(base,0,ref(CUSTOM,10),ref(BODY,3));
base.people.push(structuredClone(base.people[0]));base.valhalla_pose.depths.push([...base.valhalla_pose.depths[0]]);base.valhalla_pose.detail_depths.push(structuredClone(base.valhalla_pose.detail_depths[0]));
const original=structuredClone(base);
applyRegionPreset(base,0,"head","upright");
const refs=regionRefs(base,0,"head").filter(r=>xyz(base,r));
assert.equal(refs.length,77); // six body points, 70 face, one extra
const assertRigid=(before,after)=>{
 for(const a of refs)for(const b of refs)assert(Math.abs(norm(sub(xyz(before,a),xyz(before,b)))-norm(sub(xyz(after,a),xyz(after,b))))<1e-6,a+" / "+b);
};
assertRigid(original,base);
const sigs=new Set(),previewSigs=new Set(),rad=a=>a*Math.PI/180;
function expected(v,{yaw,pitch,roll}){
 // Independent rotation matrix in neutral front-facing stored coordinates.
 // Character's left is +X; stored Y points down; +Z is anterior.
 // Local roll, then pitch, then yaw on a vector (intrinsic target frame).
 let [x,y,z]=v;
 let c=Math.cos(rad(roll)),s=Math.sin(rad(roll));[x,y]=[c*x-s*y,s*x+c*y];
 c=Math.cos(rad(pitch));s=Math.sin(rad(pitch));[y,z]=[c*y+s*z,-s*y+c*z];
 c=Math.cos(rad(yaw));s=Math.sin(rad(yaw));[x,z]=[c*x+s*z,-s*x+c*z];
 return [x,y,z];
}
for(const option of options){
 const p=structuredClone(original);applyRegionPreset(p,0,"head",option.id);
 same(neck(p),neck(original),"fixed neck");
 assertRigid(original,p);
 for(const r of refs)same(sub(xyz(p,r),neck(p)),expected(sub(xyz(base,r),neck(base)),option),option.id+" prescribed rotation");
 assert.deepEqual(p.people[1],original.people[1]);
 assert.deepEqual(p.valhalla_pose.depths[1],original.valhalla_pose.depths[1]);
 assert.deepEqual(p.valhalla_pose.detail_depths[1],original.valhalla_pose.detail_depths[1]);
 for(let j=2;j<=13;j++)same(pt(p,j),pt(original,j),"unrelated body");
 assert.deepEqual(p.people[0].hand_right_keypoints_2d,original.people[0].hand_right_keypoints_2d);
 assert.deepEqual(graphRow(p,0).links,graphRow(original,0).links);
 assert.deepEqual(graphRow(p,0).points[1],graphRow(original,0).points[1]);
 assert.equal(p.people[0][F][2],.44);assert.equal(p.people[0][BODY][16*3+2],.7);
 sigs.add(JSON.stringify([pt(p,16),pt(p,17),pt(p,0)].map(q=>q.map(v=>v.toFixed(5)))));
 const again=structuredClone(p);applyRegionPreset(again,0,"head",option.id);
 const switched=structuredClone(original);applyRegionPreset(switched,0,"head","profile_right");applyRegionPreset(switched,0,"head",option.id);
 for(const r of refs){same(xyz(again,r),xyz(p,r),"idempotence");same(xyz(switched,r),xyz(p,r),"independent of prior posture");}
 const preview=detailPreviewData("head",option.id);
 assert.equal(preview.pts.size,76);
 assert([...preview.pts.values()].every(a=>a.every(Number.isFinite)));
 previewSigs.add(JSON.stringify([...preview.pts.values()].map(q=>q.map(v=>v.toFixed(3)))));
}
assert.equal(sigs.size,29);assert.equal(previewSigs.size,29);
// A rotated whole person receives exactly the same physical head posture
// relative to its shoulders, not the editor camera or global axes.
for(const [az,el] of [[90,0],[180,0],[270,0],[53,25],[210,-33]]){
 const basis=cameraBasis(az,el),origin=[384,384,0],center=[1000,1000,0];
 const world=v=>add(center,transform(basis,sub(v,origin)));
 const apart=structuredClone(original);apart.canvas_width=apart.canvas_height=2000;
 for(const k of [BODY,F,"hand_right_keypoints_2d"])for(let j=0;j<apart.people[0][k].length/3;j++){
   const q=world(pt(original,j,k));apart.people[0][k].splice(j*3,2,...q.slice(0,2));setPointDepth(apart,0,k,j,q[2]);
 }
 for(const q of graphRow(apart,0).points)[q.x,q.y,q.z]=world([q.x,q.y,q.z]);
 for(const {id} of options){
   const desired=structuredClone(original);applyRegionPreset(desired,0,"head",id);
   const p=structuredClone(apart);applyRegionPreset(p,0,"head",id);
   for(const r of refs)same(xyz(p,r),world(xyz(desired,r)),"rotated torso "+id);
 }
}
// Missing face points are not invented by a posture, and confidence remains.
const partial=normalizePose(presetPose());applyRegionPreset(partial,0,"head","profile_left");
assert.equal(partial.people[0][F].length,0);
partial.people[0][BODY][17*3+2]=0;
applyRegionPreset(partial,0,"head","tilt_backward");
assert.equal(partial.people[0][BODY][17*3+2],0);
// No partial edit when a rigid result would pass outside the canvas.
const edge=structuredClone(original);applyRegionPreset(edge,0,"head","tilt_forward");
const offset=Math.min(...refs.map(r=>xyz(edge,r)[1]))-1;
for(const r of refs){const {key,j}=splitRef(r);if(key!==CUSTOM)edge.people[0][key][j*3+1]-=offset;else graphRow(edge,0).points.find(q=>q.id===j).y-=offset;}
const before=structuredClone(edge);
assert.throws(()=>applyRegionPreset(edge,0,"head","upright"),/Not enough space/);
assert.deepEqual(edge,before);
console.log("PASS: 29 unique head orientations and thumbnails, exact yaw/pitch/roll, 70 facial and custom landmarks rigid, fixed neck, confidences, second person, path independence, 145 rotated torso cases, missing points, atomic bounds");

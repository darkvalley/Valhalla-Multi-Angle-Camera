import assert from "node:assert/strict";
import fs from "node:fs";
import {ADULT,ADULT_SEGMENTS,MASTER,normalizeAdultPose} from "../frontend_21511/v21511/adult_skeleton.js";
import {PRESET_CATALOG,poseWithRecord} from "../frontend_21511/v21511/pose_catalog.js";
import {BODY,GROUPS,normalizePose,pointDepth,desiredFromReference,projectPose} from "../frontend_21511/v21511/pose_core.js";
import {sourcePoseFromLibrary,fitPoseToReference,referenceHeading} from "../frontend_21511/v21511/pose_orientation.js";
import {addFreePoint,connectPoints,graphRow} from "../frontend_21511/v21511/pose_graph.js";
const seed=JSON.parse(fs.readFileSync(new URL("../pose_library_presets.json",import.meta.url)));
const img={naturalWidth:250,naturalHeight:1000};
const xyz=(p,pi,j,key=BODY)=>{const a=p.people[pi][key];return a[j*3+2]>0?[a[j*3],a[j*3+1],pointDepth(p,pi,key,j)]:null;};
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i])),mid=(a,b)=>a.map((v,i)=>(v+b[i])/2);
const near=(a,b,label)=>assert(Math.abs(a-b)<1e-6,label+": "+a+" != "+b);
function bounds(p){
  for(const [pi,person] of p.people.entries())for(const {key,count} of GROUPS)for(let j=0;j<count;j++){
    const q=xyz(p,pi,j,key);
    if(q)assert(q.every(Number.isFinite)&&q[0]>=-1e-6&&q[0]<=p.canvas_width-1+1e-6&&q[1]>=-1e-6&&q[1]<=p.canvas_height-1+1e-6,"bounds "+p.valhalla_pose.name);
  }
}
function lengths(p){
  for(let pi=0;pi<p.people.length;pi++){
    const q=j=>xyz(p,pi,j);
    for(const [a,b,size] of ADULT_SEGMENTS)near(dist(q(a),q(b)),size,p.valhalla_pose.name+" segment "+a+"-"+b);
    near(dist(mid(q(2),q(5)),mid(q(8),q(11))),ADULT.torso,"torso");
    near(dist(q(1),mid(q(2),q(5))),ADULT.neck,"neck");
    for(const a of [0,14,15,16,17])for(const b of [0,14,15,16,17])near(dist(q(a),q(b)),dist(MASTER[a],MASTER[b]),"head geometry");
  }
}
let people=0,maxW=0,maxH=0;
for(const r of PRESET_CATALOG){
  const p=r.make();people+=p.people.length;
  assert.deepEqual(seed.find(x=>x.id===r.id).pose,p);
  bounds(p);lengths(p);maxW=Math.max(maxW,p.canvas_width);maxH=Math.max(maxH,p.canvas_height);
  const loaded=sourcePoseFromLibrary(p,img,{sheet:true});
  // Every default library selection has the exact same absolute world lengths
  // even when a narrow portrait could never contain an extended limb.
  bounds(loaded);lengths(loaded);
  assert.deepEqual(loaded.valhalla_pose.reference_frame,{width:192,height:768});
  const fit=fitPoseToReference(loaded,img);
  bounds(fit);assert.equal(fit.canvas_width,192);assert.equal(fit.canvas_height,768);
  assert.equal(fit.valhalla_pose.fit_rotation,undefined);
  const ratio=dist(xyz(fit,0,2),xyz(fit,0,3))/ADULT.upperArm;
  for(let pi=0;pi<p.people.length;pi++)for(const [a,b,n] of ADULT_SEGMENTS)near(dist(xyz(fit,pi,a),xyz(fit,pi,b)),ratio*n,"uniform explicit fit");
  for(const [pi,person] of loaded.people.entries())for(const {key,count} of GROUPS)for(let j=0;j<count;j++){
    const before=xyz(loaded,pi,j,key),after=xyz(fit,pi,j,key);
    if(before){assert(after);near(dist(before,xyz(loaded,0,1)),dist(after,xyz(fit,0,1))/ratio,"scene-wide rigid scale");}
  }
}
assert.equal(people,415);assert(maxW>768&&maxH>768);
const r=PRESET_CATALOG.find(x=>x.key==="standing"),p=poseWithRecord(r),free=sourcePoseFromLibrary(p,img,{sheet:true});
assert.equal(referenceHeading(free),0);assert(free.canvas_width>192);
lengths(desiredFromReference(free,img)); // Copy current cannot silently refit.
const custom=structuredClone(r.make()),id=addFreePoint(custom,0,400,400,0,0,.5,.5,true);
connectPoints(custom,0,"custom:"+id,BODY+":1");custom.people[0][BODY][3*3]+=25;
const before=JSON.stringify(custom),normalized=normalizeAdultPose(custom);
assert.equal(JSON.stringify(custom),before);lengths(normalized);
assert.deepEqual(graphRow(normalized,0).links,graphRow(custom,0).links);
const fit=fitPoseToReference(sourcePoseFromLibrary(normalized,img,{sheet:true}),img);
assert.deepEqual(graphRow(fit,0).links,graphRow(custom,0).links);
assert.throws(()=>normalizeAdultPose({...custom,people:[{...custom.people[0],[BODY]:custom.people[0][BODY].map((v,i)=>i===2?0:v)}]}),/18 body joints/);
console.log("PASS: "+people+" identical adult rigs; max canvas "+maxW+" × "+maxH+"; all 371 portrait loads preserve scale, explicit uniform fit preserves relative 3D geometry, custom variant and copy Current.");

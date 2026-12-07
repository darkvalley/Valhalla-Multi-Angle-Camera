import assert from "node:assert/strict";
import fs from "node:fs";
import {BODY,GROUPS,presetPose,normalizePose,projectPose,posePoint,pointDepth,setPointDepth} from "../frontend_21519/v21519/pose_core.js";
import {bodyDirections,anatomicalForward,referenceHeading,sourcePoseFromLibrary,reverseSourceFacing} from "../frontend_21519/v21519/pose_orientation.js";
import {worldPoint,dot,unit,sub,add,mul,applyRegionPreset} from "../frontend_21519/v21519/pose_presets.js";
import {cameraBasis,projectionGeometry,screenPoint,transform} from "../frontend_21519/v21519/pose_rotation.js";
import {sketchGeometry} from "../frontend_21519/v21519/pose_sketch.js";
import {renderInlinePose} from "../frontend_21519/v21519/pose_inline.js";
import {columnMasks,normalizeMasks,selectSheetView,sheetPoseAzimuth} from "../frontend_21519/v21519/character_sheet.js";
import {addFreePoint,connectPoints,graphRow} from "../frontend_21519/v21519/pose_graph.js";
const img={naturalWidth:300,naturalHeight:1000};
const pt=(p,j,key=BODY,pi=0)=>worldPoint(p,pi,key,j);
const dist=(a,b)=>Math.hypot(...sub(a,b));
const near=(a,b,m)=>assert(Math.abs(a-b)<1e-5,m+": "+a+" != "+b);
const avg=(a,b)=>mul(add(a,b),.5);
const face=p=>sub(pt(p,0),avg(pt(p,16),pt(p,17)));
const sign=(v)=>Math.sign(v);
const records=JSON.parse(fs.readFileSync(new URL("../pose_library_presets.json",import.meta.url)));
const standing=records.find(r=>r.id==="preset:standing").pose;
const full=records.find(r=>r.id==="preset:original-a-pose").pose;
// Render the real inline canvas path, not a separately calculated projection.
const ctx={setTransform(){},save(){},restore(){},clip(){},rect(){},transform(){},fillRect(){},beginPath(){},closePath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},strokeText(){},fillText(){},drawImage(...a){if(a[0]?.naturalWidth&&a.length===5)this.imageArgs=a;}};
const canvas={getBoundingClientRect:()=>({width:500,height:650}),getContext:()=>ctx};
ctx.canvas=canvas;ctx.getTransform=()=>({});ctx.clearRect=()=>{};
globalThis.document={createElement(tag){
  assert.equal(tag,"canvas");
  const layer={getContext:()=>layerCtx},layerCtx={...ctx,canvas:layer};
  return layer;
}};

const view=(p,az,sheetAz,image=img,el=0)=>renderInlinePose(canvas,p,{source:true,sheetReference:true,sheetAz,az,el,image,heading:false,sketch:true});
const hit=(v,j,key=BODY)=>v.hits.find(h=>h.j===j&&h.key===key)?.point;
const direction=(v,a,b)=>sign(hit(v,a)[0]-hit(v,b)[0]);

// Reproduce a legacy side alignment with both anatomical lateral labels
// reversed, while the face is still looking toward the correct reference.
// Before this release, both the foot sketch and Step forward pointed aft.
const bad=structuredClone(standing);
for(const [a,b] of [[2,5],[8,11]]){
 const raw=bad.people[0][BODY],x=raw[a*3];raw[a*3]=raw[b*3];raw[b*3]=x;
}
assert(bodyDirections(bad,0).contradiction);
assert(dot(anatomicalForward(bad,0),unit(face(bad)))>.99);
for(const az of [90,270]){
 const fitted=sourcePoseFromLibrary(bad,img,{sheet:true});
 const v=view(fitted,az,az);
 const noseDirection=direction(v,0,16);
 const geometry=sketchGeometry(fitted,v.projection,v.g);
 const last=geometry.shapes.at(-1),center=last.reduce((a,b)=>[a[0]+b[0]/last.length,a[1]+b[1]/last.length],[0,0]);
 assert.equal(sign(center[0]-hit(v,13)[0]),noseDirection,"procedural foot follows nose, not reversed shoulders");
 for(const [side,a,k,e] of [["right",8,9,10],["left",11,12,13]]){
   const p=structuredClone(fitted);
   applyRegionPreset(p,0,side+"_leg","forward");
   const q=view(p,az,az);
   assert(hit(q,e),"step endpoint remains visible outside narrow photo");
   assert.equal(direction(q,e,a),noseDirection,"step forward follows reference");
   assert(dot(sub(pt(p,e),pt(p,a)),anatomicalForward(p,0))>0);
   near(dist(pt(p,a),pt(p,k)),dist(pt(fitted,a),pt(fitted,k)),"femur unchanged");
   near(dist(pt(p,k),pt(p,e)),dist(pt(fitted,k),pt(fitted,e)),"shank unchanged");
   const back=structuredClone(fitted);applyRegionPreset(back,0,side+"_leg","back");
   assert.equal(direction(view(back,az,az),e,a),-noseDirection,"step back heads away from nose");
 }
}
// A degenerate (coincident) shoulder + hip baseline still has facial evidence.
const collapsed=structuredClone(standing);
for(const [a,b] of [[2,5],[8,11]])collapsed.people[0][BODY][a*3]=collapsed.people[0][BODY][b*3];
assert(dot(anatomicalForward(collapsed,0),unit(face(collapsed)))>.99);

// Real, mirrored and unmirrored fallback sides. At intermediate angles
// the image is a real discrete crop; Current overlays that exact captured
// yaw, even though the orbit/Desired camera continues rotating freely.
let viewCases=0;
for(const side of ["left","right"])for(const mirror of [false,true])for(const count of [4,6]){
 const config=normalizeMasks({side,mirror,masks:columnMasks(count)});
 for(let az=0;az<360;az+=15){
   const chosen=selectSheetView(config,az),a=sheetPoseAzimuth(chosen);
   const p=sourcePoseFromLibrary(standing,img,{sheet:true}),snapshot=JSON.stringify(p);
   const v=view(p,az,a,{naturalWidth:220,naturalHeight:900});
   assert.equal(v.az,az);assert.equal(v.projectionAz,a);
   v.projection.basis.forEach((v,i)=>near(v,cameraBasis(a,0)[i],"crop basis"));
   near(ctx.imageArgs[3]/ctx.imageArgs[4],220/900,"photo aspect ratio");
   assert.equal(JSON.stringify(p),snapshot,"inspection is read-only");
   if(chosen.opposite&&!chosen.mirrored)assert.equal(a,(360-chosen.angle)%360);
   else assert.equal(a,chosen.angle);
   if(a===90||a===270)assert.equal(direction(v,0,16),a===90?-1:1);
   viewCases++;
 }
}
// Original reference screenshot: side crop's real subject faces right
// but legacy mapping labels it nose-left. Do NOT derive expected direction
// from that metadata. Test against the known visual facing instead.
const incorrect=normalizeMasks({side:"right",mirror:true,masks:columnMasks(4)});
const base=sourcePoseFromLibrary(standing,img,{sheet:true});
const correction={profiles:true};
const renderedFacing=v=>Math.sign(hit(v,0)[0]-(hit(v,16)[0]+hit(v,17)[0])/2);
for(const [az,expected] of [[45,1],[90,1],[270,-1],[315,-1]]){
  const crop=selectSheetView(incorrect,az);
  assert.equal(renderedFacing(view(base,az,sheetPoseAzimuth(crop))),-expected,"incorrect initial overlay");
  const actual=view(base,az,sheetPoseAzimuth(crop,correction));
  assert.equal(renderedFacing(actual),expected,"calibrated nose matches reference");
  const step=structuredClone(base);applyRegionPreset(step,0,"right_leg","forward");
  assert.equal(direction(view(step,az,sheetPoseAzimuth(crop,correction)),10,8),expected,"calibrated forward step follows photo");
}
// Reproduce the user's final screenshot: CURRENT · Side · mirrored,
// AZ 292° / EL 17°, physical reference nose and toes toward screen left.
// The previous release incorrectly sent Step forward toward the right.
{
  const a=292,e=17,crop=selectSheetView(incorrect,a);
  assert.equal(crop.view,"side");assert.equal(crop.mirrored,true);
  const step=structuredClone(base);applyRegionPreset(step,0,"left_leg","forward");
  const wrong=view(step,a,sheetPoseAzimuth(crop),img,e);
  assert.equal(direction(wrong,13,11),1,"old step points behind physical photo");
  const fixed=view(step,a,sheetPoseAzimuth(crop,correction),img,e);
  assert.equal(renderedFacing(fixed),-1);
  assert.equal(direction(fixed,13,11),-1,"actual screenshot angle: forward step points toward reference nose");
  assert.deepEqual(fixed.referenceCorners,wrong.referenceCorners,"reference crop and tilt stay unchanged");
  assert.equal(fixed.az,a);assert.equal(fixed.el,e);
  // Correct physical mask mapping independently fixes output cameras and
  // removes need for a preview correction: original side really faces right.
  const correctlyMapped=normalizeMasks({...incorrect,side:"left"});
  const real=selectSheetView(correctlyMapped,a);
  assert.equal(real.mirrored,false);
  assert.equal(renderedFacing(view(base,a,sheetPoseAzimuth(real),img,e)),1);
  // The other two screenshots are the genuine front crop at high/low
  // elevation. A profile fix must not reverse those frontal views.
  for(const [az,el] of [[18,-34],[5,59]]){
    const frontal=selectSheetView(incorrect,az);
    assert.equal(frontal.view,"front");
    assert.equal(sheetPoseAzimuth(frontal,correction),0);
    const original=view(base,az,0,img,el),adjusted=view(base,az,sheetPoseAzimuth(frontal,correction),img,el);
    assert.deepEqual(adjusted.hits,original.hits);assert.deepEqual(adjusted.referenceCorners,original.referenceCorners);
  }
  console.log("PASS: reported mirrored Side AZ 292 / EL 17 Step forward and both tilted Front screenshots");
}
for(const side of ["left","right"])for(const mirror of [false,true])for(const count of [4,6]){
  const config=normalizeMasks({side,mirror,masks:columnMasks(count)});
  for(const az of [0,45,90,180,270,315]){
    const crop=selectSheetView(config,az),actual=sheetPoseAzimuth(crop);
    assert.equal(sheetPoseAzimuth(crop,{profiles:true}),az===0||az===180?actual:(360-actual)%360);
    assert.equal(sheetPoseAzimuth(crop,{frontBack:true}),az===0||az===180?(actual+180)%360:actual);
  }
}
// Prior saved yaw, including a Front Lock-derived matrix and details; bake
// into the current copy, remove only saved camera metadata, preserve lengths,
// connections, relative detail depths, name/ref and all original bytes.
const saved=structuredClone(full),custom=addFreePoint(saved,0,400,400,0,0,.5,.5,true);
connectPoints(saved,0,"custom:"+custom,BODY+":1");
saved.valhalla_pose.rotation=cameraBasis(180,0);
saved.valhalla_pose.target_camera={session:"old-lock",azimuth:180,elevation:0};
saved.valhalla_pose.library_ref={id:"test",name:"Rotated saved",category:"Standing"};
const snapshot=JSON.stringify(saved),fitted=sourcePoseFromLibrary(saved,img,{sheet:true});
near(referenceHeading(fitted),0,"saved yaw aligned once");
assert.equal(JSON.stringify(saved),snapshot);assert.equal(fitted.valhalla_pose.rotation,undefined);
assert.equal(fitted.valhalla_pose.target_camera,undefined);
assert.deepEqual(fitted.valhalla_pose.library_ref,saved.valhalla_pose.library_ref);
assert.deepEqual(graphRow(fitted,0).links,graphRow(saved,0).links);
const factor=dist(pt(fitted,2),pt(fitted,5))/dist(pt(saved,2),pt(saved,5));
for(const {key,count} of GROUPS){
 const anchor={face_keypoints_2d:0,hand_right_keypoints_2d:4,hand_left_keypoints_2d:7,foot_right_keypoints_2d:10,foot_left_keypoints_2d:13}[key]??1;
 for(let j=0;j<count;j++)if(pt(saved,j,key))near(dist(pt(fitted,j,key),pt(fitted,anchor)),factor*dist(pt(saved,j,key),pt(saved,anchor)),"uniform fit "+key+":"+j);
}
near(dist([graphRow(fitted,0).points[0].x,graphRow(fitted,0).points[0].y,graphRow(fitted,0).points[0].z],pt(fitted,1)),factor*dist([graphRow(saved,0).points[0].x,graphRow(saved,0).points[0].y,graphRow(saved,0).points[0].z],pt(saved,1)),"custom point fit");
const ref=structuredClone(standing);ref.valhalla_pose.rotation=cameraBasis(-90,0);
near(referenceHeading(sourcePoseFromLibrary(saved,img,{referencePose:ref})),90,"ordinary image keeps established heading");
near(referenceHeading(sourcePoseFromLibrary(saved,img,{referencePose:ref,sheet:true})),0,"sheet library uses calibrated canonical front, not stale yaw");
const turned=reverseSourceFacing(fitted);
near(Math.abs(referenceHeading(turned)),180,"plain image turns around vertical axis");
for(const {key,count} of GROUPS)for(let j=0;j<count;j++){
  const original=pt(fitted,j,key),next=pt(turned,j,key);
  if(original){near(next[0],fitted.canvas_width-1-original[0],"turn X "+key+":"+j);near(next[1],original[1],"turn Y");near(next[2],-original[2],"turn Z");}
}
assert.deepEqual(graphRow(turned,0).links,graphRow(fitted,0).links);
const free=graphRow(fitted,0).points[0],turnedFree=graphRow(turned,0).points[0];
near(turnedFree.x,fitted.canvas_width-1-free.x,"custom X");near(turnedFree.y,free.y,"custom Y");near(turnedFree.z,-free.z,"custom Z");
near(Math.abs(referenceHeading(sourcePoseFromLibrary(saved,img,{referencePose:turned}))),180,"subsequent loads keep corrected facing");
const twice=reverseSourceFacing(turned);
for(const {key,count} of GROUPS)for(let j=0;j<count;j++)if(pt(fitted,j,key))near(dist(pt(fitted,j,key),pt(twice,j,key)),0,"double turn restores point");


// Repair two definitely reversed explicit feet on the Current working copy.
// A deliberately turned single foot is not silently overridden.
for(const both of [true,false]){
 const pose=structuredClone(full);
 for(const side of both?["right","left"]:["right"]){
   const key="foot_"+side+"_keypoints_2d",root=pt(pose,side==="right"?10:13);
   for(let j=0;j<3;j++){const v=pt(pose,j,key);pose.people[0][key][j*3]=2*root[0]-v[0];setPointDepth(pose,0,key,j,2*root[2]-v[2]);}
 }
 const before=JSON.stringify(pose),loaded=sourcePoseFromLibrary(pose,img,{sheet:true});
 const f=anatomicalForward(loaded,0),key="foot_right_keypoints_2d",dir=unit(sub(pt(loaded,0,key),pt(loaded,2,key)));
 assert.equal(dot(dir,f)>0,both);assert.equal(JSON.stringify(pose),before);
}

// All shipped poses, including aerial, crouched and multi-person scenes,
// load safely to a portrait; no clipping or change to the catalog seed.
for(const {pose,name} of records){
 const snapshot=JSON.stringify(pose),p=sourcePoseFromLibrary(pose,img,{sheet:true});
 assert.equal(p.people.length,pose.people.length,name);assert.equal(JSON.stringify(pose),snapshot,name);
 for(let pi=0;pi<p.people.length;pi++)for(const {key,count} of GROUPS)for(let j=0;j<count;j++){
  const q=pt(p,j,key,pi);
  if(q)assert(q.every(Number.isFinite)&&q[0]>=-1e-6&&q[0]<=p.canvas_width-1+1e-6&&q[1]>=-1e-6&&q[1]<=p.canvas_height-1+1e-6,name+" bounds");
 }
 if(pose.people.length>1){
  // One uniform fit, no independent person yaw or re-grounding.
  const a=pt(pose,1,BODY,0),b=pt(pose,1,BODY,1),c=pt(p,1,BODY,0),d=pt(p,1,BODY,1);
  const factor=dist(pt(p,2),pt(p,5))/dist(pt(pose,2),pt(pose,5));
  near(dist(c,d),dist(a,b)*factor,name+" partner spacing");
 }
}
console.log("PASS: 371 Current library loads, saved yaw, opposite feet, mislabeled/collapsed axes, uniform detail/custom fit, both sides and "+viewCases+" actual sheet crop projections; Step forward/back, fixed bone lengths and visible endpoints");

import assert from "node:assert/strict";
import {BODY,EXTRAS,normalizePose,presetPose,posePoint,projectPose,addDetailGuide,moveProjectedPoint,pointName} from "../frontend_21511/v21511/pose_core.js";
import {applyRegionPreset,detailRegions,regionRefs,regionOptions,worldPoint} from "../frontend_21511/v21511/pose_presets.js";
import {contextualGuides} from "../frontend_21511/v21511/pose_anatomy.js";
import {detailPreviewData} from "../frontend_21511/v21511/pose_detail_gallery.js";
import {selectionId,splitSelection,landmarkXYZ,distalSelection,rotateSelection,personSelection} from "../frontend_21511/v21511/pose_selection.js";
import {projectionGeometry,rotateTarget} from "../frontend_21511/v21511/pose_rotation.js";
import {addFreePoint,connectPoints,graphRow} from "../frontend_21511/v21511/pose_graph.js";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const base=normalizePose(presetPose("standing")),face="face_keypoints_2d",hand="hand_right_keypoints_2d";
const point=(p,id)=>{const a=splitSelection(id);return landmarkXYZ(p,a.pi,a.key,a.j);};
const near=(a,b,tol=1e-5)=>assert(Math.abs(a-b)<tol,`${a} vs ${b}`);
const same=(a,b)=>a.forEach((v,i)=>near(v,b[i]));
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
assert.deepEqual(detailRegions(base,0,BODY,4),["right_hand","right_arm"]);
assert.deepEqual(detailRegions(base,0,BODY,7),["left_hand","left_arm"]);
assert.deepEqual(detailRegions(base,0,BODY,10),["right_foot","right_leg"]);
assert.deepEqual(detailRegions(base,0,"foot_left_keypoints_2d",2),["left_foot","left_leg"]);
assert.deepEqual(detailRegions(base,0,BODY,0),["face","head"]);
assert.deepEqual(detailRegions(base,0,BODY,1),["head","face"]);
assert.deepEqual(detailRegions(base,0,face,50),["face","head"]);
const requested=["Admiration","Adoration","Aesthetic appreciation","Amusement","Anger","Anxiety","Awe","Awkwardness","Boredom","Calmness","Confusion","Craving","Disgust","Empathic pain","Entrancement","Excitement","Fear","Horror","Interest","Joy","Nostalgia","Relief","Romance","Sadness","Satisfaction","Sexual desire","Surprise"];
const options=regionOptions("face");
assert.equal(options.length,32);
assert.deepEqual(options.filter(x=>x.category!=="Basics").map(x=>x.label),requested);
assert.equal(new Set(options.map(x=>x.id)).size,32);
assert.equal(pointName(face,68),"Right pupil");assert.equal(pointName(face,69),"Left pupil");
const faceVariants=new Set();
for(const {id} of regionOptions("face")){
  const p=structuredClone(base);
  applyRegionPreset(p,0,"face",id);
  assert.deepEqual(p.people[0][BODY],base.people[0][BODY]);
  assert.equal(p.people[0][face].length,210);
  assert(p.people[0][face].filter((_,i)=>i%3===2).every(v=>v>0));
  for(const [k] of EXTRAS)if(k!==face)assert.deepEqual(p.people[0][k],base.people[0][k]);
  faceVariants.add(JSON.stringify(p.people[0][face]));
  const once=structuredClone(p);applyRegionPreset(p,0,"face",id);
  for(let j=0;j<70;j++)same(worldPoint(p,0,face,j),worldPoint(once,0,face,j));
  const preview=detailPreviewData("face",id);assert(preview.pts.size>=70&&preview.lines.length>50);
  applyRegionPreset(p,0,"face",id==="smile"?"surprise":"smile");
  for(const j of [...Array.from({length:17},(_,j)=>j),...Array.from({length:9},(_,j)=>j+27)])same(worldPoint(p,0,face,j),worldPoint(once,0,face,j));
}
assert.equal(faceVariants.size,regionOptions("face").length);
// A legacy face can be explicitly upgraded without changing existing points,
// even after its head has been articulated in 3D. Pupils remain independent.
{
  const p=structuredClone(base);applyRegionPreset(p,0,"face","neutral");
  const head=regionRefs(p,0,"head").map(r=>"0|"+r).filter(id=>point(p,id));
  assert(rotateSelection(p,head,selectionId(0,BODY,1),projectionGeometry(p,25,11),{yaw:29,pitch:14,roll:12}).changed);
  p.people[0][face].length=204;if(p.valhalla_pose.detail_depths?.[0]?.[face])p.valhalla_pose.detail_depths[0][face].length=68;
  const legacy=normalizePose(p);assert.equal(legacy.people[0][face].length,204);
  const old=structuredClone(legacy);
  assert(contextualGuides(legacy,0,[0,0,BODY]).some(q=>q.key===face&&q.missing===2));
  assert.equal(addDetailGuide(legacy,0,face),2);
  assert.equal(legacy.people[0][face].length,210);
  for(let j=0;j<68;j++)same(worldPoint(legacy,0,face,j),worldPoint(old,0,face,j));
  for(const [j,start] of [[68,36],[69,42]]){
    const c=Array.from({length:6},(_,k)=>worldPoint(legacy,0,face,start+k)).reduce((acc,q)=>acc.map((v,k)=>v+q[k]/6),[0,0,0]);
    same(worldPoint(legacy,0,face,j),c);
  }
  assert.equal(addDetailGuide(legacy,0,face),0);
  const complete=structuredClone(legacy);
  moveProjectedPoint(legacy,0,face,68,2,1,25,11,projectionGeometry(legacy,25,11),false);
  assert.notDeepEqual(worldPoint(complete,0,face,68),worldPoint(legacy,0,face,68));
  for(let j=0;j<70;j++)if(j!==68)same(worldPoint(complete,0,face,j),worldPoint(legacy,0,face,j));
  assert.deepEqual(legacy.people[0][BODY],complete.people[0][BODY]);
  // Applying a facial template to a rotated head preserves head placement.
  const snapshot=structuredClone(legacy);
  applyRegionPreset(legacy,0,"face","awe");
  for(const j of [...Array.from({length:17},(_,j)=>j),...Array.from({length:9},(_,j)=>j+27)])same(worldPoint(legacy,0,face,j),worldPoint(snapshot,0,face,j));
  assert.deepEqual(legacy.people[0][BODY],snapshot.people[0][BODY]);
}

for(const side of ["left","right"]){
  const k="foot_"+side+"_keypoints_2d",anchor=side==="left"?13:10,variants=new Set();
  for(const {id} of regionOptions(side+"_foot")){
    const p=structuredClone(base);
    // Exact floor ankle, including the cases which would normally point down.
    p.people[0][BODY][anchor*3+1]=p.canvas_height-1;
    const body=structuredClone(p.people[0][BODY]);
    applyRegionPreset(p,0,side+"_foot",id);
    assert.deepEqual(p.people[0][BODY],body);assert.equal(p.people[0][k].length,9);
    for(let j=0;j<3;j++)assert(worldPoint(p,0,k,j)[1]<=p.canvas_height-1);
    assert.deepEqual(p.people[0]["foot_"+(side==="left"?"right":"left")+"_keypoints_2d"],[]);
    variants.add(JSON.stringify([p.people[0][k],p.valhalla_pose.detail_depths]));
    const once=structuredClone(p);applyRegionPreset(p,0,side+"_foot",id);
    for(let j=0;j<3;j++)same(worldPoint(p,0,k,j),worldPoint(once,0,k,j));
    assert(detailPreviewData(side+"_foot",id).pts.size===4);
  }
  assert.equal(variants.size,regionOptions(side+"_foot").length);
}
// Rotate a hand with a free connected knuckle, a second person and nontrivial
// camera roll. Every pairwise distance and fixed wrist survives the edit.
const pose=structuredClone(base);
applyRegionPreset(pose,0,"right_hand","peace");applyRegionPreset(pose,0,"left_hand","open");
applyRegionPreset(pose,0,"face","smile");applyRegionPreset(pose,0,"right_foot","flat");
const wrist=worldPoint(pose,0,BODY,4),q=addFreePoint(pose,0,wrist[0]+5,wrist[1]+4);
connectPoints(pose,0,"custom:"+q,hand+":8");
pose.people.push(structuredClone(base.people[0]));pose.valhalla_pose.depths.push([...base.valhalla_pose.depths[0]]);pose.valhalla_pose.detail_depths.push({});
const rotated=rotateTarget(normalizePose(pose),25,20,10,-10,17);
const ids=distalSelection(rotated,0,BODY,4),pivot=selectionId(0,BODY,4);
assert(ids.includes(selectionId(0,"custom",q)));
const before=structuredClone(rotated),geometry=projectionGeometry(rotated,46,-18);
const result=rotateSelection(rotated,ids,pivot,geometry,{yaw:32,pitch:-15,roll:12});
assert(result.changed);same(point(before,pivot),point(rotated,pivot));
for(const a of ids)for(const b of ids)near(dist(point(before,a),point(before,b)),dist(point(rotated,a),point(rotated,b)));
for(const id of before.people.flatMap((_,i)=>personSelection(before,i)).filter(id=>!ids.includes(id)))same(point(before,id),point(rotated,id));
assert.deepEqual(rotated.valhalla_pose.rotation,before.valhalla_pose.rotation);assert.deepEqual(graphRow(rotated,0).links,graphRow(before,0).links);
assert.deepEqual(rotated.people[1],before.people[1]);
// Relative depth compensation when a body anchor moves but its details do not.
const partial=structuredClone(before),arm=[selectionId(0,BODY,2),selectionId(0,BODY,3),selectionId(0,BODY,4)];
assert(rotateSelection(partial,arm,arm[0],geometry,{yaw:30,pitch:18}).changed);
for(let j=0;j<21;j++)same(worldPoint(partial,0,hand,j),worldPoint(before,0,hand,j));
// Ground boundary: rotate a lower leg on the floor; no individual clipping.
const foot=structuredClone(base);foot.people[0][BODY][10*3+1]=foot.canvas_height-1;applyRegionPreset(foot,0,"right_foot","flat");
const fp=selectionId(0,BODY,10),fids=distalSelection(foot,0,BODY,10),prior=structuredClone(foot);
const g=projectionGeometry(foot,0,0);
let limited=rotateSelection(foot,fids,fp,g,{pitch:160});
assert(limited.limited);
for(const id of fids)assert(point(foot,id)[1]<=foot.canvas_height-1+1e-7);
for(const a of fids)for(const b of fids)near(dist(point(prior,a),point(prior,b)),dist(point(foot,a),point(foot,b)));
same(point(foot,fp),point(prior,fp));
// A facial expression rotates as one head around the neck; a tiptoe gesture
// rotates around the ankle. Both retain every selected 3D pair distance.
for(const [region,preset,rotationRegion,anchor,angles] of [
  ["face","smile","head",1,{yaw:32,pitch:14,roll:12}],
  ["right_foot","tiptoe","right_foot",10,{yaw:24,pitch:-5,roll:0}]
]){
  const p=structuredClone(base);applyRegionPreset(p,0,region,preset);
  const old=structuredClone(p),root=selectionId(0,BODY,anchor);
  const members=regionRefs(p,0,rotationRegion).map(r=>"0|"+r).filter(id=>point(p,id));
  const result=rotateSelection(p,members,root,projectionGeometry(p,25,11),angles);
  assert(result.changed,region+" rotation");
  same(point(old,root),point(p,root));
  for(const a of members)for(const b of members)near(dist(point(old,a),point(old,b)),dist(point(p,a),point(p,b)));
  for(const id of personSelection(old,0).filter(id=>!members.includes(id)))same(point(old,id),point(p,id));
}
// Python export/projection remains identical, including face and foot data.
const views=[[0,0],[180,0],[73,22]],proc=spawnSync("python",["-c","import json,sys;from pose_core import parse_pose,project_pose;p=json.load(sys.stdin);print(json.dumps([project_pose(parse_pose(p['pose']),a,e) for a,e in p['views']]))"],{cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify({pose:rotated,views}),encoding:"utf8"});
assert.equal(proc.status,0,proc.stderr);
const output=JSON.parse(proc.stdout);
for(let i=0;i<views.length;i++){const expected=projectPose(rotated,...views[i]);for(let j=0;j<2;j++)for(const key of [BODY,...EXTRAS.map(([k])=>k)])assert.deepEqual(output[i].people[j][key]||[],expected.people[j][key]||[]);}
console.log("PASS: direct contextual scopes, 32 distinct facial expressions, twelve isolated foot presets, thumbnails, rigid local orbit at nontrivial camera angles, fixed anchor, graph/others unchanged, relative detail depths, floor limits and Python parity");

// Quick menus expose every compatible family without changing the original
// primary Shift-drag region. All options come from the existing catalog.
{
  const {quickRegions,quickRegionLabel,anatomicalRegion}=await import("../frontend_21511/v21511/pose_presets.js");
  for(let j=0;j<18;j++){
    const regions=quickRegions(base,0,BODY,j);
    assert.equal(regions.length,2,"body landmark "+j);
    assert.equal(regions[0],anatomicalRegion(base,0,BODY,j));
    assert.equal(new Set(regions).size,2);
    assert(regions.every(r=>regionOptions(r).length>0&&quickRegionLabel(r)));
    assert(detailRegions(base,0,BODY,j).every(r=>regions.includes(r)));
  }
  for(const [key,expected] of [
    [face,["head","face"]],["hand_left_keypoints_2d",["left_hand","left_arm"]],
    [hand,["right_hand","right_arm"]],["foot_left_keypoints_2d",["left_leg","left_foot"]],
    ["foot_right_keypoints_2d",["right_leg","right_foot"]]
  ])assert.deepEqual(quickRegions(base,0,key,1),expected);
  // A free unconnected point has no unambiguous anatomical quick presets.
  const p=structuredClone(base),id=addFreePoint(p,0,350,400,0,0,.5,.5,true);
  assert.deepEqual(quickRegions(p,0,"custom",id),[]);
  connectPoints(p,0,"custom:"+id,BODY+":3");
  assert.deepEqual(quickRegions(p,0,"custom",id),["right_arm","right_hand"]);
  assert.deepEqual(quickRegions(p,1,BODY,3),[]);
}
console.log("PASS: quick scope includes both local families on all 18 body anchors, all detail groups and linked landmarks.");

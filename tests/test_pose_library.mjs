import assert from "node:assert/strict";
import {PRESET_CATALOG,CATEGORIES,catalogPose,groundPose,poseWithRecord} from "../frontend_21519/v21519/pose_catalog.js";
import {configurePoseLibrary,listPoseRecords,savePoseRecord,saveDefaults} from "../frontend_21519/v21519/pose_library.js";
import {normalizePose,presetPose,BODY,GROUPS} from "../frontend_21519/v21519/pose_core.js";
import {personSelection,translateSelection,landmarkXYZ,splitSelection} from "../frontend_21519/v21519/pose_selection.js";
import {projectionGeometry} from "../frontend_21519/v21519/pose_rotation.js";
import {applyAnatomicalGuide} from "../frontend_21519/v21519/pose_anatomy.js";
import {graphRow} from "../frontend_21519/v21519/pose_graph.js";
assert.equal(PRESET_CATALOG.length,371);
for(const record of PRESET_CATALOG){
  assert(CATEGORIES.includes(record.category));
  const pose=poseWithRecord(record);
  assert.equal(pose.valhalla_pose.library_ref.id,record.id);
  let lowest=0;
  for(const person of pose.people){
    const y=GROUPS.flatMap(({key})=>person[key].filter((_,i)=>i%3===1));
    assert(Math.min(...y)>=0);lowest=Math.max(lowest,...y);
    if(pose.valhalla_pose.ground_mode!=="scene")assert.equal(Math.max(...y),pose.canvas_height-1);
  }
  assert.equal(lowest,pose.canvas_height-1);
  assert.equal(normalizePose(pose).valhalla_pose.library_ref.id,record.id);
}
assert.equal(catalogPose("two-standing").people.length,2);
const p=catalogPose("standing");
applyAnatomicalGuide(p,0,"hand_right_keypoints_2d");
p.valhalla_pose.custom_graph=[{points:[{id:1,x:320,y:400,z:20}],links:[]}];
groundPose(p);
const ids=personSelection(p,0);assert.equal(ids.length,40);
const before=ids.map(id=>{const {pi,key,j}=splitSelection(id);return landmarkXYZ(p,pi,key,j);});
const delta=translateSelection(p,ids,27,-60,projectionGeometry(p,25,20),{groundOnly:true});
assert.equal(delta[1],0);
const after=ids.map(id=>{const {pi,key,j}=splitSelection(id);return landmarkXYZ(p,pi,key,j);});
for(let i=0;i<ids.length;i++)for(let k=0;k<3;k++)assert(Math.abs(after[i][k]-before[i][k]-delta[k])<1e-8);
const storage=new Map([["valhalla.multiAngle.poseLibrary.v1",JSON.stringify({"Old pose":presetPose()})]]);
globalThis.localStorage={getItem:k=>storage.get(k)};
let posts=0;const db=[];let fail=false;
configurePoseLibrary(async(path,options)=>{
  if(fail)return {ok:false,json:async()=>({error:"Disk full"})};
  if(options?.method==="POST"){
    posts++;const q=JSON.parse(options.body),record={id:"saved-"+posts,name:q.name,category:q.category,parent_id:q.parent_id,pose:q.pose};db.push(record);
    return {ok:true,json:async()=>record};
  }
  return {ok:true,json:async()=>({schema_version:1,poses:db})};
});
const [a,b]=await Promise.all([listPoseRecords(),listPoseRecords()]);assert.equal(posts,1);assert.equal(a[0].name,"Old pose");assert.equal(b.length,1);
assert(storage.has("valhalla.multiAngle.poseLibrary.v1"));
const loaded=poseWithRecord(PRESET_CATALOG[0]);const defaults=saveDefaults(loaded);
assert.equal(defaults.name,"Standing · relaxed – variant");assert.equal(defaults.category,"Standing");assert.equal(defaults.parentId,"preset:standing");
const saved=await savePoseRecord(loaded,defaults);assert.equal(saved.parent_id,"preset:standing");
assert.equal((await listPoseRecords()).length,2);
fail=true;await assert.rejects(savePoseRecord(loaded,defaults),/Disk full/);
assert.equal(posts,2);
console.log("PASS: 371 categorized grounded original presets, all-person detailed/custom selection, rigid ground-plane motion, legacy migration, default variant and server failure");

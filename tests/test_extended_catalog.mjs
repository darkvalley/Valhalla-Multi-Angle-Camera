import assert from "node:assert/strict";
import fs from "node:fs";
import {ADULT_SEGMENTS} from "../frontend_21519/v21519/adult_skeleton.js";
import {PRESET_CATALOG,CATEGORIES,poseWithRecord,groundPose} from "../frontend_21519/v21519/pose_catalog.js";
import {BODY,GROUPS,pointDepth,normalizePose} from "../frontend_21519/v21519/pose_core.js";
const seed=JSON.parse(fs.readFileSync(new URL("../pose_library_presets.json",import.meta.url),"utf8"));
assert.equal(seed.length,371);
assert.equal(new Set(seed.map(p=>p.id)).size,371);
assert.equal(CATEGORIES.length,17); // 16 built-in categories + My poses.
const extended=PRESET_CATALOG.filter(r=>r.id.startsWith("preset:original-")&&r.category!=="Partner poses"&&!r.key.startsWith("original-activity-"));
assert.equal(extended.length,237);
const signatures=new Set();
for(const record of extended){
  const pose=poseWithRecord(record),raw=record.make();
  assert.deepEqual(raw,seed.find(r=>r.id===record.id).pose);
  assert.deepEqual(normalizePose(raw),raw);
  assert(record.description&&record.tags.length>=3);
  const partner=record.category==="Multi-person"||record.key.startsWith("original-acro-partner-");
  assert.equal(pose.people.length,partner?2:1);
  const scene=raw.valhalla_pose.ground_mode==="scene";
  if(scene){assert.deepEqual(groundPose(normalizePose(raw)),raw);}
  const sig=JSON.stringify(raw.people.map((p,i)=>p[BODY].concat(raw.valhalla_pose.depths[i])));
  assert(!signatures.has(sig),record.name+" appears duplicated");signatures.add(sig);
  let sceneLowest=0;
  for(const [pi,person] of raw.people.entries()){
    let maxY=0,count=0;
    for(const {key,count:n} of GROUPS){
      assert.equal(person[key].length,3*n);
      for(let j=0;j<n;j++){
        const [x,y,c]=person[key].slice(j*3,j*3+3),z=pointDepth(raw,pi,key,j);
        assert(Number.isFinite(z)&&x>=0&&x<=raw.canvas_width-1+1e-8&&y>=0&&y<=raw.canvas_height-1+1e-8&&c===1,record.name);
        maxY=Math.max(maxY,y);count++;
      }
    }
    assert.equal(count,136);
    sceneLowest=Math.max(sceneLowest,maxY);
    if(!scene)assert(Math.abs(maxY-(raw.canvas_height-1))<1e-8,record.name+" not grounded");
    const q=j=>[...person[BODY].slice(j*3,j*3+2),pointDepth(raw,pi,BODY,j)];
    const len=(a,b)=>Math.hypot(...q(a).map((v,i)=>v-q(b)[i]));
    for(const [a,b,size] of ADULT_SEGMENTS)assert(Math.abs(len(a,b)-size)<1e-6,record.name+" distorted segment "+a+"-"+b);
  }
  assert(Math.abs(sceneLowest-(raw.canvas_height-1))<1e-8,record.name+" scene not grounded");
}
for(const key of ["original-handshake","original-high-five"]){
  const pose=PRESET_CATALOG.find(r=>r.key===key).make(),k="hand_right_keypoints_2d",j=9;
  const q=i=>[...pose.people[i][k].slice(j*3,j*3+2),pointDepth(pose,i,k,j)];
  assert(Math.hypot(...q(0).map((v,i)=>v-q(1)[i]))<1e-6,key+" palm contact");
}
const counts={"Fitness & yoga":0,"Acrobatics & balance":0,"Fashion & portraits":0,"Sexy poses":0};
for(const record of PRESET_CATALOG.slice(169,259))counts[record.category]++;
assert.deepEqual(counts,{"Fitness & yoga":20,"Acrobatics & balance":18,"Fashion & portraits":20,"Sexy poses":32});
const scenePoses=PRESET_CATALOG.filter(r=>r.key.startsWith("original-acro-partner-"));
assert.equal(scenePoses.length,9);
for(const record of scenePoses){
  const p=poseWithRecord(record),loaded=groundPose(normalizePose(JSON.parse(JSON.stringify(p))));
  assert.deepEqual(loaded,p);
  assert.equal(loaded.valhalla_pose.ground_mode,"scene");
}
for(const key of ["partner-bird","partner-throne","partner-flying-star","partner-back-fly"]){
  const p=PRESET_CATALOG.find(r=>r.key==="original-acro-"+key).make();
  const maxY=(pi)=>Math.max(...GROUPS.flatMap(({key})=>p.people[pi][key].filter((_,i)=>i%3===1)));
  assert.equal(maxY(0),p.canvas_height-1);
  assert(maxY(1)<p.canvas_height-1-85,key+" flyer must retain substantial clearance");
  // Check centroids of the two authored support contacts (foot toes / hips).
  const center=(pi,pairs)=>[0,1,2].map(k=>pairs.map(([key,j])=>k===2?pointDepth(p,pi,key,j):p.people[pi][key][j*3+k]).reduce((a,b)=>a+b)/pairs.length);
  const a=center(0,[["foot_right_keypoints_2d",0],["foot_left_keypoints_2d",0]]),b=center(1,[[BODY,8],[BODY,11]]);
  assert(Math.hypot(...a.map((v,i)=>v-b[i]))<1e-6,key+" lost support contact");
}
console.log("PASS: 237 distinct detailed 3D presets; 90 specialty additions; 136 landmarks per person; rigid segment lengths, shared ground and support contacts, exact seed parity");

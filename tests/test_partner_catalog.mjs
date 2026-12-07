import assert from "node:assert/strict";
import fs from "node:fs";
import {ADULT_SEGMENTS} from "../frontend_21519/v21519/adult_skeleton.js";
import {PRESET_CATALOG,CATEGORIES,poseWithRecord,groundPose} from "../frontend_21519/v21519/pose_catalog.js";
import {BODY,GROUPS,pointDepth,normalizePose} from "../frontend_21519/v21519/pose_core.js";
const seed=JSON.parse(fs.readFileSync(new URL("../pose_library_presets.json",import.meta.url),"utf8"));
const partners=PRESET_CATALOG.filter(r=>r.category==="Partner poses");
assert.equal(partners.length,21);assert(CATEGORIES.includes("Partner poses"));
const sig=new Set();
for(const record of partners){
  const p=record.make(),r=poseWithRecord(record);
  assert.deepEqual(p,seed.find(x=>x.id===record.id).pose);
  assert.deepEqual(normalizePose(p),p);
  assert.deepEqual(groundPose(normalizePose(r)),r);
  assert.equal(p.valhalla_pose.ground_mode,"scene");
  assert.equal(p.people.length,2);
  const fingerprint=JSON.stringify(p.people.map((a,i)=>[a[BODY],p.valhalla_pose.depths[i]]));
  assert(!sig.has(fingerprint));sig.add(fingerprint);
  const maxima=[];
  for(const [pi,person] of p.people.entries()){
    let maxY=0,n=0;
    for(const {key,count} of GROUPS){
      assert.equal(person[key].length,3*count);
      for(let j=0;j<count;j++){
        const [x,y,c]=person[key].slice(j*3,j*3+3),z=pointDepth(p,pi,key,j);
        assert(Number.isFinite(z)&&x>=0&&x<=p.canvas_width-1+1e-8&&y>=0&&y<=p.canvas_height-1+1e-8&&c===1,record.name);
        maxY=Math.max(maxY,y);n++;
      }
    }
    assert.equal(n,136);maxima.push(maxY);
    const q=j=>[...person[BODY].slice(j*3,j*3+2),pointDepth(p,pi,BODY,j)];
    const len=(a,b)=>Math.hypot(...q(a).map((v,i)=>v-q(b)[i]));
    for(const [a,b,size] of ADULT_SEGMENTS)assert(Math.abs(len(a,b)-size)<1e-6,record.name+" distorted segment "+a+"-"+b);
  }
  assert(Math.abs(maxima[0]-(p.canvas_height-1))<1e-8,record.name+" first person must ground");
  if(record.tags.includes("lift"))assert(maxima[1]<p.canvas_height-1-40,record.name+" lifted partner lost clearance");
  // A contact marker may be a body surface slightly offset from a joint.
  // Allow <= 12px for a fully extended arm that cannot reach the exact target.
  for(const c of record.checkContacts())assert(Math.hypot(...c.actual.map((v,i)=>v-c.target[i]))<12,record.name+" missed hand contact");
}
console.log("PASS: 21 distinct partner scene presets; 272 landmarks/scene; two-bone IK lengths, palm contacts, grounding, carried height, exact seed parity and reopening.");

import assert from "node:assert/strict";
import fs from "node:fs";
import {ADULT_SEGMENTS} from "../frontend_21511/v21511/adult_skeleton.js";
import {PRESET_CATALOG,poseWithRecord,groundPose} from "../frontend_21511/v21511/pose_catalog.js";
import {BODY,GROUPS,pointDepth,normalizePose,projectPose} from "../frontend_21511/v21511/pose_core.js";
import {projectionGeometry} from "../frontend_21511/v21511/pose_rotation.js";
const seed=JSON.parse(fs.readFileSync(new URL("../pose_library_presets.json",import.meta.url),"utf8"));
const newRecords=PRESET_CATALOG.filter(r=>r.key.startsWith("original-activity-"));
assert.equal(newRecords.length,91);
assert.deepEqual(PRESET_CATALOG.slice(280).map(r=>r.id),newRecords.map(r=>r.id));
assert.equal(newRecords.filter(r=>r.category==="Sexy poses").length,14);
assert.equal(PRESET_CATALOG.filter(r=>r.category==="Sexy poses").length,46);
const rowCounts={};
const sig=new Set();
for(const record of newRecords){
  const p=record.make(),r=poseWithRecord(record);
  assert.deepEqual(p,seed.find(x=>x.id===record.id).pose);
  assert.deepEqual(normalizePose(p),p);
  const reopened=groundPose(normalizePose(JSON.parse(JSON.stringify(r))));
  assert.deepEqual(reopened,r,record.name);
  const row=record.tags[3];rowCounts[row]=(rowCounts[row]||0)+1;
  const fingerprint=JSON.stringify(p.people.map((a,i)=>[a[BODY],p.valhalla_pose.depths[i]]));
  assert(!sig.has(fingerprint),record.name+" exact duplicate");sig.add(fingerprint);
  const expected=record.key.endsWith("linked-game")?3:record.category==="Multi-person"?2:1;
  assert.equal(p.people.length,expected);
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
    assert.equal(n,136);assert(Math.abs(maxY-(p.canvas_height-1))<1e-8,record.name+" not grounded");
    const q=j=>[...person[BODY].slice(j*3,j*3+2),pointDepth(p,pi,BODY,j)];
    const len=(a,b)=>Math.hypot(...q(a).map((v,i)=>v-q(b)[i]));
    for(const [a,b,size] of ADULT_SEGMENTS)assert(Math.abs(len(a,b)-size)<1e-6,record.name+" distorted segment "+a+"-"+b);
  }
  for(const az of [0,45,90,180]){
    const geometry=projectionGeometry({...p,valhalla_pose:{...p.valhalla_pose,fit_rotation:true}},az,12);
    const projected=projectPose(p,az,12,.5,.5,geometry);
    assert.equal(projected.people.length,p.people.length);
    assert(projected.people.every(person=>person[BODY].every(Number.isFinite)),record.name+" invalid projection");
  }
}
assert.deepEqual(rowCounts,{"running":5,"jumping":7,"loitering":5,"breaking":6,"ballet dancing":5,"playing":7,"rocking":6,"working":8,"fighting":7,"rioting":5,"walking":4,"showing off":5,"stretching":7,"glamour figure study":14});
const pose=id=>newRecords.find(r=>r.key.endsWith(id)).make();
const chain=pose("linked-game");
assert.equal(chain.valhalla_pose.ground_mode,"scene");
const point=(p,pi,key,i)=>[...p.people[pi][key].slice(i*3,i*3+2),pointDepth(p,pi,key,i)];
for(let i=0;i<2;i++){
  const a=point(chain,i,"hand_left_keypoints_2d",9),b=point(chain,i+1,"hand_right_keypoints_2d",9);
  assert(Math.hypot(...a.map((v,j)=>v-b[j]))<1e-6,"linked hands disconnected");
}
const wheel=pose("stretch-wheel");
for(const key of GROUPS.map(g=>g.key).filter(key=>key.startsWith("hand_")||key.startsWith("foot_"))){
  assert(wheel.canvas_height-1-Math.max(...wheel.people[0][key].filter((_,i)=>i%3===1))<10,"wheel support not on ground");
}
const cheek=pose("glam-cheeks");
for(const [side,sign] of [["right",-1],["left",1]]){
  const key="hand_"+side+"_keypoints_2d",root=point(cheek,0,key,0),tip=point(cheek,0,key,12);
  assert(tip[1]<root[1]-45&&sign*(tip[0]-root[0])>0,"cheek fingers should point up and outward");
}
console.log("PASS: 91 added poses (77 activities, 14 glamour), 13 gesture families, all 136-keypoint rigs, rigid segment lengths, exact seed parity, repeat loading, front/side projection, linked hands and floor contacts");

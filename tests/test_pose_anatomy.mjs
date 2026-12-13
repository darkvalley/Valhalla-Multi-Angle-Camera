import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {BODY,EDGES,presetPose,normalizePose,posePoint,pointDepth,projectPose,removePoint,movePoint,setPointDepth} from "../frontend_21542/v21542/pose_core.js";
import {CUSTOM,ref,graphRow,addFreePoint,connectPoints} from "../frontend_21542/v21542/pose_graph.js";
import {assignmentOptions,assignmentStatus,assignLandmark,contextualGuides,customContextLabel,applyAnatomicalGuide} from "../frontend_21542/v21542/pose_anatomy.js";

const right="hand_right_keypoints_2d",left="hand_left_keypoints_2d",face="face_keypoints_2d",rfoot="foot_right_keypoints_2d",lfoot="foot_left_keypoints_2d";
const wrist=ref(BODY,4),wristLeft=ref(BODY,7);
const bases=[1,5,9,13,17];
const point=(p,x,y,anchor,pi=0)=>{const j=addFreePoint(p,pi,x,y,0,0,.5,.5);if(anchor)connectPoints(p,pi,ref(CUSTOM,j),anchor);return j;};
const options=(p,id,pi=0)=>assignmentOptions(p,pi,id).map(q=>q.value);
const refs=(k,js)=>js.map(j=>ref(k,j));
const set=(p,k,j,x=200+j,y=360+j,z=0)=>{movePoint(p,0,k,j,x,y);setPointDepth(p,0,k,j,z);};
const choices=(p,anchor)=>{const id=point(p,180,380,anchor);return options(p,id);};
for(const [key,bodyWrist] of [[right,4],[left,7]]){
  const p=presetPose(),body=structuredClone(p.people[0][BODY]);
  const root=ref(BODY,bodyWrist);
  assert.deepEqual(contextualGuides(p,0,[0,bodyWrist,BODY],"all").map(x=>x.key),[key]);
  for(let f=0;f<5;f++){
    const base=1+f*4, id=point(p,180+f*20,420+f*5,root);
    assert.deepEqual(options(p,id),refs(key,bases.slice(f)),"only unused bases from wrist");
    assert(customContextLabel(p,0,id).startsWith(key===right?"Right hand":"Left hand"));
    assert.throws(()=>assignLandmark(p,0,id,key,base+3),"cannot skip to tip");
    assert.throws(()=>assignLandmark(p,0,id,key===right?left:right,base),"cannot swap left/right");
    graphRow(p,0).points.find(q=>q.id===id).z=50+f*3;
    const before=projectPose(p,90,30).people[0].valhalla_custom.points.find(q=>q.id===id).point;
    assert.equal(assignLandmark(p,0,id,key,base).j,base);
    assert.deepEqual(posePoint(p.people[0],base,key),[180+f*20,420+f*5,1]);
    assert.equal(pointDepth(p,0,key,base),50+f*3);
    assert.deepEqual(posePoint(projectPose(p,90,30).people[0],base,key),before);
    assert.throws(()=>assignLandmark(p,0,id,key,base));
    assert.deepEqual(choices(p,ref(key,0)),refs(key,bases.slice(f+1)),"hand root has identical base choices");
    // All four stages of each finger, never another finger or a skipped joint.
    for(let j=base+1;j<=base+3;j++){
      const n=point(p,180+f*20,440+j*2,ref(key,j-1));
      assert.deepEqual(options(p,n),[ref(key,j)]);
      assignLandmark(p,0,n,key,j);
    }
    assert.deepEqual(choices(p,ref(key,base+3)),[],"complete tip is terminal");
  }
  assert.deepEqual(p.people[0][BODY],body);
  assert.deepEqual(posePoint(p.people[0],0,key),posePoint(p.people[0],bodyWrist,BODY));
  assert.equal(graphRow(p,0).links.filter(e=>!e.some(r=>r.startsWith("custom:"))).length,0,"no redundant canonical hand links after assignment");
  assert.deepEqual(contextualGuides(p,0,[0,bodyWrist,BODY],"all"),[]);
  assert.deepEqual(choices(p,root),[],"no duplicate bases in a complete hand");
  // Opposite hand remains independent.
  assert.deepEqual(choices(p,key===right?wristLeft:wrist),refs(key===right?left:right,bases));
}

// Repair incomplete imports: neighbouring missing joints in BOTH directions
// are valid, but no jump and no other finger. Retain all existing data.
const partial=presetPose();set(partial,right,4,225,475,12);set(partial,right,0,230,407);
assert.deepEqual(choices(partial,ref(right,4)),[ref(right,3)]);
assert.deepEqual(choices(partial,wrist),refs(right,bases));
set(partial,right,2,220,440);
assert.deepEqual(choices(partial,ref(right,2)),[ref(right,3),ref(right,1)]);
const gap=point(partial,222,450,ref(right,2));connectPoints(partial,0,ref(CUSTOM,gap),ref(right,4));
assert.deepEqual(options(partial,gap),[ref(right,3)]);
assignLandmark(partial,0,gap,right,3);
assert.deepEqual(posePoint(partial.people[0],4,right),[225,475,1]);

// The current release must load old wrist-to-tip shortcuts without modifying
// them. "Add guide" fills gaps using the user's 3D geometry and prunes the
// obsolete shortcuts after the canonical path exists.
const legacy=presetPose(),selectedTips=[];
for(let f=0;f<5;f++){
  const j=4+f*4;set(legacy,right,j,180+f*20,420+f*5,50+f*3);
  connectPoints(legacy,0,wrist,ref(right,j));
  selectedTips.push({j,point:posePoint(legacy.people[0],j,right),z:pointDepth(legacy,0,right,j)});
}
const snapshot=JSON.stringify(legacy);
const old=normalizePose(snapshot);
assert.equal(graphRow(old,0).links.length,5);
assert.deepEqual(choices(old,wrist),refs(right,bases));
assert.equal(applyAnatomicalGuide(legacy,0,right),16);
assert.equal(graphRow(legacy,0).links.length,0);
for(const tip of selectedTips){
  assert.deepEqual(posePoint(legacy.people[0],tip.j,right),tip.point);
  assert.equal(pointDepth(legacy,0,right,tip.j),tip.z);
  const a=posePoint(legacy.people[0],0,right),q=posePoint(legacy.people[0],tip.j-2,right);
  assert(Math.abs(q[0]-(a[0]+tip.point[0])/2)<1e-8);
  assert(Math.abs(q[1]-(a[1]+tip.point[1])/2)<1e-8);
}

// Free chains inherit a region label, but cannot skip the unknown parent.
const chain=presetPose(),parent=point(chain,520,380,wristLeft),child=point(chain,550,430,ref(CUSTOM,parent));
assert.deepEqual(options(chain,parent),refs(left,bases));
assert.deepEqual(options(chain,child),[]);
assert(customContextLabel(chain,0,child).startsWith("Left hand"));
assert(assignmentStatus(chain,0,child).startsWith("Assign the adjacent free point"));
assignLandmark(chain,0,parent,left,5);
assert.deepEqual(options(chain,child),[ref(left,6)]);
assignLandmark(chain,0,child,left,6);
assert.equal(graphRow(chain,0).points.length,0);

const conflict=presetPose(),ambiguous=point(conflict,400,400,wrist);
connectPoints(conflict,0,ref(CUSTOM,ambiguous),wristLeft);
assert.deepEqual(options(conflict,ambiguous),[],"no cross-hand guess");
const bend=point(conflict,210,270,ref(BODY,3));connectPoints(conflict,0,ref(CUSTOM,bend),wrist);
assert.deepEqual(options(conflict,bend),[],"keep free bend between existing joints");
const finger=presetPose();set(finger,right,1);set(finger,right,5);
const cross=point(finger,210,370,ref(right,1));connectPoints(finger,0,ref(CUSTOM,cross),ref(right,5));
assert.deepEqual(options(finger,cross),[],"no cross-finger guess");

// Body restoration only uses existing COCO-18 neighbouring bones.
for(let j=0;j<18;j++){
  const p=presetPose();
  const adjacent=EDGES.flatMap(([a,b])=>a===j?[b]:b===j?[a]:[]);
  for(let k=0;k<18;k++)if(k!==j)removePoint(p,0,BODY,k);
  assert.deepEqual(choices(p,ref(BODY,j)).filter(r=>r.startsWith(BODY+":")).sort(),refs(BODY,adjacent).sort());
}
const missingBody=presetPose();removePoint(missingBody,0,BODY,4);
const restore=point(missingBody,210,390,ref(BODY,3));
assert.deepEqual(options(missingBody,restore),[wrist]);
assignLandmark(missingBody,0,restore,BODY,4);
assert.equal(posePoint(missingBody.people[0],4)[2],1);

// Relevant facial entry points and adjacent contour joints, not all 68.
const head=presetPose();
assert.deepEqual(choices(head,ref(BODY,0)),refs(face,[30,33,51]));
assert.deepEqual(choices(head,ref(BODY,14)),refs(face,[21,36,39,68]));
assert.deepEqual(choices(head,ref(BODY,15)),refs(face,[22,42,45,69]));
assert.deepEqual(choices(head,ref(BODY,16)),refs(face,[0]));
assert.deepEqual(choices(head,ref(BODY,17)),refs(face,[16]));
set(head,face,0);
assert.deepEqual(choices(head,ref(face,0)),[ref(face,1)]);
set(head,face,36);
assert.deepEqual(choices(head,ref(face,36)),refs(face,[37,41]),"closed eye ring");
set(head,face,17);
assert.deepEqual(choices(head,ref(face,17)),[ref(face,18)]);
set(head,face,51);
assert.deepEqual(choices(head,ref(face,51)),refs(face,[50,52,62]),"outer lip and entry to inner contour");
set(head,face,30);
assert.deepEqual(choices(head,ref(face,30)),refs(face,[29,33]));
// Pupils are canonical even before an imported 68-point face is upgraded.
while(head.people[0][face].length<70*3)head.people[0][face].push(0,0,0);
assert(choices(head,ref(BODY,14)).includes(ref(face,68)));
assert(!choices(head,ref(BODY,14)).includes(ref(face,69)));

// Feet use this editor's existing ankle-to-three-points topology.
const feet=presetPose();
assert.deepEqual(choices(feet,ref(BODY,10)),refs(rfoot,[0,1,2]));
assert.deepEqual(choices(feet,ref(BODY,13)),refs(lfoot,[0,1,2]));
const toe=point(feet,300,740,ref(BODY,10));assignLandmark(feet,0,toe,rfoot,0);
assert.deepEqual(choices(feet,ref(BODY,10)),refs(rfoot,[1,2]));
assert.deepEqual(choices(feet,ref(rfoot,0)),[]);
removePoint(feet,0,BODY,10);
assert.deepEqual(choices(feet,ref(rfoot,0)),[ref(BODY,10)]);

// Person scoping and backend roundtrip of the legacy full hand.
const multi=presetPose();multi.people.push(structuredClone(multi.people[0]));multi.valhalla_pose.depths.push(Array(18).fill(0));
const a=point(multi,180,420,wrist,0),b=point(multi,180,420,wrist,1);
assignLandmark(multi,0,a,right,1);
assert.deepEqual(options(multi,b,1),refs(right,bases));
const typed=normalizePose(JSON.stringify(legacy));
const proc=spawnSync("python",["-c","import json,sys; from pose_core import parse_pose,project_pose; print(json.dumps(project_pose(parse_pose(json.load(sys.stdin)),90,30)))"],{cwd:fileURLToPath(new URL("../",import.meta.url)),input:JSON.stringify(typed),encoding:"utf8"});
assert.equal(proc.status,0,proc.stderr);
assert.deepEqual(JSON.parse(proc.stdout).people[0][right],projectPose(typed,90,30).people[0][right]);
console.log("PASS: strict adjacent anatomy, both hands and all finger stages, legacy tips, guide interpolation, free chains, conflicts, COCO body, face contours, feet, multiple people and backend projection");

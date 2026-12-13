import assert from "node:assert/strict";
import {groundY,gridStep,snapCoordinate,drawPoseGround} from "../frontend_21542/v21542/pose_ground.js";
import {BODY,presetPose,posePoint,pointDepth,moveProjectedPoint,placeProjectedPoint,addDetailGuide,normalizePose} from "../frontend_21542/v21542/pose_core.js";
import {projectionGeometry,screenPoint,rotateTarget} from "../frontend_21542/v21542/pose_rotation.js";
import {addFreePoint,moveFreePoint,graphRow,ref,CUSTOM} from "../frontend_21542/v21542/pose_graph.js";
import {translateRegion,regionRefs,worldPoint} from "../frontend_21542/v21542/pose_presets.js";
import {poseHistoryShortcut,ownsPoseFocus} from "../frontend_21542/v21542/pose_history.js";
const tol=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
let p=presetPose(),step=gridStep(p),floor=groundY(p);
assert.equal(step,16);assert.equal(floor,767);
const baseline=posePoint(p.people[0],4);
moveProjectedPoint(p,0,BODY,4,22,17,0,0,null,true);
const a=posePoint(p.people[0],4);
tol(a[0],snapCoordinate(p,0,baseline[0]+22));tol(a[1],snapCoordinate(p,1,baseline[1]+17));
assert.equal(pointDepth(p,0,BODY,4),0);
const b=posePoint(p.people[0],4);
moveProjectedPoint(p,0,BODY,4,35,0,90,0,null,true);
tol(posePoint(p.people[0],4)[0],b[0]);tol(posePoint(p.people[0],4)[1],b[1]);tol(pointDepth(p,0,BODY,4),-32);
moveProjectedPoint(p,0,BODY,4,0,1500,0,0,null,false);
assert.equal(posePoint(p.people[0],4)[1],floor);
assert.equal(posePoint(p.people[0],4)[1],groundY(normalizePose(p)));
// Inverse-project a point through tilted / rotated views; a very large
// downward world displacement must stop at ground, not screen bottom.
for(const [az,el,rotated] of [[45,30,false],[90,-45,false],[30,20,true]]){
  p=rotated?rotateTarget(presetPose(),0,0,25,30,18):presetPose();
  const g=projectionGeometry(p,az,el),orig=posePoint(p.people[0],4),z=pointDepth(p,0,BODY,4);
  // Drag in the screen direction which increases canonical Y.
  const a=screenPoint(g,orig[0],orig[1],z),right=screenPoint(g,orig[0],orig[1]+10000,z);
  moveProjectedPoint(p,0,BODY,4,right[0]-a[0],right[1]-a[1],az,el,g,true);
  assert.equal(posePoint(p.people[0],4)[1],groundY(p));
}
p=presetPose();const foot="foot_left_keypoints_2d";addDetailGuide(p,0,foot);
const y0=posePoint(p.people[0],13)[1],relative=p.people[0][foot][1]-y0;
moveProjectedPoint(p,0,BODY,13,0,900);
assert(p.people[0][foot].filter((_,i)=>i%3===1).every(y=>y<=groundY(p)+1e-8));
tol(p.people[0][foot][1]-posePoint(p.people[0],13)[1],relative);
p=presetPose();let id=addFreePoint(p,0,300,740,0,0,.5,.5,false,null,true);
let q=graphRow(p,0).points[0];tol(q.x,snapCoordinate(p,0,300));tol(q.y,snapCoordinate(p,1,740));
moveFreePoint(p,0,id,0,500,0,0,false,null,true);assert.equal(q.y,groundY(p));
id=addFreePoint(p,0,300,1000,0,0,.5,.5,false,null,false);assert.equal(graphRow(p,0).points[1].y,groundY(p));
p=presetPose();placeProjectedPoint(p,0,BODY,13,330,1000,0,0,.5,.5,null,true);assert.equal(posePoint(p.people[0],13)[1],groundY(p));
p=presetPose();addDetailGuide(p,0,foot);
const refs=regionRefs(p,0,"left_leg"),before=refs.map(r=>{const [key,j]=r.split(":");return worldPoint(p,0,key,+j);});
const delta=translateRegion(p,0,"left_leg",25,1000,projectionGeometry(p),{snap:true,anchor:ref(BODY,13)});
assert(delta[1]>0);
for(let i=0;i<refs.length;i++){const [key,j]=refs[i].split(":");const pt=worldPoint(p,0,key,+j);assert(pt[1]<=groundY(p)+1e-8);pt.forEach((v,k)=>tol(v-before[i][k],delta[k]));}
// Projected grid lines match canonical floor location, changes with elevation.
const lines=[],labels=[];let from;
const ctx={save(){},restore(){},beginPath(){},moveTo(...a){from=a;},lineTo(...b){lines.push([from,b]);},stroke(){},fillText(s){labels.push(s);}};
p=presetPose();drawPoseGround(ctx,p,projectionGeometry(p,0,0),{x:0,y:0,sx:1,sy:1});
assert(lines.every(l=>l.every(q=>Math.abs(q[1]-groundY(p))<1e-6)));assert(labels.includes("GROUND · Y=0"));
lines.length=0;drawPoseGround(ctx,p,projectionGeometry(p,35,30),{x:0,y:0,sx:1,sy:1});
assert(lines.length>10&&lines.some(([a,b])=>Math.abs(a[1]-b[1])>1));
// Shortcuts: scope is handled by the panel, consume even an empty stack;
// repeated keydown does not erase several history entries.
let undo=0,redo=0,prevented=0,stopped=0;
const evt=(key,extra={})=>({key,ctrlKey:true,preventDefault(){prevented++},stopImmediatePropagation(){stopped++},...extra});
const actions={undo:()=>undo++,redo:()=>redo++};
assert(poseHistoryShortcut(evt("z"),actions));assert(poseHistoryShortcut(evt("z",{repeat:true}),actions));assert(poseHistoryShortcut(evt("z",{shiftKey:true}),actions));assert(poseHistoryShortcut(evt("y"),actions));assert(!poseHistoryShortcut(evt("a"),actions));
assert.equal(undo,1);assert.equal(redo,2);assert.equal(prevented,4);assert.equal(stopped,4);
assert(poseHistoryShortcut(evt("z",{target:{tagName:"INPUT",type:"text"}}),actions));assert.equal(undo,1);assert.equal(prevented,4);
const canvas={};assert(ownsPoseFocus({target:canvas},canvas));assert(!ownsPoseFocus({target:{}},canvas));
console.log("PASS: canonical floor at all view angles, snap on changed axes, detail/anchor and rigid group floor constraints, placements, grid rendering and keyboard shortcut scoping");

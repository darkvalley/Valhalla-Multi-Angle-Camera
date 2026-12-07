import assert from "node:assert/strict";
import {poseLighting} from "../frontend_21519/v21519/pose_shading.js";
import {renderInlinePose} from "../frontend_21519/v21519/pose_inline.js";
import {presetPose,addDetailGuide,projectPose} from "../frontend_21519/v21519/pose_core.js";
import {rotateTarget} from "../frontend_21519/v21519/pose_rotation.js";
import {addFreePoint,connectPoints,graphRow} from "../frontend_21519/v21519/pose_graph.js";
const c="#ffaa00",lum=hex=>{
  const str=hex.length===4?[...hex.slice(1)].map(a=>a+a).join(""):hex.slice(1);
  return [0,2,4].map((i,j)=>parseInt(str.slice(i,i+2),16)*[.2126,.7152,.0722][j]).reduce((a,b)=>a+b,0);
};
const front=poseLighting(1,0,[-10,10]),side=poseLighting(0,0,[-10,10]),back=poseLighting(-1,0,[-10,10]);
assert.equal(front.color(c,10),c);assert.equal(front.color(c,-10),c);
assert.equal(back.color(c,10),back.color(c,-10));
assert(lum(front.color(c,0))>lum(side.color(c,0))&&lum(side.color(c,0))>lum(back.color(c,0)));
assert(lum(side.color(c,10))>lum(side.color(c,-10)));
assert.equal(poseLighting(-1,1,[-10,10]).color(c,0),c);
assert(lum(poseLighting(-1,.8).color(c,0))>lum(poseLighting(-1,.2).color(c,0)));
for(let degree=0;degree<180;degree++){
  const a=poseLighting(Math.cos(degree*Math.PI/180),.15).color(c,0);
  const b=poseLighting(Math.cos((degree+1)*Math.PI/180),.15).color(c,0);
  assert(lum(a)+.11>=lum(b),"angle-only color blend must be monotonic to rounding tolerance");
}
function canvas(){
  const events=[],stack=[];
  const ctx={
    globalAlpha:1,fillStyle:null,strokeStyle:null,
    save(){stack.push({globalAlpha:this.globalAlpha,fillStyle:this.fillStyle,strokeStyle:this.strokeStyle});},
    restore(){Object.assign(this,stack.pop());},
    setTransform(){},fillRect(){},beginPath(){},arc(){},moveTo(){},lineTo(){},clip(){},rect(){},transform(...m){events.push({type:"transform",m});},
    fill(){events.push({type:"fill",color:this.fillStyle,alpha:this.globalAlpha});},
    stroke(){events.push({type:"stroke",color:this.strokeStyle,alpha:this.globalAlpha});},
    fillText(){},strokeText(){},drawImage(){events.push({type:"image",alpha:this.globalAlpha});},
    createLinearGradient(){return {stops:[],addColorStop(t,c){this.stops.push([t,c]);}};}
  };
  return {events,stack,ctx,clientWidth:350,clientHeight:400,getContext:()=>ctx,getBoundingClientRect:()=>({width:350,height:400})};
}
const pose=presetPose("standing");
for(const k of ["face_keypoints_2d","hand_left_keypoints_2d","foot_right_keypoints_2d"])addDetailGuide(pose,0,k);
pose.valhalla_pose.depths[0][2]=-35;pose.valhalla_pose.depths[0][3]=35;
const lonely=addFreePoint(pose,0,400,400),linked=addFreePoint(pose,0,380,375);
connectPoints(pose,0,"custom:"+linked,"pose_keypoints_2d:1");
const p0=projectPose(pose,180,0);
const renderer=canvas();
const draw=(opts)=>{renderer.events.length=0;return renderInlinePose(renderer,pose,{backOpacity:.15,...opts});};
const first=draw({az:0}),frontFills=renderer.events.filter(e=>e.type==="fill").map(e=>e.color);
const rear=draw({az:180}),rearFills=renderer.events.filter(e=>e.type==="fill").map(e=>e.color);
assert.equal(first.hits.length,rear.hits.length);
assert.notDeepEqual(frontFills,rearFills);
assert(frontFills.includes("#ff0000"));assert(!rearFills.includes("#ff0000"));
assert(rearFills.includes("#ffffff"),"unconnected points stay white even when rear is dim");
draw({az:48});assert(renderer.events.some(e=>e.type==="stroke"&&e.color?.stops?.length===2),"oblique bones use actual gradients");
draw({az:180,backOpacity:1});assert(renderer.events.some(e=>e.type==="fill"&&e.color==="#ff0000"));
const image={naturalWidth:768,naturalHeight:768};
draw({source:true,image,az:180,mirror:true,backOpacity:.2});
assert(Math.abs(renderer.events.find(e=>e.type==="image").alpha-.2)<1e-10);
assert(renderer.events.some(e=>e.type==="transform"&&e.m[0]<0),"rear photo is mirrored");
draw({source:true,image,az:180,mirror:false,backOpacity:.2});
assert(!renderer.events.some(e=>e.type==="image"),"Mirror back off hides rear photo");
assert(renderer.events.some(e=>e.type==="fill"),"skeleton remains editable even with rear photo hidden");
draw({source:true,image,az:0,mirror:false,backOpacity:0});
assert.equal(renderer.events.find(e=>e.type==="image").alpha,1);
assert.deepEqual(projectPose(pose,180,0),p0,"lighting never changes actual conditioning data");
const turned=rotateTarget(pose,0,0,180,0);
renderer.events.length=0;renderInlinePose(renderer,turned,{az:0,backOpacity:0});
assert(!renderer.events.some(e=>e.type==="fill"&&e.color==="#ff0000"),"orientation uses rotated model's actual normal");
assert.equal(renderer.stack.length,0);
console.log("PASS: front/rear colors, monotonic blend, depth gradients, opacity endpoints, actual rotated front, orphan visibility, mirrored photo toggle and unchanged OpenPose payload");

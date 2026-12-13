import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {renderInlinePose} from "../frontend_21542/v21542/pose_inline.js";
import {renderCameraViews} from "../frontend_21542/v21542/camera_renderer.js";
import {normalizePose,presetPose} from "../frontend_21542/v21542/pose_core.js";
import {projectionGeometry,screenPoint,rotateTarget} from "../frontend_21542/v21542/pose_rotation.js";
globalThis.window={devicePixelRatio:1};
const pose=normalizePose(presetPose("standing")),original=JSON.stringify(pose);
function canvas(){
  const events=[],stack=[];let path=[];
  const cv={clientWidth:600,clientHeight:480,width:600,height:480,getBoundingClientRect:()=>({width:600,height:480}),events,stack,getContext:()=>ctx};
  const ctx={canvas:cv,globalAlpha:1,strokeStyle:"",fillStyle:"",lineWidth:1,
    save(){stack.push({globalAlpha:this.globalAlpha,strokeStyle:this.strokeStyle,fillStyle:this.fillStyle,lineWidth:this.lineWidth});},
    restore(){assert(stack.length,"Canvas restore without save");Object.assign(this,stack.pop());},
    beginPath(){path=[];},moveTo(...a){path.push(a);},lineTo(...a){path.push(a);},arc(...a){path.push(a);},closePath(){},
    stroke(){events.push({type:"stroke",color:this.strokeStyle,alpha:this.globalAlpha,width:this.lineWidth,path:structuredClone(path)});},
    fill(){events.push({type:"fill",color:this.fillStyle,alpha:this.globalAlpha,path:structuredClone(path)});},
    strokeText(text){events.push({type:"text",text,alpha:this.globalAlpha});},
    fillText(text){events.push({type:"text",text,alpha:this.globalAlpha});},
    drawImage(){events.push({type:"image",alpha:this.globalAlpha});},
    setTransform(){},fillRect(){},clearRect(){},rect(){},clip(){},transform(){},setLineDash(){}
  };
  return cv;
}

const axisColors=["#f16a73","#56d69c","#65a3ff"];
const axisSteps=[[1,0,0],[0,-1,0],[0,0,1]];
const cardinal=["90°","270°","TOP","BOTTOM","0°","180°"];
const isAxis=e=>axisColors.includes(e.color);
const texts=c=>c.events.filter(e=>e.type==="text").map(e=>e.text);
for(const source of [true,false])for(const p of [pose,rotateTarget(pose,35,20,49,12,30)])for(const [az,el] of [[0,0],[90,0],[180,0],[270,0],[35,28],[210,-35],[0,90],[0,-90]]){
 const options={source,az,el,heading:false,overlay:false,fitProjection:true,zoom:1.2,pan:[15,-8]};
 const none=canvas(),no=renderInlinePose(none,p,options);assert.equal(none.events.length,0);
 const arrows=canvas(),view=renderInlinePose(arrows,p,{...options,axes:true});
 assert(arrows.events.some(isAxis));assert.equal(texts(arrows).length,0);
 const labelOnly=canvas();renderInlinePose(labelOnly,p,{...options,labels:true});
 assert(!labelOnly.events.some(e=>e.type==="stroke"||e.type==="fill"));
 for(const name of cardinal)assert(texts(labelOnly).some(t=>t.split(" / ").includes(name)),"missing label "+name);
 const both=canvas(),final=renderInlinePose(both,p,{...options,axes:true,labels:true});
 for(const name of cardinal)assert(texts(both).some(t=>t.includes(name)),"missing "+name);
 assert.deepEqual(both.events.filter(e=>e.type!=="text"&&isAxis(e)),arrows.events.filter(e=>e.type!=="text"&&isAxis(e)),"labels do not move the axes");
 assert.deepEqual(final.projection,no.projection);assert.deepEqual(final.g,no.g);
 const center=[p.canvas_width/2,p.canvas_height/2,0];
 const screen=xyz=>{const [u,v]=screenPoint(view.projection,...xyz);return [view.g.x+u*view.g.sx,view.g.y+v*view.g.sy];};
 const origin=screen(center);
 for(let i=0;i<3;i++){
   const line=both.events.find(e=>e.type==="stroke"&&e.color===axisColors[i]&&e.width===1.8);
   const endpoint=screen(center.map((v,j)=>v+100*axisSteps[i][j]));
   const ref=endpoint.map((v,j)=>v-origin[j]);
   if(!line){assert(Math.hypot(...ref)<5,"missing non-edge-on axis");continue;}
   const [start,end]=line.path;
   assert(Math.hypot(start[0]-origin[0],start[1]-origin[1])<1e-6);
   const d=end.map((v,j)=>v-start[j]);
   assert(d[0]*ref[0]+d[1]*ref[1]>0,"reversed axis");
   assert(Math.abs(d[0]*ref[1]-d[1]*ref[0])<1e-5,"axis diverges from pose projection");
 }
 assert.equal(both.getContext().globalAlpha,1);assert.equal(both.stack.length,0);
}
// Guides do not change editable hit locations or the stored pose.
const a=canvas(),b=canvas(),opts={az:35,el:30,grid:true,heading:false,fitProjection:true};
const before=renderInlinePose(a,pose,opts),after=renderInlinePose(b,pose,{...opts,axes:true,labels:true});
assert.deepEqual(before.hits,after.hits);assert.equal(JSON.stringify(pose),original);
// Legacy Outline no longer paints the photo border; 2D look also has
// independent directional labels, with or without colored axes.
const profile=JSON.parse(readFileSync(new URL("../web/camera_lora_profiles.json",import.meta.url))).profiles[0];
const state={profile,image:null,azimuth:35,elevation:25,pivotX:.5,pivotY:.5,overviewAz:35,overviewEl:22,
 settings:{axes:false,grid:false,labels:false,frustum:false,mirror:true,backOpacity:.65}};
const views=(settings,extra={})=>{const orbit=canvas(),look=canvas();renderCameraViews(orbit,look,{...state,...extra,settings:{...state.settings,...settings}});return {orbit,look};};
const legacy=views({outline:true}),clean=views({outline:false});
assert.deepEqual(legacy.orbit.events,clean.orbit.events);assert.deepEqual(legacy.look.events,clean.look.events);
for(const extra of [{},{pose}])for(const axes of [false,true]){
 const {look}=views({axes,labels:true},extra);
 for(const name of cardinal)assert(texts(look).some(t=>t.includes(name)));
 assert.equal(look.events.some(e=>e.type==="stroke"&&isAxis(e)),axes);
}
console.log("PASS: independent XYZ/Labels in Current, Desired, 2D and legacy pose look; signed axes follow actual rotated/panned/zoomed projection at cardinal angles, poles and tilted views; ignored legacy Outline, unchanged pose and hits.");

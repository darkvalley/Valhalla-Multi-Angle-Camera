import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gridOpacity} from "../frontend_21542/v21542/pose_shading.js";
import {drawPoseGround} from "../frontend_21542/v21542/pose_ground.js";
import {projectionGeometry,screenPoint,transform,multiply,rotateTarget} from "../frontend_21542/v21542/pose_rotation.js";
import {normalizePose,presetPose,projectPose,BODY,posePoint,pointDepth} from "../frontend_21542/v21542/pose_core.js";
import {personSelection,rotateSelection,selectionId} from "../frontend_21542/v21542/pose_selection.js";
import {renderInlinePose} from "../frontend_21542/v21542/pose_inline.js";
import {renderCameraViews} from "../frontend_21542/v21542/camera_renderer.js";
import {ORBIT_HOME} from "../frontend_21542/v21542/camera_core.js";
globalThis.window={devicePixelRatio:1};
const pose=normalizePose(presetPose("standing")),original=JSON.stringify(pose);
const gridColors=new Set(["#7594a6b0","#4d677b65","#79bdc7"]);
const isGrid=e=>e.type==="stroke"&&gridColors.has(e.color)||e.type==="text"&&e.text==="GROUND · Y=0";
const values=[0,.25,.65,1];
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
for(const el of [-90,-30,-.01,0,20,90])for(const opacity of values)near(gridOpacity(el,opacity),el<0?opacity:1);
near(gridOpacity(-10,1.2),1);near(gridOpacity(-10,-2),0);near(gridOpacity(-10,NaN),.65);

function canvas(){
  const events=[],stack=[];let path=[];
  const cv={clientWidth:600,clientHeight:480,width:600,height:480,getBoundingClientRect:()=>({width:600,height:480}),events,stack,getContext:()=>ctx};
  const ctx={canvas:cv,globalAlpha:1,strokeStyle:"",fillStyle:"",lineWidth:1,
    save(){stack.push({globalAlpha:this.globalAlpha,strokeStyle:this.strokeStyle,fillStyle:this.fillStyle,lineWidth:this.lineWidth});},
    restore(){assert(stack.length,"Canvas restore without save");Object.assign(this,stack.pop());},
    beginPath(){path=[];},moveTo(...a){path.push(a);},lineTo(...a){path.push(a);},arc(...a){path.push(a);},closePath(){},
    stroke(){events.push({type:"stroke",color:this.strokeStyle,alpha:this.globalAlpha,width:this.lineWidth,path:structuredClone(path)});},
    fill(){events.push({type:"fill",color:this.fillStyle,alpha:this.globalAlpha,width:this.lineWidth,path:structuredClone(path)});},
    strokeText(text){events.push({type:"text",text,alpha:this.globalAlpha});},
    fillText(text){events.push({type:"text",text,alpha:this.globalAlpha});},
    drawImage(){events.push({type:"image",alpha:this.globalAlpha});},
    setTransform(){},fillRect(){},clearRect(){},rect(){},clip(){},transform(){},setLineDash(){}
  };
  return cv;
}
const floorView={x:0,y:0,sx:1,sy:1};
for(const el of [-90,-35,-.001,0,35,90]){
  const projection=projectionGeometry(pose,35,el);
  const baseline=canvas();drawPoseGround(baseline.getContext(),pose,projection,floorView,{elevation:el,backOpacity:1});
  assert(baseline.events.length);
  for(const opacity of values){
    const c=canvas();c.getContext().globalAlpha=.8;
    drawPoseGround(c.getContext(),pose,projection,floorView,{elevation:el,backOpacity:opacity});
    const expected=el<0?opacity:1;
    if(expected===0)assert.equal(c.events.length,0);
    else{
      assert.deepEqual(c.events.map(e=>({...e,alpha:1})),baseline.events);
      assert(c.events.every(e=>Math.abs(e.alpha-.8*expected)<1e-8));
    }
    near(c.getContext().globalAlpha,.8);assert.equal(c.stack.length,0);
  }
}
// Actual Current / Desired render path: the opacity is passed through the
// existing preference; grid changes never leak into image or skeleton draws.
for(const source of [true,false])for(const el of [-35,0,35]){
 const base=canvas(),image=source?{naturalWidth:360,naturalHeight:800}:null;
 const opts={source,image,az:0,el,grid:true,heading:false};
 const first=renderInlinePose(base,pose,{...opts,backOpacity:1});
 for(const opacity of values){
   const c=canvas(),result=renderInlinePose(c,pose,{...opts,backOpacity:opacity});
   const grid=c.events.filter(isGrid),other=c.events.filter(e=>!isGrid(e));
   if(el<0&&opacity===0)assert.equal(grid.length,0);
   else{assert(grid.length);for(const e of grid)near(e.alpha,el<0?opacity:1);}
   assert(other.length);assert(other.every(e=>e.alpha===(e.type==="image"?1:el<0?opacity:1)));
   assert.deepEqual(result.hits,first.hits);
   assert.deepEqual(result.projection,first.projection);
   assert.equal(c.getContext().globalAlpha,1);assert.equal(c.stack.length,0);
 }
 const off=canvas();renderInlinePose(off,pose,{...opts,grid:false,backOpacity:.5});
 assert(!off.events.some(isGrid));
}
// Composer can share grid opacity alone, without changing its existing
// pose shading. The ground label fades as part of the same visual aid.
const a=canvas(),b=canvas();
renderInlinePose(a,pose,{az:120,el:-35,grid:true,gridBackOpacity:.25});
renderInlinePose(b,pose,{az:120,el:-35,grid:true,gridBackOpacity:1});
assert(a.events.filter(isGrid).every(e=>e.alpha===.25));
assert(a.events.filter(e=>!isGrid(e)&&e.type!=="text").every(e=>e.alpha===.25));
assert.deepEqual(a.events.filter(e=>!isGrid(e)).map(e=>({...e,alpha:1})),b.events.filter(e=>!isGrid(e)));

const profile=JSON.parse(readFileSync(new URL("../web/camera_lora_profiles.json",import.meta.url))).profiles[0];
const state={profile,image:null,azimuth:30,elevation:-30,pivotX:.5,pivotY:.5,overviewAz:35,
 settings:{axes:false,grid:true,outline:false,labels:false,frustum:false,mirror:true,backOpacity:.65}};
const batch=[{azimuth:0,elevation:0,framing:"normal"},{azimuth:30,elevation:-30,framing:"normal"}];
for(const el of [-35,0,35])for(const opacity of values)for(const mode of ["single","batch","locked"]){
 const orbit=canvas(),look=canvas(),settings={...state.settings,backOpacity:opacity,orbitLocked:mode==="locked"};
 const info=renderCameraViews(orbit,look,{...state,overviewEl:el,batch:mode==="single"?[]:batch,settings});
 const expected=(mode==="locked"?ORBIT_HOME.elevation:el)<0?opacity:1;
 const grid=orbit.events.filter(e=>e.type==="stroke"&&e.color==="#28384b");
 if(!expected)assert.equal(grid.length,0);
 else{assert(grid.length>0);grid.forEach(e=>near(e.alpha,expected));}
 assert.equal(info.orbitLocked,mode==="locked");
 assert.equal(orbit.getContext().globalAlpha,1);
 assert.equal(orbit.stack.length,0);
 assert.equal(look.stack.length,0);
}
assert.equal(JSON.stringify(pose),original);
assert.deepEqual(projectPose(pose,0,-30),projectPose(JSON.parse(original),0,-30));
console.log("PASS: underside grid opacity at -90° through +90°, Current/Desired/Composer renderer and Orbit (normal, batch, locked), label/axes inclusion, 0% hide, 100% normal, canvas alpha isolation, unchanged pose and projection");

// Screenshot regression: a camera at AZ 56 EL -9 must look from below,
// with the same basis for sketch, skeleton, floor and fixed XYZ.
const model=normalizePose(presetPose("standing"));
const modelBefore=JSON.stringify(model);
const c=canvas(),d=canvas(),und=canvas();
const params={az:56,el:-9,fixedWorldGuides:true,grid:true,axes:true,labels:true,sketch:true,heading:false};
const view=renderInlinePose(c,model,{...params,backOpacity:.3});
const refView=renderInlinePose(d,model,{az:56,el:-9,grid:false,heading:false,backOpacity:.3});
assert.deepEqual(view.hits,refView.hits);
assert.deepEqual(view.projection.basis,view.guideProjection.basis);
assert.deepEqual(view.orientationProjection,view.guideProjection);
near(view.undersideOpacity,.3);
assert(c.events.filter(isGrid).every(e=>e.alpha===.3));
const only=renderInlinePose(und,model,{...params,grid:false,axes:false,labels:false,backOpacity:.3});
assert(und.events.some(e=>e.type==="fill"&&Math.abs(e.alpha-.87*.3)<1e-8),"sketch must fade");
assert(und.events.some(e=>e.type==="fill"&&Math.abs(e.alpha-.3)<1e-8),"nodes must fade");
assert(und.events.filter(e=>e.type==="stroke"||e.type==="fill").every(e=>e.alpha<=.3+1e-8));
assert.equal(und.getContext().globalAlpha,1);
assert.equal(JSON.stringify(model),modelBefore);

// Independent screen-coordinate oracle from the agreed world convention.
// X right, stored Y down, +Z front. Camera at +30 => +Z projects left;
// positive EL => points closer to camera project down.
function expectedVector(a,e,[x,y,z]){
 const t=a*Math.PI/180,u=e*Math.PI/180;
 const horizontal=x*Math.cos(t)-z*Math.sin(t);
 const depth=x*Math.sin(t)+z*Math.cos(t);
 return [horizontal,y*Math.cos(u)+depth*Math.sin(u),depth*Math.cos(u)-y*Math.sin(u)];
}
const kneel=normalizePose(presetPose("kneeling"));
const reverse=structuredClone(kneel);
assert(rotateSelection(reverse,personSelection(reverse,0),selectionId(0,BODY,8),projectionGeometry(reverse),{axis:[0,1,0],angle:180}).changed);
const axisColors=["#f16a73","#56d69c","#65a3ff"];
for(const p of [kneel,reverse,rotateTarget(reverse,0,0,23,19,30)]){
 const saved=JSON.stringify(p);
 for(const [a,e] of [[1,22],[63,17],[56,-9],[30,30],[330,-30],[0,0],[90,30],[180,-30],[270,-30],[359,22],[360,0],[0,90],[0,-90]]){
   const cv=canvas(),view=renderInlinePose(cv,p,{az:a,el:e,fixedWorldGuides:true,axes:true,labels:true,grid:true,heading:false});
   assert.deepEqual(view.orientationProjection,view.guideProjection);
   const proj=view.projection,g=view.g;
   for(const hit of view.hits.filter(h=>h.key===BODY)){
     const [x,y]=posePoint(p.people[hit.pi],hit.j),z=pointDepth(p,hit.pi,BODY,hit.j);
     const centered=[x-proj.cx,y-proj.cy,z];
     const modelVector=p.valhalla_pose.rotation?transform(p.valhalla_pose.rotation,centered):centered;
     const [u,v]=expectedVector(a,e,modelVector);
     assert(Math.abs(hit.point[0]-(g.x+(proj.width/2+u*proj.scale)*g.sx))<1e-5);
     assert(Math.abs(hit.point[1]-(g.y+(proj.height/2+v*proj.scale)*g.sy))<1e-5);
   }
   for(let i=0;i<3;i++){
     const axis=[0,0,0];axis[i]=i===1?-1:1;
     const actual=transform(view.orientationProjection.basis,axis);
     const expected=expectedVector(a,e,axis);
     actual.forEach((v,j)=>near(v,expected[j]));
     const arrow=cv.events.find(v=>v.type==="stroke"&&v.color===axisColors[i]&&v.path.length===2&&v.path[0].length===2&&v.path[1].length===2&&v.width===1.8);
     if(arrow){const [start,end]=arrow.path;assert((end[0]-start[0])*expected[0]+(end[1]-start[1])*expected[1]>0);}
   }
 }
 assert.equal(JSON.stringify(p),saved);
 const start=renderInlinePose(canvas(),p,{az:0,el:0,fixedWorldGuides:true}),end=renderInlinePose(canvas(),p,{az:360,el:0,fixedWorldGuides:true});
 start.hits.forEach((h,i)=>h.point.forEach((v,j)=>near(v,end.hits[i].point[j])));
}
const front=renderInlinePose(canvas(),kneel,{az:30,el:0,fixedWorldGuides:true});
const rotated=renderInlinePose(canvas(),reverse,{az:30,el:0,fixedWorldGuides:true});
assert.deepEqual(front.orientationProjection.basis,rotated.orientationProjection.basis,"local model rotation must not rotate world XYZ");
assert.notDeepEqual(front.hits.map(h=>h.point),rotated.hits.map(h=>h.point));
console.log("PASS: fixed world XYZ/grid and model use one Orbit camera, independent projection oracle, actual kneeling/rotated poses, underside opacity, full 360°, no anatomy-derived axes");

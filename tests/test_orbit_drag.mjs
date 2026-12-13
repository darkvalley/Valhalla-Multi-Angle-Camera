import assert from "node:assert/strict";
import {camera,projector,add,mul,wrap} from "../frontend_21542/v21542/camera_core.js";
import {batchCamera} from "../frontend_21542/v21542/camera_renderer.js";
import {beginOrbitDrag,orbitDragAngles,orbitDragFactor,orbitSensitivity} from "../frontend_21542/v21542/orbit_drag.js";
const near=(x,y,tol=1e-6)=>assert(Math.abs(x-y)<tol,`${x} != ${y}`);
function infoFor(target,zoom,w,h,viewerAz,viewerEl){
 const viewer=camera(viewerAz,viewerEl,7.41);
 return {target,project:projector(viewer,w,h,49,zoom),orbitProjection:{viewer,w,h,zoom}};
}
function marker(info,a,e,axis){
 const c=batchCamera({azimuth:a,elevation:e},null,2.6,info.target,info.cameraHeight||0);
 return info.project(axis==="az"?add(c.position,mul(c.right,.38)):axis==="el"?add(c.position,mul(c.up,.38)):c.position);
}
function drag(info,from,to,axis=null){
 const start=marker(info,from.azimuth,from.elevation,axis);
 const end=marker(info,to.azimuth,to.elevation,axis);
 const gesture=beginOrbitDrag(info,from,axis);
 const result=orbitDragAngles({from,gesture,axis,dx:end[0]-start[0],dy:end[1]-start[1],sensitivity:0});
 const screen=marker(info,result.azimuth,result.elevation,axis);
 near(screen[0],end[0],.001);near(screen[1],end[1],.001);
 near(wrap(result.azimuth-to.azimuth+180),180,.001);near(result.elevation,to.elevation,.001);
}
for(const zoom of [.5,1,2.5])for(const [w,h] of [[320,400],[850,600]])for(const target of [[0,0,0],[.35,-.18,0]]){
 const info=infoFor(target,zoom,w,h,35,22);
 // Both near and far branches; include AZ wrap and elevated points.
 for(const [a,e] of [[35,20],[215,-20],[0,30],[350,20],[90,-10],[180,-35],[270,40]]){
  const from={azimuth:a,elevation:e};
  drag(info,from,{azimuth:a+3,elevation:e-2});
  drag(info,from,{azimuth:a+3,elevation:e},"az");
  drag(info,from,{azimuth:a,elevation:e-2},"el");
 }
}
const from={azimuth:90,elevation:0};
const info=infoFor([0,0,0],1,500,500,35,22);
const gesture=beginOrbitDrag(info,from);
assert.deepEqual(orbitDragAngles({from,gesture,dx:0,dy:0,sensitivity:0}),from);
for(const axis of [null,"az","el"])for(const sensitivity of [100,undefined]){
 const result=orbitDragAngles({from,gesture,dx:40,dy:-30,axis,sensitivity});
 assert.deepEqual(result,{azimuth:axis==="el"?90:126,elevation:axis==="az"?0:19.5});
}
for(const s of [0,30,70,100]){
 const result=orbitDragAngles({from,dx:100,dy:-30,sensitivity:s});
 near(result.azimuth,90+90*orbitDragFactor(s));near(result.elevation,19.5*orbitDragFactor(s));
}
for(const [dx,dy] of [[10000,0],[-10000,-9000],[0,3000]]){
 const result=orbitDragAngles({from,gesture,dx,dy,sensitivity:0,lo:-30,hi:45});
 assert(Number.isFinite(result.azimuth)&&result.elevation>=-30&&result.elevation<=45);
}
assert.equal(orbitSensitivity(undefined),100);
assert.equal(orbitSensitivity(-8),0);assert.equal(orbitSensitivity(109),100);
console.log("PASS: direct camera/handle screen tracking in both hemispheres, variable zoom/viewport/pivot, wrap, bounds, no jump and exact legacy Max");

for(const height of [-.35,.35]){
 const info=infoFor([.2,-.3,0],1,500,500,35,22);info.cameraHeight=height;
 for(const [a,e] of [[35,20],[215,-20],[180,-35]]){
  const from={azimuth:a,elevation:e};
  drag(info,from,{azimuth:a+3,elevation:e-2});
  drag(info,from,{azimuth:a+3,elevation:e},"az");
  drag(info,from,{azimuth:a,elevation:e-2},"el");
 }
}
console.log("PASS: translated nominal orbit sphere and camera handles");

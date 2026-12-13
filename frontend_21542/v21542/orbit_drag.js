// Display-only drag sensitivity. The generation camera and pose remain in
// their existing world frame. Max reproduces the legacy degree/pixel drag.
import {add,sub,mul,dot,camera,clamp,wrap,rad} from "./camera_core.js";
import {cameraBasis,shiftedCameraBasis} from "./pose_rotation.js";
export function orbitSensitivity(value){
  return typeof value==="number"&&Number.isFinite(value)?clamp(value,0,100):100;
}
const nearest=(a,reference)=>reference+((a-reference+180)%360+360)%360-180;
const unit=v=>mul(v,1/Math.hypot(...v));
const lerp=(a,b,t)=>a+(b-a)*t;
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// The exact ray used by the perspective projection, in canvas coordinates.
function ray(view,x,y){
  const {viewer,w,h,zoom}=view;
  const focal=Math.min(w,h)*zoom/(2*Math.tan(rad(49/2)));
  return unit(add(viewer.forward,add(mul(viewer.right,(x-w/2)/focal),mul(viewer.up,(h/2-y)/focal))));
}
function movedCamera(info,az,el){
  if(!info.cameraHeight)return camera(az,el,2.6,info.target);
  const {basis:b,factor}=shiftedCameraBasis(cameraBasis(az,el),info.cameraHeight);
  return {position:add(info.target,mul([b[6],-b[7],b[8]],2.6*factor)),right:[b[0],-b[1],b[2]],up:[-b[3],b[4],-b[5]]};
}
function sphereCenter(info){return add(info.target,[0,2.6*(info.cameraHeight||0),0]);}
function handlePoint(info,az,el,axis){
  const c=movedCamera(info,az,el);
  return info.project(axis==="az"?add(c.position,mul(c.right,.38)):axis==="el"?add(c.position,mul(c.up,.38)):c.position);
}
export function beginOrbitDrag(info,from,axis=null){
  if(!info?.orbitProjection||!info.project||!info.target)return null;
  const screen=handlePoint(info,from.azimuth,from.elevation,axis);
  if(!screen)return null;
  const c=movedCamera(info,from.azimuth,from.elevation);
  const direction=ray(info.orbitProjection,...screen);
  // Preserve the near/far hemisphere selected at pointer-down. Both can
  // have the same projected coordinates; never jump to the opposite side.
  const near=dot(direction,sub(c.position,sphereCenter(info)))<=0;
  return {info,from:{...from},axis,screen,near,lastAz:from.azimuth,lastEl:from.elevation};
}
function constrained(gesture,goal,lo,hi){
  const {info,from,axis}=gesture;
  const start=axis==="az"?gesture.lastAz:gesture.lastEl;
  const a=axis==="az"?start-180:lo,b=axis==="az"?start+180:hi;
  const err=n=>{
    const point=handlePoint(info,axis==="az"?n:from.azimuth,axis==="el"?n:from.elevation,axis);
    return point?distance(point,goal)**2:Infinity;
  };
  // Find the closest projected point along the allowed handle curve, then
  // refine locally. On a near-tie retain the branch nearest the last angle.
  let best=clamp(start,a,b),score=err(best);
  const count=Math.max(1,Math.ceil((b-a)/2));
  for(let i=0;i<=count;i++){
    const n=lerp(a,b,i/count),s=err(n);
    if(s<score-1e-8||Math.abs(s-score)<1e-8&&Math.abs(n-start)<Math.abs(best-start)){best=n;score=s;}
  }
  let l=Math.max(a,best-2),r=Math.min(b,best+2);
  for(let i=0;i<32;i++){
    const m1=l+(r-l)/3,m2=r-(r-l)/3;
    if(err(m1)<err(m2))r=m2;else l=m1;
  }
  const refined=(l+r)/2;
  if(err(refined)<score)best=refined;
  return axis==="az"?{azimuth:best,elevation:from.elevation}:{azimuth:from.azimuth,elevation:best};
}
function direct(gesture,dx,dy,lo,hi){
  const {info,from,screen,near,axis}=gesture;
  if(dx===0&&dy===0)return {...from};
  const goal=[screen[0]+dx,screen[1]+dy];
  if(axis)return constrained(gesture,goal,lo,hi);
  const {viewer}=info.orbitProjection;
  const d=ray(info.orbitProjection,...goal);
  const center=sub(sphereCenter(info),viewer.position),along=dot(center,d);
  const perpendicular=sub(mul(d,along),center);
  const perpendicular2=dot(perpendicular,perpendicular);
  const radius=2.6,discriminant=radius*radius-perpendicular2;
  // Within the projected orbit, intersect the actual sphere. Outside, use
  // the tangent boundary in the direction of the pointer.
  const outward=discriminant>=0?add(perpendicular,mul(d,(near?-1:1)*Math.sqrt(discriminant))):mul(unit(perpendicular),radius);
  const horizontal=Math.hypot(outward[0],outward[2]);
  const az=horizontal>1e-9?Math.atan2(outward[0],outward[2])*180/Math.PI:gesture.lastAz;
  return {azimuth:nearest(az,gesture.lastAz),elevation:clamp(Math.atan2(outward[1],horizontal)*180/Math.PI,lo,hi)};
}
// Blank-space inspection and linked views have no draggable camera glyph.
// Give them a fine angular rate at Min, blending to the old rate at Max.
export function orbitDragFactor(sensitivity){return lerp(.1,1,orbitSensitivity(sensitivity)/100);}
export function orbitDragAngles({from,gesture=null,dx,dy,sensitivity=100,axis=null,lo=-90,hi=90}){
  const t=orbitSensitivity(sensitivity)/100;
  const legacy={azimuth:from.azimuth+(axis==="el"?0:dx*.9),elevation:from.elevation+(axis==="az"?0:-dy*.65)};
  if(t===1)return {azimuth:wrap(legacy.azimuth),elevation:clamp(legacy.elevation,lo,hi)};
  const fine=gesture?direct(gesture,dx,dy,lo,hi):{azimuth:from.azimuth+(axis==="el"?0:dx*.09),elevation:from.elevation+(axis==="az"?0:-dy*.065)};
  if(gesture){gesture.lastAz=fine.azimuth;gesture.lastEl=fine.elevation;}
  return {azimuth:wrap(lerp(fine.azimuth,legacy.azimuth,t)),elevation:clamp(lerp(fine.elevation,legacy.elevation,t),lo,hi)};
}

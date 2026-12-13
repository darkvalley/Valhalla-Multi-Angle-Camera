import {canonicalMasses} from "./perspective_masses.js";
// Canonical pose coordinates: X right, Y down, Z toward the front.
export const IDENTITY=[1,0,0,0,1,0,0,0,1];
export const multiply=(a,b)=>a.map((_,i)=>{const r=Math.floor(i/3)*3,c=i%3;return a[r]*b[c]+a[r+1]*b[c+3]+a[r+2]*b[c+6];});
export const transpose=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
export const transform=(m,v)=>[0,3,6].map(i=>m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2]);
export const isIdentity=m=>!m||m.every((x,i)=>Math.abs(x-IDENTITY[i])<1e-8);
export function normalizeRotation(m){
  if(m==null)return undefined;
  if(!Array.isArray(m)||m.length!==9||!m.every(Number.isFinite))throw Error("Invalid pose rotation");
  const det=m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6]);
  if(Math.abs(det-1)>1e-5||multiply(m,transpose(m)).some((v,i)=>Math.abs(v-IDENTITY[i])>1e-5))throw Error("Invalid pose rotation");
  return isIdentity(m)?undefined:[...m];
}
// Desired header only: apparent counter-rotation of the fixed world.
// Use the original Orbit azimuth/elevation for all actual projections.
export function desiredDisplayAngles(azimuth,elevation){
  return {azimuth:(((-azimuth)%360)+360)%360,elevation:-elevation||0};
}
export function cameraBasis(az=0,el=0){
  const a=az*Math.PI/180,e=el*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
  return [ca,0,-sa,sa*se,ce,ca*se,sa*ce,-se,ca*ce];
}
// Positive height is a world-up translation in units of nominal orbit radius.
// Re-aim at the original target, preserving roll as closely as possible.
export function shiftedCameraBasis(basis,height=0){
  height=Number(height);if(!Number.isFinite(height)||Math.abs(height)>.350001)throw Error("Invalid camera height offset");
  if(!height)return {basis:[...basis],factor:1};
  const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=v=>{const n=Math.hypot(...v);return n>1e-9?v.map(x=>x/n):null;};
  const z0=[basis[6],basis[7]-height,basis[8]],factor=Math.hypot(...z0),z=unit(z0),r=basis.slice(0,3),d=dot(r,z),x=unit(r.map((v,i)=>v-d*z[i]))||unit(cross(basis.slice(3,6),z));
  return {basis:[...x,...cross(z,x),...z],factor};
}
export function rotateTarget(pose,az,el,yaw,pitch,roll=0){
  const b=cameraBasis(az,el),r=roll*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
  const delta=multiply([c,-s,0,s,c,0,0,0,1],cameraBasis(yaw,pitch));
  const result=JSON.parse(JSON.stringify(pose));
  const m=multiply(multiply(multiply(transpose(b),delta),b),pose.valhalla_pose.rotation||IDENTITY);
  const normalized=normalizeRotation(m);
  if(normalized)result.valhalla_pose.rotation=normalized;else delete result.valhalla_pose.rotation;
  return result;
}
// Save the interactive target camera alongside the rigid pose rotation.
// The session confines this UI-only coordinate to the current Front Lock;
// loading another library pose or starting a new lock cannot inherit it.
export function normalizeTargetCamera(value){
  if(!value||typeof value.session!=="string"||!value.session||value.session.length>80||
    !Number.isFinite(value.azimuth)||!Number.isFinite(value.elevation))return undefined;
  return {session:value.session,azimuth:((value.azimuth%360)+360)%360,elevation:Math.max(-90,Math.min(90,value.elevation)),...(value.view==="orbit"?{view:"orbit"}:{})};
}
// Independent inspection camera. The object's geometry and world rotation
// are deliberately untouched; only camera metadata changes.
export function setTargetOrbit(pose,to,session){
  const result=JSON.parse(JSON.stringify(pose));
  result.valhalla_pose.target_camera=normalizeTargetCamera({session,...to,view:"orbit"});
  return result;
}
// Legacy releases baked camera motion into the object matrix. Convert once
// (including a possible explicit roll) without changing the displayed pose.
export function migrateTargetOrbit(pose,base,session){
  const t=pose.valhalla_pose.target_camera;
  if(t?.session!==session||t.view==="orbit")return pose;
  return setTargetOrbit(rebaseTargetCamera(pose,base,t),t,session);
}
// Unlock joins the CURRENT camera to the active independent camera. The
// fixed world pose is not rebased a second time.
export function releaseTargetOrbit(pose,base,session){
  const fixed=migrateTargetOrbit(pose,base,session),result=JSON.parse(JSON.stringify(fixed));
  delete result.valhalla_pose.target_camera;
  return result;
}
export function orbitTarget(pose,base,from,to,session){
  const b=cameraBasis(base.azimuth,base.elevation);
  const old=cameraBasis(from.azimuth,from.elevation),next=cameraBasis(to.azimuth,to.elevation);
  // Apply the exact difference between two camera bases to the existing
  // target rotation, expressed in the frozen generation camera's coordinates.
  // B(base) R(new) = B(to) B(from)^T B(base) R(old).
  const delta=multiply(multiply(next,transpose(old)),b);
  const result=JSON.parse(JSON.stringify(pose));
  const rotation=normalizeRotation(multiply(multiply(transpose(b),delta),pose.valhalla_pose.rotation||IDENTITY));
  if(rotation)result.valhalla_pose.rotation=rotation;else delete result.valhalla_pose.rotation;
  result.valhalla_pose.target_camera=normalizeTargetCamera({session,...to});
  return result;
}
// When unlocking, both editors adopt the active camera. Re-express the
// target in that camera's coordinates so its visible pose does not jump or
// get the camera motion applied twice. Preserve its expanded framing.
export function rebaseTargetCamera(pose,from,to){
  const result=JSON.parse(JSON.stringify(pose));
  const b=cameraBasis(from.azimuth,from.elevation),a=cameraBasis(to.azimuth,to.elevation);
  const old=pose.valhalla_pose.rotation;
  const rotation=normalizeRotation(multiply(multiply(transpose(a),b),old||IDENTITY));
  if(rotation)result.valhalla_pose.rotation=rotation;else{
    delete result.valhalla_pose.rotation;
    if(!isIdentity(old))result.valhalla_pose.fit_rotation=true;
  }
  delete result.valhalla_pose.target_camera;
  return result;
}
const anchors={face_keypoints_2d:0,hand_left_keypoints_2d:7,hand_right_keypoints_2d:4,foot_left_keypoints_2d:13,foot_right_keypoints_2d:10};
export function normalizeBatchFacing(value){
  if(!value||!Number.isFinite(value.azimuth)||!Number.isFinite(value.elevation)||Math.abs(value.elevation)>90)return undefined;
  return {azimuth:((value.azimuth%360)+360)%360,elevation:value.elevation,...(value.mode==="orbit"||value.mode==="fixed"?{mode:value.mode}:{}),...(Number.isFinite(value.roll)?{roll:Math.max(-180,Math.min(180,value.roll))}:{})};
}
export function relativeCameraBasis(facing,az=0,el=0){
  // Pitch about the fixed reference X axis before applying relative yaw.
  // Match pose_core.py; do not reverse the facing tilt at AZ 180.
  const base=cameraBasis(facing.azimuth,facing.elevation),relative=facing.mode==="fixed"?multiply(cameraBasis(az,0),cameraBasis(0,el)):cameraBasis(az,el);
  const r=(facing.roll||0)*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
  return multiply([c,-s,0,s,c,0,0,0,1],multiply(relative,base));
}
export function projectionGeometry(pose,az=0,el=0,pivotX=.5,pivotY=.5,viewBasis=null,options={}){
  const w=pose.canvas_width,h=pose.canvas_height,cx=w*pivotX,cy=h*pivotY;
  const rotation=pose.valhalla_pose?.rotation;
  const shifted=shiftedCameraBasis(viewBasis||cameraBasis(az,el),options.cameraHeight||0);
  const basis=multiply(shifted.basis,rotation||IDENTITY);
  let width=w,height=h,scale=1,radius=0,focal=null,distance=null,masses=null;
  const anatomy=pose.valhalla_pose?.anatomy_options||{},perspective=options.perspective===true&&anatomy.projection_mode==="perspective";
  if(!isIdentity(rotation)||pose.valhalla_pose?.fit_rotation===true||perspective){
    const include=(x,y,z)=>{radius=Math.max(radius,Math.hypot(x-cx,y-cy,z));};
    pose.people.forEach((p,i)=>{
      const meta=pose.valhalla_pose,depth=meta.depths[i];
      for(const key of ["pose_keypoints_2d",...Object.keys(anchors)]){
        const arr=p[key]||[];
        for(let j=0;j<arr.length/3;j++)if(arr[j*3+2]>0)
          include(arr[j*3],arr[j*3+1],key==="pose_keypoints_2d"?depth[j]:depth[anchors[key]]+(meta.detail_depths?.[i]?.[key]?.[j]||0));
      }
      for(const q of meta.custom_graph?.[i]?.points||[])include(q.x,q.y,q.z);
    });
    if(perspective){
      const old=anatomy.volume_reference;
      const locked=old?canonicalMasses(old,anatomy.locked_widths||[]):null;
      masses=canonicalMasses(pose,anatomy.widths||[],locked);
      for(const row of masses)for(const m of row)radius=Math.max(radius,Math.hypot(m.center[0]-cx,m.center[1]-cy,m.center[2])+Math.max(...m.radii));
    }
    const side=Math.max(w,h,Math.ceil(2*radius+16));
    width=height=Math.min(2048,side);scale=Math.min(1,(width-16)/Math.max(1,2*radius));
  }
  if(perspective){const fov=Math.max(20,Math.min(80,anatomy.fov??40));focal=Math.min(width,height)/2/Math.tan(fov*Math.PI/360);const R=Math.max(1,radius*scale);distance=Math.hypot(R,focal*R/Math.max(1,Math.min(width,height)/2-12))*1.015*shifted.factor;}
  return {basis,cx,cy,width,height,scale,...(perspective?{focal,distance,masses}:{})};
}
export function screenPoint(g,x,y,z){
  const [u,v,d]=transform(g.basis,[x-g.cx,y-g.cy,z]);
  // Landmarks are guaranteed in front of camera by the bounding sphere.
  // Infinite/off-camera guide geometry is not drawable.
  const mag=g.focal?g.focal/Math.max(1e-6,g.distance-d*g.scale):1;
  return [g.width/2+u*g.scale*mag,g.height/2+v*g.scale*mag];
}
export function inverseDelta(g,du,dv,anchor=null){
  const z=anchor?transform(g.basis,[anchor[0]-g.cx,anchor[1]-g.cy,anchor[2]])[2]*g.scale:0;
  const inv=g.focal?(g.distance-z)/g.focal:1;
  return transform(transpose(g.basis),[du/g.scale*inv,dv/g.scale*inv,0]);
}

export function cameraDepth(g,x,y,z){return transform(g.basis,[x-g.cx,y-g.cy,z])[2]*g.scale;}

import {normalizeAnatomyOptions} from "./pose_constraints.js";
import {normalizeRotation,normalizeTargetCamera,normalizeBatchFacing,projectionGeometry,screenPoint,inverseDelta} from "./pose_rotation.js";
import {groundY,snapCoordinate,snapDelta} from "./pose_ground.js";
import {normalizeGraph,graphRow,removeGraphPoint} from "./pose_graph.js";
// Portable COCO-18 OpenPose payload and depth extension.
// Topology/color convention: OpenPose Studio (andreszs, MIT; LICENSE.OpenPoseStudio).
export const JOINTS=["Nose","Neck","Right shoulder","Right elbow","Right wrist","Left shoulder","Left elbow","Left wrist","Right hip","Right knee","Right ankle","Left hip","Left knee","Left ankle","Right eye","Left eye","Right ear","Left ear"];
export const EDGES=[[0,1],[1,2],[2,3],[3,4],[1,5],[5,6],[6,7],[1,8],[8,9],[9,10],[1,11],[11,12],[12,13],[14,0],[14,16],[15,0],[15,17]];
export const COLORS=["#ff0000","#ff5500","#ffaa00","#ffff00","#aaff00","#55ff00","#00ff00","#00ff55","#00ffaa","#00ffff","#00aaff","#0055ff","#0000ff","#5500ff","#aa00ff","#ff00ff","#ff00aa","#ff0055"];
export const LIMB_COLORS=[12,0,2,3,1,4,5,6,7,8,9,10,11,13,14,15,16].map(i=>COLORS[i]);
export const EXTRAS=[["face_keypoints_2d",0],["hand_left_keypoints_2d",7],["hand_right_keypoints_2d",4],["foot_left_keypoints_2d",13],["foot_right_keypoints_2d",10]];
export const BODY="pose_keypoints_2d";
export const FACE_CONTOURS=[[0,16,false],[17,21,false],[22,26,false],[27,30,false],[31,35,false],[36,41,true],[42,47,true],[48,59,true],[60,67,true]];
export const GROUPS=[
  {key:BODY,label:"Body",count:18},
  {key:"face_keypoints_2d",label:"Face",count:70},
  {key:"hand_left_keypoints_2d",label:"Left hand",count:21},
  {key:"hand_right_keypoints_2d",label:"Right hand",count:21},
  {key:"foot_left_keypoints_2d",label:"Left foot",count:3},
  {key:"foot_right_keypoints_2d",label:"Right foot",count:3},
];
export function pointName(key,j){
  if(key===BODY)return JOINTS[j]||"Body "+(j+1);
  if(key==="face_keypoints_2d"){
    if(j===68)return "Right pupil";if(j===69)return "Left pupil";
    const label=j<17?"Jaw":j<22?"Right brow":j<27?"Left brow":j<31?"Nose bridge":j<36?"Nose":j<42?"Right eye":j<48?"Left eye":j<60?"Outer lip":j<68?"Inner lip":"Pupil";
    return label+" "+(j+1);
  }
  if(key.includes("hand"))return (j===0?"Wrist":["Thumb","Index","Middle","Ring","Little"][Math.floor((j-1)/4)]+" "+((j-1)%4+1));
  return ["Big toe","Small toe","Heel"][j]||"Foot "+(j+1);
}
export const groupCount=(person,key)=>Math.max(GROUPS.find(g=>g.key===key)?.count||0,(person?.[key]?.length||0)/3);
const COCO17=[0,15,14,17,16,5,2,6,3,7,4,11,8,12,9,13,10];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=v=>{if(typeof v==="boolean"||v==null||v===""||!Number.isFinite(Number(v)))throw Error("Invalid pose coordinate");return Number(v);};
export function triples(raw,w,h,pixel=false){
  if(raw==null)return [];
  if(!Array.isArray(raw)||raw.length%3||raw.length>3000)throw Error("Invalid keypoint data");
  const a=Array.from({length:raw.length/3},(_,i)=>raw.slice(i*3,i*3+3).map(finite));
  const present=a.filter(p=>p[2]>0), norm=!pixel&&present.length&&present.every(p=>p[0]>=0&&p[0]<=1&&p[1]>=0&&p[1]<=1);
  return a.map(([x,y,c])=>c<=0?[0,0,0]:[norm?x*w:x,norm?y*h:y,Math.min(1,c)]);
}
export function normalizePose(raw){
  let d=typeof raw==="string"?JSON.parse(raw):raw;
  if(Array.isArray(d)){if(d.length!==1)throw Error("Choose a single pose frame");d=d[0];}
  if(!d||typeof d!=="object")throw Error("Expected an OpenPose JSON object");
  const w=finite(d.canvas_width??768),h=finite(d.canvas_height??768);
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<64||h<64||w>2048||h>2048)throw Error("Canvas dimensions must be 64–2048 pixels");
  if(!Array.isArray(d.people)||d.people.length<1||d.people.length>16)throw Error("Pose must contain 1–16 people");
  const depths=[], people=d.people.map((person,i)=>{
    if(!person||typeof person!=="object")throw Error("Invalid OpenPose person");
    const pixel=Boolean(d.valhalla_pose?.version);
    let body=triples(person.pose_keypoints_2d,w,h,pixel);
    const mappedFeet={};
    if(body.length===25){
      if(person.foot_left_keypoints_2d==null)mappedFeet.foot_left_keypoints_2d=body.slice(19,22).flat();
      if(person.foot_right_keypoints_2d==null)mappedFeet.foot_right_keypoints_2d=body.slice(22,25).flat();
      body=[...body.slice(0,8),...body.slice(9,19)];
    }
    if(body.length===17){
      const converted=Array.from({length:18},()=>[0,0,0]);
      COCO17.forEach((v,j)=>converted[v]=body[j]);
      const a=converted[2],b=converted[5];
      if(a[2]&&b[2])converted[1]=[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.min(a[2],b[2])];
      body=converted;
    }
    if(!body.length)body=Array.from({length:18},()=>[0,0,0]);
    if(body.length!==18)throw Error("Expected COCO-18, COCO-17 or BODY-25 joints");
    const z=d.valhalla_pose?.depths?.[i]??Array(18).fill(0);
    if(!Array.isArray(z)||z.length!==18)throw Error("Expected 18 joint depths");
    depths.push(z.map(v=>clamp(finite(v),-Math.max(w,h),Math.max(w,h))));
    const p={pose_keypoints_2d:body.flat()};
    for(const [k] of EXTRAS){p[k]=mappedFeet[k]??triples(person[k],w,h,pixel).flat();if(p[k].length/3>GROUPS.find(g=>g.key===k).count)throw Error("Too many "+k+" points");}
    return p;
  });
  const meta={version:1,name:String(d.valhalla_pose?.name??d.name??"Untitled pose").slice(0,120),depths};
  if(d.valhalla_pose?.detail_depths){
    if(!Array.isArray(d.valhalla_pose.detail_depths))throw Error("Invalid detail depth array");
    meta.detail_depths=people.map((p,i)=>{
      const row=d.valhalla_pose.detail_depths[i]??{};
      if(!row||typeof row!=="object"||Array.isArray(row))throw Error("Invalid detail depths");
      const out={};
      for(const [k] of EXTRAS)if(row[k]!=null){
        if(!Array.isArray(row[k])||row[k].length>p[k].length/3)throw Error("Invalid detail depths");
        out[k]=row[k].map(v=>clamp(finite(v),-2*Math.max(w,h),2*Math.max(w,h)));
      }return out;
    });
  }
  // Partner acrobatics retain relative height and contact when loaded.
  if(d.valhalla_pose?.ground_mode==="scene")meta.ground_mode="scene";
  const provenance=d.valhalla_pose?.library_ref;
  if(provenance&&typeof provenance.id==="string"&&provenance.id.length<=120&&typeof provenance.name==="string"&&typeof provenance.category==="string"){
    meta.library_ref={id:provenance.id,name:provenance.name.slice(0,120),category:provenance.category.slice(0,80)};
  }
  const rotation=normalizeRotation(d.valhalla_pose?.rotation);if(rotation)meta.rotation=rotation;
  if(d.valhalla_pose?.fit_rotation===true)meta.fit_rotation=true;
  const frame=d.valhalla_pose?.reference_frame;
  if(frame&&[frame.width,frame.height].every(v=>Number.isFinite(v)&&v>=1&&v<=2048))meta.reference_frame={width:frame.width,height:frame.height};
  const targetCamera=normalizeTargetCamera(d.valhalla_pose?.target_camera);if(targetCamera)meta.target_camera=targetCamera;
  const batchFacing=normalizeBatchFacing(d.valhalla_pose?.batch_facing);if(batchFacing)meta.batch_facing=batchFacing;
  const anatomy=normalizeAnatomyOptions(d.valhalla_pose?.anatomy_options);if(anatomy)meta.anatomy_options=anatomy;
  const custom=normalizeGraph(d.valhalla_pose?.custom_graph,people,w,h,GROUPS);if(custom)meta.custom_graph=custom;
  if(anatomy?.ground_contacts)anatomy.ground_contacts=anatomy.ground_contacts.slice(0,people.length).map((c,i)=>{if(!c.landmarks)return c;const landmarks=c.landmarks.filter(v=>{const [key,index]=v.split(":");return key==="custom"?custom?.[i]?.points.some(q=>q.id===Number(index)):people[i][key]?.[Number(index)*3+2]>0;});const next={...c};if(landmarks.length)next.landmarks=landmarks;else delete next.landmarks;return next;});
  return {canvas_width:w,canvas_height:h,people,valhalla_pose:meta};
}
export function presetPose(preset="standing"){
  // Anatomical right appears on the viewer's left (COCO-18 front convention).
  const coords=[[.5,.16],[.5,.245],[.405,.267],[.34,.40],[.30,.53],[.595,.267],[.66,.40],[.70,.53],[.445,.52],[.425,.71],[.41,.91],[.555,.52],[.575,.71],[.59,.91],[.48,.14],[.52,.14],[.453,.16],[.547,.16]];
  const z=Array(18).fill(0);[0,14,15].forEach(i=>z[i]=24);[16,17].forEach(i=>z[i]=-8);
  if(preset==="seated"){
    coords[8]=[.45,.53];coords[11]=[.55,.53];coords[9]=[.42,.59];coords[12]=[.58,.59];coords[10]=[.42,.80];coords[13]=[.58,.80];
    [9,12].forEach(i=>z[i]=135);[10,13].forEach(i=>z[i]=125);coords[4]=[.42,.57];coords[7]=[.58,.57];z[4]=z[7]=95;
  }else if(preset==="kneeling"){
    coords[8]=[.45,.51];coords[11]=[.55,.51];coords[9]=[.43,.74];coords[12]=[.57,.74];coords[10]=[.42,.77];coords[13]=[.58,.77];z[10]=z[13]=-130;z[9]=z[12]=30;
  }
  return {canvas_width:768,canvas_height:768,people:[{pose_keypoints_2d:coords.flatMap(([x,y])=>[Math.round(x*768),Math.round(y*768),1]),face_keypoints_2d:[],hand_left_keypoints_2d:[],hand_right_keypoints_2d:[],foot_left_keypoints_2d:[],foot_right_keypoints_2d:[]}],valhalla_pose:{version:1,name:preset[0].toUpperCase()+preset.slice(1),depths:[z]}};
}
export function posePoint(person,i,key=BODY){return person?.[key]?.slice(i*3,i*3+3)?.length===3?person[key].slice(i*3,i*3+3):[0,0,0];}
function anchorOf(key){return EXTRAS.find(([k])=>k===key)?.[1]??0;}
export function pointDepth(d,pi,key,j){
  return key===BODY?d.valhalla_pose.depths[pi][j]:d.valhalla_pose.depths[pi][anchorOf(key)]+(d.valhalla_pose.detail_depths?.[pi]?.[key]?.[j]||0);
}
export function setPointDepth(d,pi,key,j,value){
  const n=Math.max(d.canvas_width,d.canvas_height),z=clamp(finite(value),-n,n);
  if(key===BODY){d.valhalla_pose.depths[pi][j]=z;return;}
  const rows=d.valhalla_pose.detail_depths??=d.people.map(()=>({}));
  while(rows.length<d.people.length)rows.push({});
  const row=rows[pi]??={},arr=row[key]??=[];
  while(arr.length<=j)arr.push(0);
  arr[j]=clamp(z-d.valhalla_pose.depths[pi][anchorOf(key)],-2*n,2*n);
}
export function ensureGroup(d,pi,key){
  const p=d.people[pi],arr=p[key]??=[];
  while(arr.length<groupCount(p,key)*3)arr.push(0,0,0);
  return arr;
}
export function removePoint(d,pi,key,j){
  removeGraphPoint(d,pi,key,j);if(key==="custom")return;
  const arr=ensureGroup(d,pi,key);
  arr.splice(j*3,3,0,0,0);
}
export function movePoint(d,pi,key,j,x,y){
  if(key===BODY){moveJoint(d,pi,j,x,y);return;}
  const arr=ensureGroup(d,pi,key);
  arr.splice(j*3,3,clamp(x,0,d.canvas_width-1),clamp(y,0,d.canvas_height-1),1);
}

export function point3(d,personIndex,i){
  const [x,y,c]=posePoint(d.people[personIndex],i);
  return c>0?[x-d.canvas_width/2,d.canvas_height/2-y,d.valhalla_pose.depths[personIndex][i]]:null;
}
export function projectPose(d,az=0,el=0,pivotX=.5,pivotY=.5,geometry=null){
  const g=geometry||projectionGeometry(d,az,el,pivotX,pivotY),w=g.width,h=g.height;
  const project=([x,y,c],z)=>{
    if(c<=0)return [0,0,0];
    const [u,v]=screenPoint(g,x,y,z);
    return u>=0&&u<w&&v>=0&&v<h?[Math.round(u*1e5)/1e5,Math.round(v*1e5)/1e5,c]:[0,0,0];
  };
  return {canvas_width:w,canvas_height:h,people:d.people.map((p,i)=>{
    const depth=d.valhalla_pose.depths[i],out={pose_keypoints_2d:Array.from({length:18},(_,j)=>project(posePoint(p,j),depth[j])).flat()};
    for(const [k,j] of EXTRAS){
      const raw=p[k]||[];
      out[k]=Array.from({length:raw.length/3},(_,l)=>project(raw.slice(l*3,l*3+3),pointDepth(d,i,k,l))).flat();
    }
    const row=graphRow(d,i);
    if(row.points.length||row.links.length)out.valhalla_custom={points:row.points.map(q=>({id:q.id,point:project([q.x,q.y,1],q.z)})),links:row.links.map(e=>[...e])};
    return out;
  })};
}
// Edit in front or side view. Preserve face/hand groups, following their anchor.
export function moveJoint(d,pi,joint,x,y,side=false){
  const p=d.people[pi],raw=p.pose_keypoints_2d,i=joint*3,w=d.canvas_width,h=d.canvas_height;
  const oldX=raw[i],oldY=raw[i+1],wasPresent=raw[i+2]>0;
  // A body anchor carries its attached details. Stop the entire vertical
  // motion at the first contact with the floor, without squashing fingers
  // or toes against it.
  let limit=groundY(d);
  if(wasPresent)for(const [key,anchor] of EXTRAS)if(anchor===joint){
    const arr=p[key]||[];
    for(let k=0;k<arr.length;k+=3)if(arr[k+2]>0)limit=Math.min(limit,groundY(d)-(arr[k+1]-oldY));
  }
  const ny=clamp(y,0,Math.max(0,limit));
  if(side)d.valhalla_pose.depths[pi][joint]=clamp(x-w/2,-Math.max(w,h),Math.max(w,h));
  else raw[i]=clamp(x,0,w-1);
  raw[i+1]=ny;raw[i+2]=1;
  for(const [key,anchor] of EXTRAS)if(anchor===joint){
    const arr=p[key]||[];
    for(let k=0;k<arr.length;k+=3)if(wasPresent&&arr[k+2]>0){arr[k]+=raw[i]-oldX;arr[k+1]+=ny-oldY;}
  }
}

// Inverse of projectPose's orthographic camera basis. Move a joint in the
// image plane of the selected camera, holding its camera-space depth fixed.
// A horizontal drag at AZ 90 changes world depth, not the canonical front X.
export function moveProjectedPoint(d,pi,key,j,du,dv,az=0,el=0,geometry=null,snap=false,placing=false){
  const g=geometry||projectionGeometry(d,az,el);
  const [x,y,c]=posePoint(d.people[pi],j,key),z=pointDepth(d,pi,key,j),delta=inverseDelta(g,du,dv,[x,y,z]);
  const xyz=[x,y,z];
  const [dx,dy,dz]=snap?(placing?delta.map((v,i)=>snapCoordinate(d,i,xyz[i]+v)-xyz[i]):snapDelta(d,xyz,delta)):delta;
  if(!placing&&Math.hypot(dx,dy,dz)<1e-8)return;
  movePoint(d,pi,key,j,x+dx,y+dy);
  if(c>0)d.people[pi][key][j*3+2]=c;
  if(Math.abs(dz)>1e-8)setPointDepth(d,pi,key,j,z+dz);
}
export function moveProjectedJoint(d,pi,joint,du,dv,az=0,el=0){moveProjectedPoint(d,pi,BODY,joint,du,dv,az,el);}
export function placeProjectedPoint(d,pi,key,j,u,v,az=0,el=0,pivotX=.5,pivotY=.5,geometry=null,snap=false){
  const w=d.canvas_width,h=d.canvas_height,g=geometry||projectionGeometry(d,az,el,pivotX,pivotY);
  let [x,y,c]=posePoint(d.people[pi],j,key),z=pointDepth(d,pi,key,j);
  if(!c){
    const anchor=key===BODY?[w/2,h/2,1]:posePoint(d.people[pi],anchorOf(key));
    x=anchor[2]?anchor[0]:w/2;y=anchor[2]?anchor[1]:h/2;
    movePoint(d,pi,key,j,x,y);
  }
  const [pu,pv]=screenPoint(g,x,y,z);
  moveProjectedPoint(d,pi,key,j,u-pu,v-pv,az,el,g,snap,true);
}
// Explicit, approximate anatomical guides for upgrading a body-only pose.
// Never applied during detection; fill only absent canonical landmarks.
export function addDetailGuide(d,pi,key){
  if(key===BODY)return 0;
  const person=d.people[pi],anchor=posePoint(person,anchorOf(key));
  if(!anchor[2])throw Error("Place the associated body anchor first");
  const w=d.canvas_width,h=d.canvas_height;
  const [ax,ay]=anchor;
  const shoulderA=posePoint(person,2),shoulderB=posePoint(person,5);
  const span=shoulderA[2]&&shoulderB[2]?Math.hypot(shoulderA[0]-shoulderB[0],shoulderA[1]-shoulderB[1]):h*.2;
  const size=Math.max(6,span*.22);
  let pts=[];
  if(key==="face_keypoints_2d"){
    const eyeA=posePoint(person,14),eyeB=posePoint(person,15);
    const r=eyeA[2]&&eyeB[2]?Math.max(4,Math.hypot(eyeA[0]-eyeB[0],eyeA[1]-eyeB[1])*.94):size;
    const ring=(n,cx,cy,rx,ry)=>Array.from({length:n},(_,i)=>[ax+(cx+rx*Math.cos(i*2*Math.PI/n))*r,ay+(cy+ry*Math.sin(i*2*Math.PI/n))*r]);
    const line=(n,x1,y1,x2,y2)=>Array.from({length:n},(_,i)=>[ax+(x1+(x2-x1)*i/Math.max(1,n-1))*r,ay+(y1+(y2-y1)*i/Math.max(1,n-1))*r]);
    pts=[...Array.from({length:17},(_,i)=>[ax-r*Math.cos(i*Math.PI/16),ay+r*(.03+1.12*Math.sin(i*Math.PI/16))]),
      ...line(5,-.87,-.57,-.2,-.63),...line(5,.2,-.63,.87,-.57),...line(4,0,-.48,0,.03),
      ...Array.from({length:5},(_,i)=>[ax+(-.34+.17*i)*r,ay+(.22+.12*Math.sin(i*Math.PI/4))*r]),
      ...ring(6,-.49,-.33,.24,.13),...ring(6,.49,-.33,.24,.13),...ring(12,0,.62,.48,.16),...ring(8,0,.62,.29,.07)];
  }else if(key.includes("hand")){
    const left=key==="hand_left_keypoints_2d",elbow=posePoint(person,left?6:3);
    const vx=elbow[2]?ax-elbow[0]:0,vy=elbow[2]?ay-elbow[1]:1,mag=Math.hypot(vx,vy)||1,ux=vx/mag,uy=vy/mag;
    const r=Math.max(5,span*.24),side=left?1:-1;
    const pt=(f,s)=>[ax+(ux*f-uy*s*side)*r,ay+(uy*f+ux*s*side)*r];
    pts=[pt(0,0)];
    for(let f=0;f<5;f++){
      const lateral=(f-2)*.22,len=[.7,1.05,1.2,1.08,.82][f];
      for(let j=1;j<=4;j++)pts.push(pt(.23+len*j/4,lateral*(.55+j*.19)));
    }
  }else{
    const r=Math.max(5,span*.23),dir=key==="foot_left_keypoints_2d"?1:-1;
    pts=[[ax+dir*r*.4,ay+r*.75],[ax-dir*r*.35,ay+r*.68],[ax,ay+r*.12]];
  }
  let added=0;
  ensureGroup(d,pi,key);
  pts.forEach(([x,y],j)=>{if(!posePoint(person,j,key)[2]){movePoint(d,pi,key,j,x,y);added++;}});
  if(key==="face_keypoints_2d"){
    for(const [pupil,start] of [[68,36],[69,42]]){
      if(posePoint(person,pupil,key)[2]>0)continue;
      const eye=Array.from({length:6},(_,i)=>start+i).filter(j=>posePoint(person,j,key)[2]>0);
      if(!eye.length)continue;
      const center=eye.reduce((q,j)=>{const a=posePoint(person,j,key);return [q[0]+a[0],q[1]+a[1],q[2]+pointDepth(d,pi,key,j)];},[0,0,0]).map(v=>v/eye.length);
      movePoint(d,pi,key,pupil,center[0],center[1]);setPointDepth(d,pi,key,pupil,center[2]);added++;
    }
  }
  return added;
}

// Shared coordinate transform for display, hit testing and pointer editing.
// A source photo can have a different aspect from an imported pose: map its
// normalized keypoints to the exact visible image rectangle.
export function poseViewport(w,h,pose,zoom=1,image=null,pan=[0,0]){
  const iw=image?.naturalWidth||pose.canvas_width,ih=image?.naturalHeight||pose.canvas_height;
  const s=Math.max(.001,Math.min(Math.max(1,w-18)/iw,Math.max(1,h-34)/ih))*zoom;
  const dw=iw*s,dh=ih*s;
  return {x:(w-dw)/2+pan[0],y:(h-dh)/2+7+pan[1],width:dw,height:dh,sx:dw/pose.canvas_width,sy:dh/pose.canvas_height};
}
// Convert a source pose to the photo's actual aspect ratio, retaining the
// normalized alignment and scaling depth in pixel units with image height.
// Used only for a new/source-to-target copy, never to rewrite saved poses.
export function fitPoseToImage(pose,image){
  if(!image?.naturalWidth||!image?.naturalHeight)return normalizePose(pose);
  const p=normalizePose(pose),scale=768/Math.max(image.naturalWidth,image.naturalHeight);
  const w=Math.max(64,Math.round(image.naturalWidth*scale)),h=Math.max(64,Math.round(image.naturalHeight*scale));
  const sx=w/p.canvas_width,sy=h/p.canvas_height;
  for(const person of p.people)for(const key of ["pose_keypoints_2d",...EXTRAS.map(([k])=>k)]){
    const raw=person[key]||[];for(let i=0;i<raw.length;i+=3)if(raw[i+2]>0){raw[i]*=sx;raw[i+1]*=sy;}
  }
  p.valhalla_pose.depths=p.valhalla_pose.depths.map(row=>row.map(z=>clamp(z*sy,-Math.max(w,h),Math.max(w,h))));
  if(p.valhalla_pose.detail_depths)for(const row of p.valhalla_pose.detail_depths)for(const k of Object.keys(row))row[k]=row[k].map(z=>clamp(z*sy,-2*Math.max(w,h),2*Math.max(w,h)));
  for(const row of p.valhalla_pose.custom_graph||[])for(const q of row.points){q.x*=sx;q.y*=sy;q.z*=sy;}
  p.canvas_width=w;p.canvas_height=h;return p;
}
// A preset is not a detection. On a narrow full-body source, preserve as
// much of its original proportions as fits within the visible photograph.
export function presetForReference(kind,image){
  const original=typeof kind==="string"?presetPose(kind):normalizePose(kind),p=fitPoseToImage(original,image);
  if(!image?.naturalWidth)return p;
  const xs=original.people.flatMap(person=>person.pose_keypoints_2d.filter((_,i)=>i%3===0&&person.pose_keypoints_2d[i+2]>0)),span=Math.max(...xs)-Math.min(...xs);
  const factor=Math.min(p.canvas_height/original.canvas_height,p.canvas_width*.86/Math.max(1,span));
  for(let pi=0;pi<original.people.length;pi++){const body=original.people[pi].pose_keypoints_2d;for(let i=0;i<body.length;i+=3)if(body[i+2]>0)
    p.people[pi].pose_keypoints_2d[i]=p.canvas_width/2+(body[i]-original.canvas_width/2)*factor;}
  return p;
}
// Preserve the aligned source body geometry, but leave room to rotate limbs
// in narrow portrait references. Padding does not stretch any joint.
export function desiredFromReference(pose,image){
  const p=pose.valhalla_pose?.reference_frame?normalizePose(pose):fitPoseToImage(pose,image),w=Math.max(p.canvas_width,Math.round(p.canvas_height*.66)),dx=(w-p.canvas_width)/2;
  if(dx)for(const person of p.people)for(const key of ["pose_keypoints_2d",...EXTRAS.map(([k])=>k)]){
    const raw=person[key]||[];for(let i=0;i<raw.length;i+=3)if(raw[i+2]>0)raw[i]+=dx;
  }
  for(const row of p.valhalla_pose.custom_graph||[])for(const q of row.points)q.x+=dx;
  p.canvas_width=w;return p;
}

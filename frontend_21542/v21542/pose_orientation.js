// Canonical world: X right on the front image, Y down, +Z anterior.
// A camera change never changes a person's orientation or their anatomy.
import {BODY,GROUPS,normalizePose,posePoint,pointDepth} from "./pose_core.js";
import {transform,cameraBasis,IDENTITY,multiply,normalizeRotation} from "./pose_rotation.js";
import {graphRow,ref,CUSTOM} from "./pose_graph.js";
import {nearestAnchors} from "./pose_anatomy.js";

const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,n)=>a.map(v=>v*n);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a),unit=(a,fallback=null)=>a&&norm(a)>1e-8?mul(a,1/norm(a)):fallback;
const perpendicular=(v,axis)=>sub(v,mul(axis,dot(v,axis)));
const mid=(a,b)=>a&&b?mul(add(a,b),.5):a||b;
const pt=(p,pi,j,key=BODY)=>{const a=posePoint(p.people[pi],j,key);return a[2]>0?[a[0],a[1],pointDepth(p,pi,key,j)]:null;};
const diff=(a,b)=>a&&b?sub(a,b):null;

// Use the actual pelvic axis for legs and the actual shoulder axis for arms.
// A side-view 2D landmark set can collapse the lateral baseline to a point,
// or a legacy manually mirrored pose can reverse BOTH labelled body axes
// while retaining the correct face. Resolve these exceptional cases using
// the nose/ear direction, not the camera's screen-right direction.
export function bodyDirections(p,pi){
  const q=j=>pt(p,pi,j),sr=q(2),sl=q(5),hr=q(8),hl=q(11);
  const top=mid(sr,sl)||q(1),hip=mid(hr,hl);
  const spine=diff(hip,top),down=unit(spine,[0,1,0]),length=spine?norm(spine):p.canvas_height*.27;
  const rawShoulder=diff(sr,sl),rawHip=diff(hr,hl);
  const lateral=v=>v&&perpendicular(v,down);
  const shoulder=lateral(rawShoulder),pelvis=lateral(rawHip);
  const reliable=v=>v&&norm(v)>Math.max(.5,length*.025);
  const face=diff(q(0),mid(q(16),q(17))||mid(q(14),q(15)));
  const faceForward=face&&unit(perpendicular(face,down));
  const sf=reliable(shoulder)?unit(cross(down,shoulder)):null,pf=reliable(pelvis)?unit(cross(down,pelvis)):null;
  // Do not mistake a genuine shoulder twist for a pelvic rotation: only
  // correct an almost contradictory head/body orientation if BOTH axes
  // agree with one another and oppose the head in a near-upright pose.
  const contradiction=Boolean(faceForward&&Math.abs(down[1])>.70&&sf&&pf&&dot(sf,pf)>.85&&dot(sf,faceForward)<-.86&&dot(pf,faceForward)<-.86);
  const faceRight=faceForward&&unit(cross(faceForward,down));
  const fallback=faceRight||[-1,0,0];
  const choose=(own,other,raw)=>{
    if(contradiction&&reliable(own))return mul(raw,-1);
    if(reliable(own))return raw;
    if(reliable(other))return other;
    return fallback;
  };
  return {down,shoulderRight:choose(shoulder,pelvis,rawShoulder),pelvicRight:choose(pelvis,shoulder,rawHip),faceForward,contradiction};
}
export function anatomicalForward(p,pi,kind="leg"){
  const t=bodyDirections(p,pi),right=kind==="leg"?t.pelvicRight:t.shoulderRight;
  return unit(cross(t.down,right),t.faceForward||[0,0,1]);
}

// A library pose's world yaw is independent of inspection yaw. Match the
// Current reference's facing ONCE, while preserving pitch/roll, body shape,
// detail points and relative positions. No metadata or camera angles are
// edited by subsequent orbiting.
export function referenceHeading(p,pi=0){
  if(!p?.people?.[pi])return null;
  const t=bodyDirections(p,pi),f=anatomicalForward(p,pi),m=p.valhalla_pose.rotation||IDENTITY;
  const projected=transform(m,f);
  if(Math.hypot(projected[0],projected[2])<.2)return null; // horizontal/inverted ambiguity
  return Math.atan2(projected[0],projected[2])*180/Math.PI;
}

// A legacy upright pose can actually contain two 180-degree reversed
// feet (rather than just a reversed procedural sketch). Correct only this
// unmistakable pair on the loaded copy; intentional one-foot gestures,
// crouches, lifted legs and partner poses retain their authored geometry.
function backwardFootRoots(p){
  if(p.people.length!==1)return new Map();
  const t=bodyDirections(p,0),front=anatomicalForward(p,0);
  if(t.down[1]<.85)return new Map();
  const roots=new Map();
  for(const [side,k,a] of [["right",9,10],["left",12,13]]){
    const key="foot_"+side+"_keypoints_2d",ankle=pt(p,0,a),knee=pt(p,0,k),
      toe=mid(pt(p,0,0,key),pt(p,0,1,key)),heel=pt(p,0,2,key);
    if(!ankle||!knee||!toe||!heel)return new Map();
    const shin=unit(sub(ankle,knee)),foot=unit(sub(toe,heel));
    if(!shin||!foot||dot(shin,t.down)<.88||dot(foot,front)>-.80)return new Map();
    roots.set(key,{ankle,bodyRef:ref(BODY,a)});
  }
  return roots;
}
function flipFoot(q,root){
  return [2*root.ankle[0]-q[0],q[1],2*root.ankle[2]-q[2]];
}
export function referenceFrame(image){
  if(!image?.naturalWidth||!image?.naturalHeight)return null;
  const ratio=768/Math.max(image.naturalWidth,image.naturalHeight);
  return {width:Math.max(64,Math.round(image.naturalWidth*ratio)),height:Math.max(64,Math.round(image.naturalHeight*ratio))};
}
export function sourcePoseFromLibrary(raw,image,{referencePose=null,sheet=false,fit=false,align=true}={}){
  const p=normalizePose(raw),meta=p.valhalla_pose;
  if(!image?.naturalWidth||!image?.naturalHeight)return p;
  const oldW=p.canvas_width,oldH=p.canvas_height;
  const frame=referenceFrame(image);
  let w=frame.width,h=frame.height;
  // Character-sheet Front is the world +Z anchor. Its profile direction
  // is independently calibrated from the physical crop (or explicit mapping).
  // Do not feed stale Current yaw back into a new front-aligned library pose.
  // A standalone image still preserves the established Current heading.
  // A multi-person scene has intentional relative orientations; never turn
  // each individual toward the camera or rearrange the scene.
  const heading=align&&p.people.length===1?referenceHeading(p):null;
  const target=sheet?0:referencePose?.people?.length===1?(referenceHeading(referencePose)??0):0;
  const yaw=heading===null?IDENTITY:cameraBasis(heading-target,0);
  const baked=align?(meta.rotation||IDENTITY):IDENTITY,feet=align?backwardFootRoots(p):new Map();
  const rotatePoint=q=>transform(yaw,transform(baked,[q[0]-oldW/2,q[1]-oldH/2,q[2]]));
  const points=[];
  p.people.forEach((person,pi)=>{
    for(const {key} of GROUPS){
      const arr=person[key]||[];
      for(let j=0;j<arr.length/3;j++)if(arr[j*3+2]>0){
        let v=[arr[j*3],arr[j*3+1],pointDepth(p,pi,key,j)];
        if(pi===0&&feet.has(key))v=flipFoot(v,feet.get(key));
        const q=rotatePoint(v);
        points.push({pi,key,j,arr,q});
      }
    }
    for(const custom of graphRow(p,pi).points){
      let v=[custom.x,custom.y,custom.z];
      if(pi===0&&feet.size){
        const anchors=nearestAnchors(p,pi,ref(CUSTOM,custom.id));
        for(const [key,root] of feet)if(anchors.length&&anchors.every(a=>a===root.bodyRef||a.startsWith(key+":"))){v=flipFoot(v,root);break;}
      }
      const q=rotatePoint(v);
      points.push({pi,custom,q});
    }
  });
  if(!points.length)return p;
  const bound=i=>[Math.min(...points.map(k=>k.q[i])),Math.max(...points.map(k=>k.q[i]))];
  const [minX,maxX]=bound(0),[minY,maxY]=bound(1),[minZ,maxZ]=bound(2);
  // One uniform 3D fit; unlike the old body-only width correction this
  // also keeps hands/feet/face/custom points attached to their anchors.
  const scale=fit?Math.min((w-1)/Math.max(1,maxX-minX),(h-1)/Math.max(1,maxY-minY),Math.max(w,h)/Math.max(1,Math.abs(minZ),Math.abs(maxZ))):1;
  if(!fit){
    w=Math.max(w,Math.ceil(h*.66),Math.ceil(maxX-minX+30),Math.ceil(maxZ-minZ+30),Math.ceil(Math.max(Math.abs(minZ),Math.abs(maxZ))+1));
    h=Math.max(h,oldH,Math.ceil(maxY-minY+16));
    if(w>2048||h>2048)throw Error("Pose needs a larger canvas than 2048; use Fit reference explicitly or reduce spacing.");
  }
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const ox=(w-1)/2-(minX+maxX)*scale/2,oy=clamp(h/2,-minY*scale,h-1-maxY*scale);
  const grounded=points.some(k=>k.arr&&k.arr[k.j*3+1]>=oldH-1-1e-5);
  const dy=grounded?h-1-maxY*scale:oy;
  const depths=p.people.map(()=>Array(18).fill(0)),details=p.people.map(()=>({}));
  for(const item of points){
    const [x,y,z]=[item.q[0]*scale+ox,item.q[1]*scale+dy,item.q[2]*scale];
    item.z=z;
    if(item.custom){Object.assign(item.custom,{x,y,z});continue;}
    const {pi,key,j,arr}=item;arr[j*3]=x;arr[j*3+1]=y;
    if(key===BODY)depths[pi][j]=z;
  }
  const anchors={face_keypoints_2d:0,hand_left_keypoints_2d:7,hand_right_keypoints_2d:4,foot_left_keypoints_2d:13,foot_right_keypoints_2d:10};
  for(const item of points)if(item.arr&&item.key!==BODY){
    const {pi,key,j,z}=item,depth=details[pi][key]??=Array(p.people[pi][key].length/3).fill(0);
    depth[j]=z-depths[pi][anchors[key]];
  }
  meta.depths=depths;meta.detail_depths=details;
  if(align){delete meta.rotation;delete meta.target_camera;}
  // Reference photo keeps its own physical dimensions, regardless of pose padding.
  meta.reference_frame=frame;
  if(fit)delete meta.fit_rotation;else meta.fit_rotation=true;
  p.canvas_width=w;p.canvas_height=h;
  return normalizePose(p);
}

// Only the explicit Fit reference action scales geometry. No yaw change.
export function fitPoseToReference(raw,image){
  return sourcePoseFromLibrary(raw,image,{fit:true,align:false});
}

// Change a flat-image Current model's physical heading, not its camera or
// photograph. The 180° yaw is a proper rotation (det=+1), not a 2D mirror:
// anatomical labels, bone lengths, Y/ground, details and graph stay intact.
export function reverseSourceFacing(raw){
  const p=normalizePose(raw),meta=p.valhalla_pose;
  for(const person of p.people)for(const {key} of GROUPS){
    const arr=person[key]||[];
    for(let i=0;i<arr.length;i+=3)if(arr[i+2]>0)arr[i]=p.canvas_width-1-arr[i];
  }
  meta.depths=meta.depths.map(row=>row.map(z=>-z));
  for(const row of meta.detail_depths||[])for(const key of Object.keys(row))row[key]=row[key].map(z=>-z);
  for(const row of meta.custom_graph||[])for(const q of row.points){q.x=p.canvas_width-1-q.x;q.z=-q.z;}
  if(meta.rotation){
    const halfTurn=[-1,0,0,0,1,0,0,0,-1];
    const m=normalizeRotation(multiply(multiply(halfTurn,meta.rotation),halfTurn));
    if(m)meta.rotation=m;else delete meta.rotation;
  }
  return p;
}

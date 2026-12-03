import {bodyDirections} from "./pose_orientation.js";
import {headOptions,headConfig} from "./pose_head_presets.js";
import {faceOptions,faceConfig} from "./pose_face_presets.js";
import {translateSelection} from "./pose_selection.js";
// Original, editable local anatomical presets. No inference or external assets.
import {BODY,GROUPS,EXTRAS,posePoint,pointDepth,setPointDepth,ensureGroup} from "./pose_core.js";
import {CUSTOM,ref,graphRow} from "./pose_graph.js";
import {nearestAnchors,splitRef} from "./pose_anatomy.js";
export const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,n)=>a.map(v=>v*n);
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const norm=a=>Math.hypot(...a),unit=(a,fallback=[0,1,0])=>norm(a)>1e-8?mul(a,1/norm(a)):fallback;
const mix=(...vs)=>vs.reduce(add,[0,0,0]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function worldPoint(pose,pi,key,j){const p=posePoint(pose.people[pi],j,key);return p[2]>0?[p[0],p[1],pointDepth(pose,pi,key,j)]:null;}
const body=(p,i,j)=>worldPoint(p,i,BODY,j);
const hand=s=>"hand_"+s+"_keypoints_2d",foot=s=>"foot_"+s+"_keypoints_2d";
const specs={
  right_hand:{type:"hand",side:"right",body:[4],detail:hand("right")},
  left_hand:{type:"hand",side:"left",body:[7],detail:hand("left")},
  right_arm:{type:"arm",side:"right",body:[2,3,4],detail:hand("right")},
  left_arm:{type:"arm",side:"left",body:[5,6,7],detail:hand("left")},
  right_leg:{type:"leg",side:"right",body:[8,9,10],detail:foot("right")},
  left_leg:{type:"leg",side:"left",body:[11,12,13],detail:foot("left")},
  right_foot:{type:"foot",side:"right",body:[10],detail:foot("right")},
  left_foot:{type:"foot",side:"left",body:[13],detail:foot("left")},
  face:{type:"face",body:[0],detail:"face_keypoints_2d"},
  head:{type:"head",body:[1,0,14,15,16,17],detail:"face_keypoints_2d"}
};
const record=(id,label)=>({id,label});
const HANDS=[record("open","Open palm"),record("relaxed","Relaxed"),record("fist","Closed fist"),record("point","Pointing index"),record("peace","Victory / V"),record("pinch","Pinch"),record("thumb","Thumbs up"),record("grasp","Grasp / cupped")];
const ARMS=[record("relaxed","Relaxed down"),record("side","Extended sideways"),record("raised","Raised overhead"),record("bent","Elbow bent 90°"),record("hip","Hand on hip"),record("reach","Reach forward"),record("flex","Flexed arm")];
const LEGS=[record("straight","Straight standing"),record("bent","Bent knee"),record("forward","Step forward"),record("back","Step back"),record("side","Side step"),record("seated","Seated"),record("kneeling","Kneeling"),record("raised","Raised knee")];
const HEAD=headOptions();
const FEET=[record("flat","Flat foot"),record("tiptoe","Tiptoe"),record("toes_up","Toes up"),record("pointed","Pointed foot"),record("inward","Toes inward"),record("outward","Toes outward")];
const FACES=faceOptions();
export function regionOptions(id){const s=specs[id];return s?{hand:HANDS,arm:ARMS,leg:LEGS,head:HEAD,foot:FEET,face:FACES}[s.type]:[];}
export function regionLabel(id){const s=specs[id];return s?s.side?s.side[0].toUpperCase()+s.side.slice(1)+" "+s.type:s.type==="face"?"Face / expression":"Head / face":"";}
function primaryRegion(key,j){
  if(key.startsWith("hand_"))return key.includes("_right_")?"right_hand":"left_hand";
  if(key.startsWith("foot_"))return key.includes("_right_")?"right_leg":"left_leg";
  if(key==="face_keypoints_2d")return "head";
  if(key!==BODY)return null;
  if(j===4)return "right_hand";if(j===7)return "left_hand";
  if([2,3].includes(j))return "right_arm";if([5,6].includes(j))return "left_arm";
  if([8,9,10].includes(j))return "right_leg";if([11,12,13].includes(j))return "left_leg";
  if([0,1,14,15,16,17].includes(j))return "head";
  return null;
}
export function anatomicalRegion(pose,pi,key,j){
  if(key!==CUSTOM)return primaryRegion(key,j);
  const regions=nearestAnchors(pose,pi,ref(key,j)).map(r=>{const a=splitRef(r);return primaryRegion(a.key,a.j);});
  if(!regions.length||regions.some(r=>!r))return null;
  const unique=[...new Set(regions)];
  if(unique.length===1)return unique[0];
  if(unique.every(r=>r.startsWith("right_")&&/arm|hand/.test(r)))return "right_arm";
  if(unique.every(r=>r.startsWith("left_")&&/arm|hand/.test(r)))return "left_arm";
  return null;
}
// The single-click gallery is intentionally more specific than the legacy
// Shift-click region selector: ankle/toe -> foot (not the whole leg), and
// face features -> expression (not a head rotation). Related whole-limb
// presets remain available as an explicit alternate scope.
export function detailRegions(pose,pi,key,j){
  if(!pose.people[pi])return [];
  if(key===CUSTOM){
    const anchors=nearestAnchors(pose,pi,ref(key,j)).map(r=>splitRef(r));
    if(!anchors.length)return [];
    const lists=anchors.map(a=>detailRegions(pose,pi,a.key,a.j));
    return lists[0].filter(id=>lists.every(list=>list.includes(id)));
  }
  if(key.startsWith("foot_")){const side=key.includes("_right_")?"right":"left";return [side+"_foot",side+"_leg"];}
  if(key==="face_keypoints_2d")return ["face","head"];
  if(key===BODY){
    if(j===10)return ["right_foot","right_leg"];
    if(j===13)return ["left_foot","left_leg"];
    if(j===1)return ["head","face"];
    if([0,14,15,16,17].includes(j))return ["face","head"];
  }
  const id=primaryRegion(key,j);
  if(!id)return [];
  return id.endsWith("_hand")?[id,id.replace("_hand","_arm")]:[id];
}
// Quick presets share the same catalog as Detail poses. Retain the legacy
// primary region (and Shift-drag behaviour), and expose the other scopes
// on that anatomical branch as separately labelled menus.
export function quickRegions(pose,pi,key,j){
  if(!pose.people[pi])return [];
  const primary=anatomicalRegion(pose,pi,key,j);
  if(!primary)return [];
  const branch=primary.endsWith("_arm")?primary.replace("_arm","_hand")
    :primary.endsWith("_leg")?primary.replace("_leg","_foot"):null;
  return [...new Set([primary,...detailRegions(pose,pi,key,j),branch].filter(Boolean))];
}
export function quickRegionLabel(id){
  if(id==="head")return "Head posture";
  if(id==="face")return "Facial expression";
  const s=specs[id];
  return s?regionLabel(id)+(s.type==="hand"?" gesture":" posture"):"";
}
export function regionSpec(id){return specs[id]||null;}
export function regionRefs(pose,pi,id){
  const s=specs[id];if(!s||!pose.people[pi])return [];
  const refs=new Set(s.body.map(j=>ref(BODY,j)));
  const count=Math.max(GROUPS.find(g=>g.key===s.detail)?.count||0,(pose.people[pi][s.detail]?.length||0)/3);
  for(let j=0;j<count;j++)refs.add(ref(s.detail,j));
  for(const q of graphRow(pose,pi).points){
    const anchors=nearestAnchors(pose,pi,ref(CUSTOM,q.id));
    if(anchors.length&&anchors.every(a=>refs.has(a)))refs.add(ref(CUSTOM,q.id));
  }
  return [...refs];
}
// Translate the exact selected region as a rigid group in the current camera
// plane. Write coordinates once instead of calling moveJoint (which would
// translate anchored detail points a second time). Keep detector confidences,
// links, missing landmarks and relative depths; constrain one shared delta.
export function translateRegion(pose,pi,id,du,dv,geometry,{snap=false,anchor=null}={}){
  if(!specs[id]||!pose.people[pi])return [0,0,0];
  return translateSelection(pose,regionRefs(pose,pi,id).map(r=>pi+"|"+r),du,dv,geometry,{snap,anchor:anchor?pi+"|"+anchor:null});
}
function torso(p,pi){
  const a=body(p,pi,2),b=body(p,pi,5),h1=body(p,pi,8),h2=body(p,pi,11),neck=body(p,pi,1);
  const mid=(x,y)=>x&&y?mul(add(x,y),.5):x||y;
  const top=mid(a,b)||neck,hip=mid(h1,h2);
  const down=top&&hip?unit(sub(hip,top)):[0,1,0];
  const lateral=a&&b?unit(sub(a,b),[-1,0,0]):[-1,0,0];
  const right=unit(sub(lateral,mul(down,dot(lateral,down))),[-1,0,0]);
  return {down,right,forward:unit(cross(down,right),[0,0,1]),span:a&&b?norm(sub(a,b)):p.canvas_height*.19,length:top&&hip?norm(sub(hip,top)):p.canvas_height*.27};
}
function write(p,pi,key,j,v){
  const w=p.canvas_width,h=p.canvas_height;
  const a=ensureGroup(p,pi,key);
  a.splice(3*j,3,clamp(v[0],0,w-1),clamp(v[1],0,h-1),1);setPointDepth(p,pi,key,j,v[2]);
}
function fit(root,points,p){
  // If a gesture would cross the edit canvas, scale the entire local shape
  // uniformly instead of individually clipping joints.
  let f=1;
  for(const q of points){for(let i=0;i<2;i++){
    const d=q[i]-root[i],max=(i===0?p.canvas_width:p.canvas_height)-1;
    if(d>0)f=Math.min(f,(max-root[i])/d);else if(d<0)f=Math.min(f,-root[i]/d);
  }}
  f=clamp(f,0,1);
  if(f<.25)throw Error("Not enough space for this preset. Move its anchor inward first.");
  return points.map(q=>add(root,mul(sub(q,root),f)));
}
function rotateVector(v,a,b){
  a=unit(a);b=unit(b);const co=clamp(dot(a,b),-1,1),axis=cross(a,b),si=norm(axis);
  if(si<1e-8){if(co>0)return v;const n=unit(cross(a,Math.abs(a[0])<.8?[1,0,0]:[0,1,0]));return sub(mul(n,2*dot(v,n)),v);}
  const n=mul(axis,1/si);
  return mix(mul(v,co),mul(cross(n,v),si),mul(n,dot(n,v)*(1-co)));
}
function authoredHandPreset(p,pi,s,id){
  const key=s.detail,wrist=s.body[0],root=body(p,pi,wrist)||worldPoint(p,pi,key,0);
  if(!root)throw Error("Place the wrist before selecting a hand preset.");
  const fore=body(p,pi,wrist-1),mcp=worldPoint(p,pi,key,9),tip=worldPoint(p,pi,key,12);
  const forward=unit(mcp?sub(mcp,root):tip?sub(tip,root):fore?sub(root,fore):[0,1,0]);
  const index=worldPoint(p,pi,key,5),little=worldPoint(p,pi,key,17),sign=s.side==="right"?1:-1;
  let lateral=index&&little?sub(index,little):mul(cross(forward,[0,0,1]),sign);
  lateral=unit(sub(lateral,mul(forward,dot(lateral,forward))),mul(unit(cross(forward,Math.abs(forward[0])<.8?[1,0,0]:[0,1,0])),sign));
  const normal=mul(unit(cross(lateral,forward),[0,0,1]),sign);
  const palm=Math.max(4,mcp?norm(sub(mcp,root)):fore?norm(sub(root,fore))*.34:torso(p,pi).span*.30);
  const v=(x,y,z=0)=>mix(root,mul(lateral,x*palm),mul(forward,y*palm),mul(normal,z*palm));
  const out=[root];
  const modes={
    open:["open","open","open","open"],relaxed:["relaxed","relaxed","relaxed","relaxed"],
    fist:["curl","curl","curl","curl"],point:["open","curl","curl","curl"],
    peace:["open","open","curl","curl"],pinch:["pinch","relaxed","relaxed","relaxed"],
    thumb:["curl","curl","curl","curl"],grasp:["grasp","grasp","grasp","grasp"]
  }[id];
  const thumb=id==="thumb"?[[.23,.22],[.56,.36],[.91,.54],[1.23,.69]]:id==="pinch"?[[.23,.23],[.55,.53],[.58,.89],[.28,1.26,.24]]:id==="fist"||id==="point"?[[.23,.23],[.49,.51],[.39,.76,.32],[.08,.88,.40]]:[[.22,.21],[.53,.38],[.81,.59],[1.02,.77]];
  for(const point of thumb)out.push(v(...point));
  const spread=id==="open"?.16:id==="peace"?.22:0;
  for(let f=0;f<4;f++){
    const x=[.36,0,-.18,-.43][f],y=[.94,1,.95,.81][f],length=[.88,1,.91,.72][f];
    let a=[x,y,0];out.push(v(...a));
    const angles={open:[0,0,0],relaxed:[15,30,45],curl:[66,125,165],pinch:[34,83,128],grasp:[35,80,115]}[modes[f]];
    for(let k=0;k<3;k++){
      const r=angles[k]*Math.PI/180,len=length*[.44,.32,.24][k],lateralDelta=(1.5-f)*spread/3;
      a=[a[0]+lateralDelta,a[1]+len*Math.cos(r),a[2]+len*Math.sin(r)];out.push(v(...a));
    }
  }
  if(id==="pinch")out[8]=[...out[4]];
  const fitted=fit(root,out,p);fitted.forEach((v,j)=>write(p,pi,key,j,v));
}
// A foot gesture acts on the three OpenPose foot landmarks only. The ankle,
// knee, hip and opposite foot remain fixed, even when the toes are missing.
function authoredFootPreset(p,pi,s,id){
  const ankle=s.body[0],root=body(p,pi,ankle);
  if(!root)throw Error("Place the ankle before choosing a foot preset.");
  const t=torso(p,pi),horizontal=v=>[v[0],0,v[2]];
  const forward=unit(horizontal(t.forward),[0,0,1]),out=mul(unit(horizontal(t.right),[-1,0,0]),s.side==="right"?1:-1);
  const angle=(id==="inward"?-35:id==="outward"?35:0)*Math.PI/180;
  const dir=unit(add(mul(forward,Math.cos(angle)),mul(out,Math.sin(angle))),forward);
  const widthDir=unit(sub(out,mul(dir,dot(out,dir))),out);
  const knee=body(p,pi,ankle-1),len=Math.max(5,knee?norm(sub(root,knee))*.52:t.span*.64);
  const floor=p.canvas_height-1,space=Math.max(0,floor-root[1]),flat=Math.min(space,len*.23);
  let toeY=flat,heelY=flat,length=1;
  if(id==="tiptoe"){toeY=Math.min(space,len*.62);heelY=toeY-len*.61;length=.80;}
  if(id==="toes_up"){toeY=flat-len*.46;length=.91;}
  if(id==="pointed"){toeY=Math.min(space,len*.76);heelY=toeY-len*.8;length=.62;}
  const at=(f,w,y)=>mix(root,mul(dir,f*len*length),mul(widthDir,w*len),[0,y,0]);
  const points=[at(.73,-.17,toeY),at(.68,.24,toeY),at(-.27,0,heelY)];
  fit(root,points,p).forEach((q,j)=>write(p,pi,s.detail,j,q));
}
// Anatomical coordinates are independent of the inspection camera. Stored
// y grows down; positive forward is toward the subject's face. Use the
// pelvic lateral axis for legs and the shoulder axis for arms, not screen X.
const EPS=1e-8,midpoint=(a,b)=>a&&b?mul(add(a,b),.5):a||b;
function perpendicular(v,axis){return sub(v,mul(axis,dot(v,axis)));}
function frame(downGuess,rightGuess,fallbackRight=[-1,0,0]){
  const down=unit(downGuess),projected=perpendicular(rightGuess,down);
  const right=unit(projected,unit(perpendicular(fallbackRight,down),unit(cross(down,Math.abs(down[2])<.9?[0,0,1]:[1,0,0]))));
  return {down,right,forward:unit(cross(down,right))};
}
function anatomicalFrame(p,pi,kind){
  const t=torso(p,pi),directions=bodyDirections(p,pi);
  const lateral=kind==="leg"?directions.pelvicRight:directions.shoulderRight;
  const axes=frame(t.down,lateral,t.right);
  return {...t,...axes,hingeRight:kind==="leg"?unit(lateral,axes.right):axes.right};
}
function limbFrame(axis,lateral,fallback){return frame(axis,lateral,fallback);}
function transformFrame(v,from,to){return mix(mul(to.right,dot(v,from.right)),mul(to.down,dot(v,from.down)),mul(to.forward,dot(v,from.forward)));}
function axisRotate(v,axis,angle){
  const n=unit(axis),a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return mix(mul(v,c),mul(cross(n,v),s),mul(n,dot(n,v)*(1-c)));
}
function flexDirection(u,lateral,reference,angle,leg){
  // The knee hinge flexes toward the posterior; the elbow toward anterior.
  // At a horizontal thigh this automatically places the shin downward,
  // and at a vertical thigh it places it backward. No fixed screen axis.
  const hinge=leg?cross(lateral,u):cross(u,lateral);
  const fallback=perpendicular(leg?mul(reference,-1):reference,u);
  const bend=unit(hinge,unit(fallback,unit(cross(u,Math.abs(u[1])<.9?[0,1,0]:[0,0,1]))));
  const a=angle*Math.PI/180;
  return unit(mix(mul(u,Math.cos(a)),mul(bend,Math.sin(a))));
}
function fitsCanvas(points,p){return points.every(q=>q.every(Number.isFinite)&&q[0]>=-1e-7&&q[0]<=p.canvas_width-1+1e-7&&q[1]>=-1e-7&&q[1]<=p.canvas_height-1+1e-7&&Math.abs(q[2])<=Math.max(p.canvas_width,p.canvas_height)+1e-7);}
function fitRigid(root,points,p,axes=[],limit=0){
  // Never shorten a humerus, femur, shank or forearm to fit the floor.
  // For a full limb, a small rigid angular correction may avoid an edge;
  // if no anatomical fit exists, leave the original pose untouched.
  if(fitsCanvas(points,p))return points;
  for(let angle=1;angle<=limit;angle++)for(const ax of axes)for(const sign of [-1,1]){
    const q=points.map(v=>add(root,axisRotate(sub(v,root),ax,sign*angle)));
    if(fitsCanvas(q,p))return q;
  }
  throw Error("Not enough space for this anatomical preset without shortening the bones. Move the anchor or lift the person first.");
}
function solveTwoBone(root,target,pole,L1,L2){
  const delta=sub(target,root),axis=unit(delta);
  const reach=clamp(norm(delta),Math.abs(L1-L2)+.001,L1+L2-.001);
  const along=(L1*L1-L2*L2+reach*reach)/(2*reach);
  const bend=unit(perpendicular(pole,axis),unit(cross(axis,Math.abs(axis[0])<.8?[1,0,0]:[0,1,0])));
  return [add(root,mix(mul(axis,along),mul(bend,Math.sqrt(Math.max(0,L1*L1-along*along))))),add(root,mul(axis,reach))];
}
function handPreset(p,pi,s,id){
  const key=s.detail,wrist=s.body[0],root=body(p,pi,wrist)||worldPoint(p,pi,key,0);
  if(!root)throw Error("Place the wrist before selecting a hand preset.");
  const fore=body(p,pi,wrist-1),mcp=worldPoint(p,pi,key,9),tip=worldPoint(p,pi,key,12);
  const t=anatomicalFrame(p,pi,"arm"),finger=unit(mcp&&norm(sub(mcp,root))>EPS?sub(mcp,root):tip?sub(tip,root):fore?sub(root,fore):t.down,t.down);
  const index=worldPoint(p,pi,key,5),little=worldPoint(p,pi,key,17),sign=s.side==="right"?1:-1;
  // Thumb/radial side and the palmar surface are handed. With fingers down
  // and palm forward, the subject's right thumb is on its own right side.
  // The old cross-product sign curled all fingers toward the dorsal surface.
  const defaultRadial=mul(cross(t.forward,finger),sign);
  const lateral=unit(perpendicular(index&&little?sub(index,little):defaultRadial,finger),unit(perpendicular(mul(t.right,sign),finger),unit(cross(finger,Math.abs(finger[1])<.8?[0,1,0]:[0,0,1]))));
  const normal=mul(unit(cross(finger,lateral)),sign);
  const palm=Math.max(4,mcp?norm(sub(mcp,root)):fore?norm(sub(root,fore))*.34:t.span*.30);
  const pts=Array(21),local=(x,y,z=0)=>[x,y,z];pts[0]=[0,0,0];
  const modes={open:["open","open","open","open"],relaxed:["relaxed","relaxed","relaxed","relaxed"],fist:["curl","curl","curl","curl"],point:["open","curl","curl","curl"],peace:["open","open","curl","curl"],pinch:["pinch","relaxed","relaxed","relaxed"],thumb:["curl","curl","curl","curl"],grasp:["grasp","grasp","grasp","grasp"]}[id];
  const angles={open:[0,0,0],relaxed:[15,30,45],curl:[65,120,160],pinch:[58,115,150],grasp:[35,80,115]};
  const spreads=id==="open"?[9,0,-6,-12]:id==="peace"?[12,-8,0,0]:[0,0,0,0];
  for(let f=0;f<4;f++){
    const start=5+4*f,length=[.88,1,.91,.72][f];
    let a=local([.36,0,-.18,-.43][f],[.94,1,.95,.81][f]);pts[start]=a;
    const spread=spreads[f]*Math.PI/180;
    for(let k=0;k<3;k++){
      const bend=angles[modes[f]][k]*Math.PI/180;
      // All three phalanges retain their length for every gesture.
      const dir=[Math.sin(spread)*Math.cos(bend),Math.cos(spread)*Math.cos(bend),Math.sin(bend)];
      a=add(a,mul(dir,length*[.44,.32,.24][k]));pts[start+k+1]=a;
    }
  }
  pts[1]=[.22,.21,0];
  const thumbLengths=[.37,.31,.28];
  if(id==="pinch"){
    // Solve the opposing thumb to the index tip instead of teleporting the
    // last index joint. Thumb and index length remain intact at contact.
    const dest=pts[8],base=pts[1],axis=unit(sub(dest,base));
    const first=add(base,mul(unit(add(axis,[.20,.04,.05])),thumbLengths[0]));
    const [joint,end]=solveTwoBone(first,dest,[1,.2,-.25],thumbLengths[1],thumbLengths[2]);
    pts[2]=first;pts[3]=joint;pts[4]=end;
  }else{
    const thumbDirs=id==="thumb"?[[.77,.64,0],[.67,.74,0],[.5,.87,0]]:
      ["fist","point","grasp","peace"].includes(id)?[[.73,.40,.55],[-.10,.55,.83],[-.80,.31,.5]]:
      [[.8,.5,.12],[.65,.70,.08],[.55,.8,.10]];
    let q=pts[1];thumbDirs.forEach((v,i)=>{q=add(q,mul(unit(v),thumbLengths[i]));pts[i+2]=q;});
  }
  const out=pts.map(([x,y,z])=>mix(root,mul(lateral,x*palm),mul(finger,y*palm),mul(normal,z*palm)));
  const fitted=fitRigid(root,out,p);
  fitted.forEach((v,j)=>write(p,pi,key,j,v));
}
function limbPreset(p,pi,s,id){
  const [a,b,c]=s.body,root=body(p,pi,a);if(!root)throw Error("Place the shoulder or hip anchor first.");
  const oldMid=body(p,pi,b),oldEnd=body(p,pi,c),leg=s.type==="leg",t=anatomicalFrame(p,pi,leg?"leg":"arm");
  const l1=Math.max(3,oldMid?norm(sub(oldMid,root)):t.length*(leg?.89:.47));
  const l2=Math.max(3,oldMid&&oldEnd?norm(sub(oldEnd,oldMid)):t.length*(leg?.88:.44));
  const out=mul(t.right,s.side==="right"?1:-1);
  const d=(x,y,z)=>unit(mix(mul(out,x),mul(t.down,y),mul(t.forward,z)));
  const oldU=oldMid?unit(sub(oldMid,root),t.down):t.down;
  let u,v,mid,end,keepProximal=false;
  if(leg){
    // Bent knee is a true lower-leg articulation, preserving the existing
    // thigh even for a seated or tilted person. Other presets set both bones.
    if(id==="bent"){u=oldU;keepProximal=Boolean(oldMid);v=flexDirection(u,t.hingeRight,t.forward,78,true);}
    else{
      const data={straight:[d(.045,1,0),0],forward:[d(.045,1,.62),12],back:[d(.035,1,-.38),8],side:[d(.54,1,0),4],seated:[d(.06,.05,1),90],kneeling:[d(.035,1,.035),87],raised:[d(.045,-.24,1),100]};
      [u]=data[id];v=flexDirection(u,t.hingeRight,t.forward,data[id][1],true);
    }
  }else{
    if(id==="bent"){u=oldU;keepProximal=Boolean(oldMid);v=flexDirection(u,t.hingeRight,t.forward,90,false);}
    else if(id==="hip"){
      const hip=body(p,pi,s.side==="right"?8:11)||add(root,mul(t.down,t.length));
      const target=mix(hip,mul(out,t.span*.025),mul(t.down,-t.span*.10),mul(t.forward,t.span*.08));
      [mid,end]=solveTwoBone(root,target,out,l1,l2);u=unit(sub(mid,root));v=unit(sub(end,mid));
    }else if(id==="flex"){
      u=d(1,-.10,.06);v=unit(perpendicular(mul(t.down,-1),u));
    }else{
      const data={relaxed:[d(.18,1,.035),8],side:[d(1,0,0),0],raised:[d(.45,-1,0),0],reach:[d(.10,.12,1),5]};
      [u]=data[id];v=flexDirection(u,t.hingeRight,t.forward,data[id][1],false);
    }
  }
  mid=mid||(keepProximal?oldMid:add(root,mul(u,l1)));end=end||add(mid,mul(v,l2));
  const detail=[],raw=p.people[pi][s.detail]||[],anchor=oldEnd||worldPoint(p,pi,s.detail,0);
  // Transport the attached foot/hand with its shank/forearm, including
  // anatomical roll. This retains the current hand gesture or foot posture.
  const oldAxis=oldMid&&oldEnd?unit(sub(oldEnd,oldMid),v):v;
  const from=limbFrame(oldAxis,t.hingeRight,t.forward),to=limbFrame(v,t.hingeRight,t.forward);
  for(let j=0;j<raw.length/3;j++){const q=worldPoint(p,pi,s.detail,j);if(q&&anchor)detail.push([j,add(end,transformFrame(sub(q,anchor),from,to))]);}
  let fitted;
  if(keepProximal){
    const lower=[end,...detail.map(q=>q[1])];
    // Preserve the actual knee/elbow and constrain the flexion angle itself
    // if an imported joint lies very near the canvas edge.
    if(fitsCanvas(lower,p))fitted=[mid,...lower];
    else{
      const hinge=unit(cross(sub(end,mid),u),t.right);
      const safe=fitRigid(mid,lower,p,[hinge],leg?18:20);
      // The correction must not invert the selected hinge direction.
      if(dot(sub(safe[0],mid),sub(v,mul(u,dot(v,u))))<=0)throw Error("Not enough space to bend this joint in its anatomical direction.");
      fitted=[mid,...safe];
    }
  }else fitted=fitRigid(root,[mid,end,...detail.map(q=>q[1])],p,[t.right,t.forward],leg?20:id==="raised"?40:25);
  if(!keepProximal)write(p,pi,BODY,b,fitted[0]);
  write(p,pi,BODY,c,fitted[1]);
  detail.forEach(([j],i)=>write(p,pi,s.detail,j,fitted[i+2]));
}
function footPreset(p,pi,s,id){
  const ankle=s.body[0],root=body(p,pi,ankle);
  if(!root)throw Error("Place the ankle before choosing a foot preset.");
  const t=anatomicalFrame(p,pi,"leg"),knee=body(p,pi,ankle-1);
  const shin=knee?unit(sub(root,knee),t.down):t.down,local=limbFrame(shin,t.hingeRight,t.forward);
  const sign=s.side==="right"?1:-1,out=mul(local.right,sign),len=Math.max(5,knee?norm(sub(root,knee))*.52:t.span*.64);
  // The foot frame follows the shank, not the world-horizontal floor.
  // For walking support (an almost vertical shank) use a horizontal sole.
  const upright=dot(shin,[0,1,0])>.90;
  const horizontal=unit([local.forward[0],0,local.forward[2]],local.forward);
  const forward=upright?horizontal:local.forward,down=upright?[0,1,0]:local.down;
  const right=unit(cross(forward,down),local.right),side=mul(right,sign);
  const yaw=id==="inward"?-27:id==="outward"?27:0;
  const f=unit(add(mul(forward,Math.cos(yaw*Math.PI/180)),mul(side,Math.sin(yaw*Math.PI/180))));
  const width=unit(perpendicular(side,f),side);
  const pitch={flat:0,tiptoe:35,toes_up:-24,pointed:52,inward:0,outward:0}[id];
  const axis=unit(cross(f,down),right);
  const offsets=[[.73,-.17,.23],[.68,.24,.23],[-.27,0,.23]];
  const points=offsets.map(([z,x,y])=>add(root,axisRotate(mix(mul(f,z*len),mul(width,x*len),mul(down,y*len)),axis,pitch)));
  // A legacy ankle may be exactly on Y=0, leaving no room below it.
  // Keep the ankle fixed and restrict sole clearance to the floor, rather
  // than pointing a foot backwards or moving other body landmarks.
  for(const q of points)q[1]=Math.min(p.canvas_height-1,q[1]);
  const fitted=fitRigid(root,points,p,[local.right],12);
  fitted.forEach((q,j)=>write(p,pi,s.detail,j,q));
}

const average=points=>points.length?mul(points.reduce(add,[0,0,0]),1/points.length):null;
// Facial expressions replace the expression contours, not the pose's head
// placement or jaw/nose geometry. Derive a local 3-D face frame from stable
// landmarks; create missing landmarks when starting with a body-only pose.
function facePreset(p,pi,id,authored=false){
  const key="face_keypoints_2d",pt=j=>worldPoint(p,pi,key,j),root=body(p,pi,0)||pt(30);
  if(!root)throw Error("Place the nose before choosing a face expression.");
  const t=torso(p,pi),a=pt(0),b=pt(16),chin=pt(8),ea=body(p,pi,14),eb=body(p,pi,15),neck=body(p,pi,1);
  const side=unit(a&&b?sub(b,a):ea&&eb?sub(eb,ea):mul(t.right,-1),[1,0,0]);
  const downGuess=chin?sub(chin,root):neck?sub(neck,root):t.down;
  const down=unit(sub(downGuess,mul(side,dot(downGuess,side))),[0,1,0]);
  const r=Math.max(4,a&&b?norm(sub(b,a))*.5:ea&&eb?norm(sub(eb,ea))*.94:t.span*.22);
  const local=(x,y)=>mix(root,mul(side,x*r),mul(down,y*r));
  const pending=new Map(),addMissing=(j,x,y)=>{if(!pt(j))pending.set(j,local(x,y));};
  for(let j=0;j<17;j++)addMissing(j,-Math.cos(j*Math.PI/16),.03+1.12*Math.sin(j*Math.PI/16));
  for(let k=0;k<4;k++)addMissing(27+k,0,-.48+.51*k/3);
  for(let k=0;k<5;k++)addMissing(31+k,-.34+.17*k,.22+.12*Math.sin(k*Math.PI/4));
  const center=(start,n,fallback)=>average(Array.from({length:n},(_,i)=>pt(start+i)).filter(Boolean))||fallback;
  // All shape offsets are centered around their original contour centroid.
  // This keeps eye and mouth position stable across repeated applications.
  function contour(start,c,shape,centered=true,sharedMean=null){
    const mean=sharedMean||(centered?average(shape.map(([x,y])=>[x,y,0])):[0,0,0]);
    shape.forEach(([x,y],j)=>{
      const old=pt(start+j);
      // Preserve the contour's existing out-of-plane depth when available.
      const q=mix(c,mul(side,(x-mean[0])*r),mul(down,(y-mean[1])*r));
      const normal=unit(cross(side,down),[0,0,1]);
      pending.set(start+j,old?add(q,mul(normal,dot(sub(old,q),normal))):q);
    });
  }
  const config=faceConfig(id);
  const {eyes,eyeWidth,eyeSlope,brow,browInner,browArch,lip:mouthShape,gaze}=config;
  const normal=unit(cross(side,down),[0,0,1]);
  for(let k=0;k<2;k++){
    const start=36+k*6,c=center(start,6,local(k===0?-.49:.49,-.33)),h=eyes[k],rx=eyeWidth[k],slope=eyeSlope[k];
    contour(start,c,[[-rx,-slope],[-rx*.5,-h-slope*.5],[rx*.5,-h+slope*.5],[rx,slope],[rx*.5,h+slope*.5],[-rx*.5,h-slope*.5]]);
    const bc=add(c,mul(down,(-.29+brow[k])*r));
    const arch=Array.from({length:5},(_,i)=>{const u=(i-2)/2;return [u*.33,(k===0?u:-u)*browInner[k]-browArch[k]*(1-u*u)];});
    contour(17+k*5,bc,arch);
    // Pupils are independent landmarks at the eye surface. Keep their old
    // normal (depth) if imported; gaze offsets are bounded within the lids.
    const pupil=68+k,old=pt(pupil),gx=gaze[0]*rx*.66,gy=gaze[1]*h*.55;
    const pupilPoint=mix(c,mul(side,gx*r),mul(down,(gy+slope*gx/Math.max(.01,rx))*r));
    pending.set(pupil,old?add(pupilPoint,mul(normal,dot(sub(old,pupilPoint),normal))):pupilPoint);
  }
  const mouth=center(48,12,local(0,.62)),[mouthW,mouthH,innerH,curve,tilt]=mouthShape;
  // Conventional 68-point contour order; pupils follow at indices 68 and 69.
  // Both lip rings share the same curved and asymmetric expression.
  function lip(n,w,h){
    return Array.from({length:n},(_,i)=>{const a=Math.PI+i*2*Math.PI/n,x=Math.cos(a),y=Math.sin(a);return [w*x,h*y+curve*x*x+tilt*x];});
  }
  if(authored){
    contour(48,mouth,lip(12,mouthW,mouthH),true);
    contour(60,mouth,lip(8,mouthW*.63,innerH),true);
  }else{
    // Use the physical x position for both curves: otherwise a small inner
    // ring follows a different parabola and can protrude through the lips.
    const ring=(n,w,h)=>Array.from({length:n},(_,i)=>{const a=Math.PI+i*2*Math.PI/n,x=Math.cos(a)*w,u=x/mouthW;return [x,h*Math.sin(a)+curve*u*u+tilt*u];});
    const outer=ring(12,mouthW,mouthH),mean=average(outer.map(([x,y])=>[x,y,0]));
    contour(48,mouth,outer,true,mean);
    contour(60,mouth,ring(8,mouthW*.63,Math.min(innerH,mouthH*.76)),true,mean);
  }
  const points=[...pending.entries()],fitted=(authored?fit:fitRigid)(root,points.map(([,q])=>q),p);
  points.forEach(([j],i)=>write(p,pi,key,j,fitted[i]));
}
function headPreset(p,pi,id){
  const root=body(p,pi,1),nose=body(p,pi,0);
  if(!root||!nose)throw Error("Place the neck and nose first.");
  // The target is absolute in the TORSO frame, never in the current camera
  // or based on a previously selected yaw. Labeled shoulders/hips define
  // the neutral heading even if the existing head is turned away.
  const t=torso(p,pi),neutral=frame(t.down,t.right);
  const er=body(p,pi,16),el=body(p,pi,17),yr=body(p,pi,14),yl=body(p,pi,15);
  const jawR=worldPoint(p,pi,"face_keypoints_2d",0),jawL=worldPoint(p,pi,"face_keypoints_2d",16);
  const pair=[[er,el],[yr,yl],[jawR,jawL]].find(([a,b])=>a&&b&&norm(sub(a,b))>EPS&&norm(sub(root,midpoint(a,b)))>EPS);
  const center=pair?midpoint(...pair):nose;
  const current=frame(sub(root,center),pair?sub(...pair):neutral.right,neutral.right);
  const {yaw,pitch,roll}=headConfig(id);
  // Intrinsic yaw, then pitch about the turned right axis, then roll
  // about the resulting facial forward axis. Each operation is rigid.
  const rotateFrame=(axes,axis,angle)=>({
    down:axisRotate(axes.down,axis,angle),right:axisRotate(axes.right,axis,angle),forward:axisRotate(axes.forward,axis,angle)
  });
  let target=rotateFrame(neutral,neutral.down,yaw);
  target=rotateFrame(target,target.right,pitch);
  target=rotateFrame(target,target.forward,roll);
  // Include linked extra landmarks in the SAME transform as the head.
  // Never move the neck, other body regions, or another person.
  const row=graphRow(p,pi),refs=regionRefs(p,pi,"head").filter(r=>r!==ref(BODY,1));
  const points=refs.map(r=>{
    const {key,j}=splitRef(r),custom=key===CUSTOM?row.points.find(q=>q.id===j):null;
    const q=custom?[custom.x,custom.y,custom.z]:worldPoint(p,pi,key,j);
    return q?{key,j,custom,q:add(root,transformFrame(sub(q,root),current,target)),confidence:custom?null:posePoint(p.people[pi],j,key)[2]}:null;
  }).filter(Boolean);
  // Validate ALL points before touching the pose. Do not scale the face
  // or clip joints independently when the requested rotation hits a boundary.
  const fitted=fitRigid(root,points.map(q=>q.q),p);
  points.forEach(({key,j,custom,confidence},i)=>{
    const q=fitted[i];if(custom){[custom.x,custom.y,custom.z]=q;return;}
    // Body (including nose) is written first, then relative facial depths,
    // preserving detector confidence and all 70 expression landmarks.
    write(p,pi,key,j,q);p.people[pi][key][j*3+2]=confidence;
  });
}
function applyPreset(pose,pi,region,id,authored=false){
  if(region==="face"&&id==="anger")id="angry";
  const s=specs[region];if(!s||!regionOptions(region).some(q=>q.id===id)||!pose.people[pi])throw Error("Unknown anatomical preset.");
  if(s.type==="head"){headPreset(pose,pi,id);return pose;}
  const refs=regionRefs(pose,pi,region),previous=new Map();
  for(const r of refs){const {key,j}=splitRef(r);if(key!==CUSTOM)previous.set(r,worldPoint(pose,pi,key,j));}
  const row=graphRow(pose,pi),extra=row.points.filter(q=>refs.includes(ref(CUSTOM,q.id))).map(q=>({q,anchors:nearestAnchors(pose,pi,ref(CUSTOM,q.id))}));
  if(s.type==="hand")(authored?authoredHandPreset:handPreset)(pose,pi,s,id);
  else if(s.type==="foot")(authored?authoredFootPreset:footPreset)(pose,pi,s,id);
  else if(s.type==="face")facePreset(pose,pi,id,authored);
  else limbPreset(pose,pi,s,id);
  // Move only attached extras in this anatomical region. Preserve their links
  // and average the displacement of nearest surviving canonical anchors.
  for(const {q,anchors} of extra){
    const deltas=anchors.map(r=>{const before=previous.get(r),{key,j}=splitRef(r),after=worldPoint(pose,pi,key,j);return before&&after?sub(after,before):null;}).filter(Boolean);
    if(deltas.length){const d=mul(deltas.reduce(add,[0,0,0]),1/deltas.length);q.x=clamp(q.x+d[0],0,pose.canvas_width-1);q.y=clamp(q.y+d[1],0,pose.canvas_height-1);q.z+=d[2];}
  }
  return pose;
}

// The packaged catalog is immutable. Its authored detail coordinates are
// reproduced using the original geometry; interactive Quick Poses always
// use the corrected anatomical engine. User-saved poses are never rewritten.
export function applyAuthoredRegionPreset(pose,pi,region,id){return applyPreset(pose,pi,region,id,true);}
export function applyRegionPreset(pose,pi,region,id){return applyPreset(pose,pi,region,id,false);}

import {lockViolation,constrainDrag,anatomyIssues,normalizeContact,toggleContactLandmark} from "./pose_constraints.js";
import {HEAD_POSTURE_CATEGORIES} from "./pose_head_presets.js";
import {FACE_CATEGORIES} from "./pose_face_presets.js";
import {buildRotationGizmo,hitRotationGizmo,beginRotationRing,moveRotationRing,drawRotationGizmo} from "./pose_orbit_gizmo.js";
import {openPoseLibrary,openSavePoseDialog,downloadPose} from "./pose_library.js";
import {normalizeAdultPose} from "./adult_skeleton.js";
import {referenceFrame} from "./pose_orientation.js";
import {poseWithRecord} from "./pose_catalog.js";
import {selectionId,selectionExists,distalSelection,translateSelection,personSelection,poseSelection,groundEntirePose,rotateSelection,wholeRotationPivot,splitSelection,landmarkXYZ} from "./pose_selection.js";
import {drawPoseGround} from "./pose_ground.js";
import {poseHistoryShortcut,ownsPoseFocus} from "./pose_history.js";
import {anatomicalRegion,regionRefs,regionOptions,regionLabel,applyRegionPreset,translateRegion,regionSpec,detailRegions,quickRegions,quickRegionLabel} from "./pose_presets.js";
import {createDetailGallery} from "./pose_detail_gallery.js";
import {drawPoseSketch} from "./pose_sketch.js";
import {poseLighting,rearStrength,gridOpacity} from "./pose_shading.js";
import {projectionGeometry,isIdentity,cameraBasis,cameraDepth} from "./pose_rotation.js";
import {drawSheetElevation,drawPoseOrientation} from "./camera_renderer.js";
// Inline 2D editors for the source overlay and the camera-projected target.
// No GPU inference or third-party UI dependency. Both canvases use the
// shared camera projection and retain canonical OpenPose coordinates.
import {BODY,GROUPS,EXTRAS,EDGES,FACE_CONTOURS,COLORS,LIMB_COLORS,normalizePose,presetPose,posePoint,projectPose,pointName,groupCount,pointDepth,setPointDepth,movePoint,moveProjectedPoint,placeProjectedPoint,removePoint,poseViewport} from "./pose_core.js";

import {CUSTOM,ref,graphRow,addFreePoint,moveFreePoint,connectPoints,connected,isSplit} from "./pose_graph.js";
import {assignmentOptions,assignmentStatus,customContextLabel,contextualGuides,applyAnatomicalGuide,assignLandmark,anatomyLabel,splitRef} from "./pose_anatomy.js";

const clone=d=>JSON.parse(JSON.stringify(d));
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a;};
const btn=(text,action,title)=>{const b=el("button",null,text);b.type="button";if(title)b.title=title;b.addEventListener("click",action);return b;};
const option=(value,text)=>{const o=el("option",null,text);o.value=value;return o;};
function drawLine(ctx,a,b,color,width){
  if(!a||!b)return;ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
}
function drawPoint(ctx,p,r,color,selected,multi=false){
  if(!p)return;ctx.beginPath();ctx.arc(p[0],p[1],r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  ctx.strokeStyle=multi?"#66f3d9":selected?"#fff":"#101723";ctx.lineWidth=selected||multi?2:1;ctx.stroke();
}
const pointScaleValue=value=>Number.isFinite(Number(value))?Math.max(.5,Math.min(3,Number(value))):1;
function highlightPoint(ctx,hit,opacity=1){
  if(!hit)return;
  ctx.save();ctx.globalAlpha=opacity;
  ctx.beginPath();ctx.arc(...hit.point,hit.r,0,Math.PI*2);ctx.fillStyle="#ffffff66";ctx.fill();
  ctx.beginPath();ctx.arc(...hit.point,hit.r+3.5,0,Math.PI*2);
  ctx.strokeStyle="#fff";ctx.shadowColor="#ffdc70";ctx.shadowBlur=9;ctx.lineWidth=2.5;ctx.stroke();
  ctx.shadowBlur=0;ctx.beginPath();ctx.arc(...hit.point,hit.r+5.5,0,Math.PI*2);ctx.strokeStyle="#e9c65e";ctx.lineWidth=1;ctx.stroke();ctx.restore();
}
function title(ctx,text){
  ctx.font="600 11px system-ui, sans-serif";ctx.textBaseline="middle";
  ctx.strokeStyle="#101723";ctx.lineWidth=3;ctx.strokeText(text,8,12);ctx.fillStyle="#f0d093";ctx.fillText(text,8,12);
}
// Treat the reference as a flat photo in the same orthographic camera basis
// as all projected landmarks. At a true edge-on angle the flat image has no
// visible surface (there is no reconstructed side/back photograph).
export function drawProjectedReference(ctx,image,g,pose,az,el,pivotX,pivotY,geometry=null,{mirror=true,backOpacity=.65}={}){
  const w=pose.canvas_width,h=pose.canvas_height,a=az*Math.PI/180,e=el*Math.PI/180;
  const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
  const ow=geometry?.width??w,oh=geometry?.height??h,s=geometry?.scale??1;
  const frame=pose.valhalla_pose?.reference_frame;
  const rw=frame?.width??w,rh=frame?.height??h,rx=(w-rw)/2,ry=h-rh;
  if(!frame&&ow===w&&oh===h&&s===1&&Math.abs(ca-1)<1e-10&&Math.abs(ce-1)<1e-10&&pivotX===.5&&pivotY===.5){
    ctx.drawImage(image,g.x,g.y,g.width,g.height);return;
  }
  const tx=g.x+g.sx*(ow/2-s*ca*w*pivotX),ty=g.y+g.sy*(oh/2-s*(sa*se*w*pivotX+ce*h*pivotY));
  const A=g.sx*s*ca,B=g.sy*s*sa*se,D=g.sy*s*ce;
  ctx.save();ctx.beginPath();ctx.rect(g.x,g.y,g.width,g.height);ctx.clip();
  if(Math.abs(ca*ce)<1e-7){
    const corners=[[rx,ry],[rx+rw,ry],[rx+rw,ry+rh],[rx,ry+rh]].map(([x,y])=>[tx+A*x,ty+B*x+D*y]);
    let pair=[corners[0],corners[0]],length=0;
    for(const a of corners)for(const b of corners){const n=Math.hypot(a[0]-b[0],a[1]-b[1]);if(n>length){length=n;pair=[a,b];}}
    drawLine(ctx,pair[0],pair[1],"#adbbc8",1.5);
  }else{
    const facing=ca*ce;
    ctx.transform(A,B,0,D,tx,ty);
    if(facing<0&&!mirror){
      // Match the ordinary orbit's untextured backside. Pose landmarks
      // remain available when the mirrored photograph is hidden.
      ctx.fillStyle="#223347";ctx.fillRect(rx,ry,rw,rh);
    }else{
      ctx.globalAlpha=1-(1-rearStrength(backOpacity))*Math.max(0,-facing);
      ctx.drawImage(image,rx,ry,rw,rh);
    }
  }
  ctx.restore();
}
export function renderInlinePose(canvas,pose,{source=false,image=null,sheetReference=false,sheetAz=null,az=0,el=0,fixedWorldGuides=false,viewBasis=null,pivotX=.5,pivotY=.5,zoom=1,pan=[0,0],selected=null,group="all",overlay=true,heading=true,connection=null,blink=true,mirror=true,backOpacity=.65,anatomySelection=null,sketch=false,depthShading=false,sketchProfiles=null,grid=false,gridBackOpacity=backOpacity,axes=false,labels=false,multiSelection=null,fitProjection=false,pointScale=1,orbitSelection=null,anatomyValidation=false,projectionOverride=null,cameraHeight=0}={}){
  const r=canvas.getBoundingClientRect(),w=Math.max(1,Math.round(canvas.clientWidth||r.width||320)),h=Math.max(1,Math.round(canvas.clientHeight||r.height||260)),dpr=Math.min(2,globalThis.window?.devicePixelRatio||1);
  const bw=Math.max(1,Math.round(w*dpr)),bh=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
  const ctx=canvas.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#101723";ctx.fillRect(0,0,w,h);
  if(!pose){if(heading)title(ctx,source?"FRONT · current pose":"DESIRED POSE");return null;}
  const projectionAz=sheetReference&&Number.isFinite(sheetAz)?sheetAz:az;
  let projection=projectionGeometry(fitProjection?{...pose,valhalla_pose:{...pose.valhalla_pose,fit_rotation:true}}:pose,projectionAz,el,pivotX,pivotY,viewBasis,{perspective:!source,cameraHeight:source?0:cameraHeight});
  if(projection.focal&&projectionOverride?.focal){projection={...projection,...projectionOverride,masses:projection.masses};}
  const realCrop=source&&sheetReference&&image?.naturalWidth&&image?.naturalHeight;
  // The chosen crop has its own aspect ratio. Give the 3D overlay enough
  // horizontal room for a forward step / reach without stretching the image
  // or cropping depth points at the edges of a narrow front photo.
  if(realCrop)projection.width=Math.max(projection.width,Math.ceil(pose.canvas_height*.66),Math.ceil(projection.height*image.naturalWidth/image.naturalHeight));
  const payload=projectPose(pose,projectionAz,el,pivotX,pivotY,projection);
  const g=poseViewport(w,h,payload,zoom,source&&!realCrop&&!pose.valhalla_pose?.reference_frame&&isIdentity(pose.valhalla_pose?.rotation)&&!pose.valhalla_pose?.fit_rotation?image:null,pan);
  let referenceCorners=null;
  if(source&&image?.naturalWidth){
    if(sheetReference){
      // The chosen crop has the real horizontal view. Tilt only the photo;
      // the editable keypoints continue to use their full AZ/EL projection.
      const frame=pose.valhalla_pose?.reference_frame;
      const height=frame?frame.height*g.sy*projection.scale:g.height,width=height*image.naturalWidth/image.naturalHeight;
      const y=frame?g.y+g.sy*(projection.height/2+(pose.canvas_height-frame.height-projection.cy)*projection.scale):g.y;
      const rect=realCrop?{x:g.x+(g.width-width)/2,y,width,height}:g;
      referenceCorners=drawSheetElevation(ctx,image,rect,el,pivotX,pivotY);
    }
    else drawProjectedReference(ctx,image,g,pose,az,el,pivotX,pivotY,projection,{mirror,backOpacity});
  }
  else{ctx.fillStyle="#000";ctx.fillRect(g.x,g.y,g.width,g.height);}
  // World guides in Desired/Composer share the camera, not object rotation.
  const guideEl=viewBasis?Math.asin(Math.max(-1,Math.min(1,-viewBasis[7])))*180/Math.PI:el;
  const guideProjection=fixedWorldGuides
    ?{...projection,basis:viewBasis||cameraBasis(projectionAz,el)}:projection;
  const undersideOpacity=gridOpacity(guideEl,gridBackOpacity);
  if(grid)drawPoseGround(ctx,pose,guideProjection,g,{elevation:guideEl,backOpacity:gridBackOpacity});
  if(overlay&&sketch)drawPoseSketch(ctx,canvas,pose,projection,g,sketchProfiles,{source,backOpacity,opacity:undersideOpacity,depthShading});
  // The XYZ axes and ground are the same fixed world frame.
  const orientationProjection=guideProjection;
  if(axes||labels)drawPoseOrientation(ctx,pose,orientationProjection,g,{axes,labels,width:w,height:h,directionMarkers:fixedWorldGuides});
  // Dim every model stroke and joint (including selected/custom nodes) as
  // seen through the floor. Keep the background, photo and UI guides intact.
  ctx.save();ctx.globalAlpha=(ctx.globalAlpha??1)*undersideOpacity;
  const screen=raw=>Array.from({length:(raw?.length||0)/3},(_,j)=>raw[3*j+2]>0?[g.x+raw[3*j]*g.sx,g.y+raw[3*j+1]*g.sy]:null);
  const hits=[];
  const warnings=new Set(anatomyValidation?anatomyIssues(pose).flatMap(i=>i.joints.map(j=>i.pi+"|"+j)):[]);
  const visible=key=>group==="all"||key===group;
  const regionSet=new Set(anatomySelection?.refs||[]);
  const regionMarked=(pi,key,j)=>anatomySelection?.pi===pi&&regionSet.has(ref(key,j));
  const multiMarked=(pi,key,j)=>Boolean(multiSelection?.has(selectionId(pi,key,j)));
  const marked=(pi,key,j)=>multiMarked(pi,key,j)||regionMarked(pi,key,j)||selected?.[0]===pi&&selected?.[1]===j&&(selected?.[2]||BODY)===key;
  const focusing=Boolean(orbitSelection?.size);
  const orbitMarked=(pi,key,j)=>Boolean(orbitSelection?.has(selectionId(pi,key,j)));
  // Dim every non-selected landmark and every edge not wholly inside the
  // group, independently of front/back lighting and unconnected-point blink.
  // Alpha restores after every draw so photo/grid/other groups are unaffected.
  const withDim=(dim,fn)=>{const a=ctx.globalAlpha??1;if(dim)ctx.globalAlpha=a*.18;try{fn();}finally{ctx.globalAlpha=a;}};
  const recordHit=(pi,key,j,q,r,color)=>{
    if(!q)return;
    const sel=marked(pi,key,j);
    r=r*pointScaleValue(pointScale)+(sel?2:0);
    const orbitSelected=orbitMarked(pi,key,j),dimmed=focusing&&!orbitSelected;
    withDim(dimmed,()=>drawPoint(ctx,q,r,color,sel,multiMarked(pi,key,j)));
    if(key===BODY&&warnings.has(pi+"|"+j)){ctx.save();ctx.strokeStyle="#ffad55";ctx.lineWidth=1.7;ctx.beginPath();ctx.arc(q[0],q[1],r+3,0,Math.PI*2);ctx.stroke();ctx.restore();}
    if((pose.valhalla_pose?.anatomy_options?.ground_contacts?.[pi]?.landmarks||[]).includes(ref(key,j))){ctx.save();ctx.strokeStyle="#64e6ac";ctx.lineWidth=2;ctx.beginPath();ctx.arc(q[0],q[1],r+5,0,Math.PI*2);ctx.stroke();ctx.restore();}
    hits.push({pi,j,key,point:q,r,regionSelected:regionMarked(pi,key,j),multiSelected:multiMarked(pi,key,j),orbitSelected,dimmed});
  };
  if(overlay)payload.people.forEach((p,pi)=>{
    const row=graphRow(pose,pi),pts=screen(p[BODY]),byRef=new Map();
    const custom=p.valhalla_custom?.points||[],depths=new Map();
    for(const gk of GROUPS){
      const raw=pose.people[pi][gk.key]||[];
      for(let j=0;j<raw.length/3;j++)if(raw[j*3+2]>0)depths.set(ref(gk.key,j),projection.focal?cameraDepth(projection,raw[j*3],raw[j*3+1],pointDepth(pose,pi,gk.key,j)):pointDepth(pose,pi,gk.key,j));
      screen(p[gk.key]).forEach((q,j)=>{if(q)byRef.set(ref(gk.key,j),q);});
    }
    for(const q of row.points)depths.set(ref(CUSTOM,q.id),projection.focal?cameraDepth(projection,q.x,q.y,q.z):q.z);
    for(const q of custom){const ps=screen(q.point)[0];if(ps)byRef.set(ref(CUSTOM,q.id),ps);}
    const lighting=poseLighting(projection.basis[8],backOpacity,[...depths.values()]);
    const addHit=(pi,key,j,q,r,color,shade=true)=>recordHit(pi,key,j,q,r,shade?lighting.color(color,depths.get(ref(key,j))):color);
    const coloredLine=(a,b,color,width)=>{
      const p1=byRef.get(a),p2=byRef.get(b);
      if(p1&&p2){
        const dim=focusing&&!(orbitSelection.has(pi+"|"+a)&&orbitSelection.has(pi+"|"+b));
        withDim(dim,()=>{
          if(anatomySelection?.pi===pi&&regionSet.has(a)&&regionSet.has(b))drawLine(ctx,p1,p2,"#b8e4ff",width+2);
          if(multiSelection?.has(pi+"|"+a)&&multiSelection?.has(pi+"|"+b))drawLine(ctx,p1,p2,"#66f3d9",width+2);
          drawLine(ctx,p1,p2,lighting.stroke(ctx,p1,p2,color,depths.get(a),depths.get(b)),width);
        });
      }
    };
    const edge=(a,b,color,width)=>{if(!isSplit(row,a,b))coloredLine(a,b,color,width);};
    if(visible(BODY)){
      EDGES.forEach(([a,b],i)=>edge(ref(BODY,a),ref(BODY,b),LIMB_COLORS[i],source?2.3:3));
      pts.forEach((q,j)=>addHit(pi,BODY,j,q,source?4.5:4,COLORS[j]));
    }else{
      EDGES.forEach(([a,b])=>edge(ref(BODY,a),ref(BODY,b),"#546270",1));
      // The associated body anchor is still selectable when editing its detail group.
      const anchor=EXTRAS.find(([key])=>key===group)?.[1];
      if(anchor!==undefined)addHit(pi,BODY,anchor,pts[anchor],3.5,"#a4b8cb");
    }
    const faceKey="face_keypoints_2d";
    if(visible(faceKey)){
      const ps=screen(p[faceKey]),r=group==="all"?1.5:3;
      if(group!=="all"){ // thin contour guides; point locations stay canonical
        for(const [a,b,closed] of FACE_CONTOURS){
          for(let j=a;j<b;j++)edge(ref(faceKey,j),ref(faceKey,j+1),"#98a7bc",.9);
          if(closed)edge(ref(faceKey,b),ref(faceKey,a),"#98a7bc",.9);
        }
      }
      ps.forEach((q,j)=>addHit(pi,faceKey,j,q,j>=68?r+1:r,j>=68?"#ffce75":"#fff"));
    }
    for(const key of ["hand_left_keypoints_2d","hand_right_keypoints_2d"])if(visible(key)){
      const ps=screen(p[key]);for(let f=0;f<5;f++){let last=0;for(let j=1+f*4;j<5+f*4;j++){edge(ref(key,last),ref(key,j),COLORS[(f*3)%18],1.2);last=j;}}
      ps.forEach((q,j)=>addHit(pi,key,j,q,group==="all"?1.7:3,"#9fcbff"));
    }
    for(const [key,anchor] of [["foot_left_keypoints_2d",13],["foot_right_keypoints_2d",10]])if(visible(key)){
      const ps=screen(p[key]);
      ps.forEach((q,j)=>{edge(ref(BODY,anchor),ref(key,j),"#55d3cc",1.3);addHit(pi,key,j,q,group==="all"?2:3,"#55d3cc");});
    }
    for(const [a,b] of row.links){
      const colorFor=r=>r.startsWith(BODY+":")?COLORS[Number(r.split(":")[1])]:"#aaccdf";
      coloredLine(a,b,colorFor(a.startsWith(BODY+":")?a:b),2.5);
    }
    for(const q of custom){
      const linked=connected(row,q.id),pos=byRef.get(ref(CUSTOM,q.id));
      const alpha=ctx.globalAlpha;
      if(!linked&&!blink&&!multiMarked(pi,CUSTOM,q.id)&&!orbitMarked(pi,CUSTOM,q.id))ctx.globalAlpha=alpha*.25;
      addHit(pi,CUSTOM,q.id,pos,4.5,linked?"#aaccdf":"#ffffff",linked);
      ctx.globalAlpha=alpha;
    }
  });
  if(connection)drawLine(ctx,connection.from,connection.to,"#fff",1.5);
  ctx.restore();
  if(overlay&&focusing)title(ctx,orbitSelection.size+" selected · drag to rotate");
  else if(overlay&&multiSelection?.size)title(ctx,multiSelection.size+" selected · drag to move");
  else if(heading)title(ctx,(source?"CURRENT":"DESIRED")+" · AZ "+Math.round(az)+"° / EL "+Math.round(el)+"°");
  return {g,hits,az,el,projectionAz,pivotX,pivotY,w,h,projection,guideProjection,orientationProjection,undersideOpacity,referenceCorners};
}

// The panel owns its short-lived draft and undo stack. Only finished edits
// write to the workflow; camera movement never mutates the canonical pose.
export function inlinePosePanel({canvas,source=false,getPose,setPose,requestDraw,isEnabled,cameraDrag,copyCurrent,onAdvanced,onLibraryChanged,presetFactory=null,libraryPoseFactory=null,onResetDetected,getDetectionStatus,heading=true,isSnapEnabled=()=>false,advanced=false,prepareLoadedPose=p=>p,focusRoot=null,getPointScale=null,setPointScale=null,fitReference=null,getReferenceImage=null,onJointSelected=null,contextualMenu=false}){
  let pendingAssignment=null,pendingRegion=null,regionSelection=null,multiSelection=new Set(),guideSignature="",selected=null,drag=null,undo=[],redo=[],draft=null,rendered=null,zoom=1,pan=[0,0],lastPose=null,lastName=null,group="all",placing=false,overlay=true,personIndex=0,pointChoice=BODY+":0",historyBaseline=null,closeLibrary=null,wholePerson=false,localPointScale=1,hoverPointer=null,hoverId=null,rotationPivot=null,detailScope=null,localOrbitEnabled=false;
  const jointLocks=new Set();let menuSelection=null,resetAnchor=null;
  const readPointScale=()=>pointScaleValue(getPointScale?.()??localPointScale);
  const connectionMenu=el("div","vmac-connection-popup"),guideChoice=el("select","vmac-context-guide");
  connectionMenu.hidden=true;
  // One unobtrusive, persistent mode switch; the canvas points themselves
  // are the manipulation handles. No separate pad or floating step panel.
  const localOrbit=el("div","vmac-local-orbit"),orbitToggle=btn("⟲ Local orbit OFF",()=>{
    if(!isEnabled()||!overlay)return;
    cancelDrag();clearHover();localOrbitEnabled=!localOrbitEnabled;
    closeAssignment();syncOrbit(getPose());requestDraw();
    status(localOrbitEnabled?"Local orbit ON · drag selected joints to rotate; empty space orbits camera":"Local orbit OFF · drag points to move");
    canvas.focus?.({preventScroll:true});
  },"Toggle local orbit: drag a selected joint to rotate the group; Shift-drag for roll. Drag empty space to orbit the camera.");
  orbitToggle.className="vmac-orbit-toggle";orbitToggle.setAttribute("aria-label",(advanced?"Composer":source?"Current":"Desired")+" local orbit");orbitToggle.setAttribute("aria-pressed","false");
  localOrbit.hidden=true;localOrbit.append(orbitToggle);
  for(const event of ["pointerdown","mousedown","click","keydown","wheel","contextmenu"])localOrbit.addEventListener(event,e=>e.stopPropagation());
  const controls=el("div","vmac-pose-controls"),header=el("div","vmac-pose-header"),row=el("div","vmac-pose-row"),actions=el("div","vmac-pose-row"),detailRow=el("div","vmac-pose-row"),pointRow=el("div","vmac-pose-row");
  const kind=advanced?"Composer":source?"Current":"Desired";
  const detailGallery=createDetailGallery({kind,onApply:applyDetail,facialOnly:!advanced});
  const sizeRow=el("div","vmac-pose-row"),sizeLabel=el("label","vmac-point-size","Point size "),sizeSlider=el("input"),sizeValue=el("span",null,"100%");
  sizeSlider.type="range";sizeSlider.min="50";sizeSlider.max="300";sizeSlider.step="10";sizeSlider.value=String(Math.round(readPointScale()*100));sizeSlider.setAttribute("aria-label",kind+" point size");
  sizeSlider.title="Change landmark diameter and mouse hit area (50–300%); does not change the pose.";
  sizeLabel.style.display="flex";sizeLabel.style.alignItems="center";sizeLabel.style.gap="8px";sizeLabel.style.flex="1";sizeSlider.style.flex="1";sizeSlider.style.minWidth="70px";sizeSlider.style.accentColor="#82cfe3";sizeSlider.style.cursor="ew-resize";
  sizeValue.textContent=sizeSlider.value+"%";sizeLabel.append(sizeSlider,sizeValue);sizeRow.append(sizeLabel);
  sizeSlider.addEventListener("input",()=>{localPointScale=pointScaleValue(Number(sizeSlider.value)/100);setPointScale?.(localPointScale);sizeValue.textContent=Math.round(localPointScale*100)+"%";requestDraw();});
  sizeSlider.addEventListener("keydown",e=>e.stopPropagation());
  const library=btn("Pose library…",()=>showLibrary(library),"Browse and load presets and saved poses");library.className="vmac-pose-library";library.setAttribute("aria-label",kind+" pose library");
  const name=el("input","vmac-pose-name");name.type="text";name.maxLength=120;name.placeholder=kind+" pose name";name.setAttribute("aria-label",kind+" pose name");
  const message=el("span","vmac-pose-message","Double-click to add · right-drag to connect");message.setAttribute("role","status");
  const detected=el("span","vmac-pose-message","");if(source)detected.setAttribute("role","status");
  const groups=el("select");groups.setAttribute("aria-label",kind+" pose detail group");groups.title="View filter (does not change anatomical guide choices)";
  groups.append(option("all","Full / all points"),...GROUPS.map(g=>option(g.key,g.label)));groups.value=group;
  const personSelect=el("select");personSelect.setAttribute("aria-label",kind+" person");
  const pointSelect=el("select");pointSelect.setAttribute("aria-label",kind+" landmark");pointSelect.title="Select a landmark, including missing points";
  const depth=el("input");depth.type="number";depth.step="1";depth.placeholder="Z depth";depth.setAttribute("aria-label",kind+" point depth");depth.title="Point depth in canonical pose pixels; positive toward front camera";
  const file=el("input");file.type="file";file.accept=".json,application/json";file.hidden=true;
  const status=text=>{message.textContent=text;message.title=text;};
  const get=()=>draft||getPose();
  const assignmentSelect=el("select");assignmentSelect.setAttribute("aria-label",kind+" assign linked landmark");
  const assignmentTitle=el("span","vmac-connection-title","Assign anatomical detail");
  const primaryCaption=el("span","vmac-quick-label");
  const alternatePresets=el("div","vmac-quick-alternates");
  primaryCaption.hidden=alternatePresets.hidden=true;
  const closeAssignment=()=>{pendingAssignment=null;pendingRegion=null;connectionMenu.hidden=true;};
  const clearRegion=()=>{regionSelection=null;if(!multiSelection.size){rotationPivot=null;detailScope=null;}closeAssignment();};
  const clearMulti=()=>{multiSelection.clear();wholePerson=false;detailScope=null;if(!regionSelection)rotationPivot=null;};
  const clearSelection=()=>{clearRegion();clearMulti();rotationPivot=null;detailScope=null;hideJointMenu();};
  const popupHead=el("div","vmac-connection-head");
  popupHead.append(assignmentTitle,btn("×",closeAssignment,"Keep free point / dismiss"));
  connectionMenu.append(popupHead,primaryCaption,assignmentSelect,alternatePresets);
  for(const event of ["pointerdown","mousedown","click","keydown","wheel","contextmenu"])connectionMenu.addEventListener(event,e=>e.stopPropagation());
  function placeAssignment(view){
    if(!view||!pendingAssignment&&!pendingRegion)return;
    const hit=pendingRegion
      ?view.hits.find(q=>q.pi===pendingRegion.pi&&q.key===pendingRegion.key&&q.j===pendingRegion.j)||view.hits.find(q=>q.pi===pendingRegion.pi&&q.regionSelected)
      :view.hits.find(q=>q.pi===pendingAssignment.pi&&q.key===CUSTOM&&q.j===pendingAssignment.id);
    if(!hit){closeAssignment();return;}
    const style=connectionMenu.style;
    if(style){
      const offsetX=canvas.offsetLeft||0,offsetY=canvas.offsetTop||0;
      const menuWidth=Math.min(pendingRegion?268:210,Math.max(1,view.w-8));
      style.maxHeight=Math.max(1,view.h-4)+"px";
      style.width=menuWidth+"px";
      style.left=(offsetX+Math.max(4,Math.min(view.w-menuWidth-4,hit.point[0]+10)))+"px";
      const menuHeight=connectionMenu.offsetHeight||(pendingRegion?112:48);
      const y=hit.point[1]+menuHeight+8>view.h?hit.point[1]-menuHeight-7:hit.point[1]+9;
      style.top=(offsetY+Math.max(2,Math.min(view.h-menuHeight-2,y)))+"px";
    }
  }
  function showAssignment(pi,id){
    const p=getPose(),choices=assignmentOptions(p,pi,id);
    if(!choices.length){closeAssignment();return false;}
    closeMenu();
    clearRegion();pendingAssignment={pi,id};connectionMenu.hidden=false;
    primaryCaption.hidden=alternatePresets.hidden=true;
    alternatePresets.replaceChildren();
    connectionMenu.className="vmac-connection-popup";
    assignmentTitle.title="";assignmentSelect.title="Assign anatomical landmark";
    assignmentSelect.setAttribute("aria-label",kind+" assign linked landmark");
    const label=customContextLabel(p,pi,id);
    assignmentTitle.textContent=label.startsWith("Extra point")?"Assign anatomical detail":label.split(" · ")[0]+" · assign detail";
    assignmentSelect.replaceChildren(option("","Choose next missing landmark…"),...choices.map(q=>option(q.value,q.label)),option("free","Keep free point"));
    assignmentSelect.value="";placeAssignment(rendered);requestDraw();return true;
  }
  function fillQuickOptions(select,region,primary=false){
    const label=quickRegionLabel(region),options=regionOptions(region);
    // Keep the primary selector's existing accessible handle and its
    // stable element identity for legacy quick-preset workflows/tests.
    select.setAttribute("aria-label",kind+(primary?" anatomical preset":" quick "+label));
    select.title=label;
    const categories=region==="face"?FACE_CATEGORIES:region==="head"?HEAD_POSTURE_CATEGORIES:null;
    const items=categories
      ?categories.map(category=>{
        const group=el("optgroup");group.label=category;
        group.append(...options.filter(q=>q.category===category).map(q=>option(q.id,q.label)));
        return group;
      })
      :options.map(q=>option(q.id,q.label));
    select.replaceChildren(option("","Choose "+label.toLowerCase()+"…"),...items);
    select.value="";
  }
  function applyQuickPreset(region,select){
    const scope=pendingRegion,id=select.value;
    if(!scope||!scope.regions.includes(region)||!id||!isEnabled()||!overlay||!getPose()?.people[scope.pi])return;
    select.value="";
    if(!regionOptions(region).some(q=>q.id===id))return;
    cancelDrag();clearHover();
    try{
      const p=clone(getPose());applyRegionPreset(p,scope.pi,region,id);
      // A facial expression rotates as one head; all other selections use
      // the actual hand, foot or limb pivot. The original clicked joint
      // remains the popup context, so other dropdowns stay available.
      const rotateRegion=region==="face"?"head":region;
      regionSelection={pi:scope.pi,id:rotateRegion};
      rotationPivot=pivotFor(p,scope.pi,rotateRegion);
      commit(p);
      const label=quickRegionLabel(region)+" · "+regionOptions(region).find(q=>q.id===id).label;
      assignmentTitle.textContent="Person "+(scope.pi+1)+" · Quick poses";
      assignmentTitle.title=label;
      status(label+" · Undo restores one preset");
    }catch(e){status(e.message);assignmentTitle.textContent=e.message;assignmentTitle.title=e.message;}
    // A native select can retain focus after choosing an item. Return to
    // the canvas so Ctrl+Z goes to this panel's single-action pose history.
    canvas.focus?.({preventScroll:true});
  }
  function showRegion(hit){
    clearMulti();const p=getPose(),regions=quickRegions(p,hit.pi,hit.key,hit.j),id=regions[0];
    if(!id){clearRegion();status("No unambiguous anatomical group for this point");requestDraw();return false;}
    closeAssignment();closeMenu();selected=null;placing=false;
    personIndex=hit.pi;personSelect.value=String(personIndex);
    group="all";groups.value=group;pointChoice=ref(hit.key,hit.j);
    regionSelection={pi:hit.pi,id};pendingRegion={...regionSelection,key:hit.key,j:hit.j,regions};rotationPivot=pivotFor(p,hit.pi,id);
    connectionMenu.className="vmac-connection-popup vmac-quick-popup";
    assignmentTitle.textContent="Person "+(hit.pi+1)+" · Quick poses";
    assignmentTitle.title=hit.key===CUSTOM?customContextLabel(p,hit.pi,hit.j):anatomyLabel(hit.key,hit.j);
    primaryCaption.textContent=quickRegionLabel(id);primaryCaption.hidden=false;
    fillQuickOptions(assignmentSelect,id,true);
    alternatePresets.replaceChildren(...regions.slice(1).map(region=>{
      const row=el("label","vmac-quick-row"),label=el("span","vmac-quick-label",quickRegionLabel(region)),select=el("select");
      fillQuickOptions(select,region);
      select.addEventListener("change",()=>applyQuickPreset(region,select));
      row.append(label,select);return row;
    }));
    alternatePresets.hidden=regions.length<2;connectionMenu.hidden=false;
    refreshPoints();sync();status(regionLabel(id)+" selected · drag a highlighted point or choose a quick preset");placeAssignment(rendered);requestDraw();return true;
  }
  assignmentSelect.addEventListener("change",()=>{
    if(pendingRegion){applyQuickPreset(pendingRegion.id,assignmentSelect);return;}
    if(!pendingAssignment||!getPose())return;
    if(assignmentSelect.value==="free"){closeAssignment();return;}
    if(!assignmentSelect.value)return;
    const {pi,id}=pendingAssignment,{key,j}=splitRef(assignmentSelect.value),pose=clone(getPose());
    try{
      const assigned=assignLandmark(pose,pi,id,key,j);
      closeAssignment();selected=[pi,j,key];personIndex=pi;pointChoice=ref(key,j);placing=false;if(group!=="all"&&group!==key){group="all";groups.value=group;}
      commit(pose);status("Assigned "+assigned.label);
    }catch(e){status(e.message);closeAssignment();}
  });
  function pivotFor(p,pi,region,fallback=null){
    const spec=regionSpec(region),id=spec?selectionId(pi,BODY,spec.body[0]):null;
    return id&&selectionExists(p,id)?id:fallback&&selectionExists(p,fallback)?fallback:null;
  }
  function applyDetail(scope,region,id){
    const original=getPose();
    if(!original||!detailRegions(original,scope.pi,scope.key,scope.j).includes(region))return;
    cancelDrag();clearHover();
    try{
      const p=clone(original);applyRegionPreset(p,scope.pi,region,id);
      // A face expression belongs to the entire head when articulating it;
      // keep facial geometry and body head markers together around the neck.
      const rotateRegion=region==="face"?"head":region;
      clearSelection();selected=null;placing=false;personIndex=scope.pi;group="all";groups.value=group;
      pointChoice=ref(scope.key,scope.j);
      multiSelection=new Set(regionRefs(p,scope.pi,rotateRegion).map(r=>scope.pi+"|"+r).filter(id=>selectionExists(p,id)));
      rotationPivot=pivotFor(p,scope.pi,rotateRegion,selectionId(scope.pi,scope.key,scope.j));
      detailScope={...scope};refreshPoints(p);commit(p);
      status(regionLabel(region)+" · "+regionOptions(region).find(q=>q.id===id).label+" · Toggle Local orbit to rotate the selected detail");
    }catch(e){status(e.message);}
  }
  function orbitIds(p){
    return (multiSelection.size?[...multiSelection]:regionSelection?regionRefs(p,regionSelection.pi,regionSelection.id).map(r=>regionSelection.pi+"|"+r):[]).filter(id=>selectionExists(p,id));
  }
  function syncOrbit(p){
    localOrbit.hidden=!p||!overlay||!isEnabled();
    const ids=p?orbitIds(p):[];
    if(!ids.includes(rotationPivot))rotationPivot=ids[0]??null;
    orbitToggle.setAttribute("aria-pressed",String(localOrbitEnabled));
    orbitToggle.textContent=localOrbitEnabled?"⟲ Local orbit ON":"⟲ Local orbit OFF";
    orbitToggle.title=localOrbitEnabled
      ?"Local orbit ON · drag a coloured XYZ ring or a selected point to rotate around the gold pivot (whole character: center of model). Gold ring or Shift-drag for roll. Drag empty space to orbit camera. Click to switch off."
      :"Enable local orbit. Ctrl+right-click a joint to select its branch, or drag a joint to select its branch and rotate it.";
    return ids;
  }
  function drawLocalOrbit(p){
    if(localOrbit.hidden||!rendered)return;
    // Keep the mode button out of the selected landmarks where possible.
    // Its position is stable across camera movement and never covers a large area.
    localOrbit.style.left=((canvas.offsetLeft||0)+6)+"px";
    localOrbit.style.top=((canvas.offsetTop||0)+Math.max(3,rendered.h-(localOrbit.offsetHeight||25)-6))+"px";
    rendered.localOrbitEnabled=localOrbitEnabled;
    if(!rotationPivot)return;
    const {pi,key,j}=splitSelection(rotationPivot),hit=rendered.hits.find(h=>h.pi===pi&&h.key===key&&h.j===j);
    if(hit&&localOrbitEnabled&&orbitIds(p).length>=2){
      const ctx=canvas.getContext("2d");ctx.save();ctx.globalAlpha=1;
      const whole=wholeRotationPivot(p,orbitIds(p)),pivot=whole||landmarkXYZ(p,pi,key,j);
      rendered.gizmo=drag?.gizmo||buildRotationGizmo(rendered,pivot,rendered.hits.filter(q=>q.orbitSelected));
      const hovered=hoverPointer&&!drag&&!hoverPointer.ctrlKey&&!hoverPointer.metaKey&&!orbitHit(nearestAt(point(hoverPointer)))?hitRotationGizmo(rendered.gizmo,point(hoverPointer)):null;
      drawRotationGizmo(ctx,rendered.gizmo,drag?.ringGesture?.hit.ring.id||hovered?.ring.id);
      ctx.globalAlpha=1;
      const pivotScreen=rendered.gizmo?.center||hit.point;
      ctx.beginPath();ctx.arc(...pivotScreen,hit.r+7,0,Math.PI*2);ctx.strokeStyle="#f1ca79";ctx.lineWidth=2;ctx.stroke();
      ctx.beginPath();ctx.arc(...pivotScreen,hit.r+11,0,Math.PI*2);ctx.strokeStyle="#d6ad5380";ctx.lineWidth=1;ctx.stroke();ctx.restore();
    }
    rendered.orbitPivot=hit||null;
  }
  function orbitStatus(result){
    if(result.limited)status(result.changed?"Local rotation limited by ground / canvas · Undo restores rotation":"Rotation blocked by ground / canvas limit");
    else if(result.changed)status("Local rotation · "+orbitIds(getPose()).length+" points · Undo restores rotation");
  }
  function startOrbitDrag(e,p,hit){
    const original=getPose();
    let ids=syncOrbit(original);
    if(ids.length<2){
      // A user can also turn on the mode first, then grab a joint directly.
      const branch=distalSelection(original,hit.pi,hit.key,hit.j);
      if(branch.length<2){status("Select a joint with a connected branch, or Ctrl+click multiple points");return false;}
      clearSelection();selected=null;placing=false;multiSelection=new Set(branch);
      rotationPivot=multiId(hit);personIndex=hit.pi;pointChoice=ref(hit.key,hit.j);group="all";groups.value=group;
      refreshPoints();sync();ids=syncOrbit(original);
    }
    if(!rotationPivot||!ids.includes(multiId(hit)))return false;
    drag={id:e.pointerId,localOrbit:true,original:clone(original),ids,pivot:rotationPivot,geometry:rendered.projection,start:p,roll:Boolean(e.shiftKey),moved:false};
    canvas.setPointerCapture?.(e.pointerId);requestDraw();return true;
  }
  function startRingDrag(e,p,ringHit){
    const original=getPose(),ids=orbitIds(original);
    if(ids.length<2||!rotationPivot)return false;
    drag={id:e.pointerId,localOrbit:true,original:clone(original),ids,pivot:rotationPivot,geometry:rendered.projection,start:p,gizmo:rendered.gizmo,ringGesture:beginRotationRing(ringHit,p),moved:false};
    canvas.setPointerCapture?.(e.pointerId);requestDraw();return true;
  }
  guideChoice.addEventListener("change",()=>{guideButton.disabled=!guideChoice.value;});
  guideChoice.setAttribute("aria-label",kind+" contextual guide");guideChoice.title="Only missing anatomy belonging to the selected point";
  const menuButton=btn("⋯",()=>{closeAssignment();controls.hidden=!controls.hidden;menuButton.setAttribute("aria-expanded",String(!controls.hidden));},"Pose options and library management");
  menuButton.className="vmac-pose-menu-toggle";menuButton.setAttribute("aria-label",kind+" pose options");
  menuButton.setAttribute("aria-expanded","false");controls.hidden=!advanced;menuButton.hidden=advanced;
  const trash=btn("🗑",()=>deleteSelected(),"Remove selected point");
  trash.className="vmac-pose-trash";trash.setAttribute("aria-label",kind+" delete selected landmark");trash.hidden=true;
  function deleteSelected(){
    if(!selected||!getPose()||!isEnabled())return;
    const [pi,j,key]=selected,p=clone(getPose());
    removePoint(p,pi,key,j);closeAssignment();selected=null;placing=false;commit(p);status("Point removed · Undo restores it");
  }
  const openMenu=()=>{controls.hidden=false;menuButton.setAttribute("aria-expanded","true");};
  const closeMenu=()=>{if(advanced)return;controls.hidden=true;menuButton.setAttribute("aria-expanded","false");};
  function cancelDrag(){
    const d=drag;drag=null;draft=null;
    if(!d)return;
    if(d.camera)cameraDrag.end({type:"pointercancel",currentTarget:canvas,pointerId:d.id,stopPropagation(){}});
    try{canvas.releasePointerCapture?.(d.id);}catch{}
  }
  const setVisible=enabled=>{header.hidden=!enabled;if(!enabled){contactJoint.hidden=true;hideJointMenu();}canvas.tabIndex=enabled?0:-1;if(!enabled){localOrbitEnabled=false;clearHover();closeLibrary?.();closeLibrary=null;cancelDrag();closeMenu();clearSelection();trash.hidden=true;localOrbit.hidden=true;}};
  const remember=()=>{const p=getPose();if(p){undo.push(clone(p));if(undo.length>40)undo.shift();}};
  function commit(p,{history=true,replacing=false}={}){
    if(!replacing&&jointLocks.size){const before=getPose();for(const id of jointLocks){const {pi,key,j}=splitSelection(id),a=landmarkXYZ(before,pi,key,j),b=landmarkXYZ(p,pi,key,j);if(!a||!b||Math.hypot(...a.map((v,k)=>v-b[k]))>1e-5||JSON.stringify(before.valhalla_pose.rotation)!==JSON.stringify(p.valhalla_pose.rotation)){status("Locked landmark · unlock before editing its position");draft=null;requestDraw();return false;}}}
    const next=normalizePose(p);
    draft=null;
    const locked=lockViolation(getPose(),next);if(locked){status(locked);requestDraw();return false;}
    const options=getPose()?.valhalla_pose?.anatomy_options;
    if(options&&(options.bones||options.volume_reference)){
      const incoming=next.valhalla_pose.anatomy_options?.ground_contacts;
      next.valhalla_pose.anatomy_options=clone(options);
      if(incoming)next.valhalla_pose.anatomy_options.ground_contacts=clone(incoming);else if(replacing)delete next.valhalla_pose.anatomy_options.ground_contacts;
    }
    if(JSON.stringify(next)===JSON.stringify(getPose())){sync(true);requestDraw();return false;}
    if(history){remember();redo=[];}
    if(replacing)jointLocks.clear();historyBaseline=JSON.stringify(next);setPose(next);sync(true);requestDraw();return true;
  }
  // Every library dialog refreshes from the server on open.
  function refreshLibrary(){}
  function showLibrary(trigger){
    cancelDrag();closeAssignment();closeLibrary?.();
    closeLibrary=openPoseLibrary({trigger,title:kind+" pose library",onLoad:r=>{
      const p=r.builtin&&presetFactory?presetFactory(r.make(),r.key):undefined;
      const loaded=poseWithRecord(r,p);
      try{
        group="all";groups.value=group;personIndex=0;
        overlay=true;if(overlayButton)overlayButton.textContent="Hide overlay";
        selectPose(prepareLoadedPose(libraryPoseFactory?libraryPoseFactory(loaded,r):loaded));
        zoom=1;pan=[0,0];openMenu();requestDraw();
        status("Loaded "+loaded.valhalla_pose.name+" · Original scale · Fit reference is optional");
      }catch(e){openMenu();status("Load failed: "+e.message);}closeLibrary=null;
    },onImport:()=>file.click()});
  }
  function sync(force=false){
    sizeSlider.value=String(Math.round(readPointScale()*100));sizeValue.textContent=sizeSlider.value+"%";
    const p=get();
    if(!p){localOrbit.hidden=true;detailGallery.update(null,null);return;}
    if(getDetectionStatus){detected.textContent=getDetectionStatus();detected.title=detected.textContent;}
    personIndex=Math.max(0,Math.min(p.people.length-1,personIndex));
    const person=p.people[personIndex];
    if(force||lastPose!==p&& !draft){
      personSelect.replaceChildren(...(advanced?[option("","Select person (all points)…")]:[]),...p.people.map((_,i)=>option(String(i),"Person "+(i+1))));
      personSelect.value=advanced&&!wholePerson?"":String(personIndex);personSelect.hidden=!advanced&&p.people.length<2;
      refreshPoints(p);
    }
    if(advanced)personSelect.value=wholePerson?String(personIndex):"";
    const value=p.valhalla_pose.name;
    if(force||lastName!==value){if(globalThis.document.activeElement!==name||force)name.value=value;lastName=value;}
    if(!draft&&p!==lastPose){lastPose=p;if(wholePerson)multiSelection=new Set(personSelection(p,personIndex));else for(const id of multiSelection)if(!selectionExists(p,id))multiSelection.delete(id);if(selected&&(!p.people[selected[0]]||(selected[2]===CUSTOM?!graphRow(p,selected[0]).points.some(q=>q.id===selected[1]):!posePoint(p.people[selected[0]],selected[1],selected[2])[2]&&!placing)))selected=null;}
    undoButton.disabled=undo.length===0;redoButton.disabled=redo.length===0;undoButton.title="Undo last pose edit ("+undo.length+" available)";redoButton.title="Redo last pose edit ("+redo.length+" available)";
    const [key,j]=choice();const active=key===CUSTOM?graphRow(p,personIndex).points.some(q=>q.id===j):posePoint(person,j,key)[2]>0;
    trash.hidden=!selected||!overlay||!isEnabled();
    contactJoint.hidden=source||!selected||!overlay||!isEnabled();
    if(!contactJoint.hidden){const [pi,j,key]=selected,c=normalizeContact(p.valhalla_pose.anatomy_options?.ground_contacts?.[pi]),on=(c.landmarks||[]).includes(ref(key,j));contactJoint.textContent=contextualMenu?(on?"Remove support contact":(["auto","ground","none","unknown"].includes(c.support)?"Set ground contact":"Set support contact")):(on?"Contact ✓":"+ Contact");contactJoint.setAttribute("aria-pressed",String(on));contactJoint.title=(on?"Remove contact: ":"Mark ground/support contact: ")+pointName(key,j);}

    if(contextualMenu){if(!selected||!overlay||!isEnabled()||menuSelection!==selectionId(selected[0],selected[2],selected[1]))hideJointMenu();if(selected){const id=selectionId(selected[0],selected[2],selected[1]);lockedJoint.textContent=jointLocks.has(id)?"Unlock joint":"Lock joint";lockedJoint.setAttribute("aria-pressed",String(jointLocks.has(id)));}}
    if(globalThis.document.activeElement!==depth)depth.value=active?String(Math.round(key===CUSTOM?graphRow(p,personIndex).points.find(q=>q.id===j).z:pointDepth(p,personIndex,key,j))):"";
    depth.disabled=!active||multiSelection.size>0;
    const guides=contextualGuides(p,personIndex,selected,group);
    const signature=guides.map(q=>q.key+":"+q.missing).join("|");
    if(signature!==guideSignature||!guideChoice.children.length){
      const previous=guideChoice.value;
      guideChoice.replaceChildren(...(guides.length?[...(guides.length>1?[option("","Choose missing guide…")]:[]),...guides.map(q=>option(q.key,q.label))]:[option("","No missing compatible guide")]));
      guideChoice.value=guides.some(q=>q.key===previous)?previous:guides.length===1?guides[0].key:"";
      guideSignature=signature;
    }
    guideButton.disabled=!guideChoice.value;guideChoice.disabled=!guides.length;
    const scope=detailScope||(!multiSelection.size&&(selected?{pi:selected[0],j:selected[1],key:selected[2]}:pendingRegion?{pi:pendingRegion.pi,key:pendingRegion.key,j:pendingRegion.j}:null))||null;
    if(detailGallery)detailGallery.update(p,overlay?scope:null);
    syncOrbit(p);
  }
  function choice(){const [key,index]=pointChoice.split(":");return [key,Number(index)];}
  function refreshPoints(p=get()){
    if(!p)return;
    const person=p.people[personIndex];
    const opts=GROUPS.filter(g=>group==="all"||g.key===group).flatMap(g=>Array.from({length:groupCount(person,g.key)},(_,j)=>{
      const missing=posePoint(person,j,g.key)[2]<=0;
      return option(g.key+":"+j,(group==="all"?g.label+" · ":"")+anatomyLabel(g.key,j)+(missing?" (missing)":""));
    }));
    opts.push(...graphRow(p,personIndex).points.map(q=>option(ref(CUSTOM,q.id),customContextLabel(p,personIndex,q.id))));
    if(selected?.[0]===personIndex&&selected[2]===BODY&&!opts.some(o=>o.value===ref(BODY,selected[1])))opts.unshift(option(ref(BODY,selected[1]),"Body · "+anatomyLabel(BODY,selected[1])));
    if(!opts.some(o=>o.value===pointChoice))pointChoice=opts[0]?.value||BODY+":0";
    pointSelect.replaceChildren(...opts);pointSelect.value=pointChoice;
  }
  function selectPose(p){
    clearSelection();selected=null;placing=false;commit(p,{replacing:true});status("Loaded "+p.valhalla_pose.name);
  }
  function namedPose(){const p=clone(get());p.valhalla_pose.name=name.value.trim()||"Untitled pose";return p;}
  function undoAction(){
    if(jointLocks.size){status("Unlock selected joints before Undo");return;}
    if(drag){cancelDrag();requestDraw();status("Cancelled active edit");return;}
    if(undo.length){if(localOrbitEnabled)closeAssignment();else clearRegion();redo.push(clone(getPose()));draft=null;selected=null;placing=false;const previous=undo.pop();historyBaseline=JSON.stringify(previous);setPose(previous);sync(true);requestDraw();status("Undone");}
  }
  function redoAction(){
    if(jointLocks.size){status("Unlock selected joints before Redo");return;}
    if(drag){cancelDrag();requestDraw();return;}
    if(redo.length){if(localOrbitEnabled)closeAssignment();else clearRegion();remember();draft=null;selected=null;placing=false;const next=redo.pop();historyBaseline=JSON.stringify(next);setPose(next);sync(true);requestDraw();status("Redone");}
  }
  const undoButton=btn("Undo",undoAction,"Undo last pose edit · Ctrl+Z");
  const redoButton=btn("Redo",redoAction,"Redo last undone edit · Ctrl+Shift+Z / Ctrl+Y");
  canvas.tabIndex=0;
  const hoverModifiers=e=>{
    if(isEnabled()&&hoverPointer&&!drag&&["Shift","Control","Meta"].includes(e.key))updateHover({...hoverPointer,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey});
  };
  const keyboard=e=>{
    hoverModifiers(e);
    if(!isEnabled()||!ownsPoseFocus(e,canvas,controls,header,connectionMenu,localOrbit,focusRoot))return;
    if(e.key==="Escape"&&!jointMenu.hidden){e.preventDefault?.();e.stopImmediatePropagation?.();e.stopPropagation?.();hideJointMenu();requestDraw();return;}
    if(e.key==="Escape"&&(multiSelection.size||rotationPivot)){e.preventDefault?.();e.stopImmediatePropagation?.();e.stopPropagation?.();cancelDrag();clearSelection();selected=null;sync();requestDraw();status("Selection cleared");return;}
    poseHistoryShortcut(e,{undo:undoAction,redo:redoAction});
  };
  // Window capture prevents even a document-level host handler from
  // receiving the pose shortcut. Each panel owns only its focused elements.
  globalThis.window?.addEventListener?.("keydown",keyboard,true);
  globalThis.window?.addEventListener?.("keyup",hoverModifiers,true);
  canvas.addEventListener("keydown",keyboard);
  const guideButton=btn("Add guide",()=>{
    const key=guideChoice.value;if(!key)return;
    try{const p=clone(get()),n=applyAnatomicalGuide(p,personIndex,key);if(n)commit(p);status(n?"Added "+n+" approximate landmarks; drag to refine":"All landmarks already present");}
    catch(e){status(e.message);}
  },"Fill only the missing landmarks of the selected anatomical context");
  const resetView=btn("Fit view",()=>{zoom=1;pan=[0,0];requestDraw();},"Reset zoom and pan");
  const fitReferenceButton=fitReference?btn("Fit reference",()=>{
    if(!get())return;
    cancelDrag();clearSelection();selected=null;
    try{const p=fitReference(get());if(!p){status("Connect a reference image first");return;}
      if(commit(p))status("Pose uniformly fitted to reference · Undo restores original size");
      else status("Pose already fitted to reference");
      openMenu();
    }catch(e){status(e.message);}
  },"Explicitly scale all 3D landmarks uniformly to the reference photo; never automatic"):null;
  const adultButton=btn("Normalize adult",()=>{
    if(!get())return;cancelDrag();clearSelection();selected=null;
    try{const p=normalizeAdultPose(get()),frame=getReferenceImage&&referenceFrame(getReferenceImage());
      if(frame)p.valhalla_pose.reference_frame=frame;
      p.valhalla_pose.fit_rotation=true;
      if(commit(p))status("Adult Standing skeleton applied to editable copy · Save as variant to keep original");
      openMenu();
    }catch(e){status(e.message);}
  },"Retarget the editable copy to Standing adult bone lengths. Personal pose records are never overwritten automatically; partner contacts may need adjustment.");
  const focusButton=btn("Focus",()=>{
    if(!rendered)return;
    const hits=rendered.hits.filter(q=>multiSelection.size?multiSelection.has(selectionId(q.pi,q.key,q.j)):q.pi===personIndex&&(regionSelection?q.regionSelected:group==="all"||q.key===group));
    if(!hits.length){status("No visible points in this group; place a point or add guide");return;}
    const g=rendered, xs=hits.map(q=>q.point[0]),ys=hits.map(q=>q.point[1]);
    const cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
    const factor=Math.min(g.w*.66/Math.max(14,Math.max(...xs)-Math.min(...xs)),g.h*.7/Math.max(14,Math.max(...ys)-Math.min(...ys)));
    const newZoom=Math.max(.5,Math.min(20,zoom*factor)),r=newZoom/zoom;
    pan=[(pan[0]+g.w/2-cx)*r,(pan[1]+g.h/2+7-cy)*r];zoom=newZoom;requestDraw();
  },"Zoom to the highlighted points or selected person's visible landmark group");
  const groundButton=btn("Ground",()=>{
    if(!get())return;
    cancelDrag();
    try{
      const p=clone(getPose()),delta=groundEntirePose(p);
      if(delta===null){status("No pose points to ground");return;}
      if(delta===0){status("Pose already grounded · Y=0");return;}
      if(commit(p))status("Entire pose grounded · Y=0 · Undo restores position");
    }catch(e){status(e.message);}
  },"Move the entire pose vertically until its lowest landmark reaches Y=0; preserve shape, X/Z and spacing");
  const selectAllButton=btn("Select all",()=>{
    if(!get())return;
    cancelDrag();clearSelection();selected=null;placing=false;group="all";groups.value=group;
    multiSelection=new Set(poseSelection(getPose()));
    rotationPivot=[8,11,1,0].map(j=>selectionId(personIndex,BODY,j)).find(id=>multiSelection.has(id))??null;
    if(!overlay){overlay=true;if(overlayButton)overlayButton.textContent="Hide overlay";}
    refreshPoints();sync();multiStatus();requestDraw();
    if(multiSelection.size){closeMenu();canvas.focus?.({preventScroll:true});}
  },"Select all model landmarks (all people and details); drag any highlighted point to move the complete pose");
  const overlayButton=source?btn("Hide overlay",()=>{overlay=!overlay;if(!overlay){localOrbitEnabled=false;clearHover();clearSelection();}else closeAssignment();overlayButton.textContent=overlay?"Hide overlay":"Show overlay";placing=false;sync();requestDraw();},"Show/hide source landmarks without affecting pose data"):null;
  if(onResetDetected)actions.append(btn("Reset detected",()=>{const p=onResetDetected();if(p){overlay=true;if(overlayButton)overlayButton.textContent="Hide overlay";selectPose(p);status("Restored last detector result");}else status("Run a connected detector first");},"Restore the original detector result"));
  groups.addEventListener("change",()=>{clearRegion();group=groups.value;placing=false;selected=null;refreshPoints();sync();requestDraw();});
  function selectPerson(pi){
    const p=get();if(!p?.people[pi])return;
    clearSelection();personIndex=pi;selected=null;placing=false;group="all";groups.value=group;
    multiSelection=new Set(personSelection(p,pi));rotationPivot=[8,11,1,0].map(j=>selectionId(pi,BODY,j)).find(id=>multiSelection.has(id))??null;wholePerson=advanced;personSelect.value=String(pi);refreshPoints();sync();multiStatus();requestDraw();
  }
  personSelect.addEventListener("change",()=>{if(advanced){if(personSelect.value!=="")selectPerson(Number(personSelect.value));return;}clearRegion();personIndex=Number(personSelect.value);selected=null;refreshPoints();sync();requestDraw();});
  pointSelect.addEventListener("change",()=>{clearSelection();pointChoice=pointSelect.value;const [k,j]=choice();selected=[personIndex,j,k];placing=k!==CUSTOM&&!posePoint(get().people[personIndex],j,k)[2];if(placing){status("Double-click canvas to restore "+pointName(k,j));closeMenu();}sync();requestDraw();});
  depth.addEventListener("change",()=>{if(!get()||depth.value===""||multiSelection.size)return;const p=clone(get()),[key,j]=choice();if(key!==CUSTOM&&!posePoint(p.people[personIndex],j,key)[2])return;try{if(key===CUSTOM){const q=graphRow(p,personIndex).points.find(q=>q.id===j);if(!q)return;q.z=Number(depth.value);}else setPointDepth(p,personIndex,key,j,Number(depth.value));commit(p);}catch(e){status(e.message);}});
  for(const input of [groups,personSelect,pointSelect,depth,guideChoice])input.addEventListener("keydown",e=>e.stopPropagation());
  const saveButton=btn("Save pose",()=>{
    if(!get())return;
    const p=namedPose();closeLibrary?.();
    closeLibrary=openSavePoseDialog({pose:p,trigger:saveButton,onSaved:(r,saved)=>{
      // Saving must not rebind the active Front Lock camera session.
      const current=normalizePose(getPose());
      current.valhalla_pose.name=saved.valhalla_pose.name;
      current.valhalla_pose.library_ref=saved.valhalla_pose.library_ref;
      commit(current,{history:false});onLibraryChanged?.();status("Saved "+r.name+" to pose library");closeLibrary=null;
    }});
  },"Save a new pose or variant in the shared server library");
  const loadButton=btn("Load pose",()=>showLibrary(loadButton),"Open categorized pose library");
  const exportButton=btn("Export pose",()=>{try{status("Exported "+downloadPose(namedPose()));}catch(e){status(e.message);}},"Download only this pose as OpenPose JSON");
  const contactJoint=btn("Contact",()=>{
    if(source||!selected||!getPose())return;
    const [pi,j,key]=selected,p=clone(getPose()),o=p.valhalla_pose.anatomy_options??={};
    const rows=p.people.map((_,i)=>normalizeContact(o.ground_contacts?.[i]));
    rows[pi]=toggleContactLandmark(rows[pi],ref(key,j));o.ground_contacts=rows;
    if(commit(p))status("Support contact: "+pointName(key,j));
  },"Toggle selected landmark as support contact; defaults to Ground");
  const jointMenu=el("div","vmac-joint-menu"),jointTitle=el("span",null,"Landmark");jointMenu.hidden=true;
  function hideJointMenu(){jointMenu.hidden=true;menuSelection=null;}
  const lockedJoint=btn("Lock joint",()=>{if(!selected)return;const [pi,j,key]=selected,id=selectionId(pi,key,j);if(jointLocks.has(id))jointLocks.delete(id);else jointLocks.add(id);sync();requestDraw();},"Lock this landmark in the current editing session. Unlock before moving or deleting it.");
  const localJoint=btn("Local rotation",()=>{if(!selected)return;const [pi,j,key]=selected;clearRegion();multiSelection=new Set(distalSelection(getPose(),pi,key,j));rotationPivot=selectionId(pi,key,j);if(!localOrbitEnabled)orbitToggle.click();hideJointMenu();sync();requestDraw();},"Enable the existing local rotation gizmo");
  const selectLimb=btn("Select limb",()=>{if(!selected)return;const [pi,j,key]=selected;clearRegion();multiSelection=new Set(distalSelection(getPose(),pi,key,j));rotationPivot=selectionId(pi,key,j);selected=null;group="all";groups.value=group;hideJointMenu();sync();multiStatus();requestDraw();},"Select this joint and its distal branch");
  const resetJoint=btn("Reset joint",()=>{if(!selected||!resetAnchor)return;const [pi,j,key]=selected,p=clone(getPose());if(key===CUSTOM){const q=graphRow(p,pi).points.find(v=>v.id===j);if(!q)return;[q.x,q.y,q.z]=resetAnchor;}else{movePoint(p,pi,key,j,resetAnchor[0],resetAnchor[1]);setPointDepth(p,pi,key,j,resetAnchor[2]);}if(commit(p))status("Restored landmark position at selection");},"Restore XYZ to the position when this landmark was selected; respects active locks");
  jointMenu.append(jointTitle,contactJoint,lockedJoint,localJoint,selectLimb,resetJoint,btn("Close",hideJointMenu,"Close landmark actions"));
  for(const event of ["pointerdown","mousedown","click","keydown","wheel","contextmenu"])jointMenu.addEventListener(event,e=>e.stopPropagation());
  function openJointMenu(d){if(!contextualMenu||source||!selected||!overlay)return;const [pi,j,key]=selected;menuSelection=selectionId(pi,key,j);jointTitle.textContent=pointName(key,j);jointMenu.hidden=false;sync();positionJointMenu();}
  function positionJointMenu(){if(jointMenu.hidden||!rendered||!selected)return;const [pi,j,key]=selected,h=rendered.hits.find(v=>v.pi===pi&&v.j===j&&v.key===key);if(!h){hideJointMenu();return;}const canvasRect=canvas.getBoundingClientRect(),parentRect=canvas.parentElement?.getBoundingClientRect?.()||canvasRect;const mw=jointMenu.offsetWidth||160,mh=jointMenu.offsetHeight||180;const left=canvasRect.left-parentRect.left,top=canvasRect.top-parentRect.top;jointMenu.style.left=(left+Math.max(4,Math.min(rendered.w-mw-4,h.point[0]+14)))+"px";jointMenu.style.top=(top+Math.max(4,Math.min(rendered.h-mh-4,h.point[1]-10)))+"px";}
  contactJoint.hidden=true;if(!contextualMenu)header.append(library,contactJoint,trash,menuButton);else header.append(library,trash,menuButton);row.append(name,btn("×",closeMenu,"Close pose options"));
  actions.append(undoButton,redoButton,loadButton,saveButton,exportButton);
  if(copyCurrent)actions.append(btn("Copy current",()=>{const p=copyCurrent();if(p)selectPose(clone(p));},"Copy the manually aligned source pose to the desired pose"));
  if(advanced)actions.append(btn("Select person",()=>selectPerson(personIndex),"Select every landmark of this person"));
  if(onAdvanced)actions.append(btn("Advanced",()=>onAdvanced(get(),p=>commit(normalizePose(p))),"Open full-size orbit and multi-person composer"));
  detailRow.append(groups,personSelect,focusButton,resetView);if(fitReferenceButton)detailRow.append(fitReferenceButton);detailRow.append(groundButton,selectAllButton);actions.append(adultButton);if(overlayButton)detailRow.append(overlayButton);
  pointRow.append(pointSelect,depth);const guideRow=el("div","vmac-pose-row");guideRow.append(guideChoice,guideButton);
  if(advanced)row.children[1].hidden=true;
  controls.append(row,actions,...(detailGallery?[detailGallery.root]:[]),sizeRow,detailRow,pointRow,guideRow,el("span","vmac-pose-message","Choose missing landmark, then double-click to restore. Ctrl+click: toggle point. Ctrl+right-click: add branch to ends. Drag highlighted points together; Esc clears. Shift-click: region preset. Local orbit: toggle, drag XYZ rings or selected joints to rotate; gold ring / Shift-drag rolls. Empty space orbits; middle/Shift-drag empty space pans."));if(source)controls.append(detected);controls.append(message,file);
  for(const x of [library,contactJoint,trash,menuButton])x.addEventListener("pointerdown",e=>e.stopPropagation());
  name.addEventListener("change",()=>{if(get())commit(namedPose(),{history:false});});
  name.addEventListener("keydown",e=>e.stopPropagation());
  file.addEventListener("change",async()=>{try{const f=file.files?.[0];if(!f)return;if(f.size>2e6)throw Error("Pose file too large");const p=normalizePose(await f.text());if(p.valhalla_pose.name==="Untitled pose")p.valhalla_pose.name=f.name.replace(/\.json$/i,"");delete p.valhalla_pose.library_ref;delete p.valhalla_pose.target_camera;selectPose(prepareLoadedPose(p));}catch(e){status("Import failed: "+e.message);}finally{file.value="";}});
  function point(e){
    const r=canvas.getBoundingClientRect(),g=rendered;
    if(!g)return null;return [(e.clientX-r.left)*g.w/Math.max(1,r.width),(e.clientY-r.top)*g.h/Math.max(1,r.height)];
  }
  function nearestAt(p){
    if(!rendered||!p)return [];
    return rendered.hits.map(q=>({...q,d:Math.hypot(q.point[0]-p[0],q.point[1]-p[1])})).filter(q=>q.d<=Math.max(7,q.r+5)).sort((a,b)=>a.d-b.d||a.pi-b.pi||a.j-b.j);
  }
  function selectHit(hit){
    const id=selectionId(hit.pi,hit.key,hit.j);if(!selected||selectionId(selected[0],selected[2],selected[1])!==id||!resetAnchor)resetAnchor=landmarkXYZ(getPose(),hit.pi,hit.key,hit.j);
    selected=[hit.pi,hit.j,hit.key];personIndex=hit.pi;personSelect.value=String(personIndex);pointChoice=ref(hit.key,hit.j);placing=false;refreshPoints();sync();
    onJointSelected?.(hit.pi,hit.key,hit.j);
    status(hit.key===CUSTOM?customContextLabel(getPose(),hit.pi,hit.j):"Person "+(hit.pi+1)+" · "+anatomyLabel(hit.key,hit.j));
  }
  const multiId=hit=>selectionId(hit.pi,hit.key,hit.j);
  function multiStatus(){status(multiSelection.size?multiSelection.size+" selected · "+(localOrbitEnabled?"drag to rotate":"drag highlighted points")+" · Esc clears":"Selection cleared");}
  function startMultiDrag(e,p,hit){
    if(!multiSelection.size)return;
    drag={id:e.pointerId,start:p,original:clone(getPose()),view:rendered,multi:[...multiSelection],moved:false,snap:isSnapEnabled(),anchor:multiId(hit),groundOnly:wholePerson};
    canvas.setPointerCapture?.(e.pointerId);requestDraw();
  }
  function modifierHit(nearest,button){
    const near=nearest.filter(q=>q.d<=nearest[0].d+1);
    return button===2?near.find(q=>q.key===BODY)||near[0]:near.find(q=>multiSelection.has(multiId(q)))||near[0];
  }
  function shiftHit(nearest){return nearest.filter(q=>q.d<=nearest[0].d+2).sort((a,b)=>Number(a.key===BODY)-Number(b.key===BODY)||a.d-b.d)[0];}
  function multiHit(nearest){return nearest.find(q=>multiSelection.has(multiId(q))&&q.d<=nearest[0].d+2);}
  function regionHit(nearest){return nearest.find(q=>q.regionSelected&&q.pi===regionSelection?.pi&&q.d<=nearest[0].d+2);}
  function ordinaryHit(nearest,button){
    if(!nearest.length)return null;
    const near=nearest.filter(q=>q.d<=nearest[0].d+(group==="all"?3:1.5)),index=near.findIndex(q=>selected?.[0]===q.pi&&selected?.[1]===q.j&&selected?.[2]===q.key);
    return button===2?(near[index]||near[0]):near[(index+1)%near.length];
  }
  function orbitHit(nearest){
    const pose=getPose(),ids=orbitIds(pose);
    if(ids.length>=2)return nearest.find(q=>ids.includes(multiId(q)))||null;
    // Prefer a co-located body anchor (e.g. wrist over finger root).
    const preferred=nearest.length?modifierHit(nearest,2):null;
    return [preferred,...nearest].find(q=>q&&distalSelection(pose,q.pi,q.key,q.j).length>=2)||null;
  }
  function hoverCandidate(e){
    if(!overlay||!e||!rendered||drag)return null;
    const nearest=nearestAt(point(e));if(!nearest.length)return null;
    if(e.ctrlKey||e.metaKey)return modifierHit(nearest,0);
    if(localOrbitEnabled)return orbitHit(nearest);
    if(e.shiftKey)return shiftHit(nearest);
    return multiHit(nearest)||regionHit(nearest)||ordinaryHit(nearest,0);
  }
  function updateHover(e){
    hoverPointer={clientX:e.clientX,clientY:e.clientY,ctrlKey:e.ctrlKey,metaKey:e.metaKey,shiftKey:e.shiftKey};
    const hit=hoverCandidate(hoverPointer),ring=!hit&&localOrbitEnabled&&!e.ctrlKey&&!e.metaKey?hitRotationGizmo(rendered?.gizmo,point(e)):null,id=hit?multiId(hit):ring?"gizmo:"+ring.ring.id:null;
    canvas.style.cursor=hit||ring?"grab":cameraDrag?.canStart?.(canvas)?"grab":"default";
    if(id!==hoverId){hoverId=id;requestDraw();}
  }
  function clearHover(redraw=true){
    hoverPointer=null;canvas.style.cursor="default";
    if(hoverId!==null){hoverId=null;if(redraw)requestDraw();}
  }
  // Update from the just-rendered geometry, even when a stationary mouse
  // is over a point while camera, zoom, filter or slider changes.
  function drawHover(){
    const hit=hoverCandidate(hoverPointer);
    const ring=!hit&&localOrbitEnabled&&hoverPointer&&!hoverPointer.ctrlKey&&!hoverPointer.metaKey?hitRotationGizmo(rendered?.gizmo,point(hoverPointer)):null;
    hoverId=hit?multiId(hit):ring?"gizmo:"+ring.ring.id:null;
    if(hit){const ctx=canvas.getContext("2d");highlightPoint(ctx,hit,rendered?.undersideOpacity??1);}
    if(hoverPointer)canvas.style.cursor=hit||ring?"grab":cameraDrag?.canStart?.(canvas)?"grab":"default";
    if(rendered)rendered.hovered=hit||null;
  }
  function modifierSelection(e,p){
    const nearest=overlay?nearestAt(p):[];
    if(!nearest.length){
      if(e.button===0){clearSelection();selected=null;placing=false;sync();multiStatus();requestDraw();}
      return;
    }
    const hit=modifierHit(nearest,e.button);
    const previous=selected;
    clearRegion();closeMenu();selected=null;placing=false;
    const id=multiId(hit);wholePerson=false;
    if(e.button===2){
      for(const r of distalSelection(getPose(),hit.pi,hit.key,hit.j))multiSelection.add(r);
      rotationPivot=id;detailScope=null;
      // Show distal details even if the user was filtering to Body.
      group="all";groups.value=group;
    }else{
      if(!multiSelection.size&&previous){const prior=selectionId(previous[0],previous[2],previous[1]);if(selectionExists(getPose(),prior))multiSelection.add(prior);}
      if(multiSelection.has(id)){multiSelection.delete(id);if(rotationPivot===id)rotationPivot=null;}else{multiSelection.add(id);if(!localOrbitEnabled)startMultiDrag(e,p,hit);}
    }
    personIndex=hit.pi;personSelect.value=String(personIndex);pointChoice=ref(hit.key,hit.j);
    refreshPoints();sync();multiStatus();requestDraw();
  }
  function startRegionDrag(e,p,hit){
    const region=regionSelection;
    if(!region)return false;
    drag={id:e.pointerId,start:p,original:clone(getPose()),view:rendered,pi:region.pi,region:region.id,
      menuOpen:Boolean(pendingRegion&&!connectionMenu.hidden),moved:false,snap:isSnapEnabled(),anchor:hit?ref(hit.key,hit.j):null};
    canvas.setPointerCapture?.(e.pointerId);requestDraw();return true;
  }
  function finishRegionDrag(d){
    if(d.menuOpen&&pendingRegion)connectionMenu.hidden=false;
    requestDraw();
  }
  function start(e){
    if(!isEnabled()||drag||!rendered||!getPose()||![0,1,2].includes(e.button))return;
    canvas.focus?.({preventScroll:true});e.preventDefault();e.stopPropagation();
    const p=point(e);
    hideJointMenu();clearHover();
    if((e.ctrlKey||e.metaKey)&&(e.button===0||e.button===2)){modifierSelection(e,p);return;}
    if(localOrbitEnabled&&overlay){
      const hit=orbitHit(nearestAt(p));
      if(e.button===0&&hit&&startOrbitDrag(e,p,hit))return;
      const ringHit=!hit?hitRotationGizmo(rendered.gizmo,p):null;
      if(e.button===0&&ringHit&&startRingDrag(e,p,ringHit))return;
      // The unselected skeleton is intentionally not an edit target while
      // rotating. Drag empty/dimmed space to orbit the camera without losing
      // the active branch. Middle/Shift-drag empty space still pans.
      if(e.button===1||e.button===0&&e.shiftKey){
        drag={id:e.pointerId,start:p,pan:[...pan],panning:true};canvas.setPointerCapture?.(e.pointerId);return;
      }
      if(e.button===0&&cameraDrag?.start(e))drag={id:e.pointerId,start:p,camera:true,moved:false};
      return;
    }
    if(e.shiftKey&&e.button===0&&overlay){
      const nearest=nearestAt(p);
      if(nearest.length){
        // A detail point wins a tie with its co-located body anchor.
        const hit=shiftHit(nearest);
        if(showRegion(hit))startRegionDrag(e,p,hit);return;
      }
    }
    if(e.button===0&&!e.shiftKey&&overlay&&multiSelection.size){
      const nearest=nearestAt(p);
      const hit=multiHit(nearest);
      if(hit){startMultiDrag(e,p,hit);return;}
    }
    // Preserve the multi-selection while panning the image, so hidden points
    // can be reached without rebuilding the set.
    if(multiSelection.size&&(e.button===1||e.shiftKey&&e.button===0)){
      drag={id:e.pointerId,start:p,pan:[...pan],panning:true};canvas.setPointerCapture?.(e.pointerId);return;
    }
    // A normal left drag on a highlighted landmark translates the already
    // selected group. Clicking outside it restores individual-point editing.
    if(e.button===0&&overlay&&regionSelection){
      const nearest=nearestAt(p);
      const hit=regionHit(nearest);
      if(hit){startRegionDrag(e,p,hit);return;}
    }
    if(advanced&&wholePerson&&e.button===0&&!e.shiftKey&&!nearestAt(p).length&&cameraDrag?.start(e)){
      drag={id:e.pointerId,start:p,camera:true,moved:false,keepPerson:true};return;
    }
    clearSelection();
    if(e.button===1||e.shiftKey&&e.button===0){
      drag={id:e.pointerId,start:p,pan:[...pan],panning:true};
      canvas.setPointerCapture?.(e.pointerId);return;
    }
    const nearest=overlay?nearestAt(p):[];
    if(!nearest.length){
      if(!placing){selected=null;sync();requestDraw();}
      if(e.button===0&&cameraDrag?.start(e)){
        // Reserve the gesture until release. A plain click still selects
        // nothing and double-click still places a point; minor jitter
        // shouldn't move the camera between the two clicks.
        drag={id:e.pointerId,start:p,camera:true,moved:false};
      }
      return;
    }
    const hit=ordinaryHit(nearest,e.button);
    selectHit(hit);
    drag={id:e.pointerId,start:p,original:clone(getPose()),view:rendered,pi:hit.pi,j:hit.j,key:hit.key,snap:isSnapEnabled(),moved:false};
    if(e.button===2){drag.connect=true;drag.from=hit.point;drag.to=p;status("Drag to another point to connect");}
    canvas.setPointerCapture?.(e.pointerId);requestDraw();
  }
  function move(e){
    if(!isEnabled())return;
    if(!drag){if(rendered)updateHover(e);return;}
    if(drag.id!==e.pointerId)return;
    e.preventDefault();e.stopPropagation();
    const p=point(e),d=drag;
    if(d.camera){
      if(!d.moved&&Math.hypot(p[0]-d.start[0],p[1]-d.start[1])<3)return;
      d.moved=true;cameraDrag.move(e);return;
    }
    if(d.panning){pan=[d.pan[0]+p[0]-d.start[0],d.pan[1]+p[1]-d.start[1]];requestDraw();return;}
    if(d.localOrbit){
      const dx=p[0]-d.start[0],dy=p[1]-d.start[1];
      if(!d.moved&&Math.hypot(dx,dy)<3)return;
      d.moved=true;
      const next=clone(d.original),angles=d.ringGesture?moveRotationRing(d.ringGesture,p):d.roll?{roll:dx*.9}:{yaw:dx*.9,pitch:-dy*.65},result=rotateSelection(next,d.ids,d.pivot,d.geometry,angles);
      if(result.changed&&source&&wholeRotationPivot(d.original,d.ids)&&!next.valhalla_pose.reference_frame)
        next.valhalla_pose.reference_frame={width:d.original.canvas_width,height:d.original.canvas_height};
      d.result=result;draft=result.changed?next:null;requestDraw();return;
    }
    if(d.connect){d.to=p;requestDraw();return;}
    const g=d.view.g,du=(p[0]-d.start[0])/g.sx,dv=(p[1]-d.start[1])/g.sy;
    if(d.multi){
      if(!d.moved&&Math.hypot(p[0]-d.start[0],p[1]-d.start[1])<3)return;
      d.moved=true;
      const next=clone(d.original),delta=translateSelection(next,d.multi,du,dv,d.view.projection,{snap:d.snap,anchor:d.anchor,groundOnly:d.groundOnly});
      draft=delta.some(v=>Math.abs(v)>1e-10)?next:null;
      requestDraw();return;
    }
    if(d.region){
      // A click (including Shift-click) selects only; small pointer jitter
      // should not create a pose edit or close the preset popup.
      if(!d.moved&&Math.hypot(p[0]-d.start[0],p[1]-d.start[1])<3)return;
      d.moved=true;
      if(d.menuOpen)connectionMenu.hidden=true;
      const next=clone(d.original),delta=translateRegion(next,d.pi,d.region,du,dv,d.view.projection,{snap:d.snap,anchor:d.anchor});
      draft=delta.some(v=>Math.abs(v)>1e-10)?next:null;
      requestDraw();return;
    }
    if(!d.moved&&Math.hypot(p[0]-d.start[0],p[1]-d.start[1])<3)return;
    d.moved=true;
    if(!du&&!dv){draft=null;requestDraw();return;}
    draft=clone(d.original);
    if(d.key===CUSTOM)moveFreePoint(draft,d.pi,d.j,du,dv,d.view.az,d.view.el,false,d.view.projection,d.snap);
    else {moveProjectedPoint(draft,d.pi,d.key,d.j,du,dv,d.view.az,d.view.el,d.view.projection,d.snap);if(d.key===BODY&&!constrainDrag(d.original,draft,d.pi,d.j)){draft=null;status("Bone Length Lock · movement outside feasible range");}}
    requestDraw();
  }
  function end(e){
    if(!drag||drag.id!==e.pointerId)return;
    e.stopPropagation();const d=drag,next=draft;drag=null;draft=null;
    if(d.camera){cameraDrag.end(e);if(d.keepPerson&&!d.moved&&e.type==="pointerup"){clearSelection();sync();requestDraw();}return;}
    if(e.type==="lostpointercapture"){if(d.region)finishRegionDrag(d);else requestDraw();return;}
    if(d.localOrbit){
      if((!e.type||e.type==="pointerup")&&next&&commit(next))orbitStatus(d.result);
      else if(d.result?.limited)orbitStatus(d.result);
      requestDraw();return;
    }
    if(d.multi){
      if(next&&commit(next))status(d.multi.length+" points moved · Undo restores group");
      else if(advanced&&d.groundOnly&&!d.moved&&e.type!=="lostpointercapture"){
        const hit=d.view.hits.find(q=>multiId(q)===d.anchor);clearSelection();if(hit)selectHit(hit);requestDraw();
      }else{multiStatus();requestDraw();}return;
    }
    if(d.region){
      if(e.type!=="lostpointercapture"&&next){
        commit(next);status(regionLabel(d.region)+" moved · Undo restores group");
      }
      finishRegionDrag(d);return;
    }
    if(d.connect){
      if(e.type==="lostpointercapture"){requestDraw();return;}
      const p=point(e),hit=nearestAt(p).find(q=>q.pi===d.pi&&ref(q.key,q.j)!==ref(d.key,d.j));
      if(Math.hypot(p[0]-d.start[0],p[1]-d.start[1])>5&&hit){
        try{
          const pose=clone(getPose()),free=[...(d.key===CUSTOM?[d.j]:[]),...(hit.key===CUSTOM?[hit.j]:[])];
          const priority=free.sort((a,b)=>Number(assignmentOptions(pose,d.pi,a).length>0)-Number(assignmentOptions(pose,d.pi,b).length>0));
          if(connectPoints(pose,d.pi,ref(d.key,d.j),ref(hit.key,hit.j))){
            commit(pose);status("Points connected");
            const candidate=priority.find(id=>assignmentOptions(getPose(),d.pi,id).length>0);
            if(candidate!==undefined){
              selected=[d.pi,candidate,CUSTOM];personIndex=d.pi;pointChoice=ref(CUSTOM,candidate);refreshPoints();sync();
              showAssignment(d.pi,candidate);
            }else if(free.length)status(assignmentStatus(getPose(),d.pi,free[0]));
          }else status("Already connected");
        }catch(err){status(err.message);}
      }else{status("Connection cancelled");requestDraw();}
    }else if(next)commit(next);else{
      if(!d.panning&&!d.moved&&d.key!==CUSTOM&&(!e.type||e.type==="pointerup"))openJointMenu(d);
      if(!d.panning&&d.key===CUSTOM&&Math.hypot(...point(e).map((v,i)=>v-d.start[i]))<5){if(!showAssignment(d.pi,d.j)){if(connected(graphRow(getPose(),d.pi),d.j))status(assignmentStatus(getPose(),d.pi,d.j));openJointMenu(d);}}
      requestDraw();
    }
  }
  function doubleClick(e){
    if(!isEnabled()||!rendered||!getPose()||!overlay||e.shiftKey||e.ctrlKey||e.metaKey||e.button!==0&&e.button!==undefined)return;
    canvas.focus?.({preventScroll:true});e.preventDefault();e.stopPropagation();
    if(localOrbitEnabled)return; // no new landmark while rotating
    clearSelection();const p=point(e),g=rendered.g,d=clone(getPose()),u=(p[0]-g.x)/g.sx,v=(p[1]-g.y)/g.sy;
    if(u<0||u>=rendered.projection.width||v<0||v>=rendered.projection.height){status("Double-click inside the pose image");return;}
    try{
      if(placing){
        const [key,j]=choice();
        placeProjectedPoint(d,personIndex,key,j,u,v,rendered.az,rendered.el,rendered.pivotX,rendered.pivotY,rendered.projection,isSnapEnabled());
        selected=[personIndex,j,key];placing=false;commit(d);status("Restored "+pointName(key,j));return;
      }
      if(nearestAt(p).length)return; // avoid accidental duplicates on existing landmarks
      const j=addFreePoint(d,personIndex,u,v,rendered.az,rendered.el,rendered.pivotX,rendered.pivotY,false,rendered.projection,isSnapEnabled());
      selected=[personIndex,j,CUSTOM];pointChoice=ref(CUSTOM,j);commit(d);status("Unconnected point · right-drag to connect");
    }catch(err){status(err.message);}
  }
  canvas.addEventListener("dblclick",doubleClick);
  canvas.addEventListener("pointerdown",start);canvas.addEventListener("pointermove",move);
  canvas.addEventListener("pointerleave",()=>clearHover());
  canvas.addEventListener("pointerup",e=>{end(e);if(isEnabled()&&!drag&&rendered)updateHover(e);});canvas.addEventListener("lostpointercapture",end);
  canvas.addEventListener("pointercancel",e=>{clearHover();if(drag?.id===e.pointerId){const d=drag;drag=null;draft=null;if(d.camera)cameraDrag.end(e);else if(d.region)finishRegionDrag(d);else requestDraw();}});
  canvas.addEventListener("contextmenu",e=>{if(isEnabled()){e.preventDefault();e.stopPropagation();}});
  canvas.addEventListener("wheel",e=>{
    if(!isEnabled())return;e.preventDefault();e.stopPropagation();if(drag)return;
    const next=Math.max(.5,Math.min(20,zoom*Math.exp(-e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?160:1)*.0018)));
    const p=point(e);if(p&&rendered){const ratio=next/zoom;pan=[pan[0]*ratio+(p[0]-rendered.w/2)*(1-ratio),pan[1]*ratio+(p[1]-rendered.h/2-7)*(1-ratio)];}zoom=next;requestDraw();
  },{passive:false});
  return {controls,header,connectionMenu,localOrbit,jointMenu,hideJointMenu,trash,cancelGesture:cancelDrag,dispose(){clearHover(false);closeLibrary?.();closeLibrary=null;cancelDrag();globalThis.window?.removeEventListener?.("keydown",keyboard,true);globalThis.window?.removeEventListener?.("keyup",hoverModifiers,true);},commitPose:commit,selectPerson,getSelectedPerson:()=>personIndex,getHitLocations:()=>rendered?.hits.map(h=>({...h,point:[...h.point]}))||[],undo:undoAction,redo:redoAction,
    reconcileHistory(){if(historyBaseline!==null&&JSON.stringify(getPose())!==historyBaseline){undo=[];redo=[];cancelDrag();clearSelection();historyBaseline=null;}sync(true);},
    mapHistory(fn){undo=undo.map(fn);redo=redo.map(fn);if(historyBaseline!==null)historyBaseline=JSON.stringify(fn(JSON.parse(historyBaseline)));},setVisible,refreshLibrary,sync,getStatus:()=>message.textContent,hasUnconnected(){return overlay&&isEnabled()&&get()?.valhalla_pose?.custom_graph?.some(row=>row.points.some(q=>!connected(row,q.id)));},draw(params){if(!isEnabled())return;sync();const p=params.poseOverride||get();const anatomySelection=regionSelection?{pi:regionSelection.pi,refs:regionRefs(p,regionSelection.pi,regionSelection.id)}:null;rendered=renderInlinePose(canvas,p,{...params,projectionOverride:draft?(drag?.view?.projection||drag?.geometry):null,source,zoom,pan,selected,pointScale:readPointScale(),anatomySelection,multiSelection,orbitSelection:localOrbitEnabled&&orbitIds(p).length>=2?new Set(orbitIds(p)):null,group,overlay,heading,connection:drag?.connect?drag:null,blink:Math.floor(Date.now()/800)%2===0});drawLocalOrbit(p);drawHover();if(jointLocks.size){const ctx=canvas.getContext("2d");ctx.save();ctx.strokeStyle="#9ab8e2";ctx.lineWidth=1.5;for(const h of rendered.hits){if(jointLocks.has(selectionId(h.pi,h.key,h.j))){const n=h.r+5;ctx.strokeRect(h.point[0]-n,h.point[1]-n,n*2,n*2);}}ctx.restore();}positionJointMenu();if(!drag?.region||!drag.moved)placeAssignment(rendered);return rendered;},cancel(){cancelDrag();placing=false;closeMenu();clearSelection();},clearHistory(){cancelDrag();clearSelection();undo=[];redo=[];historyBaseline=null;selected=null;placing=false;sync(true);},setOverlay(value){overlay=Boolean(value);if(!overlay){localOrbitEnabled=false;clearHover();clearSelection();}if(overlayButton)overlayButton.textContent=overlay?"Hide overlay":"Show overlay";requestDraw();}};
}

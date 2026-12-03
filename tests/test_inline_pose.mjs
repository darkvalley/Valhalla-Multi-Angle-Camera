import assert from "node:assert/strict";
import {presetPose,projectPose,posePoint,moveProjectedJoint,fitPoseToImage,poseViewport,presetForReference,desiredFromReference} from "../frontend_21511/v21511/pose_core.js";
import {inlinePosePanel} from "../frontend_21511/v21511/pose_inline.js";
import {configurePoseLibrary,savedPoseRecords} from "../frontend_21511/v21511/pose_library.js";
const tol=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+" != "+b);
for(const [az,el] of [[0,0],[90,0],[180,0],[270,0],[45,30],[315,-30],[90,90]]){
  const pose=presetPose("seated"),before=projectPose(pose,az,el,.4,.6);
  moveProjectedJoint(pose,0,4,23,-12,az,el);
  const after=projectPose(pose,az,el,.4,.6);
  const a=posePoint(before.people[0],4),b=posePoint(after.people[0],4);
  assert(a[2]&&b[2]);tol(b[0]-a[0],23);tol(b[1]-a[1],-12);
}
const p=presetPose("standing"),start=posePoint(p.people[0],4);
moveProjectedJoint(p,0,4,35,0,90,0);
tol(posePoint(p.people[0],4)[0],start[0]);
tol(p.valhalla_pose.depths[0][4],-35);
assert.deepEqual(posePoint(projectPose(p,0,0).people[0],4),start);
const img={naturalWidth:360,naturalHeight:1024};
const fitted=fitPoseToImage(p,img);
assert.equal(fitted.canvas_height,768);assert.equal(fitted.canvas_width,270);
tol(posePoint(fitted.people[0],4)[0]/270,start[0]/768);
tol(posePoint(fitted.people[0],4)[1]/768,start[1]/768);
const rect=poseViewport(320,400,fitted,1,img);tol(rect.width/rect.height,360/1024);
const initial=presetForReference("standing",img),target=desiredFromReference(initial,img);
assert(target.canvas_width>=Math.round(target.canvas_height*.66));
const dx=(target.canvas_width-initial.canvas_width)/2;
for(let j=0;j<18;j++){const a=posePoint(initial.people[0],j),b=posePoint(target.people[0],j);tol(b[0]-a[0],dx);tol(b[1],a[1]);}
console.log("PASS: inverse camera drag at front, side, back, elevation, pivot; exact source-image fit");

const ctx={setTransform(){},save(){},restore(){},clip(){},rect(){},transform(...a){this.matrix=a;},fillRect(){},beginPath(){},closePath(){},arc(){},fill(){},stroke(){},moveTo(){},lineTo(){},strokeText(){},fillText(){},drawImage(...a){this.imageArgs=a;this.drawCalls=(this.drawCalls||0)+1;}};
class E{
  constructor(tag){this.tagName=tag;this.children=[];this.listeners={};this.attributes={};this.value="";this.style={};this.clientWidth=320;this.clientHeight=400;}
  append(...children){for(const c of children){c.parent=this;this.children.push(c);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
  async emit(k,e={}){e.target??=this;e.currentTarget??=this;e.stopPropagation??=()=>{};e.preventDefault??=()=>{};for(const f of this.listeners[k]||[])await f(e);}
  getBoundingClientRect(){return {width:160,height:200,left:12,top:21};} // half-scale Comfy canvas
  getContext(){return ctx;} setPointerCapture(){}
  focus(){document.activeElement=this;}
  showModal(){this.open=true;} close(){this.open=false;void this.emit("close");}
  contains(n){return n===this||this.children.some(c=>c.contains?.(n));}
  click(){if(this.tagName==="a")globalThis.download={filename:this.download,url:this.href};else void this.emit("click");}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
}
const walk=(n,fn)=>fn(n)?n:n.children.map(x=>walk(x,fn)).find(Boolean);
globalThis.document={body:new E("body"),head:new E("head"),createElement:tag=>new E(tag),getElementById:id=>walk(document.head,n=>n.id===id)};
const win=new E("window");
globalThis.window=Object.assign(win,{devicePixelRatio:1,removeEventListener(k,f){this.listeners[k]=(this.listeners[k]||[]).filter(x=>x!==f);}});

const storage=new Map();Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
const records=[];
configurePoseLibrary(async(path,options)=>{
  if(options?.method==="POST"){
    const q=JSON.parse(options.body),record={id:"saved-"+records.length,name:q.name,category:q.category,parent_id:q.parent_id,pose:q.pose};records.push(record);
    return {ok:true,json:async()=>record};
  }
  return {ok:true,json:async()=>({schema_version:1,poses:records})};
});
let enabled=true,source=fitPoseToImage(presetPose(),img),desired=presetPose("seated"),commits=0,snapEnabled=false;
const srcCv=new E("canvas"),dstCv=new E("canvas");
const sourcePanel=inlinePosePanel({canvas:srcCv,source:true,getPose:()=>source,setPose:p=>{source=p;commits++;},requestDraw(){},isEnabled:()=>enabled,isSnapEnabled:()=>snapEnabled});
const desiredPanel=inlinePosePanel({canvas:dstCv,getPose:()=>desired,setPose:p=>{desired=p;commits++;},requestDraw(){},isEnabled:()=>enabled,isSnapEnabled:()=>snapEnabled,copyCurrent:()=>source});
const byLabel=(panel,label)=>walk(panel.controls,e=>e.attributes["aria-label"]===label)||walk(panel.header,e=>e.attributes["aria-label"]===label)||walk(panel.connectionMenu,e=>e.attributes["aria-label"]===label);
const byText=(panel,text)=>walk(panel.controls,e=>e.textContent===text);
function pointer(cv,q,id,extra={}){const r=cv.getBoundingClientRect();return {clientX:r.left+q[0]/2,clientY:r.top+q[1]/2,pointerId:id,...extra};}
let view=sourcePanel.draw({image:img});
assert.equal(ctx.imageArgs[0],img);tol(ctx.imageArgs[3]/ctx.imageArgs[4],360/1024);
let hit=view.hits.find(h=>h.j===4);const sourceBefore=JSON.stringify(source);const desiredBefore=JSON.stringify(desired);
await srcCv.emit("pointerdown",pointer(srcCv,hit.point,1,{button:0}));
await srcCv.emit("pointermove",pointer(srcCv,[hit.point[0]+15,hit.point[1]-8],1));
assert.equal(JSON.stringify(source),sourceBefore,"draft must not alter persisted pose");
await srcCv.emit("pointerup",pointer(srcCv,hit.point,1));
assert.notEqual(JSON.stringify(source),sourceBefore);
assert.equal(JSON.stringify(desired),desiredBefore,"source and desired must remain independent");
await byText(desiredPanel,"Copy current").emit("click");assert.deepEqual(desired,source);
desiredPanel.reconcileHistory();await byText(desiredPanel,"Undo").emit("click");assert.equal(JSON.stringify(desired),desiredBefore);
// Side drag on a separated hand changes only the desired skeleton, and its
// projected location moves by the same screen-plane delta after graph zoom.
view=desiredPanel.draw({az:90,el:0});
hit=view.hits.find(h=>h.j===4);
const before=projectPose(desired,90,0);const snapshot=JSON.stringify(desired);
await dstCv.emit("pointerdown",pointer(dstCv,hit.point,2,{button:0}));
await dstCv.emit("pointermove",pointer(dstCv,[hit.point[0]+10,hit.point[1]-5],2));
assert.equal(JSON.stringify(desired),snapshot);
await dstCv.emit("pointerup",pointer(dstCv,hit.point,2));
assert.notEqual(JSON.stringify(desired),snapshot);
const after=projectPose(desired,90,0);
const changed=after.people[0].pose_keypoints_2d.findIndex((v,i)=>Math.abs(v-before.people[0].pose_keypoints_2d[i])>.001);
assert(changed>=0);const j=Math.floor(changed/3);const a=posePoint(before.people[0],j),b=posePoint(after.people[0],j);
tol(b[0]-a[0],10/view.g.sx);tol(b[1]-a[1],-5/view.g.sy);
const name=byLabel(desiredPanel,"Desired pose name");name.value="Side test";await name.emit("change");
const origCreate=URL.createObjectURL,origRevoke=URL.revokeObjectURL;
let blob;URL.createObjectURL=b=>{blob=b;return "blob:test";};URL.revokeObjectURL=()=>{};
await byText(desiredPanel,"Save pose").emit("click");
const saveDialog=walk(document.body,n=>n.attributes["aria-label"]==="Save pose to library");
assert(saveDialog?.open);assert.equal(walk(saveDialog,n=>n.attributes["aria-label"]==="Library pose name").value,"Side test");
await walk(saveDialog,n=>n.textContent==="Save pose").emit("click");
assert.equal(records.length,1);assert.equal(globalThis.download,undefined,"Save must not download JSON");
assert.equal(savedPoseRecords()[0].name,"Side test");
assert.equal(desired.valhalla_pose.library_ref.id,"saved-0");
await byText(desiredPanel,"Export pose").emit("click");
assert.equal(globalThis.download.filename,"Side test.json");
const exported=JSON.parse(await blob.text());assert.equal(exported.valhalla_pose.library_ref,undefined);
assert.deepEqual(exported.people,desired.people);
const sourceLibrary=byLabel(sourcePanel,"Current pose library");
await sourceLibrary.emit("click");
await new Promise(r=>setImmediate(r));
const libraryDialog=walk(document.body,n=>n.attributes["aria-label"]==="Current pose library");
assert(libraryDialog?.open);
await walk(libraryDialog,n=>n.attributes["aria-label"]==="Load Side test").emit("click");
assert.deepEqual(source,desired);
assert.equal(sourcePanel.controls.hidden,false,"Library load opens pose options");
await byText(sourcePanel,"Save pose").emit("click");
const variantDialog=walk(document.body,n=>n.attributes["aria-label"]==="Save pose to library");
assert.equal(walk(variantDialog,n=>n.attributes["aria-label"]==="Save mode").value,"variant");
assert.equal(walk(variantDialog,n=>n.attributes["aria-label"]==="Library pose name").value,"Side test – variant");
await walk(variantDialog,n=>n.textContent==="Save pose").emit("click");
assert.equal(records[1].parent_id,"saved-0");assert.equal(records.length,2);
const saved=JSON.stringify(desired);enabled=false;
await dstCv.emit("pointerdown",pointer(dstCv,hit.point,3,{button:0}));
await dstCv.emit("pointermove",pointer(dstCv,[hit.point[0]+30,hit.point[1]],3));
await dstCv.emit("pointerup",pointer(dstCv,hit.point,3));
assert.equal(JSON.stringify(desired),saved);
URL.createObjectURL=origCreate;URL.revokeObjectURL=origRevoke;
console.log("PASS: source photo overlay, independent current/desired, camera-scaled projected drag, draft/commit, copy/undo, named JSON library/export, 2D isolation");

{
// Detail editing: upgrade a body-only pose, focus by group, select missing
// landmarks, place in the projected image plane, hide and restore, relative Z.
enabled=true;
desired=presetPose("standing");
desiredPanel.clearHistory();
const group=byLabel(desiredPanel,"Desired pose detail group");
group.value="face_keypoints_2d";await group.emit("change");
await byText(desiredPanel,"Add guide").emit("click");
assert.equal(desired.people[0].face_keypoints_2d.length,210);
assert(desired.people[0].face_keypoints_2d.every((v,i)=>i%3!==2||v===1));
view=desiredPanel.draw({az:90,el:0});
assert.equal(view.hits.filter(h=>h.key==="face_keypoints_2d").length,70,"Face group should isolate all face landmarks");
await byText(desiredPanel,"Focus").emit("click");
view=desiredPanel.draw({az:90,el:0});
const detailKey="face_keypoints_2d",j=8;
const landmark=byLabel(desiredPanel,"Desired landmark");
landmark.value=detailKey+":"+j;await landmark.emit("change");
const z=byLabel(desiredPanel,"Desired point depth");z.value="70";await z.emit("change");
view=desiredPanel.draw({az:90,el:0});
hit=view.hits.find(h=>h.key===detailKey&&h.j===j);
const beforeDetail=projectPose(desired,90,0);
const beforeX=posePoint(desired.people[0],j,detailKey)[0];
await dstCv.emit("pointerdown",pointer(dstCv,hit.point,12,{button:0}));
await dstCv.emit("pointermove",pointer(dstCv,[hit.point[0]+8,hit.point[1]-3],12));
await dstCv.emit("pointerup",pointer(dstCv,hit.point,12));
const projected=projectPose(desired,90,0);
tol(posePoint(desired.people[0],j,detailKey)[0],beforeX);
tol(posePoint(projected.people[0],j,detailKey)[0]-posePoint(beforeDetail.people[0],j,detailKey)[0],8/view.g.sx);
tol(posePoint(projected.people[0],j,detailKey)[1]-posePoint(beforeDetail.people[0],j,detailKey)[1],-3/view.g.sy);
const edited=JSON.stringify(desired);
await byText(desiredPanel,"Undo").emit("click");assert.notEqual(JSON.stringify(desired),edited);
await byText(desiredPanel,"Redo").emit("click");assert.equal(JSON.stringify(desired),edited);
landmark.value=detailKey+":"+j;await landmark.emit("change");
await desiredPanel.trash.emit("click");
assert.equal(posePoint(desired.people[0],j,detailKey)[2],0);
assert(landmark.children.some(o=>o.value===detailKey+":"+j&&o.textContent.includes("missing")));
await byText(desiredPanel,"Fit view").emit("click");
view=desiredPanel.draw({az:90,el:0});
landmark.value=detailKey+":"+j;await landmark.emit("change");
const u=390,v=160;
await dstCv.emit("dblclick",pointer(dstCv,[view.g.x+u*view.g.sx,view.g.y+v*view.g.sy],13,{button:0}));
const placed=posePoint(projectPose(desired,90,0).people[0],j,detailKey);
tol(placed[0],u);tol(placed[1],v);assert.equal(placed[2],1);
const persisted=JSON.stringify(desired);
view=desiredPanel.draw({az:90,el:0});
await dstCv.emit("pointerdown",pointer(dstCv,[120,150],14,{button:1}));
await dstCv.emit("pointermove",pointer(dstCv,[155,180],14));
await dstCv.emit("pointerup",pointer(dstCv,[155,180],14));
const panned=desiredPanel.draw({az:90,el:0});
tol(panned.g.x-view.g.x,35);tol(panned.g.y-view.g.y,30);
assert.equal(JSON.stringify(desired),persisted);
group.value="hand_left_keypoints_2d";await group.emit("change");await byText(desiredPanel,"Add guide").emit("click");
assert.equal(desired.people[0].hand_left_keypoints_2d.length,63);
group.value="foot_right_keypoints_2d";await group.emit("change");await byText(desiredPanel,"Add guide").emit("click");
assert.equal(desired.people[0].foot_right_keypoints_2d.length,9);
view=sourcePanel.draw({image:img});
assert(view.hits.length>0);
await byText(sourcePanel,"Hide overlay").emit("click");assert.equal(sourcePanel.draw({image:img}).hits.length,0);
await byText(sourcePanel,"Show overlay").emit("click");assert(sourcePanel.draw({image:img}).hits.length>0);
console.log("PASS: body-to-full guide, isolated face/hand/foot controls, group focus, side-view detail drag, individual depth, undo/redo, hide and place missing landmark, pan and source overlay toggle");
}

// The point composer is identical in FRONT and DESIRED. The submenu must
// never change the canvases' layout; connection gestures must not move joints.
for(const [panel,cv,isSource] of [[sourcePanel,srcCv,true],[desiredPanel,dstCv,false]]){
  const get=()=>isSource?source:desired;
  if(isSource)source=fitPoseToImage(presetPose(),img);else desired=presetPose();
  panel.clearHistory();
  const grouping=byLabel(panel,(isSource?"Current":"Desired")+" pose detail group");grouping.value="all";await grouping.emit("change");
  const options=byLabel(panel,(isSource?"Current":"Desired")+" pose options");
  if(!panel.controls.hidden)await options.emit("click");
  assert.equal(panel.controls.hidden,true);
  await options.emit("click");assert.equal(panel.controls.hidden,false);
  await options.emit("click");assert.equal(panel.controls.hidden,true);
  const params=isSource?{image:img}:{az:90,el:0};
  let view=panel.draw(params);
  const q=[view.g.x+view.g.width*.25,view.g.y+view.g.height*.33];
  await cv.emit("dblclick",pointer(cv,q,50,{button:0}));
  let row=get().valhalla_pose.custom_graph[0];
  assert.equal(row.points.length,1);assert.equal(row.links.length,0);
  assert(panel.hasUnconnected());
  view=panel.draw(params);
  let floating=view.hits.find(h=>h.key==="custom");assert(floating);
  tol(floating.point[0],q[0]);tol(floating.point[1],q[1]);
  // User starts a right drag at free point and ends at an existing body node.
  const target=view.hits.find(h=>h.key==="pose_keypoints_2d"&&h.j===1);
  assert(target);
  const previous=JSON.stringify(row.points),body=JSON.stringify(get().people[0]);
  await cv.emit("pointerdown",pointer(cv,floating.point,51,{button:2}));
  await cv.emit("pointermove",pointer(cv,target.point,51,{button:2}));
  await cv.emit("pointerup",pointer(cv,target.point,51,{button:2}));
  row=get().valhalla_pose.custom_graph[0];assert.equal(row.links.length,1);
  assert.equal(JSON.stringify(row.points),previous);assert.equal(JSON.stringify(get().people[0]),body);
  assert(!panel.hasUnconnected());
  view=panel.draw(params);floating=view.hits.find(h=>h.key==="custom");
  await cv.emit("pointerdown",pointer(cv,floating.point,52,{button:0}));
  await cv.emit("pointermove",pointer(cv,[floating.point[0]+7,floating.point[1]+4],52));
  await cv.emit("pointerup",pointer(cv,[floating.point[0]+7,floating.point[1]+4],52));
  assert.notEqual(JSON.stringify(get().valhalla_pose.custom_graph[0].points),previous);
  assert.equal(get().valhalla_pose.custom_graph[0].links.length,1);
  assert.equal(panel.trash.hidden,false);
  await panel.trash.emit("click");
  assert.equal(get().valhalla_pose.custom_graph[0].points.length,0);assert.equal(get().valhalla_pose.custom_graph[0].links.length,0);
  await byText(panel,"Undo").emit("click");assert.equal(get().valhalla_pose.custom_graph[0].links.length,1);
}
console.log("PASS: header menus, double-click free points, white blinking state, right-drag connect without movement, projected left-drag, trash and undo in both views");

// Both photo and skeleton are now in the same camera basis. A rear view
// mirrors the flat plane; a side view shows its edge and retains depth.
{
  const {BODY,setPointDepth,pointDepth}=await import("../frontend_21511/v21511/pose_core.js");
  source=fitPoseToImage(presetPose("seated"),img);
  setPointDepth(source,0,BODY,4,50);setPointDepth(source,0,BODY,7,-50);
  sourcePanel.clearHistory();
  let view=sourcePanel.draw({image:img,az:180,el:0});
  assert(ctx.matrix[0]<0,"back reference image must be mirrored by the shared projection");
  const canonical=JSON.stringify(source),q=posePoint(projectPose(source,180,0).people[0],4);
  const h=view.hits.find(p=>p.key===BODY&&p.j===4);tol(h.point[0],view.g.x+q[0]*view.g.sx);
  view=sourcePanel.draw({image:img,az:45,el:30,pivotX:.35,pivotY:.55});
  const m=ctx.matrix,[px,py]=posePoint(source.people[0],4);
  const base=structuredClone(source);setPointDepth(base,0,BODY,4,0);
  const projected=posePoint(projectPose(base,45,30,.35,.55).people[0],4);
  tol(m[0]*px+m[2]*py+m[4],view.g.x+projected[0]*view.g.sx);tol(m[1]*px+m[3]*py+m[5],view.g.y+projected[1]*view.g.sy);
  const calls=ctx.drawCalls;
  view=sourcePanel.draw({image:img,az:90,el:0});
  assert.equal(ctx.drawCalls,calls,"at edge-on, a flat photo should draw only its edge");
  assert.equal(JSON.stringify(source),canonical,"rotation only changes the display");
  const wrist=view.hits.find(p=>p.key===BODY&&p.j===4),before=posePoint(source.people[0],4),z=pointDepth(source,0,BODY,4);
  await srcCv.emit("pointerdown",pointer(srcCv,wrist.point,60,{button:0}));
  await srcCv.emit("pointermove",pointer(srcCv,[wrist.point[0]+7,wrist.point[1]],60));
  await srcCv.emit("pointerup",pointer(srcCv,[wrist.point[0]+7,wrist.point[1]],60));
  tol(posePoint(source.people[0],4)[0],before[0]);
  tol(pointDepth(source,0,BODY,4),z-7/view.g.sx);
  console.log("PASS: Current photo rotates in the same basis as landmarks, side edge, rear mirror, arbitrary pivot, projected Current drag");
}
for(const [panel,cv,isSource] of [[sourcePanel,srcCv,true],[desiredPanel,dstCv,false]]){
  const {BODY,setPointDepth}=await import("../frontend_21511/v21511/pose_core.js");
  const get=()=>isSource?source:desired;
  if(isSource)source=fitPoseToImage(presetPose(),img);else desired=presetPose();
  setPointDepth(get(),0,BODY,4,40);setPointDepth(get(),0,BODY,7,-40);
  panel.clearHistory();
  const kind=isSource?"Current":"Desired",params=isSource?{image:img,az:180}:{az:90,el:0};
  let view=panel.draw(params);
  const wrist=view.hits.find(h=>h.key===BODY&&h.j===4);
  assert(wrist);
  await cv.emit("pointerdown",pointer(cv,wrist.point,61,{button:0}));
  await cv.emit("pointerup",pointer(cv,wrist.point,61));
  const guide=byLabel(panel,kind+" contextual guide");
  assert.deepEqual(guide.children.map(o=>o.value),["hand_right_keypoints_2d"]);
  const q=[view.g.x+view.g.width*.2,view.g.y+view.g.height*.27];
  await cv.emit("dblclick",pointer(cv,q,62,{button:0}));
  view=panel.draw(params);
  const free=view.hits.find(h=>h.key==="custom");assert(free);
  // Both connection directions are supported, including in rotated Current.
  const a=isSource?wrist:free,b=isSource?free:wrist;
  await cv.emit("pointerdown",pointer(cv,a.point,63,{button:2}));
  await cv.emit("pointermove",pointer(cv,b.point,63,{button:2}));
  await cv.emit("pointerup",pointer(cv,b.point,63,{button:2}));
  assert.equal(panel.connectionMenu.hidden,false,"show the small contextual select immediately after connection");
  const assign=byLabel(panel,kind+" assign linked landmark");
  const keys=assign.children.map(o=>o.value).filter(v=>v&&v!=="free");
  assert.equal(keys.length,5);
  assert(keys.every(k=>k.startsWith("hand_right_keypoints_2d:")));
  assert.deepEqual(keys,[1,5,9,13,17].map(j=>"hand_right_keypoints_2d:"+j));
  assert(panel.connectionMenu.style.left.endsWith("px"));
  const old=structuredClone(get().valhalla_pose.custom_graph[0].points[0]),body=JSON.stringify(get().people[0][BODY]);
  assign.value=keys[0];await assign.emit("change");
  assert.equal(panel.connectionMenu.hidden,true);
  assert.deepEqual(posePoint(get().people[0],1,"hand_right_keypoints_2d"),[old.x,old.y,1]);
  assert.equal(JSON.stringify(get().people[0][BODY]),body);
  assert.equal(get().valhalla_pose.custom_graph[0].points.length,0);
  assert(guide.children[0].textContent.includes("19 missing"));
  // After assigning the base in the real dropdown, extending it offers
  // literally one next joint, not the other fingers or the tip.
  view=panel.draw(params);
  const base=view.hits.find(h=>h.key==="hand_right_keypoints_2d"&&h.j===1);
  assert(base);
  const nextPoint=[view.g.x+view.g.width*.13,view.g.y+view.g.height*.12];
  await cv.emit("dblclick",pointer(cv,nextPoint,65,{button:0}));
  view=panel.draw(params);
  const child=view.hits.find(h=>h.key==="custom");assert(child);
  await cv.emit("pointerdown",pointer(cv,child.point,66,{button:2}));
  await cv.emit("pointermove",pointer(cv,base.point,66,{button:2}));
  await cv.emit("pointerup",pointer(cv,base.point,66,{button:2}));
  assert.equal(panel.connectionMenu.hidden,false);
  assert.deepEqual(assign.children.map(o=>o.value).filter(v=>v&&v!=="free"),["hand_right_keypoints_2d:2"]);
  assign.value="hand_right_keypoints_2d:2";await assign.emit("change");
  assert.equal(posePoint(get().people[0],2,"hand_right_keypoints_2d")[2],1);
  // Undo the assignment, connection and point creation, then undo the base.
  for(let n=0;n<3;n++)await byText(panel,"Undo").emit("click");
  await byText(panel,"Undo").emit("click");
  assert(get().valhalla_pose.custom_graph[0].points.length===1);
  view=panel.draw(params);
  const f=view.hits.find(h=>h.key==="custom");assert(f);
  await cv.emit("pointerdown",pointer(cv,f.point,64,{button:0}));
  await cv.emit("pointerup",pointer(cv,f.point,64));
  assert.equal(panel.connectionMenu.hidden,false,"old linked free points remain assignable on click");
  assign.value="free";await assign.emit("change");
  assert.equal(panel.connectionMenu.hidden,true);
  assert.equal(get().valhalla_pose.custom_graph[0].points.length,1);
}
console.log("PASS: immediate anatomically filtered dropdown in both views; assigning standard landmark, only missing guide, both link directions, undo, old linked points, keep free");

// Actual Shift-click selects a local body region rather than panning.
// A hand preset creates all 21 editable points and is one undo operation.
for(const [panel,cv,isSource] of [[sourcePanel,srcCv,true],[desiredPanel,dstCv,false]]){
  const {applyRegionPreset}=await import("../frontend_21511/v21511/pose_presets.js");
  const kind=isSource?"Current":"Desired",get=()=>isSource?source:desired;
  if(isSource)source=presetPose("standing");else desired=presetPose("standing");
  panel.clearHistory();
  let view=panel.draw({az:0,sketch:true,sketchProfiles:{0:{width:75,color:"#78bbe8"}}});
  const wrist=view.hits.find(h=>h.key==="pose_keypoints_2d"&&h.j===4);
  const old=JSON.stringify(get());
  await cv.emit("pointerdown",pointer(cv,wrist.point,101,{button:0,shiftKey:true}));
  await cv.emit("pointerup",pointer(cv,wrist.point,101,{button:0,shiftKey:true}));
  assert.equal(panel.connectionMenu.hidden,false);assert.equal(JSON.stringify(get()),old);
  const menu=byLabel(panel,kind+" anatomical preset");
  assert(menu.children.some(o=>o.value==="peace"));
  menu.value="open";await menu.emit("change");
  assert.equal(get().people[0].hand_right_keypoints_2d.length,63);
  view=panel.draw({az:0,sketch:true,sketchProfiles:{0:{width:170,color:"#ef9ca9"}}});
  assert(view.hits.filter(h=>h.regionSelected&&h.key==="hand_right_keypoints_2d").length===21);
  const finger=view.hits.find(h=>h.key==="hand_right_keypoints_2d"&&h.j===8);
  await cv.emit("pointerdown",pointer(cv,finger.point,102,{button:0,shiftKey:true}));
  await cv.emit("pointerup",pointer(cv,finger.point,102,{button:0,shiftKey:true}));
  const handSnapshot=JSON.stringify(get());
  menu.value="fist";await menu.emit("change");assert.notEqual(JSON.stringify(get()),handSnapshot);
  assert.deepEqual(get().people[0].pose_keypoints_2d,JSON.parse(handSnapshot).people[0].pose_keypoints_2d);
  await byText(panel,"Undo").emit("click");assert.equal(JSON.stringify(get()),handSnapshot);
  view=panel.draw({az:0});
  const elbow=view.hits.find(h=>h.key==="pose_keypoints_2d"&&h.j===3);
  await cv.emit("pointerdown",pointer(cv,elbow.point,103,{button:0,shiftKey:true}));
  await cv.emit("pointerup",pointer(cv,elbow.point,103,{button:0,shiftKey:true}));
  assert(menu.children.some(o=>o.value==="raised"));assert(!menu.children.some(o=>o.value==="fist"));
  menu.value="raised";await menu.emit("change");
  assert.notDeepEqual(get().people[0].pose_keypoints_2d,JSON.parse(handSnapshot).people[0].pose_keypoints_2d);
  view=panel.draw({az:0});
  const knee=view.hits.find(h=>h.key==="pose_keypoints_2d"&&h.j===9);
  await cv.emit("pointerdown",pointer(cv,knee.point,104,{button:0,shiftKey:true}));
  await cv.emit("pointerup",pointer(cv,knee.point,104,{button:0,shiftKey:true}));
  assert(menu.children.some(o=>o.value==="seated"));assert(!menu.children.some(o=>o.value==="hip"));
  menu.value="seated";await menu.emit("change");
  view=panel.draw({az:0});
  assert(view.hits.some(h=>h.regionSelected&&h.j===9));
  // Shift on empty space retains pan; group selection is cleared.
  const snapshot=JSON.stringify(get()),point=[view.g.x+1,view.g.y+1];
  await cv.emit("pointerdown",pointer(cv,point,105,{button:0,shiftKey:true}));
  await cv.emit("pointermove",pointer(cv,[point[0]+22,point[1]+13],105,{button:0,shiftKey:true}));
  await cv.emit("pointerup",pointer(cv,[point[0]+22,point[1]+13],105,{button:0,shiftKey:true}));
  const panned=panel.draw({az:0});tol(panned.g.x-view.g.x,22);tol(panned.g.y-view.g.y,13);
  assert.equal(JSON.stringify(get()),snapshot);
  assert.equal(panel.connectionMenu.hidden,true);
}
console.log("PASS: actual Shift-click hand/finger, arm and leg selection, scoped preset menu, complete hand highlight, undo and empty-space pan; sketch overlays in both editors");

// Both panels must move an already highlighted region, not only the joint
// under the pointer. The draft stays local until release; one Undo restores it.
for(const [panel,cv,isSource] of [[sourcePanel,srcCv,true],[desiredPanel,dstCv,false]]){
  const {BODY,setPointDepth,pointDepth}=await import("../frontend_21511/v21511/pose_core.js");
  const {applyRegionPreset,regionRefs,translateRegion}=await import("../frontend_21511/v21511/pose_presets.js");
  const {addFreePoint,connectPoints,graphRow}=await import("../frontend_21511/v21511/pose_graph.js");
  const get=()=>isSource?source:desired;
  if(isSource)source=fitPoseToImage(presetPose("standing"),img);else desired=presetPose("standing");
  const p=get();setPointDepth(p,0,BODY,3,40);setPointDepth(p,0,BODY,4,50);setPointDepth(p,0,BODY,6,-45);setPointDepth(p,0,BODY,7,-50);
  applyRegionPreset(p,0,"right_hand","open");
  const q=posePoint(p.people[0],8,"hand_right_keypoints_2d");
  const c=addFreePoint(p,0,q[0]+3,q[1]+4,0,0,.5,.5,true);
  connectPoints(p,0,"custom:"+c,"hand_right_keypoints_2d:8");
  panel.clearHistory();
  // Current at oblique view with an image, Desired at side-on.
  const params=isSource?{image:img,az:35,el:15}:{az:90,el:0};
  let view=panel.draw(params);
  const elbow=view.hits.find(h=>h.key===BODY&&h.j===3);assert(elbow);
  const unchanged=JSON.stringify(get()),startCommits=commits;
  await cv.emit("pointerdown",pointer(cv,elbow.point,110,{button:0,shiftKey:true}));
  // A shift-click with tiny jitter is purely a selection.
  await cv.emit("pointermove",pointer(cv,[elbow.point[0]+1,elbow.point[1]],110,{button:0,shiftKey:true}));
  await cv.emit("pointerup",pointer(cv,elbow.point,110,{button:0,shiftKey:true}));
  assert.equal(JSON.stringify(get()),unchanged);assert.equal(commits,startCommits);
  view=panel.draw(params);
  assert(view.hits.some(h=>h.regionSelected&&h.j===3&&h.key===BODY));
  const member=view.hits.find(h=>h.regionSelected&&h.key===BODY&&h.j===3);
  assert(member);
  const expected=structuredClone(get()),other=JSON.stringify(isSource?desired:source);
  await cv.emit("pointerdown",pointer(cv,member.point,111,{button:0}));
  const moved=[member.point[0]-7,member.point[1]-9];
  const d=translateRegion(expected,0,"right_arm",-7/view.g.sx,-9/view.g.sy,view.projection);
  assert(d.some(x=>Math.abs(x)>1e-8));
  await cv.emit("pointermove",pointer(cv,moved,111,{button:0}));
  assert.equal(JSON.stringify(get()),unchanged,"draft must not alter stored pose");
  assert(panel.connectionMenu.hidden,"popup must not obstruct group drag");
  const preview=panel.draw(params);
  assert(preview.hits.some(h=>h.regionSelected&&h.j===3&&h.key===BODY));
  await cv.emit("pointerup",pointer(cv,moved,111,{button:0}));
  assert.equal(commits,startCommits+1,"one group drag, one commit");
  assert.deepEqual(get(),expected);
  assert.equal(JSON.stringify(isSource?desired:source),other,"other panel unaffected");
  assert.equal(panel.connectionMenu.hidden,false,"preset popup restored after movement");
  view=panel.draw(params);
  assert(view.hits.some(h=>h.regionSelected&&h.j===3&&h.key===BODY),"group stays selected");
  const selected=view.hits.find(h=>h.regionSelected&&h.j===3&&h.key===BODY);
  const persisted=JSON.stringify(get());
  await cv.emit("pointerdown",pointer(cv,selected.point,112,{button:0}));
  await cv.emit("pointermove",pointer(cv,[selected.point[0]+6,selected.point[1]-5],112,{button:0}));
  await cv.emit("pointercancel",pointer(cv,selected.point,112));
  assert.equal(JSON.stringify(get()),persisted);assert.equal(commits,startCommits+1);
  assert.equal(panel.connectionMenu.hidden,false);
  await byText(panel,"Undo").emit("click");assert.equal(JSON.stringify(get()),unchanged);
  await byText(panel,"Redo").emit("click");assert.deepEqual(get(),expected);

  // Shift-drag immediately selects and translates in a single gesture.
  view=panel.draw(params);const h=view.hits.find(h=>h.key===BODY&&h.j===3);
  assert(h);
  const shifted=structuredClone(get());translateRegion(shifted,0,"right_arm",-6/view.g.sx,-5/view.g.sy,view.projection);
  await cv.emit("pointerdown",pointer(cv,h.point,113,{button:0,shiftKey:true}));
  await cv.emit("pointermove",pointer(cv,[h.point[0]-6,h.point[1]-5],113,{button:0,shiftKey:true}));
  await cv.emit("pointerup",pointer(cv,[h.point[0]-6,h.point[1]-5],113,{button:0,shiftKey:true}));
  assert.deepEqual(get(),shifted);
  // A click on empty space clears highlighting and closes the region menu.
  view=panel.draw(params);const empty=[view.g.x+1,view.g.y+1];
  await cv.emit("pointerdown",pointer(cv,empty,114,{button:0}));
  await cv.emit("pointerup",pointer(cv,empty,114,{button:0}));
  assert(!panel.draw(params).hits.some(h=>h.regionSelected));
  assert(panel.connectionMenu.hidden);
}
console.log("PASS: group drag in Current and Desired, direct Shift-drag, highlighted retention, one undo/redo, cancel, popup visibility and independent panels");

// Multi-selection gestures are exercised against the real panel pointer
// handlers in both Current and Desired. Selection itself never serializes.
{
  const {BODY,EXTRAS,addDetailGuide}=await import("../frontend_21511/v21511/pose_core.js");
  const {selectionId,distalSelection,translateSelection}=await import("../frontend_21511/v21511/pose_selection.js");
  const {groundY}=await import("../frontend_21511/v21511/pose_ground.js");
  const equalSet=(got,want)=>assert.deepEqual(new Set(got),new Set(want));
  enabled=true;snapEnabled=false;
  for(const [panel,cv,isSource] of [[sourcePanel,srcCv,true],[desiredPanel,dstCv,false]]){
    const p=presetPose("standing");for(const [key] of EXTRAS)addDetailGuide(p,0,key);
    if(isSource)source=p;else desired=p;
    const get=()=>isSource?source:desired;
    panel.clearHistory();
    const group=byLabel(panel,(isSource?"Current":"Desired")+" pose detail group");group.value="all";await group.emit("change");
    await byText(panel,"Fit view").emit("click");
    let id=170;
    const view=()=>panel.draw({az:0,el:0,grid:true});
    const selectedIds=()=>view().hits.filter(q=>q.multiSelected).map(q=>selectionId(q.pi,q.key,q.j));
    async function select(j,button=0,key=BODY){
      const h=view().hits.find(q=>q.j===j&&q.key===key);assert(h);
      const pointerId=id++,evt=pointer(cv,h.point,pointerId,{button,ctrlKey:true});
      await cv.emit("pointerdown",evt);await cv.emit("pointerup",evt);
    }
    const original=structuredClone(get()),other=JSON.stringify(isSource?desired:source),n=commits;
    const hips=[selectionId(0,BODY,8),selectionId(0,BODY,11)];
    await select(8);await select(11);equalSet(selectedIds(),hips);
    assert.deepEqual(get(),original);assert.equal(commits,n);
    await select(8);equalSet(selectedIds(),[hips[1]]);
    await select(8);equalSet(selectedIds(),hips);
    let v=view(),h=v.hits.find(q=>q.key===BODY&&q.j===11);
    const expected=structuredClone(get()),du=15/v.g.sx,dv=-10/v.g.sy;
    translateSelection(expected,hips,du,dv,v.projection,{snap:false,anchor:hips[1]});
    let pointerId=id++,end=[h.point[0]+15,h.point[1]-10];
    await cv.emit("pointerdown",pointer(cv,h.point,pointerId,{button:0}));
    await cv.emit("pointermove",pointer(cv,[h.point[0]+7,h.point[1]-4],pointerId));
    await cv.emit("pointermove",pointer(cv,end,pointerId));assert.deepEqual(get(),original);
    await cv.emit("pointerup",pointer(cv,end,pointerId));
    assert.deepEqual(get(),expected);assert.equal(commits,n+1);equalSet(selectedIds(),hips);
    await cv.emit("keydown",{key:"z",ctrlKey:true});assert.deepEqual(get(),original);
    equalSet(selectedIds(),hips);
    await cv.emit("keydown",{key:"y",ctrlKey:true});assert.deepEqual(get(),expected);
    assert.equal(JSON.stringify(isSource?desired:source),other);
    await cv.emit("keydown",{key:"Escape"});assert.deepEqual(selectedIds(),[]);
    // Branch selection starts at the clicked elbow; all present fingers,
    // but no shoulder. Ctrl+right-click adds the next anatomical branch.
    const beforeBranches=structuredClone(get()),beforeCommits=commits;
    await select(3,2);
    const arm=distalSelection(get(),0,BODY,3);
    equalSet(selectedIds(),arm);
    assert(!selectedIds().includes(selectionId(0,BODY,2)));
    await select(9,2);
    const leg=distalSelection(get(),0,BODY,9),branch=[...arm,...leg];equalSet(selectedIds(),branch);
    assert.equal(commits,beforeCommits);assert.deepEqual(get(),beforeBranches);
    assert(panel.connectionMenu.hidden,"Ctrl+right click must not open connect or region-preset popup");
    snapEnabled=true;v=view();h=v.hits.find(q=>q.key===BODY&&q.j===9);pointerId=id++;
    end=[h.point[0]+7,h.point[1]+180];
    const bounded=structuredClone(get()),delta=translateSelection(bounded,branch,7/v.g.sx,180/v.g.sy,v.projection,{snap:true,anchor:selectionId(0,BODY,9)});
    assert(delta[1]>0);
    await cv.emit("pointerdown",pointer(cv,h.point,pointerId,{button:0}));
    await cv.emit("pointermove",pointer(cv,end,pointerId));await cv.emit("pointerup",pointer(cv,end,pointerId));
    assert.deepEqual(get(),bounded);assert.equal(commits,beforeCommits+1);
    equalSet(selectedIds(),branch);
    await cv.emit("keydown",{key:"z",ctrlKey:true});assert.deepEqual(get(),beforeBranches);
    // Cancelled group drag changes neither pose nor selection nor history.
    v=view();h=v.hits.find(q=>q.key===BODY&&q.j===3);pointerId=id++;
    await cv.emit("pointerdown",pointer(cv,h.point,pointerId,{button:0}));
    await cv.emit("pointermove",pointer(cv,[h.point[0]+10,h.point[1]-10],pointerId));
    await cv.emit("pointercancel",pointer(cv,h.point,pointerId));
    assert.deepEqual(get(),beforeBranches);equalSet(selectedIds(),branch);
    await cv.emit("keydown",{key:"Escape"});assert.deepEqual(selectedIds(),[]);
    snapEnabled=false;
  }
}
console.log("PASS: Ctrl+left toggle, Ctrl+right distal branches, both pose panels, persistent highlighting, one rigid group drag/undo/redo, no accidental connection and cancel");

// The actual window-capture handlers must target only the focused panel.
// Host workflow shortcuts run only if our event was not stopped.
{
  enabled=true;source=presetPose("standing");desired=presetPose("standing");
  sourcePanel.clearHistory();desiredPanel.clearHistory();snapEnabled=true;
  const {BODY}=await import("../frontend_21511/v21511/pose_core.js");
  const {groundY,gridStep}=await import("../frontend_21511/v21511/pose_ground.js");
  const base=structuredClone(desired),unchangedSource=structuredClone(source);
  const localDrag=async(panel,cv,idx,dx,dy,id,event="pointerup")=>{
    const v=panel.draw({grid:true,az:0,el:0}),h=v.hits.find(q=>q.key===BODY&&q.j===idx);
    assert(h);const q=[h.point[0]+dx*v.g.sx,h.point[1]+dy*v.g.sy];
    await cv.emit("pointerdown",pointer(cv,h.point,id,{button:0}));
    // Multiple pointermove events still make just one undo entry.
    await cv.emit("pointermove",pointer(cv,[(q[0]+h.point[0])/2,(q[1]+h.point[1])/2],id));
    await cv.emit("pointermove",pointer(cv,q,id));
    await cv.emit(event,pointer(cv,q,id,{type:event}));
  };
  await byText(desiredPanel,"Fit view").emit("click");
  await localDrag(desiredPanel,dstCv,4,43,-35,150);
  const first=structuredClone(desired);
  assert.notDeepEqual(first,base);
  const wrist=posePoint(first.people[0],4),step=gridStep(first);
  tol((wrist[0]-first.canvas_width/2)/step,Math.round((wrist[0]-first.canvas_width/2)/step));
  await localDrag(desiredPanel,dstCv,13,0,500,151);
  const second=structuredClone(desired);assert.equal(posePoint(second.people[0],13)[1],groundY(second));
  const beforeNoops=commits;
  await localDrag(desiredPanel,dstCv,13,0,500,152);
  await localDrag(desiredPanel,dstCv,4,50,35,153,"pointercancel");
  await localDrag(desiredPanel,dstCv,4,50,35,154,"lostpointercapture");
  assert.deepEqual(desired,second);
  assert.equal(commits,beforeNoops);
  assert.equal(document.activeElement,dstCv);
  let hostCalls=0;
  async function key(key,extra={}){
    let stopped=false;const e={key,ctrlKey:true,target:document.activeElement,preventDefault(){},stopPropagation(){stopped=true;},stopImmediatePropagation(){stopped=true;},...extra};
    // Simulate DOM order: window capture, then document's workflow shortcut.
    for(const f of window.listeners.keydown||[]){await f(e);if(stopped)break;}
    if(!stopped)hostCalls++;
  }
  await key("z");assert.deepEqual(desired,first);
  await key("z",{repeat:true});assert.deepEqual(desired,first);
  await key("z");assert.deepEqual(desired,base);
  await key("z");assert.deepEqual(desired,base);assert.equal(hostCalls,0);
  await key("y");assert.deepEqual(desired,first);
  await key("z",{shiftKey:true});assert.deepEqual(desired,second);
  assert.deepEqual(source,unchangedSource);
  await byText(sourcePanel,"Fit view").emit("click");await localDrag(sourcePanel,srcCv,4,40,-30,155);
  assert.notDeepEqual(source,unchangedSource);await key("z");assert.deepEqual(source,unchangedSource);assert.deepEqual(desired,second);
  document.activeElement=document.body;await key("z");assert.equal(hostCalls,1);
  // Input text uses browser-native undo while preventing graph undo.
  document.activeElement=byLabel(desiredPanel,"Desired pose name");await key("z");assert.equal(hostCalls,1);assert.deepEqual(desired,second);
  const registered=window.listeners.keydown.length;desiredPanel.dispose();sourcePanel.dispose();
  assert.equal(window.listeners.keydown.length,registered-2);
}
console.log("PASS: actual inline pointer and keyboard capture handlers, one gesture per undo, no-op/cancel handling, redo, focus and workflow isolation");

// The buttons are shared by all three panels and the maximized live editor.
{
  const {BODY,EXTRAS,addDetailGuide,normalizePose}=await import("../frontend_21511/v21511/pose_core.js");
  const {CUSTOM,addFreePoint}=await import("../frontend_21511/v21511/pose_graph.js");
  const {poseSelection,splitSelection,landmarkXYZ}=await import("../frontend_21511/v21511/pose_selection.js");
  const {groundY}=await import("../frontend_21511/v21511/pose_ground.js");
  for(const mode of ["source","desired","advanced"]){
    let model=presetPose("kneeling"),writes=0;
    for(const [key] of EXTRAS)addDetailGuide(model,0,key);
    addFreePoint(model,0,400,720);model=normalizePose(model);
    const original=structuredClone(model),cv=new E("canvas");
    const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true,isSnapEnabled:()=>false});
    const ids=poseSelection(model),xyz=p=>ids.map(id=>{const {pi,key,j}=splitSelection(id);return landmarkXYZ(p,pi,key,j);});
    const before=xyz(original);
    const group=byLabel(panel,(mode==="source"?"Current":mode==="advanced"?"Composer":"Desired")+" pose detail group");
    panel.draw({az:48,el:-18,grid:false});
    group.value=BODY;await group.emit("change");
    await byText(panel,"Ground").emit("click");
    assert.equal(writes,1);const after=xyz(model),delta=groundY(model)-Math.max(...before.map(q=>q[1]));
    assert(delta>0);assert.equal(Math.max(...after.map(q=>q[1])),groundY(model));
    after.forEach((q,i)=>{tol(q[0],before[i][0]);tol(q[1],before[i][1]+delta);tol(q[2],before[i][2]);});
    const grounded=structuredClone(model);
    await byText(panel,"Ground").emit("click");assert.equal(writes,1);
    await byText(panel,"Undo").emit("click");assert.deepEqual(model,original);
    await byText(panel,"Redo").emit("click");assert.deepEqual(model,grounded);
    if(mode==="source")panel.setOverlay(false);
    await byText(panel,"Select all").emit("click");assert.equal(group.value,"all");
    let v=panel.draw({az:0,el:0,grid:true});
    assert.equal(v.hits.filter(q=>q.multiSelected).length,ids.length);
    assert(v.hits.some(q=>q.key===CUSTOM&&q.multiSelected));
    assert.equal(document.activeElement,cv);
    const h=v.hits.find(q=>q.key===BODY&&q.j===1),end=[h.point[0]+10,h.point[1]];
    await cv.emit("pointerdown",pointer(cv,h.point,800,{button:0}));
    await cv.emit("pointermove",pointer(cv,end,800));
    await cv.emit("pointerup",pointer(cv,end,800));
    assert.equal(writes,4);
    xyz(model).forEach((q,i)=>{tol(q[0],after[i][0]+10/v.g.sx);tol(q[1],after[i][1]);tol(q[2],after[i][2]);});
    await cv.emit("keydown",{key:"z",ctrlKey:true});assert.deepEqual(model,grounded);
    await cv.emit("keydown",{key:"Escape"});v=panel.draw({});assert.equal(v.hits.filter(q=>q.multiSelected).length,0);
    panel.dispose();
  }
}
console.log("PASS: Ground and Select all buttons in Current, Desired and Advanced; hidden-grid/detail/filter independence, rigid drag, no-op history and undo/redo");

// Library UI: saved cards in ordinary categories, Favorites, metadata,
// edit/overwrite, confirmation, and failure handling use the same dialog.
{
  const {openPoseLibrary,openSavePoseDialog}=await import("../frontend_21511/v21511/pose_library.js");
  const {poseWithRecord}=await import("../frontend_21511/v21511/pose_catalog.js");
  let db=[{id:"mine",name:"Standing 2",category:"My poses",pose:presetPose(),description:"",tags:[]}],fav=[],fail=false;
  configurePoseLibrary(async(path,options)=>{
    if(options?.method!=="POST")return {ok:true,json:async()=>({schema_version:1,poses:structuredClone(db),favorites:[...fav]})};
    const q=JSON.parse(options.body),record=db.find(r=>r.id===q.id);
    if(fail)return {ok:false,json:async()=>({error:"Disk full"})};
    if(q.action==="update"){Object.assign(record,q);delete record.action;return {ok:true,json:async()=>structuredClone(record)};}
    if(q.action==="favorite"){fav=fav.filter(i=>i!==q.id);if(q.favorite)fav.push(q.id);return {ok:true,json:async()=>({id:q.id,favorite:q.favorite})};}
    if(q.action==="delete"){db=db.filter(r=>r.id!==q.id);fav=fav.filter(i=>i!==q.id);return {ok:true,json:async()=>({id:q.id,deleted:true})};}
    throw Error("Unexpected request");
  });
  const dialog=label=>walk(document.body,n=>n.tagName==="dialog"&&n.attributes["aria-label"]===label);
  const label=(d,l)=>walk(d,n=>n.attributes["aria-label"]===l);
  const text=(d,t)=>walk(d,n=>n.textContent===t);
  const click=async(d,t)=>text(d,t).emit("click");
  let loaded;const close=openPoseLibrary({title:"Management test",onLoad:r=>{loaded=r;}});
  await new Promise(r=>setImmediate(r));
  const d=dialog("Management test");
  await click(d,"Partner poses");assert(label(d,"Load Partner · cradle carry"));
  assert(label(d,"Load Partner · cradling the head"));
  assert(label(d,"Load Partner · kiss, hand at neck"));
  await click(d,"Sexy poses");assert(label(d,"Load Glamour · S-curve stance"));
  await click(d,"Fashion & portraits");assert(label(d,"Load Runway · final stance"));
  await click(d,"Fitness & yoga");assert(label(d,"Load Yoga · Chair / Utkatasana"));
  await click(d,"Acrobatics & balance");assert(label(d,"Load Acro duo · front bird"));
  await click(d,"Sports & athletics");assert(label(d,"Load Basketball · jump shot"));
  const catalogSearch=label(d,"Search poses");
  catalogSearch.value="basketball";await catalogSearch.emit("input");
  assert(label(d,"Load Basketball · jump shot"));assert(!label(d,"Load Tennis · forehand"));
  catalogSearch.value="";await catalogSearch.emit("input");
  await click(d,"All");assert(label(d,"Load Standing 2"));
  await click(d,"Next");assert(!label(d,"Load Standing 2"));
  await click(d,"Previous");assert(label(d,"Load Standing 2"));
  await click(d,"My poses");assert(label(d,"Load Standing 2"));
  assert(label(d,"Load Standing 2").parent.className.includes("vpl-saved"));
  await label(d,"Edit Standing 2").emit("click");let edit=dialog("Edit pose metadata");
  label(edit,"Library category").value="Standing";label(edit,"Pose description").value="Relaxed portrait";
  label(edit,"Pose tags").value="model, front";
  const original=JSON.stringify(db[0].pose);
  await click(edit,"Save changes");assert.equal(db[0].category,"Standing");assert.equal(JSON.stringify(db[0].pose),original);
  assert(label(d,"Load Standing 2"));await click(d,"Standing");
  assert(label(d,"Load Standing 2"));assert(label(d,"Load Standing · relaxed"));
  assert(!label(d,"Load Standing · relaxed").parent.className.includes("vpl-saved"));
  const search=label(d,"Search poses");search.value="portrait";await search.emit("input");assert(label(d,"Load Standing 2"));assert(!label(d,"Load Standing · relaxed"));
  search.value="model";await search.emit("input");assert(label(d,"Load Standing 2"));
  search.value="";await search.emit("input");
  await label(d,"Favorite: Standing 2").emit("click");await new Promise(r=>setImmediate(r));
  await label(d,"Favorite: Standing · relaxed").emit("click");await new Promise(r=>setImmediate(r));
  await click(d,"Favorites");assert(label(d,"Load Standing 2"));assert(label(d,"Load Standing · relaxed"));
  assert(!label(d,"Edit Standing · relaxed"));assert(!label(d,"Delete Standing · relaxed"));
  // Pencil can load the actual geometry, still defaulting to a new variant.
  await label(d,"Edit Standing 2").emit("click");edit=dialog("Edit pose metadata");
  await click(edit,"Load to edit pose");assert.equal(loaded.id,"mine");assert(!dialog("Management test"));
  const p=poseWithRecord(loaded);p.people[0].pose_keypoints_2d[0]+=10;
  openSavePoseDialog({pose:p,onSaved:r=>{loaded=r;}});
  const save=dialog("Save pose to library"),mode=label(save,"Save mode");assert.equal(mode.value,"variant");
  mode.value="update";await mode.emit("change");assert.equal(label(save,"Library pose name").value,"Standing 2");
  await click(save,"Save pose");assert.equal(db.length,1);assert.equal(db[0].id,"mine");assert.notEqual(JSON.stringify(db[0].pose),original);
  const dismiss=openPoseLibrary({title:"Delete test",onLoad(){}});await new Promise(r=>setImmediate(r));
  const dd=dialog("Delete test");await click(dd,"Favorites");assert(label(dd,"Load Standing 2"));
  await label(dd,"Delete Standing 2").emit("click");await click(dialog("Delete saved pose"),"Cancel");assert.equal(db.length,1);
  await label(dd,"Delete Standing 2").emit("click");fail=true;const deletion=dialog("Delete saved pose");await click(deletion,"Delete pose");assert(deletion.open);assert.equal(db.length,1);
  fail=false;await click(deletion,"Delete pose");assert.equal(db.length,0);assert(!label(dd,"Load Standing 2"));assert(label(dd,"Load Standing · relaxed"));
  dismiss();close();
}
console.log("PASS: library management cards, categories, gold border, description and tag search, favorites for both sources, pencil, explicit original overwrite, confirmed deletion and API failure");

// Every editor uses the same rendering, pick radius, hover point and slider.
{
  const {BODY,EXTRAS,addDetailGuide,normalizePose}=await import("../frontend_21511/v21511/pose_core.js");
  const {CUSTOM,addFreePoint}=await import("../frontend_21511/v21511/pose_graph.js");
  let scale=1;
  for(const mode of ["source","desired","advanced"]){
    let model=presetPose("standing"),writes=0,drawRequests=0;
    for(const [key] of EXTRAS)addDetailGuide(model,0,key);
    addFreePoint(model,0,110,220);model=normalizePose(model);
    const original=structuredClone(model),cv=new E("canvas"),kind=mode==="source"?"Current":mode==="advanced"?"Composer":"Desired";
    const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){drawRequests++;},isEnabled:()=>true,getPointScale:()=>scale,setPointScale:v=>{scale=v;}});
    scale=1;let v=panel.draw({az:0,el:0});
    const slider=byLabel(panel,kind+" point size");
    assert.equal(slider.type,"range");assert.equal(slider.value,"100");
    const sizes=v.hits.map(h=>h.r);
    slider.value="250";await slider.emit("input");v=panel.draw({az:0,el:0});
    assert.equal(scale,2.5);
    v.hits.forEach((h,i)=>tol(h.r,sizes[i]*2.5));
    assert.deepEqual(model,original);assert.equal(writes,0);assert(byText(panel,"Undo").disabled);
    // Hover includes hand, face, foot, custom and body groups.
    const group=byLabel(panel,kind+" pose detail group");
    for(const key of [BODY,...EXTRAS.map(([k])=>k),"all"]){
      group.value=key;await group.emit("change");v=panel.draw({az:0,el:0});
      const hit=v.hits.find(h=>h.key===(key==="all"?CUSTOM:key));
      assert(hit,key);
      await cv.emit("pointermove",pointer(cv,hit.point,30));
      v=panel.draw({az:0,el:0});assert(v.hovered);assert.equal(cv.style.cursor,"grab");
      const picked=v.hovered;
      await cv.emit("pointerdown",pointer(cv,hit.point,30,{button:0}));
      assert.equal(byLabel(panel,kind+" landmark").value,picked.key+":"+picked.j);
      await cv.emit("pointercancel",pointer(cv,hit.point,30));
      v=panel.draw({az:0,el:0});assert.equal(v.hovered,null);
    }
    const custom=v.hits.find(h=>h.key===CUSTOM);
    await cv.emit("pointermove",pointer(cv,[custom.point[0]+12,custom.point[1]],42));
    v=panel.draw({az:0,el:0});assert.equal(v.hovered?.key,CUSTOM,"enlarged hit radius");
    await cv.emit("pointerleave");v=panel.draw({az:0,el:0});assert.equal(v.hovered,null);
    slider.value="50";await slider.emit("input");v=panel.draw({az:0,el:0});
    assert.equal(scale,.5);assert.equal(writes,0);assert.deepEqual(model,original);assert(drawRequests>0);
    panel.dispose();
  }
}
console.log("PASS: point size and precise hover-to-pick for body, face, hands, feet and custom points in Current, Desired and Advanced; visual preference has no pose/history effects");

// Click a wrist in Composer, browse the local thumbnails, apply and rotate
// the hand without changing the model or camera. Ctrl-right-click also offers
// the same local orbit in Current, Desired and Advanced.
{
  const {BODY,normalizePose}=await import("../frontend_21511/v21511/pose_core.js");
  const {applyRegionPreset}=await import("../frontend_21511/v21511/pose_presets.js");
  const {distalSelection,splitSelection,landmarkXYZ,selectionId}=await import("../frontend_21511/v21511/pose_selection.js");
  const xyz=(p,id)=>{const a=splitSelection(id);return landmarkXYZ(p,a.pi,a.key,a.j);};
  const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const rigid=(old,now,ids,pivot)=>{
    assert.deepEqual(xyz(old,pivot),xyz(now,pivot));
    for(const a of ids)for(const b of ids)tol(dist(xyz(old,a),xyz(old,b)),dist(xyz(now,a),xyz(now,b)));
    assert.deepEqual(old.valhalla_pose.rotation,now.valhalla_pose.rotation);
  };
  for(const mode of ["source","desired","advanced"]){
    let model=normalizePose(presetPose("standing")),writes=0,cameraCalls=[],cameraAz=25;
    const cv=new E("canvas"),kind=mode==="source"?"Current":mode==="desired"?"Desired":"Composer";
    const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true,cameraDrag:{canStart:()=>true,start(){cameraCalls.push("start");return true;},move(){cameraCalls.push("move");cameraAz=80;},end(){cameraCalls.push("end");}}});
    const toggle=walk(panel.localOrbit,n=>n.attributes["aria-label"]===kind+" local orbit");
    assert(toggle);assert.equal(toggle.attributes["aria-pressed"],"false");
    if(mode==="advanced"){
      const v=panel.draw({az:0,el:0}),wrist=v.hits.find(h=>h.key===BODY&&h.j===4),body=structuredClone(model);
      // A regular left click is enough: no Shift or right-click required.
      await cv.emit("pointerdown",pointer(cv,wrist.point,101,{button:0,type:"pointerdown"}));
      await cv.emit("pointerup",pointer(cv,wrist.point,101,{type:"pointerup"}));
      assert.equal(writes,0);assert(byLabel(panel,"Composer detail category Right hand"));
      assert(byLabel(panel,"Apply right hand: Closed fist"));
      assert(!byLabel(panel,"Apply left hand: Closed fist"));
      await byLabel(panel,"Composer detail category Right arm").emit("click");assert(byLabel(panel,"Apply right arm: Elbow bent 90°"));
      await byLabel(panel,"Composer detail category Right hand").emit("click");
      await byLabel(panel,"Apply right hand: Closed fist").emit("click");
      assert.equal(writes,1);assert.deepEqual(model.people[0][BODY],body.people[0][BODY]);
      assert.equal(model.people[0].hand_right_keypoints_2d.length,63);
      assert.equal(model.people[0].hand_left_keypoints_2d.length,0);
      assert(!panel.localOrbit.hidden,"local rotation visible immediately after a gesture");
      const shown=panel.draw({az:0,el:0});assert.equal(shown.orbitPivot.j,4);
      assert.equal(shown.hits.filter(h=>h.multiSelected).length,22);
      // Selecting a landmark via the dropdown directly gives face and foot
      // gestures. A face expression selects the full head for articulation.
      const select=byLabel(panel,"Composer landmark");
      select.value=BODY+":10";await select.emit("change");
      assert(byLabel(panel,"Apply right foot: Tiptoe"));await byLabel(panel,"Apply right foot: Tiptoe").emit("click");
      assert.equal(model.people[0].foot_right_keypoints_2d.length,9);assert.equal(panel.draw({}).orbitPivot.j,10);
      select.value=BODY+":0";await select.emit("change");assert(byLabel(panel,"Apply facial expression: Smile"));
      await byLabel(panel,"Apply facial expression: Smile").emit("click");
      assert.equal(model.people[0].face_keypoints_2d.length,210);assert.equal(panel.draw({}).orbitPivot.j,1);
      // Return to hand selection, and verify ordinary Ctrl+right still works.
      select.value=BODY+":4";await select.emit("change");
    }else applyRegionPreset(model,0,"right_hand","fist");
    let v=panel.draw({az:25,el:12}),wrist=v.hits.find(h=>h.key===BODY&&h.j===4);
    await cv.emit("pointerdown",pointer(cv,wrist.point,202,{button:2,ctrlKey:true,type:"pointerdown"}));
    v=panel.draw({az:25,el:12});
    assert.equal(v.orbitPivot.j,4);assert(!panel.localOrbit.hidden);
    assert(v.hits.every(h=>!h.dimmed),"normal group selection should not dim landmarks");
    const ids=distalSelection(model,0,BODY,4),pivot=selectionId(0,BODY,4);
    const allIds=v.hits.map(h=>selectionId(h.pi,h.key,h.j)),others=allIds.filter(id=>!ids.includes(id));
    const before=structuredClone(model),startWrites=writes;
    // Toggle is a UI preference, not pose history.
    await toggle.emit("click");assert.equal(toggle.attributes["aria-pressed"],"true");
    const fills=[],strokes=[],oldFill=ctx.fill,oldStroke=ctx.stroke;
    ctx.fill=function(){fills.push(this.globalAlpha??1);oldFill.call(this);};ctx.stroke=function(){strokes.push(this.globalAlpha??1);oldStroke.call(this);};
    try{v=panel.draw({az:25,el:12});}finally{ctx.fill=oldFill;ctx.stroke=oldStroke;}
    assert(fills.includes(.18)&&fills.includes(1),"dim and bright landmark paints");
    assert(strokes.includes(.18)&&strokes.includes(1),"dim and bright connection paints");
    assert.equal(ctx.globalAlpha,1,"opacity must not leak");
    assert.equal(v.localOrbitEnabled,true);
    assert(v.hits.every(h=>h.dimmed===!ids.includes(selectionId(h.pi,h.key,h.j))));
    assert(v.hits.every(h=>h.orbitSelected===ids.includes(selectionId(h.pi,h.key,h.j))));
    assert.equal(writes,startWrites);
    // Hover and drag an actual finger rather than the old separate control.
    const finger=v.hits.find(h=>h.key==="hand_right_keypoints_2d"&&h.j===8);
    await cv.emit("pointermove",pointer(cv,finger.point,66));
    assert(panel.draw({az:25,el:12}).hovered.orbitSelected);
    const target=[finger.point[0]+76,finger.point[1]+18];
    await cv.emit("pointerdown",pointer(cv,finger.point,66,{button:0,type:"pointerdown"}));
    await cv.emit("pointermove",pointer(cv,target,66,{type:"pointermove"}));
    assert.deepEqual(model,before,"preview must not commit until pointerup");
    const draftView=panel.draw({az:25,el:12});
    assert.notDeepEqual(draftView.hits.find(h=>h.key==="hand_right_keypoints_2d"&&h.j===8).point,finger.point);
    await cv.emit("pointerup",pointer(cv,target,66,{type:"pointerup"}));
    assert.equal(writes,startWrites+1);assert.notDeepEqual(model,before);rigid(before,model,ids,pivot);
    for(const id of others)assert.deepEqual(xyz(before,id),xyz(model,id));
    assert.deepEqual(cameraCalls,[]);
    const after=structuredClone(model);
    await panel.undo();assert.deepEqual(model,before);
    await panel.redo();assert.deepEqual(model,after);
    v=panel.draw({az:25,el:12});assert.equal(toggle.attributes["aria-pressed"],"true");
    // Empty-space orbit keeps the exact group, mode and pose unchanged.
    await cv.emit("pointerdown",pointer(cv,[3,3],67,{button:0,type:"pointerdown"}));
    await cv.emit("pointermove",pointer(cv,[55,23],67,{type:"pointermove"}));
    await cv.emit("pointerup",pointer(cv,[55,23],67,{type:"pointerup"}));
    assert.deepEqual(cameraCalls,["start","move","end"]);assert.deepEqual(model,after);
    v=panel.draw({az:cameraAz,el:12});assert.equal(v.orbitPivot.j,4);
    assert.equal(v.hits.filter(h=>h.orbitSelected).length,ids.length);
    // A second drag at the new camera angle needs no reactivation.
    wrist=v.hits.find(h=>h.key===BODY&&h.j===4);
    await cv.emit("pointerdown",pointer(cv,wrist.point,68,{button:0,shiftKey:true,type:"pointerdown"}));
    await cv.emit("pointermove",pointer(cv,[wrist.point[0]+52,wrist.point[1]],68,{shiftKey:true,type:"pointermove"}));
    await cv.emit("pointercancel",pointer(cv,wrist.point,68,{type:"pointercancel"}));
    assert.deepEqual(model,after);
    await cv.emit("pointerdown",pointer(cv,wrist.point,69,{button:0,shiftKey:true,type:"pointerdown"}));
    await cv.emit("pointermove",pointer(cv,[wrist.point[0]+30,wrist.point[1]],69,{shiftKey:true,type:"pointermove"}));
    await cv.emit("pointerup",pointer(cv,[wrist.point[0]+30,wrist.point[1]],69,{type:"pointerup"}));
    assert.notDeepEqual(model,after);rigid(after,model,ids,pivot);
    assert.equal(toggle.attributes["aria-pressed"],"true");
    // Axis-constrained ring gestures use the same rigid preview and undo.
    v=panel.draw({az:cameraAz,el:12});
    const {hitRotationGizmo}=await import("../frontend_21511/v21511/pose_orbit_gizmo.js");
    assert.deepEqual(v.gizmo.rings.map(r=>r.id),["X","Y","Z","Roll"]);
    const ring=v.gizmo.rings.find(r=>r.id==="Z");
    const i=ring.points.findIndex(q=>q[0]>8&&q[0]<v.w-8&&q[1]>8&&q[1]<v.h-8&&hitRotationGizmo(v.gizmo,q)?.ring.id==="Z"&&!v.hits.some(h=>h.orbitSelected&&Math.hypot(h.point[0]-q[0],h.point[1]-q[1])<=Math.max(7,h.r+5)));
    assert(i>=0,"an unobstructed Z ring handle must be available");
    const ringBefore=structuredClone(model),ringWrites=writes;
    const ringStart=ring.points[i],ringEnd=ring.points[(i+9)%72];
    await cv.emit("pointerdown",pointer(cv,ringStart,72,{button:0,type:"pointerdown"}));
    await cv.emit("pointermove",pointer(cv,ringEnd,72,{type:"pointermove"}));
    assert.deepEqual(model,ringBefore);
    await cv.emit("pointerup",pointer(cv,ringEnd,72,{type:"pointerup"}));
    assert.equal(writes,ringWrites+1);assert.notDeepEqual(model,ringBefore);
    rigid(ringBefore,model,ids,pivot);for(const id of ids)tol(xyz(ringBefore,id)[2],xyz(model,id)[2]);
    for(const id of others)assert.deepEqual(xyz(ringBefore,id),xyz(model,id));
    await panel.undo();assert.deepEqual(model,ringBefore);
    assert.deepEqual(cameraCalls,["start","move","end"]);
    // Toggle OFF restores normal group translation and full brightness.
    await toggle.emit("click");v=panel.draw({az:cameraAz,el:12});
    assert.equal(toggle.attributes["aria-pressed"],"false");assert(v.hits.every(h=>!h.dimmed));
    wrist=v.hits.find(h=>h.key===BODY&&h.j===4);
    const translated=structuredClone(model);
    await cv.emit("pointerdown",pointer(cv,wrist.point,70,{button:0,type:"pointerdown"}));
    await cv.emit("pointermove",pointer(cv,[wrist.point[0]+14,wrist.point[1]-10],70,{type:"pointermove"}));
    await cv.emit("pointerup",pointer(cv,wrist.point,70,{type:"pointerup"}));
    assert.notDeepEqual(xyz(translated,pivot),xyz(model,pivot));
    for(const id of ids)tol(dist(xyz(translated,pivot),xyz(translated,id)),dist(xyz(model,pivot),xyz(model,id)));
    // Enable first, with no group: a wrist drag selects its distal branch.
    await cv.emit("keydown",{key:"Escape"});v=panel.draw({az:0,el:0});
    assert.equal(v.hits.filter(h=>h.multiSelected).length,0);
    await toggle.emit("click");v=panel.draw({az:0,el:0});
    wrist=v.hits.find(h=>h.key===BODY&&h.j===4);
    await cv.emit("pointerdown",pointer(cv,wrist.point,71,{button:0,type:"pointerdown"}));
    v=panel.draw({az:0,el:0});
    assert(v.hits.filter(h=>h.orbitSelected).length>=2);
    await cv.emit("pointerup",pointer(cv,wrist.point,71,{type:"pointerup"}));
    assert.equal(toggle.attributes["aria-pressed"],"true");
    await cv.emit("keydown",{key:"Escape"});v=panel.draw({az:0,el:0});
    assert(v.hits.every(h=>!h.dimmed));assert.equal(toggle.attributes["aria-pressed"],"true");
    await toggle.emit("click");assert.equal(toggle.attributes["aria-pressed"],"false");
    panel.dispose();
  }
}
console.log("PASS: regular joint selection reveals detail gallery, isolated click-to-apply hand/foot/face, direct persistent local orbit from actual landmarks in every editor, dimming, independent camera drag, rigid rotation, one undo per drag, cancel, roll, normal translation on toggle off");

// All three editors can reach the same facial library, search the 27 emotions,
// combine category filters, apply a new template and undo in one step.
{
  const {BODY,normalizePose}=await import("../frontend_21511/v21511/pose_core.js");
  for(const mode of ["source","desired","advanced"]){
    let model=normalizePose(presetPose("standing")),writes=0;
    const cv=new E("canvas"),kind=mode==="source"?"Current":mode==="desired"?"Desired":"Composer";
    const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true});
    const v=panel.draw({az:0,el:0}),nose=v.hits.find(h=>h.key===BODY&&h.j===0);
    await cv.emit("pointerdown",pointer(cv,nose.point,501,{button:0,type:"pointerdown"}));
    await cv.emit("pointerup",pointer(cv,nose.point,501,{type:"pointerup"}));
    if(mode!=="advanced")await byLabel(panel,kind+" pose options").emit("click");
    const gallery=walk(panel.controls,e=>e.className==="vmac-detail-gallery");
    const cards=walk(gallery,e=>e.className==="vmac-detail-cards");
    const search=byLabel(panel,kind+" search facial expressions"),category=byLabel(panel,kind+" facial expression category");
    assert(!gallery.hidden&&!panel.controls.hidden);assert.equal(cards.children.length,32);
    assert(byLabel(panel,"Apply facial expression: Sexual desire"));
    category.value="Distress & aversion";await category.emit("change");
    assert.equal(cards.children.length,8);assert(byLabel(panel,"Apply facial expression: Horror"));
    search.value="fear";await search.emit("input");assert.equal(cards.children.length,1);
    search.value="aesthetic";await search.emit("input");assert.equal(cards.children.length,0);
    category.value="all";await category.emit("change");assert.equal(cards.children.length,1);
    const before=structuredClone(model);
    await byLabel(panel,"Apply facial expression: Aesthetic appreciation").emit("click");
    assert.equal(writes,1);assert.equal(model.people[0].face_keypoints_2d.length,210);
    assert.deepEqual(model.people[0][BODY],before.people[0][BODY]);
    await panel.undo();assert.deepEqual(model,before);
    panel.dispose();
  }
}
console.log("PASS: 32 facial expression cards in Current, Desired and Composer, category/search filter, local application and one-step undo");

// Regression: Shift-click Bent knee uses the anatomical posterior even
// when the upper body has turned, with one Undo for the complete edit.
{
  const {BODY,normalizePose,pointDepth}=await import("../frontend_21511/v21511/pose_core.js");
  const {worldPoint,sub,cross,dot,unit}=await import("../frontend_21511/v21511/pose_presets.js");
  for(const mode of ["source","desired","advanced"])for(const az of [0,90,180]){
    let model=normalizePose(presetPose("standing")),writes=0;
    // The torso is turned toward the rear, hips and thighs still face front.
    for(const j of [0,1,2,3,4,5,6,7,14,15,16,17]){
      model.people[0][BODY][j*3]=768-model.people[0][BODY][j*3];
      model.valhalla_pose.depths[0][j]=-model.valhalla_pose.depths[0][j]||0;
    }
    const original=structuredClone(model);
    const cv=new E("canvas"),kind=mode==="source"?"Current":mode==="desired"?"Desired":"Composer";
    const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true});
    const v=panel.draw({az,el:0}),knee=v.hits.find(h=>h.key===BODY&&h.j===9);
    await cv.emit("pointerdown",pointer(cv,knee.point,951,{button:0,shiftKey:true,type:"pointerdown"}));
    await cv.emit("pointerup",pointer(cv,knee.point,951,{button:0,shiftKey:true,type:"pointerup"}));
    const menu=byLabel(panel,kind+" anatomical preset");
    assert(menu.children.some(o=>o.value==="bent"));
    // In a precise side view knees can overlap in projection; confirm the
    // selected leg via the menu label and verify the corresponding hinge.
    const left=menu.children[0].textContent.toLowerCase().includes("left");
    const [a,b,c]=left?[11,12,13]:[8,9,10];
    menu.value="bent";await menu.emit("change");
    const q=j=>worldPoint(model,0,BODY,j);
    assert.deepEqual(q(b),worldPoint(original,0,BODY,b));
    const posterior=unit(cross(unit(sub(q(8),q(11))),unit(sub(q(b),q(a)))));
    assert(dot(unit(sub(q(c),q(b))),posterior)>.95,"Shift-click knee bend reversed at "+mode+" "+az);
    assert.equal(writes,1);
    await panel.undo();assert.deepEqual(model,original);panel.dispose();
  }
}
console.log("PASS: real Shift-click Bent knee in Current, Desired and Composer at front/side/back, chest turned, one undo.");

// Real library click -> open menu without fitting, explicit uniform fit,
// independent viewport fit, one-action Undo and Redo in every editor.
{
  const {sourcePoseFromLibrary,fitPoseToReference}=await import("../frontend_21511/v21511/pose_orientation.js");
  const {ADULT}=await import("../frontend_21511/v21511/adult_skeleton.js");
  const {BODY,normalizePose,pointDepth}=await import("../frontend_21511/v21511/pose_core.js");
  const photo={naturalWidth:250,naturalHeight:1000};
  configurePoseLibrary(async()=>({ok:true,json:async()=>({schema_version:1,poses:[]})}));
  for(const mode of ["source","desired","advanced"]){
    let model=normalizePose(presetPose("seated")),writes=0;
    const cv=new E("canvas"),kind=mode==="source"?"Current":mode==="desired"?"Desired":"Composer";
    const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true,
      libraryPoseFactory:mode==="source"?p=>sourcePoseFromLibrary(p,photo,{sheet:true}):p=>p,
      fitReference:p=>fitPoseToReference(p,photo),getReferenceImage:()=>photo});
    const original=JSON.stringify(model);
    await byLabel(panel,kind+" pose library").emit("click");
    await new Promise(r=>setImmediate(r));
    const library=walk(document.body,n=>n.attributes["aria-label"]===kind+" pose library"&&n.tagName==="dialog");
    assert(library?.open);
    await walk(library,n=>n.attributes["aria-label"]==="Load Standing · relaxed").emit("click");
    assert.equal(panel.controls.hidden,false);
    assert.equal(writes,1);
    const q=j=>[...model.people[0][BODY].slice(j*3,j*3+2),pointDepth(model,0,BODY,j)];
    const length=()=>Math.hypot(...q(2).map((v,i)=>v-q(3)[i]));
    tol(length(),ADULT.upperArm);
    const free=JSON.stringify(model);
    await byText(panel,"Fit view").emit("click");assert.equal(JSON.stringify(model),free);assert.equal(writes,1);
    await byText(panel,"Fit reference").emit("click");assert.equal(model.canvas_width,192);assert(length()<ADULT.upperArm);
    assert.equal(writes,2);const fitted=JSON.stringify(model);
    await panel.undo();assert.equal(JSON.stringify(model),free);
    await panel.redo();assert.equal(JSON.stringify(model),fitted);
    await panel.undo();await panel.undo();assert.equal(JSON.stringify(model),original);
    panel.dispose();
  }
}
console.log("PASS: library selection opens options in Current/Desired/Composer at adult scale, Fit view is display-only, Fit reference is a separate reversible edit.");

// The full quick-preset popup works through real pointer and dropdown
// handlers in all three editors; all categories come from Detail poses.
{
  const {BODY,normalizePose}=await import("../frontend_21511/v21511/pose_core.js");
  const {applyRegionPreset,regionOptions,quickRegionLabel}=await import("../frontend_21511/v21511/pose_presets.js");
  const {FACE_CATEGORIES}=await import("../frontend_21511/v21511/pose_face_presets.js");
  const {HEAD_POSTURE_CATEGORIES}=await import("../frontend_21511/v21511/pose_head_presets.js");
  const {catalogPose}=await import("../frontend_21511/v21511/pose_catalog.js");
  const listOptions=s=>s.children.flatMap(n=>n.tagName==="optgroup"?n.children:[n]).filter(n=>n.value);
  for(const mode of ["source","desired","advanced"]){
    // Use two people to ensure applying presets is scoped to the clicked
    // person, and keep the first person byte-for-byte unchanged.
    let model=normalizePose(catalogPose("two-standing")),writes=0,id=2000;
    const cv=new E("canvas"),kind=mode==="source"?"Current":mode==="desired"?"Desired":"Composer";
    const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true});
    const original=structuredClone(model);
    const shift=async(j,key=BODY)=>{
      const v=panel.draw({az:0,el:0}),hit=v.hits.find(h=>h.pi===1&&h.key===key&&h.j===j);assert(hit,kind+" hit "+key+":"+j);
      const e=pointer(cv,hit.point,id++,{button:0,shiftKey:true,type:"pointerdown"});
      await cv.emit("pointerdown",e);await cv.emit("pointerup",{...e,type:"pointerup"});
      assert(!panel.connectionMenu.hidden,kind+" quick menu");
    };
    const primary=()=>byLabel(panel,kind+" anatomical preset");
    const secondary=r=>byLabel(panel,kind+" quick "+quickRegionLabel(r));
    const verify=(select,region)=>{
      assert(select,kind+" "+region+" dropdown");
      assert.deepEqual(listOptions(select).map(o=>o.value).sort(),regionOptions(region).map(o=>o.id).sort());
    };
    await shift(0);
    assert.equal(writes,0);assert.deepEqual(model,original);
    verify(primary(),"head");verify(secondary("face"),"face");
    assert.deepEqual(primary().children.filter(n=>n.tagName==="optgroup").map(n=>n.label),HEAD_POSTURE_CATEGORIES);
    assert.deepEqual(secondary("face").children.filter(n=>n.tagName==="optgroup").map(n=>n.label),FACE_CATEGORIES);
    const faceMenu=secondary("face");
    // All 32 facial templates can be applied without opening the gallery.
    for(const {id:preset} of regionOptions("face")){
      const expected=normalizePose(applyRegionPreset(structuredClone(model),1,"face",preset));
      faceMenu.value=preset;await faceMenu.emit("change");
      assert.deepEqual(model,expected,kind+" face "+preset);
      assert(!panel.connectionMenu.hidden);
      assert.equal(model.people[1].face_keypoints_2d.length,210);
      assert.deepEqual(model.people[0],original.people[0]);
    }
    const beforeHead=structuredClone(model),expectHead=normalizePose(applyRegionPreset(structuredClone(model),1,"head","left"));
    const oldWrites=writes;
    primary().value="left";await primary().emit("change");
    assert.deepEqual(model,expectHead);assert.equal(writes,oldWrites+1);
    assert(!panel.connectionMenu.hidden);assert.equal(document.activeElement,cv);
    await cv.emit("keydown",{key:"z",ctrlKey:true});
    assert.deepEqual(model,beforeHead,"one Ctrl+Z restores only head posture after expression");
    await cv.emit("keydown",{key:"y",ctrlKey:true});assert.deepEqual(model,expectHead);
    // Every expanded head preset is applied through the actual dropdown,
    // with an independent undo entry and the facial expression intact.
    for(const {id:preset} of regionOptions("head")){
      await shift(0);
      const before=structuredClone(model),expected=normalizePose(applyRegionPreset(structuredClone(model),1,"head",preset));
      primary().value=preset;await primary().emit("change");
      assert.deepEqual(model,expected,kind+" head "+preset);
      assert(!panel.connectionMenu.hidden);
      await cv.emit("keydown",{key:"z",ctrlKey:true});assert.deepEqual(model,before);
    }
    // Arm/hand and leg/foot are separate lists on both sides. Applying a
    // distal preset highlights only the new local group for local orbit.
    for(const [j,primaryRegion,alternateRegion,preset,detailKey,anchor,other] of [
      [3,"right_arm","right_hand","peace","hand_right_keypoints_2d",4,3],
      [6,"left_arm","left_hand","fist","hand_left_keypoints_2d",7,6],
      [9,"right_leg","right_foot","tiptoe","foot_right_keypoints_2d",10,9],
      [12,"left_leg","left_foot","toes_up","foot_left_keypoints_2d",13,12]
    ]){
      await shift(j);verify(primary(),primaryRegion);verify(secondary(alternateRegion),alternateRegion);
      const before=structuredClone(model),expected=normalizePose(applyRegionPreset(structuredClone(model),1,alternateRegion,preset));
      const select=secondary(alternateRegion);select.value=preset;await select.emit("change");
      assert.deepEqual(model,expected);assert.deepEqual(model.people[1][BODY],before.people[1][BODY]);
      const view=panel.draw({az:0}),selected=view.hits.filter(h=>h.regionSelected);
      assert(selected.some(h=>h.pi===1&&h.j===anchor&&h.key===BODY));
      assert(selected.some(h=>h.pi===1&&h.key===detailKey));
      assert(!selected.some(h=>h.key===BODY&&h.j===other));
      assert(selected.every(h=>h.pi===1));assert(!panel.connectionMenu.hidden);
      assert.equal(view.orbitPivot.pi,1);assert.equal(view.orbitPivot.j,anchor);
      const toggle=walk(panel.localOrbit,e=>e.attributes["aria-label"]===kind+" local orbit");
      const beforeToggle=structuredClone(model);
      await toggle.emit("click");const orbit=panel.draw({az:25,el:12,fitProjection:true});
      assert.equal(orbit.orbitPivot.pi,1);assert.equal(orbit.orbitPivot.j,anchor);
      assert(orbit.hits.some(h=>h.orbitSelected&&h.pi===1&&h.key===detailKey));
      assert(orbit.hits.filter(h=>h.pi===0).every(h=>h.dimmed));
      assert.deepEqual(model,beforeToggle);
      await toggle.emit("click");
      await cv.emit("keydown",{key:"z",ctrlKey:true});assert.deepEqual(model,before);
    }
    await shift(4);verify(primary(),"right_hand");verify(secondary("right_arm"),"right_arm");
    await shift(10);verify(primary(),"right_leg");verify(secondary("right_foot"),"right_foot");
    assert(Number.parseFloat(panel.connectionMenu.style.width)<=cv.clientWidth-8);
    panel.dispose();
  }
}
console.log("PASS: all 29 grouped head postures and 32 grouped quick expressions, separate head/arm/hand/leg/foot menus, scoped person-2 edits, kept-open popup, correct distal selection and single Ctrl+Z across all editors.");


// The Composer gallery offers categorized, searchable head cards with an
// independent remembered filter for facial expressions.
{
  const {BODY,normalizePose}=await import("../frontend_21511/v21511/pose_core.js");
  const {applyRegionPreset}=await import("../frontend_21511/v21511/pose_presets.js");
  const {HEAD_POSTURE_CATEGORIES}=await import("../frontend_21511/v21511/pose_head_presets.js");
  let model=normalizePose(presetPose("standing")),writes=0;
  applyRegionPreset(model,0,"face","joy");
  const cv=new E("canvas"),panel=inlinePosePanel({canvas:cv,advanced:true,getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true});
  const v=panel.draw({az:0,el:0}),nose=v.hits.find(h=>h.key===BODY&&h.j===0);
  await cv.emit("pointerdown",pointer(cv,nose.point,2401,{button:0,type:"pointerdown"}));
  await cv.emit("pointerup",pointer(cv,nose.point,2401,{type:"pointerup"}));
  const gallery=walk(panel.controls,e=>e.className==="vmac-detail-gallery"),cards=walk(gallery,e=>e.className==="vmac-detail-cards");
  const faceTab=byLabel(panel,"Composer detail category Facial expression"),headTab=byLabel(panel,"Composer detail category Head posture");
  assert(faceTab&&headTab);await faceTab.emit("click");
  byLabel(panel,"Composer search facial expressions").value="joy";
  await byLabel(panel,"Composer search facial expressions").emit("input");assert.equal(cards.children.length,1);
  await headTab.emit("click");assert.equal(cards.children.length,29);
  const search=byLabel(panel,"Composer search head postures"),category=byLabel(panel,"Composer head posture category");
  assert.deepEqual(category.children.map(q=>q.value),["all",...HEAD_POSTURE_CATEGORIES]);
  category.value="Head turn";await category.emit("change");assert.equal(cards.children.length,6);
  search.value="near profile";await search.emit("input");assert.equal(cards.children.length,2);
  await faceTab.emit("click");assert.equal(cards.children.length,1);assert.equal(byLabel(panel,"Composer search facial expressions").value,"joy");
  await byLabel(panel,"Composer detail category Head posture").emit("click");
  assert.equal(cards.children.length,2);assert.equal(search.value,"near profile");assert.equal(category.value,"Head turn");
  const before=structuredClone(model),expected=normalizePose(applyRegionPreset(structuredClone(model),0,"head","profile_left"));
  await byLabel(panel,"Apply head posture: Look over left shoulder · near profile").emit("click");
  assert.equal(writes,1);assert.deepEqual(model,expected);
  await panel.undo();assert.deepEqual(model,before);
  panel.dispose();
}
console.log("PASS: Composer 29 head thumbnails, five categories, independent facial/head filters, local application and one Undo.");

// Entire-model Local Orbit: simulate one real drag through the back and
// opposite side at a steep elevation, not a series of disconnected unit calls.
{
 const {normalizePose,BODY}=await import("../frontend_21511/v21511/pose_core.js");
 const {poseSelection,splitSelection,landmarkXYZ,groundEntirePose}=await import("../frontend_21511/v21511/pose_selection.js");
 for(const mode of ["source","desired","advanced"]){
  const cv=new E("canvas");let model=normalizePose(presetPose("standing")),writes=0,camMoves=0;
  groundEntirePose(model);
  const old=structuredClone(model),ids=poseSelection(old);
  const panel=inlinePosePanel({canvas:cv,source:mode==="source",advanced:mode==="advanced",getPose:()=>model,setPose:p=>{model=p;writes++;},requestDraw(){},isEnabled:()=>true,cameraDrag:{canStart:()=>true,start:()=>true,move:()=>{camMoves++;},end(){}}});
  await byText(panel,"Select all").emit("click");
  const kind=mode==="source"?"Current":mode==="desired"?"Desired":"Composer";
  await walk(panel.localOrbit,n=>n.attributes["aria-label"]===kind+" local orbit").emit("click");
  const params={az:35,el:50,fitProjection:true};
  let v=panel.draw(params);
  const start=v.hits.find(h=>h.key===BODY&&h.j===1).point;
  await cv.emit("pointerdown",pointer(cv,start,901,{button:0,type:"pointerdown"}));
  const angles=[];
  for(const a of [45,90,135,180,225,270,315,359]){
   await cv.emit("pointermove",pointer(cv,[start[0]+a/.9,start[1]],901,{type:"pointermove"}));
   v=panel.draw(params);
   const p=v.hits.find(h=>h.key===BODY&&h.j===2).point;
   angles.push(p.map(x=>Math.round(x)).join(","));
   assert.deepEqual(model,old);
   assert(v.hits.every(h=>h.orbitSelected));
  }
  assert(new Set(angles).size>=6,"full rotation must not stop at one canvas or floor bound");
  await cv.emit("pointerup",pointer(cv,[start[0]+359/.9,start[1]],901,{type:"pointerup"}));
  assert.equal(writes,1);assert.equal(ids.length,poseSelection(model).length);assert.equal(camMoves,0);
  for(const id of ids){
   const {pi,key,j}=splitSelection(id);assert(landmarkXYZ(model,pi,key,j)[1]<=model.canvas_height-1+1e-7);
  }
  await panel.undo();assert.deepEqual(model,old);
  panel.dispose();
 }
 console.log("PASS: actual full-model pointer drag through 359° in Current, Desired, Composer; selection and undo preserved");
}

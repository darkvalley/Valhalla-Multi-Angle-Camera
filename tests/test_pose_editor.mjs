// Dependency-free UI interaction regression. Simulates native DOM, Canvas,
// pointer events and download/file input flows without a browser binary.
import assert from "node:assert/strict";
import {openPoseEditor} from "../frontend_21542/v21542/pose_editor.js";
import {renderCameraViews} from "../frontend_21542/v21542/camera_renderer.js";
import {presetPose,posePoint,poseViewport,projectPose,BODY} from "../frontend_21542/v21542/pose_core.js";
import {catalogPose,groundPose,poseWithRecord} from "../frontend_21542/v21542/pose_catalog.js";
import {projectionGeometry,cameraBasis,transform,multiply,rotateTarget} from "../frontend_21542/v21542/pose_rotation.js";
import {configurePoseLibrary,savePoseRecord} from "../frontend_21542/v21542/pose_library.js";
import {personSelection,rotateSelection,selectionId} from "../frontend_21542/v21542/pose_selection.js";
import {applyAnatomicalGuide} from "../frontend_21542/v21542/pose_anatomy.js";
import {readFileSync} from "node:fs";
const ctx={
  drawCount:0,globalAlpha:1,fillStyle:"",strokeStyle:"",
  setTransform(){},fillRect(){},strokeRect(){},setLineDash(){},
  beginPath(){},moveTo(){},lineTo(){},stroke(){this.drawCount++;},arc(){},fill(){this.drawCount++;},
  save(){},restore(){},fillText(){},strokeText(){},closePath(){}
};
class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.listeners={};this.attributes={};this.dataset={};this.open=false;this.value="";this.style={};this.clientWidth=400;this.clientHeight=400;}
  append(...children){for(const c of children){c.parent=this;this.children.push(c);}}
  replaceChildren(...children){this.children=[];this.append(...children);}
  setAttribute(k,v){this.attributes[k]=v;}
  addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
  async emit(k,e={}){e.target??=this;e.currentTarget??=this;e.stopPropagation??=()=>{};e.preventDefault??=()=>{};for(const f of this.listeners[k]||[])await f(e);}
  showModal(){this.open=true;}
  close(){this.open=false;void this.emit("close");}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  focus(){document.activeElement=this;}
  getBoundingClientRect(){return {width:400,height:400,left:0,top:0};}
  contains(n){return n===this||this.children.some(c=>c.contains?.(n));}
  getContext(){return ctx;}
  setPointerCapture(){}
  click(){if(this.tagName==="a")globalThis.download={filename:this.download,url:this.href};else void this.emit("click");}
}
const walk=(n,fn)=>fn(n)?n:n.children.map(x=>walk(x,fn)).find(Boolean);
globalThis.document={body:new Element("body"),head:new Element("head"),createElement:tag=>new Element(tag),getElementById:id=>walk(document.head,n=>n.id===id)};
globalThis.window=Object.assign(new Element("window"),{devicePixelRatio:1,removeEventListener(k,f){this.listeners[k]=(this.listeners[k]||[]).filter(x=>x!==f);}});
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
let raf=0;const frames=new Map();
globalThis.requestAnimationFrame=f=>{frames.set(++raf,f);return raf;};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
const flush=()=>{const f=[...frames.values()];frames.clear();for(const x of f)x();};
const blobs=new Map();let counter=0;
URL.createObjectURL=b=>{const key="blob:"+ ++counter;blobs.set(key,b);return key;};
URL.revokeObjectURL=k=>blobs.delete(k);
const records=[];
configurePoseLibrary(async(path,options)=>{
  if(options?.method==="POST"){const q=JSON.parse(options.body),record={id:"saved-"+records.length,name:q.name,category:q.category,parent_id:q.parent_id,pose:q.pose};records.push(record);return {ok:true,json:async()=>record};}
  return {ok:true,json:async()=>({schema_version:1,poses:records})};
});
const trigger=new Element("button");let applied;
let dismiss=openPoseEditor({raw:"",onApply:v=>applied=v,trigger,snapEnabled:false});
const modal=()=>walk(document.body,n=>n.attributes["aria-label"]==="Valhalla pose composer");
const byText=text=>walk(modal(),n=>n.textContent===text);
const byLabel=text=>walk(modal(),n=>n.attributes["aria-label"]===text);
const click=label=>byText(label).emit("click");
const setValue=async(label,v,event="change")=>{const n=byLabel(label);n.value=v;await n.emit(event);};
const snapshot=async()=>{await click("Export pose");return JSON.parse(await blobs.get(globalThis.download.url).text());};
flush();assert(modal()?.open);assert(ctx.drawCount>0);
await byLabel("Composer pose library").emit("click");
await new Promise(r=>setImmediate(r));
const library=walk(document.body,n=>n.tagName==="dialog"&&n.attributes["aria-label"]==="Composer pose library");
assert(library?.open);
await walk(library,n=>n.textContent==="Sitting").emit("click");
assert(!walk(library,n=>n.attributes["aria-label"]==="Load Standing · relaxed"));
await walk(library,n=>n.attributes["aria-label"]==="Load Seated · chair").emit("click");
await setValue("Composer pose name","Elly seated","change");await click("Front");flush();
let initial=await snapshot(),f=byLabel("Interactive pose composer viewport");
assert.equal(Math.max(...initial.people[0][BODY].filter((_,i)=>i%3===1)),767);
const screen=(pose,az,el,j,pi=0)=>{
  const geometry=projectionGeometry({...pose,valhalla_pose:{...pose.valhalla_pose,fit_rotation:true}},az,el),
        projected=projectPose(pose,az,el,.5,.5,geometry),g=poseViewport(400,400,projected,1,null,[0,0]),
        [x,y]=posePoint(projected.people[pi],j);
  return {clientX:g.x+x*g.sx,clientY:g.y+y*g.sy,scale:g.sx};
};
const drag=async(pose,az,el,j,dx,dy,id,cancel=false)=>{
  const q=screen(pose,az,el,j);
  await f.emit("pointerdown",{...q,button:0,pointerId:id});
  await f.emit("pointermove",{clientX:q.clientX+dx*q.scale,clientY:q.clientY+dy*q.scale,pointerId:id});
  await f.emit(cancel?"pointercancel":"pointerup",{...q,pointerId:id});flush();
};
await drag(initial,0,0,4,40,-15,1);
let moved=await snapshot();
assert.ok(Math.abs(moved.people[0][BODY][12]-initial.people[0][BODY][12]-40)<1e-4);
await click("Side");flush();
await drag(moved,270,0,4,55,0,2);
let depth=await snapshot();
assert.ok(Math.abs(depth.valhalla_pose.depths[0][4]-moved.valhalla_pose.depths[0][4]-55)<1e-4);
await click("Undo");assert.deepEqual(await snapshot(),moved);
await click("Undo");assert.deepEqual(await snapshot(),initial);
await click("Redo");await click("Redo");assert.deepEqual(await snapshot(),depth);
await click("Front");flush();
await drag(depth,0,0,4,20,-20,3,true);assert.deepEqual(await snapshot(),depth);
// Dropdown selects every point; moving the person is a rigid X/Z translation
// on the floor, not a single joint drag. Undo restores the whole person.
await setValue("Composer person","0");flush();
await drag(depth,0,0,8,25,-40,4);
const group=await snapshot();
for(let j=0;j<18;j++){const a=posePoint(depth.people[0],j),b=posePoint(group.people[0],j);assert.ok(Math.abs(b[0]-a[0]-25)<1e-4);assert.equal(a[1],b[1]);}
await click("Undo");assert.deepEqual(await snapshot(),depth);
// Orbiting empty space changes camera only, not the pose.
await f.emit("pointerdown",{clientX:5,clientY:5,button:0,pointerId:6});
await f.emit("pointermove",{clientX:75,clientY:42,pointerId:6});
await f.emit("pointerup",{clientX:75,clientY:42,pointerId:6});flush();
assert.deepEqual(await snapshot(),depth);assert.match(walk(modal(),n=>n.className==="vp-status").textContent,/AZ 63/);
// Save variant to same server library, no file download. Export stays separate.
await click("Save pose");
const save=walk(document.body,n=>n.attributes["aria-label"]==="Save pose to library");
assert.equal(walk(save,n=>n.attributes["aria-label"]==="Save mode").value,"variant");
await walk(save,n=>n.textContent==="Save pose").emit("click");
assert.equal(records[0].parent_id,"preset:seated");assert.equal(records[0].category,"Sitting");
await click("Apply pose");assert(!modal());assert.equal(document.activeElement,trigger);
assert.equal(JSON.parse(applied).valhalla_pose.library_ref.id,"saved-0");
assert.deepEqual(JSON.parse(applied).people,depth.people);
dismiss=openPoseEditor({raw:applied,onApply:v=>applied=v,trigger});flush();
await setValue("Composer pose name","Canceled","change");await click("Cancel");
assert.equal(JSON.parse(applied).valhalla_pose.name,"Elly seated");assert(!modal());
dismiss=openPoseEditor({raw:applied,onApply:v=>applied=v,trigger});flush();
const file=walk(modal(),n=>n.type==="file");
file.files=[{size:1234,name:"imported.json",text:async()=>JSON.stringify({...depth,valhalla_pose:{...depth.valhalla_pose,name:"Reimported"}})}];
await file.emit("change");assert.equal(byLabel("Composer pose name").value,"Reimported");
await click("+ Person");flush();assert.equal((await snapshot()).people.length,2);
assert.deepEqual(byLabel("Sketch character").children.map(o=>o.textContent),["Character 1","Character 2"]);
const beforeSketch=await snapshot(),sketchToggle=byLabel("Sketch overlay");
const sketchWidth=byLabel("Sketch outline width"),widthLabel=walk(modal(),e=>e.className==="vmac-sketch-width");
assert.equal(sketchWidth.min,"75");assert.equal(sketchWidth.max,"170");
assert.deepEqual(widthLabel.children.map(e=>e===sketchWidth?"slider":e.textContent),["Min","slider","Max"]);
sketchToggle.checked=true;await sketchToggle.emit("change");
await setValue("Sketch character","1");
await setValue("Sketch color","#345678","input");await setValue("Sketch outline width","170","input");flush();
assert.deepEqual(await snapshot(),beforeSketch,"Composer styling is not an edit to exported pose JSON");
await setValue("Sketch character","0");assert.equal(byLabel("Sketch outline width").value,"100");
await setValue("Sketch character","1");assert.equal(byLabel("Sketch outline width").value,"170");assert.equal(byLabel("Sketch color").value,"#345678");
await click("Undo");await click("Apply pose");assert.equal(JSON.parse(applied).people.length,1);assert.equal(JSON.parse(applied).valhalla_pose.name,"Reimported");
const sharedPrefs={sketch:true,sketchCharacter:0,sketchProfiles:{0:{color:"#e5b4df",width:160}}};
dismiss=openPoseEditor({raw:"",onApply:()=>{},trigger,sketchPrefs:{getPrefs:()=>sharedPrefs,patchPrefs:p=>Object.assign(sharedPrefs,p)}});flush();
assert.equal(byLabel("Sketch color").value,"#e5b4df");assert.equal(byLabel("Sketch outline width").value,"160");
await setValue("Sketch outline width","145","input");assert.equal(sharedPrefs.sketchProfiles[0].width,145);
dismiss();assert(!modal());
assert.equal(document.head.children.length,2);
const canvas=()=>({clientWidth:400,clientHeight:400,getBoundingClientRect:()=>({width:400,height:400}),getContext:()=>ctx});
const profile=JSON.parse(readFileSync(new URL("../web/camera_lora_profiles.json",import.meta.url))).profiles[0];
const pose=presetPose("seated"),base={pose,profile,azimuth:90,elevation:0,pivotX:.5,pivotY:.5,settings:{axes:false,grid:false,labels:false,frustum:false,mirror:true},overviewAz:35,overviewEl:22};
const overview=canvas(),look=canvas();
const result=renderCameraViews(overview,look,base);
assert(result.handles.az);assert(ctx.drawCount>30);
const batch=renderCameraViews(overview,look,{...base,batch:[{azimuth:0,elevation:0,framing:"normal"},{azimuth:90,elevation:0,framing:"normal"}]});
assert.equal(batch.batchCameras.length,2);
assert.deepEqual(batch.handles,{});
// A lifted acro preset must survive library load, export, Apply, and a
// new Advanced session without independently grounding the flyer.
dismiss=openPoseEditor({raw:"",onApply:v=>applied=v,trigger,snapEnabled:false});
flush();await byLabel("Composer pose library").emit("click");
await new Promise(r=>setImmediate(r));
const acroLibrary=walk(document.body,n=>n.tagName==="dialog"&&n.attributes["aria-label"]==="Composer pose library");
await walk(acroLibrary,n=>n.textContent==="Acrobatics & balance").emit("click");
await walk(acroLibrary,n=>n.attributes["aria-label"]==="Load Acro duo · front bird").emit("click");
flush();const bird=await snapshot();
const lowest=pi=>Math.max(...Object.values(bird.people[pi]).flatMap(a=>a.filter((_,i)=>i%3===1)));
assert.equal(bird.valhalla_pose.ground_mode,"scene");
assert.equal(lowest(0),767);assert(lowest(1)<667);
await click("Ground");assert.deepEqual(await snapshot(),bird);
await click("Apply pose");assert.deepEqual(JSON.parse(applied).people,bird.people);
dismiss=openPoseEditor({raw:applied,onApply:v=>applied=v,trigger});flush();
assert.deepEqual(await snapshot(),bird);
await click("Cancel");
console.log("PASS: lifted partner pose library load, export, whole-scene ground, apply and reopen preserve geometry");
// A romantic partner preset behaves like all existing presets, including
// retaining the carrier/flyer height, saving a variant and re-opening.
dismiss=openPoseEditor({raw:"",onApply:v=>applied=v,trigger,snapEnabled:false});
flush();await byLabel("Composer pose library").emit("click");
await new Promise(r=>setImmediate(r));
const partnerLibrary=walk(document.body,n=>n.tagName==="dialog"&&n.attributes["aria-label"]==="Composer pose library");
await walk(partnerLibrary,n=>n.textContent==="Partner poses").emit("click");
await walk(partnerLibrary,n=>n.attributes["aria-label"]==="Load Partner · cradle carry").emit("click");
flush();const carry=await snapshot(),carryY=pi=>Math.max(...Object.values(carry.people[pi]).flatMap(a=>a.filter((_,i)=>i%3===1)));
assert.equal(carry.valhalla_pose.ground_mode,"scene");
assert.equal(carryY(0),767);assert(carryY(1)<667);
await click("Ground");assert.deepEqual(await snapshot(),carry);
await click("Apply pose");assert.deepEqual(JSON.parse(applied).people,carry.people);
dismiss=openPoseEditor({raw:applied,onApply:v=>applied=v,trigger});flush();
assert.deepEqual(await snapshot(),carry);
await click("Cancel");
console.log("PASS: partner cradle carry maintains height through library load, export, grounding, apply and reopen");
console.log("PASS: shared Advanced editor: category browsing, joint and depth drag, whole-person grounding, undo/redo/cancel, camera orbit, save variant, export, apply/import");
// The added records use the same search/category UI in the existing editor.
for(const [cat,query,label,count] of [["Multi-person","linked hands game","Three people · linked hands game",3],["Sexy poses","both hands at cheeks","Glamour · both hands at cheeks",1]]){
  dismiss=openPoseEditor({raw:"",onApply:v=>applied=v,trigger,snapEnabled:false});flush();
  await byLabel("Composer pose library").emit("click");
  await new Promise(r=>setImmediate(r));
  const d=walk(document.body,n=>n.tagName==="dialog"&&n.attributes["aria-label"]==="Composer pose library");
  await walk(d,n=>n.textContent===cat).emit("click");
  const input=walk(d,n=>n.attributes["aria-label"]==="Search poses");input.value=query;await input.emit("input");
  assert.equal(walk(d,n=>n.className==="vpl-cards").children.length,1);
  await walk(d,n=>n.attributes["aria-label"]==="Load "+label).emit("click");
  const loaded=await snapshot();assert.equal(loaded.people.length,count);assert.equal(loaded.valhalla_pose.name,label);
  await click("Ground");assert.deepEqual(await snapshot(),loaded);
  await click("Apply pose");const live=JSON.parse(applied);assert.equal(live.valhalla_pose.library_ref.category,cat);assert.deepEqual(live.people,loaded.people);
}
console.log("PASS: new activity and glamour presets through category/search, editor export, group grounding and apply");


// Shared Back opacity is applied to the Composer ground only below EL 0.
// Use a realistic state stack for the drawing assertions and test pointer
// navigation, not a direct call to the grid renderer.
{
  const prefs={sketch:false,backOpacity:.25};
  const previous={save:ctx.save,restore:ctx.restore,stroke:ctx.stroke};
  const stack=[],grid=[];
  const gridColors=new Set(["#7594a6b0","#4d677b65","#79bdc7"]);
  ctx.save=function(){stack.push({globalAlpha:this.globalAlpha,strokeStyle:this.strokeStyle,fillStyle:this.fillStyle});};
  ctx.restore=function(){Object.assign(this,stack.pop());};
  ctx.stroke=function(){if(gridColors.has(this.strokeStyle))grid.push(this.globalAlpha);};
  ctx.globalAlpha=1;
  dismiss=openPoseEditor({raw:"",onApply:()=>{},trigger,sketchPrefs:{getPrefs:()=>prefs,patchPrefs:p=>Object.assign(prefs,p)}});
  flush();await click("Front");flush();
  const cv=byLabel("Interactive pose composer viewport");
  const original=await snapshot();
  const inspectBelow=async(id)=>{
    grid.length=0;
    await cv.emit("pointerdown",{clientX:5,clientY:5,button:0,pointerId:id});
    await cv.emit("pointermove",{clientX:5,clientY:65,pointerId:id});
    await cv.emit("pointerup",{clientX:5,clientY:65,pointerId:id});flush();
  };
  await inspectBelow(9021);
  assert(byText("AZ 0° · EL -39° · Ground Y=0"));
  assert(grid.length>0&&grid.every(a=>a===.25));
  assert.equal(ctx.globalAlpha,1);
  assert.deepEqual(await snapshot(),original);
  prefs.backOpacity=0;await click("Front");flush();
  await inspectBelow(9022);assert.equal(grid.length,0);
  grid.length=0;await click("Top");flush();
  assert(grid.length>0&&grid.every(a=>a===1));
  assert.deepEqual(await snapshot(),original);
  dismiss();assert(!modal());assert.equal(stack.length,0);
  Object.assign(ctx,previous);
}
console.log("PASS: Composer actual below-grid camera drag uses shared Back opacity, above-grid visibility stays normal, no pose edits.");

// Composer uses the same XYZ and Labels settings independently.
{
  const prefs={sketch:false,axes:true,labels:true};
  const previous={stroke:ctx.stroke,fillText:ctx.fillText};
  const drawn=[],labels=[],colors=new Set(["#f16a73","#56d69c","#65a3ff"]);
  ctx.stroke=function(){if(colors.has(this.strokeStyle))drawn.push(this.strokeStyle);};
  ctx.fillText=function(text){labels.push(text);};
  dismiss=openPoseEditor({onApply:()=>{},trigger,sketchPrefs:{getPrefs:()=>prefs,patchPrefs:p=>Object.assign(prefs,p)}});
  flush();await click("Orbit");flush();
  assert(new Set(drawn).size===3);
  assert(labels.includes("+Y · TOP")&&labels.includes("−Y · BOTTOM"));
  const before=await snapshot();
  prefs.axes=false;drawn.length=0;labels.length=0;await click("Front");flush();
  assert.equal(drawn.length,0);assert(labels.includes("TOP")&&labels.includes("BOTTOM"));
  prefs.labels=false;drawn.length=0;labels.length=0;await click("Side");flush();
  assert.equal(drawn.length,0);assert(!labels.includes("TOP")&&!labels.includes("BOTTOM"));
  assert.deepEqual(await snapshot(),before);
  dismiss();Object.assign(ctx,previous);
}
console.log("PASS: Composer inherits both independent XYZ and Labels toggles, no pose change.");


// Front/Back always use fixed world +Z/-Z, not the model or its anatomy.
for(const [axis,angle] of [[[0,1,0],90],[[0,1,0],180],[[0,1,0],270],[[1,0,0],45],[[1,0,0],180],[[0,0,1],90]]){
  const rotated=catalogPose("standing"),ids=personSelection(rotated,0);
  assert(rotateSelection(rotated,ids,selectionId(0,BODY,8),projectionGeometry(rotated),{axis,angle}).changed);
  const saved=JSON.parse(JSON.stringify(rotated));
  const prefs={axes:true,labels:true};
  const labels=[],oldText=ctx.fillText;ctx.fillText=text=>labels.push(text);
  const record=await savePoseRecord(saved,{name:"Rotated saved "+axis.join("-")+" "+angle,category:"Standing"});
  const reloaded=poseWithRecord(record,record.pose);
  assert.deepEqual(reloaded.people,saved.people);
  dismiss=openPoseEditor({raw:JSON.stringify(reloaded),trigger,onApply:v=>applied=v,sketchPrefs:{getPrefs:()=>prefs,patchPrefs:p=>Object.assign(prefs,p)}});
  flush();const before=await snapshot();
  await click("Orbit");flush();labels.length=0;await click("Front");flush();
  assert.match(walk(modal(),n=>n.className==="vp-status").textContent,/AZ 0° · EL 0°/);
  assert(labels.some(t=>t.includes("Z · 0° / 180° ⊙")),"positive WORLD Z points toward viewer");
  labels.length=0;await click("Back");flush();
  assert.match(walk(modal(),n=>n.className==="vp-status").textContent,/AZ 180° · EL 0°/);
  assert(labels.some(t=>t.includes("Z · 0° / 180° ⊗")),"positive WORLD Z points away from viewer");
  assert.deepEqual(await snapshot(),before,"camera shortcuts never edit the pose");
  await click("Apply pose");const appliedPose=JSON.parse(applied);assert.equal(appliedPose.valhalla_pose.library_ref.id,record.id);delete appliedPose.valhalla_pose.library_ref;assert.deepEqual(appliedPose,before);
  ctx.fillText=oldText;
}
console.log("PASS: fixed-world Front/Back after saved yaw, tilt and roll; +Z depth marker and pose preserved");

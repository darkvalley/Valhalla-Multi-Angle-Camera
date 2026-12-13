// Registered-extension lifecycle regression. Simulate native layout overwriting
// geometry when a delayed DOM widget is attached and at the end of configure.
import assert from "node:assert/strict";
import {mkdtemp,writeFile,cp,rm,mkdir,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const tmp=await mkdtemp(join(tmpdir(),"vmac-node-size-"));
const nodes=[];
let defaults={axes:true,grid:false};globalThis.__vmacSettings=async(path,opts)=>{if(opts?.method==="POST")defaults=JSON.parse(opts.body);return {ok:true,json:async()=>defaults};};
let releaseCatalog;
const catalogReady=new Promise(resolve=>{releaseCatalog=resolve;});
const raw=JSON.parse(await readFile(new URL("../web/camera_lora_profiles.json",import.meta.url),"utf8"));
globalThis.__vmacCatalogResponse=catalogReady;
class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.hidden=false;this.value="";this.style={values:{},setProperty(k,v){this.values[k]=v;}};}
  get firstChild(){return this.children[0];}
  append(...nodes){for(const n of nodes){if(n._parent)n._parent.children=n._parent.children.filter(c=>c!==n);n._parent=this;this.children.push(n);}}
  prepend(...nodes){for(const n of [...nodes].reverse()){if(n._parent)n._parent.children=n._parent.children.filter(c=>c!==n);n._parent=this;this.children.unshift(n);}}
  insertBefore(n,b){if(n._parent)n._parent.children=n._parent.children.filter(c=>c!==n);n._parent=this;const i=this.children.indexOf(b);this.children.splice(i<0?this.children.length:i,0,n);return n;}
  removeAttribute(k){delete this.attributes[k];if(k==='src')delete this.src;}
  replaceChildren(...nodes){for(const n of this.children)n._parent=null;this.children=[];this.append(...nodes);}
  remove(){if(this._parent)this._parent.children=this._parent.children.filter(c=>c!==this);this._parent=null;}
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatch("close");}
  focus(){document.activeElement=this;}
  click(){this.dispatch("click");if(this.tagName==="a")globalThis.__p2Downloaded=this.download;}
  setAttribute(key,value){this.attributes[key]=value;}
  addEventListener(key,fn){(this.listeners[key]??=[]).push(fn);}
  dispatch(key,event={}){for(const fn of this.listeners[key]||[])fn({target:this,currentTarget:this,preventDefault(){},stopPropagation(){},...event});}
  getBoundingClientRect(){return {width:320,height:400,left:0,top:0};}
  getContext(){return this.ctx??={canvas:this,strokeRect(){},measureText(s){return {width:s.length*8}},drawImage(){},translate(){},scale(){},clearRect(){},rect(){},transform(){},clip(){},getTransform(){return {}},labels:[],setTransform(){},fillRect(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},fill(){},stroke(){},save(){},restore(){},setLineDash(){},strokeText(){},fillText(s){this.labels.push(s);}};}
}
globalThis.document={
  head:new Element("head"),body:new Element("body"),
  createElement:tag=>new Element(tag),
  createTextNode:text=>({textContent:text}),
  getElementById:id=>document.head.children.find(el=>el.id===id),
};
globalThis.window={devicePixelRatio:1};
globalThis.ResizeObserver=class{
  constructor(fn){this.fn=fn;this.observed=new Set();}
  observe(target){this.observed.add(target);}
  unobserve(target){this.observed.delete(target);}
  disconnect(){this.observed.clear();}
};
let frames=0;
// Geometry test: do not invoke canvas drawing without a real canvas renderer.
const layoutFrames=new Map(),drawFrames=new Map();
globalThis.requestAnimationFrame=fn=>{const id=++frames;if(fn.name!=="draw")layoutFrames.set(id,fn);else drawFrames.set(id,fn);return id;};
globalThis.cancelAnimationFrame=id=>{layoutFrames.delete(id);drawFrames.delete(id);};
const drawNode=n=>{const once=()=>{const id=n._vmac.raf,fn=drawFrames.get(id);drawFrames.delete(id);fn?.();};const mounted=n._vmac.viewsMounted;once();if(!mounted&&n._vmac.viewsMounted)once();};
function flushLayout(){for(let i=0;i<6;i++){const callbacks=[...layoutFrames.values()];layoutFrames.clear();for(const fn of callbacks)fn();}}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
try {
  await writeFile(join(tmp,"package.json"),'{"type":"module"}');
  await mkdir(join(tmp,"scripts"),{recursive:true});
  await writeFile(join(tmp,"scripts","app.js"),
    'export const app=globalThis.__vmacTestApp={canvas:{},registerExtension(ext){globalThis.__vmacSizeRegistrationCount=(globalThis.__vmacSizeRegistrationCount||0)+1;globalThis.__vmacSizeExtension=ext}};');
  await writeFile(join(tmp,"scripts","api.js"),
    'export const api={fetchApi:(path,opts)=>path.endsWith("pose-library")?globalThis.__vmacTestLibrary(path,opts):path.endsWith("editor-settings")?globalThis.__vmacSettings(path,opts):path.endsWith("output-preview")?globalThis.__vmacTestPreview(path,opts):path.endsWith("batch-report")?globalThis.__vmacTestReport(path,opts):globalThis.__vmacCatalogResponse};');
  await mkdir(join(tmp,"extensions"),{recursive:true});
  await cp(new URL("../frontend_21542/",import.meta.url),join(tmp,"extensions","camera"),{recursive:true});
  await import(pathToFileURL(join(tmp,"extensions","camera","v21542","valhalla_multi_angle.js")).href);
  // A second URL importing the same release must register exactly once.
  await import(pathToFileURL(join(tmp,"extensions","camera","v21542","valhalla_multi_angle.js")).href+"?duplicate=1");
  assert.equal(globalThis.__vmacSizeRegistrationCount,1);
  const ext=globalThis.__vmacSizeExtension;
  class NativeNode {
    constructor(){
      this.size=new Float32Array(this.constructor.size??[330,950]);
      this.properties={};
      this.graph=null; // Real LiteGraph nodes are detached during construction.
      this.widgets=Object.entries({
        lora_profile:raw.profiles[0].name,azimuth:0,elevation:0,framing:"normal",
        pivot_x:.5,pivot_y:.5,snap_to_lora:true,batch_angles:"{}",steps_override:0,subject_description:"",pose_enabled:false,pose_json:"",pose_auto:false,character_masks:"",pose_data_format:"JSON",character_view_map:"",
      }).map(([name,value])=>({name,value,options:{}}));
      this.outputs=[["image","IMAGE"],["prompt","STRING"],["batch_image","IMAGE"],["batch_prompt","STRING"],["suggested_steps","INT"],["pose_image","IMAGE"],["pose_data","STRING,POSE_KEYPOINT"],["batch_pose_image","IMAGE"]].map(([name,type])=>({name,type,links:null}));this.editorAttachments=0;this.arrangeCalls=0;this.nativeSizeCalls=0;
    }
    getInputNode(){if(!this.graph)throw new Error("NullGraphError: getInputNode before graph attachment");return null;}
    getInputLink(){if(!this.graph)throw new Error("NullGraphError: getInputLink before graph attachment");return null;}
    get width(){return this.size[0];}
    setSize(size){this.nativeSizeCalls++;this.size.set(size);if(this.forceNativeMin)this.size[1]=Math.max(this.size[1],this.forceNativeMin);this.onResize?.(this.size);}
    // Emulate a native frontend that resets geometry *after* its configure hook.
    configure(info){
      if(info.size)this.setSize(info.size);
      this.onConfigure?.(info);
      this.setSize([560,980]);
      return 42;
    }
    addDOMWidget(name,type,root,options){
      const widget={name,type,width:340,options,root};
      this.widgets.push(widget);this.editorAttachments++;
      // Synchronous native relayout during widget registration.
      this.setSize([560,1120]);
      return widget;
    }
    arrange(){this.arrangeCalls++;}
    serialize(){const info={size:Array.from(this.size)};this.onSerialize?.(info);return info;}
    setDirtyCanvas(){}
  }
  await ext.beforeRegisterNodeDef(NativeNode,{name:"ValhallaCameraNativeV3"});
  function make(){
    const n=new NativeNode();nodes.push(n);
    // The factory itself asks for the initial dimensions, both before and
    // after onNodeCreated. A legacy frontend also calls setSize late.
    assert.deepEqual(n.computeSize(),[560,320]);
    // The native addInput -> expandToFitContent path may initialize geometry
    // and request dimensions before the graph is attached (ComfyUI regression).
    n.setSize([560,320]);
    assert.deepEqual(n.computeSize(),[560,320],"detached factory must not query graph connections");
    n.onNodeCreated();
    // Hidden internal fields must already participate in neither legacy nor
    // modern layout, while the catalog is still unresolved.
    for(const w of n.widgets.filter(w=>w.name!=="lora_profile")){
      assert.equal(w.hidden,true);assert.equal(w.type,"hidden");
      assert.deepEqual(w.computeSize(),[0,-4]);
      assert.deepEqual(w.computeLayoutSize(),{minHeight:0,maxHeight:0,minWidth:0});
    }
    assert.deepEqual(n.computeSize(),[560,320]);
    n.setSize([330,950]);
    n.graph={incrementVersion(){},setDirtyCanvas(){}};
    n.onAdded();
    return n;
  }
  const dimensions=n=>Array.from(n.size);
  const n=make();
  releaseCatalog({ok:true,json:async()=>({...raw,filename:"camera_lora_profiles.json",warnings:[],node_version:"2.15.42",node_type:"ValhallaCameraNativeV3"})});
  await tick();await tick();flushLayout();assert.equal(n.editorAttachments,1);
  const all=e=>[e,...(e.children||[]).flatMap(all)];
  const surface=()=>n._vmac.maximizer.surface;const lookup=(t)=>all(surface()).find(e=>e.textContent===t);
  const val=k=>n.widgets.find(w=>w.name===k).value;
  const meta=()=>JSON.parse(val("pose_json")).valhalla_pose;
  n.inputs=[{name:"image",link:7}];n.getInputNode=()=>({});
  n._vmac.setImage("mock://reference","Preview","upstream",()=>({naturalWidth:512,naturalHeight:512}));
  await tick();drawNode(n);flushLayout();assert(n._vmac.viewsMounted);
  assert.equal(n._vmac.editor.root.children.length,2);assert.equal(n._vmac.editor.root.children[0].textContent,"Start Editor");n._vmac.launch.click();assert(n._vmac.maximizer.maximized);
  n._vmac.switchMode();flushLayout();drawNode(n);
  assert.equal(val("pose_enabled"),true);
  assert.equal(lookup("Pose").attributes["aria-selected"],"true");
  const bone=lookup("Bone Lock OFF"),volume=lookup("Volume Lock OFF");assert(bone&&volume);
  bone.dispatch("click");assert.equal(meta().anatomy_options.bones.length,1);
  volume.dispatch("click");assert(meta().anatomy_options.volume_reference);
  lookup("🔓 Facing Lock OFF").dispatch("click");assert.equal(meta().batch_facing.mode,"orbit");
  lookup("Camera").click();assert.equal(lookup("Camera").attributes["aria-selected"],"true");
  const roll=all(surface()).find(e=>e.title==="Independent image-plane camera roll, in degrees");roll.value="25";roll.dispatch("change");assert.equal(meta().batch_facing.roll,25);
  const projection=all(surface()).find(e=>e.title?.startsWith("Projection of Desired editor and batch_pose_image"));assert(projection);projection.value="perspective";projection.dispatch("change");
  const fov=all(surface()).find(e=>e.title?.startsWith("Perspective field of view"));fov.value="55";fov.dispatch("change");
  assert.equal(meta().anatomy_options.projection_mode,"perspective");assert.equal(meta().anatomy_options.fov,55);
  lookup("Pose").click();
  const posture=all(surface()).find(e=>e.title?.startsWith("Declared physical posture")),support=all(surface()).find(e=>e.title?.startsWith("Declared support surface"));
  posture.value="seated";posture.dispatch("change");support.value="ground";support.dispatch("change");
  drawNode(n);const hit=n._vmac.desiredPosePanel.getHitLocations().find(h=>h.key==="pose_keypoints_2d"&&h.j===9);assert(hit);
  const cv=n._vmac.desiredCanvas;cv.dispatch("pointerdown",{button:0,pointerId:1,clientX:hit.point[0],clientY:hit.point[1]});cv.dispatch("pointerup",{button:0,pointerId:1,clientX:hit.point[0],clientY:hit.point[1]});
  assert.equal(n._vmac.desiredPosePanel.jointMenu.hidden,false);lookup("Set ground contact").dispatch("click");assert.deepEqual(meta().anatomy_options.ground_contacts,[{posture:"seated",support:"ground",contacts:[],landmarks:["pose_keypoints_2d:9"]}]);
  lookup("Lock joint").click();assert.equal(lookup("Unlock joint").attributes["aria-pressed"],"true");const before=val("pose_json"),moved=JSON.parse(before);moved.people[0].pose_keypoints_2d[9*3]+=10;assert.equal(n._vmac.desiredPosePanel.commitPose(moved),false);assert.equal(val("pose_json"),before);assert.match(n._vmac.desiredPosePanel.getStatus(),/Locked landmark/);lookup("Unlock joint").click();
  lookup("Batch").click();assert.equal(lookup("Batch").attributes["aria-selected"],"true");
  const batchButtons=all(surface()).filter(e=>e.attributes?.["aria-label"]?.startsWith("0° azimuth,")&&!e.disabled);assert(batchButtons.length>=4);for(const b of batchButtons.slice(0,4)){const label=b.attributes["aria-label"];all(surface()).find(e=>e.attributes?.["aria-label"]===label).click();}
  assert.equal(JSON.parse(val("batch_angles"))[raw.profiles[0].id].length,4);
  const storedBefore=val("pose_json");const records=["Pose Alpha","Pose Beta"].map((name,i)=>({id:"saved-"+i,name,category:"My poses",pose:JSON.parse(storedBefore)}));
  globalThis.__vmacTestLibrary=async()=>({ok:true,json:async()=>({schema_version:1,poses:records,presets:[]})});
  const stats=()=>n._vmac.editor.root.children[1].children.map(c=>c.children[0].textContent);
  assert.deepEqual(stats(),["4","0","4"]);
  lookup("Choose from Pose Library…").click();await tick();await tick();
  let picker=document.body.children.find(e=>e.attributes?.["aria-label"]==="Select batch poses");assert(picker?.open);
  const pick=name=>all(picker).find(e=>e.attributes?.["aria-label"]==="Select "+name);
  pick("Pose Alpha").click();pick("Pose Beta").click();all(picker).find(e=>e.textContent==="Apply 2 poses").click();
  const chosen=()=>JSON.parse(val("batch_angles"))._valhalla_batch_poses;
  assert.deepEqual(chosen().map(x=>x.id),["saved-0","saved-1"]);assert.deepEqual(stats(),["4","2","8"]);assert.equal(val("pose_json"),storedBefore);
  all(surface()).find(e=>e.attributes?.["aria-label"]==="Move earlier: Pose Beta").click();assert.deepEqual(chosen().map(x=>x.id),["saved-1","saved-0"]);
  lookup("Clear poses").click();assert.equal(chosen(),undefined);assert.deepEqual(stats(),["4","0","4"]);
  lookup("Choose from Pose Library…").click();await tick();await tick();picker=document.body.children.find(e=>e.attributes?.["aria-label"]==="Select batch poses");pick("Pose Beta").click();pick("Pose Alpha").click();all(picker).find(e=>e.textContent==="Apply 2 poses").click();assert.deepEqual(stats(),["4","2","8"]);
  const gaze=all(surface()).find(e=>e.attributes?.["aria-label"]==="Batch gaze");gaze.value="freeze";gaze.dispatch("change");assert.equal(meta().anatomy_options.batch_gaze,"freeze");
  const gear=all(surface()).find(e=>e.attributes?.["aria-label"]==="View settings");gear.click();lookup("Generation defaults").click();lookup("Use current generation settings").click();lookup("Save as defaults").click();await tick();assert.equal(defaults.batchGaze,"freeze");assert.equal(defaults.generationDefaults.fov,55);gear.click();

  let reportRequest;globalThis.__vmacTestReport=async(path,opts)=>{reportRequest=JSON.parse(opts.body);return {ok:true,json:async()=>({frame_count:1,frames:[{}]})};};
  lookup("Output").click();assert.equal(lookup("Output").attributes["aria-selected"],"true");lookup("Batch diagnostics").dispatch("click");await tick();assert(reportRequest);assert.equal(JSON.parse(reportRequest.pose_json).valhalla_pose.anatomy_options.fov,55);assert.equal(globalThis.__p2Downloaded,"Valhalla_batch_diagnostics.json");
  let requested;
  globalThis.__vmacTestPreview=async(path,opts)=>{requested=JSON.parse(opts.body);return {ok:true,blob:async()=>new Blob(["mock"],{type:"image/png"})};};
  drawNode(n);await tick();
  assert(requested);assert.equal(JSON.parse(requested.batch_angles)._valhalla_batch_poses.length,2);assert.equal(JSON.parse(requested.pose_json).valhalla_pose.batch_facing.roll,25);
  assert.equal(n._vmac.desiredCanvas.style.display,"none");
  const priorFrame=requested.index;lookup("‹ Previous").click();drawNode(n);await tick();assert.equal(requested.index,Math.max(0,priorFrame-1));
  const repr=all(surface()).find(e=>e.title?.startsWith("Inspection only; Actual output"));repr.value="volume";repr.dispatch("change");drawNode(n);await tick();assert.equal(requested.representation,"volume");
  const mode=all(surface()).find(e=>e.attributes?.["aria-label"]==="Conditioning output");mode.value="neutral_combined";mode.dispatch("change");drawNode(n);await tick();assert.equal(meta().anatomy_options.conditioning_mode,"neutral_combined");assert.equal(requested.representation,"combined");assert.equal(JSON.parse(requested.pose_json).valhalla_pose.anatomy_options.conditioning_mode,"neutral_combined");
  const opacity=all(surface()).find(e=>e.attributes?.["aria-label"]==="Skeleton opacity");opacity.value="40";opacity.dispatch("change");drawNode(n);await tick();assert.equal(meta().anatomy_options.skeleton_opacity,40);assert.equal(JSON.parse(requested.pose_json).valhalla_pose.anatomy_options.skeleton_opacity,40);
  mode.value="volume_only";mode.dispatch("change");assert(opacity.disabled);mode.value="skeleton_only";mode.dispatch("change");assert(!opacity.disabled);
  lookup("Contact sheet").click();await tick();await tick();assert.equal(all(surface()).filter(e=>e.className==="vmac-ux-thumb").length,8);lookup("Close sheet").click();
  lookup("Edit pose").dispatch("click");drawNode(n);assert.equal(n._vmac.desiredCanvas.style.display,"");
  assert.equal(lookup("🔒 Bone Lock ON").attributes["aria-pressed"],"true");
  n._vmac.maximizer.restore();assert(!n._vmac.maximizer.maximized);assert.equal(n._vmac.editor.root.children.length,2);
  const n2=make();await tick();await tick();flushLayout();assert.equal(n2.properties.vmac_view.batchGaze,"freeze");assert.equal(n2.properties.vmac_view.axes,true);assert.equal(n2.properties.vmac_view.generationDefaults.fov,55);assert.equal(n2._vmac.editor.root.children.length,2);
  n2.inputs=[{name:"image",link:7}];n2.getInputNode=()=>({});n2._vmac.setImage("mock://reference2","Preview","upstream",()=>({naturalWidth:512,naturalHeight:512}));await tick();drawNode(n2);flushLayout();n2._vmac.launch.click();n2._vmac.switchMode();drawNode(n2);const opts2=JSON.parse(n2.widgets.find(w=>w.name==="pose_json").value).valhalla_pose.anatomy_options;assert.equal(opts2.fov,55);assert.equal(opts2.projection_mode,"perspective");assert.equal(opts2.batch_gaze,"freeze");assert.equal(opts2.ground_contacts,undefined,"new pose does not inherit contacts");

  console.log("PASS: compact editor tabs, contextual contacts and joint lock, camera controls, defaults inherited by new pose, diagnostic export, preview representations and contact sheet");
}finally{
  for(const n of nodes)n.onRemoved?.();
  delete globalThis.__vmacSizeExtension;delete globalThis.__vmacCatalogResponse;delete globalThis.__vmacTestApp;delete globalThis.__vmacTestPreview;
  await rm(tmp,{recursive:true,force:true});
}

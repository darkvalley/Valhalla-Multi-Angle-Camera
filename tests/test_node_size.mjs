// Registered-extension lifecycle regression. Simulate native layout overwriting
// geometry when a delayed DOM widget is attached and at the end of configure.
import assert from "node:assert/strict";
import {mkdtemp,writeFile,cp,rm,mkdir,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

const tmp=await mkdtemp(join(tmpdir(),"vmac-node-size-"));
const nodes=[];
let releaseCatalog;
const catalogReady=new Promise(resolve=>{releaseCatalog=resolve;});
const raw=JSON.parse(await readFile(new URL("../web/camera_lora_profiles.json",import.meta.url),"utf8"));
globalThis.__vmacCatalogResponse=catalogReady;
class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.hidden=false;this.value="";this.style={values:{},setProperty(k,v){this.values[k]=v;}};}
  get firstChild(){return this.children[0];}
  append(...nodes){for(const n of nodes){if(n._parent)n._parent.children=n._parent.children.filter(c=>c!==n);n._parent=this;this.children.push(n);}}
  replaceChildren(...nodes){for(const n of this.children)n._parent=null;this.children=[];this.append(...nodes);}
  remove(){if(this._parent)this._parent.children=this._parent.children.filter(c=>c!==this);this._parent=null;}
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatch("close");}
  focus(){document.activeElement=this;}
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
    'export const api={fetchApi:()=>globalThis.__vmacCatalogResponse};');
  await mkdir(join(tmp,"extensions"),{recursive:true});
  await cp(new URL("../frontend_21519/",import.meta.url),join(tmp,"extensions","camera"),{recursive:true});
  await import(pathToFileURL(join(tmp,"extensions","camera","v21519","valhalla_multi_angle.js")).href);
  // A second URL importing the same release must register exactly once.
  await import(pathToFileURL(join(tmp,"extensions","camera","v21519","valhalla_multi_angle.js")).href+"?duplicate=1");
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
    assert.deepEqual(n.computeSize(),[560,490]);
    // The native addInput -> expandToFitContent path may initialize geometry
    // and request dimensions before the graph is attached (ComfyUI regression).
    n.setSize([560,490]);
    assert.deepEqual(n.computeSize(),[560,490],"detached factory must not query graph connections");
    n.onNodeCreated();
    // Hidden internal fields must already participate in neither legacy nor
    // modern layout, while the catalog is still unresolved.
    for(const w of n.widgets.filter(w=>w.name!=="lora_profile")){
      assert.equal(w.hidden,true);assert.equal(w.type,"hidden");
      assert.deepEqual(w.computeSize(),[0,-4]);
      assert.deepEqual(w.computeLayoutSize(),{minHeight:0,maxHeight:0,minWidth:0});
    }
    assert.deepEqual(n.computeSize(),[560,490]);
    n.setSize([330,950]);
    n.graph={incrementVersion(){},setDirtyCanvas(){}};
    n.onAdded();
    return n;
  }
  const dimensions=n=>Array.from(n.size);
  const {cameraNodeControlRects,cameraNodeControlHit}=await import(pathToFileURL(join(tmp,"extensions","camera","v21519","camera_node_controls.js")).href);
  {
    const n=make();await tick();flushLayout();
    n.pos=[180,330];n.getConnectionPos=(isInput,i)=>[n.pos[0]+n.size[0]-10,n.pos[1]+18+24*i];
    const rects=cameraNodeControlRects(n);
    assert.deepEqual(rects.map(r=>r.id),["info","format"]);
    const center=r=>[r.x+r.w/2,r.y+r.h/2];
    let [info,format]=rects;
    assert.equal(center(format)[1],162);
    const original=dimensions(n),formatWidget=n.widgets.find(w=>w.name==="pose_data_format");
    n.onMouseMove({},center(format));assert.equal(n._vmacNativeControlHover,"format");n.onMouseLeave();assert.equal(n._vmacNativeControlHover,null);
    assert(n.onMouseDown({button:0},center(format)));assert.equal(formatWidget.value,"KPS");assert.equal(n.outputs[6].type,"POSE_KEYPOINT");
    n.outputs[6].links=[42];assert(cameraNodeControlRects(n)[1].disabled);
    n.onMouseDown({button:0},center(format));assert.equal(formatWidget.value,"KPS");
    n.outputs[6].links=null;n.onMouseDown({button:0},center(format));assert.equal(formatWidget.value,"JSON");
    const cv=new Element("canvas"),ctx=cv.getContext("2d");n.onDrawForeground(ctx);assert(ctx.labels.includes("i"));assert(ctx.labels.includes("JSON"));
    n.onMouseDown({button:0},center(info));const modal=document.body.children.find(e=>e.className==="valhalla-camera-info");assert(modal?.open);n._vmacCloseNativeInfo();assert(!modal.open);
    const menu=[];n.getExtraMenuOptions(null,menu);assert(menu.some(e=>e.content.startsWith("ⓘ Info")));assert(menu.some(e=>e.content.startsWith("Pose data: JSON")));
    assert.deepEqual(dimensions(n),original);
    n.flags={collapsed:true};assert.deepEqual(cameraNodeControlRects(n),[]);assert.equal(cameraNodeControlHit(n,center(format)),null);n.flags.collapsed=false;
    n.size[0]+=123;assert.equal(cameraNodeControlRects(n)[1].x,format.x+123);
    n.onRemoved();
    console.log("PASS: native info and pose-data controls follow output position and resize, handle hover/hit, respect linked/collapsed slots, preserve geometry and retain context menu access");
  }
  console.log("PASS: native factory computes size while graph is null; graph-dependent input helpers never run before onAdded");
  const fresh=make();
  assert.deepEqual(dimensions(fresh),[560,490],"new node must match the compact default before profiles resolve");
  const landscape=make();
  const original={size:[980,640],properties:{existing:true}};
  assert.equal(landscape.configure(original),42);
  assert.deepEqual(original.size,[980,640],"workflow input must not be mutated");
  assert.deepEqual(dimensions(landscape),[980,640],"native configure must retain saved dimensions");
  assert.deepEqual(landscape.serialize().size,[980,640]);
  const portrait=make();portrait.configure({size:[620,860]});
  const legacy=make();legacy.configure({size:[0,null]});
  assert.deepEqual(dimensions(legacy),[560,490]);
  const pending=make();
  globalThis.__vmacTestApp.canvas.resizing_node=pending;
  pending.setSize([835,695]); // explicit manual resize while catalog still loading
  globalThis.__vmacTestApp.canvas.resizing_node=null;
  const direct=make();direct.onConfigure({size:[780,900]}); // alternate host hook
  // A node deleted while loading must not have its DOM editor attached.
  const removed=make();removed.onRemoved();
  // Even after the first graph-add layout frames have passed, a still-pending
  // catalog must not turn the type's factory minimum into a narrow node.
  flushLayout();
  assert.deepEqual(fresh.computeSize(),[560,490]);
  assert.deepEqual(landscape.computeSize(),[980,640]);
  releaseCatalog({ok:true,json:async()=>({...raw,filename:"camera_lora_profiles.json",warnings:[],node_version:"2.15.19",node_type:"ValhallaCameraNativeV3"})});
  await tick();await tick();
  // A late reflow after addDOMWidget must not replace the intended size.
  fresh.setSize([360,1040]);landscape.setSize([390,1170]);
  assert.deepEqual(fresh.serialize().size,[560,490]);
  flushLayout();
  for(const [node,size] of [[fresh,[560,490]],[landscape,[980,640]],[portrait,[620,860]],
    [pending,[835,695]],[legacy,[560,490]],[direct,[780,900]]]){
    assert.ok(node._vmac,"real editor must attach");
    assert.equal(node._vmac.root.className,"vmac-native-v21519");
    assert.equal(node._vmac.root.dataset.release,"2.15.19");
    assert.equal(node.editorAttachments,1);
    assert.deepEqual(dimensions(node),size,"DOM-widget attachment must not overwrite geometry");
    assert.deepEqual(node.serialize().size,size);
    assert.equal(node.widgets.find(w=>w.name==="camera_editor").width,size[0]);
  }
  assert.equal(removed.editorAttachments,0);
  assert.equal(fresh.arrangeCalls,0,"empty startup must NEVER invoke native arrange");
  assert.deepEqual(fresh.computeSize(),[560,490],"post-attach computeSize must retain screenshot default");
  // Real-world regression: a native layout task runs *after* initial mount
  // has settled, and may also mutate the size in-place without onResize.
  fresh.setSize([350,1100]);
  assert.deepEqual(dimensions(fresh),[560,490],"late native narrow/tall reflow must be rejected");
  fresh.setSize([960,640]);
  assert.deepEqual(dimensions(fresh),[560,490],"obsolete wide native size must be rejected for a new unresized node");
  fresh.setSize([960,680]);
  assert.deepEqual(dimensions(fresh),[560,490],"old wide template dimensions must not replace the new default");
  fresh.size.set([960,640]);fresh.onDrawForeground();assert.deepEqual(dimensions(fresh),[560,490]);
  fresh.size.set([960,640]);
  fresh.widgets.find(w=>w.name==="camera_editor").options.onDraw();
  assert.deepEqual(dimensions(fresh),[560,490]);
  // The actual screenshot showed a same-width tall node. A feedback loop
  // can grow gradually, not just by one huge step. No native step may
  // redefine the fresh intended size, including a silent width/height write.
  const freshEditor=fresh.widgets.find(w=>w.name==="camera_editor");
  assert.equal(freshEditor.options.getHeight(),132);
  assert.equal(freshEditor.options.getMaxHeight,undefined,"host must not enforce a fixed maximum");
  assert.deepEqual(freshEditor.computeSize(),[560,132]);assert.deepEqual(freshEditor.computeLayoutSize(),{minHeight:132,minWidth:0});
  assert.equal(fresh._vmac.root.style.values["--vmac-editor-height"],"112px");
  // Preserve 2.8.3's compact geometry even when the host reports
  // stale/misleading allocations. Only a connected editor may expand
  // visually, and the display must remain independently bounded.
  const rootStyle=document.getElementById("valhalla-mac-style-v21519").textContent;
  assert.match(rootStyle,/height:var\(--vmac-display-height,112px\); max-height:none/);
  assert.equal(freshEditor.options.margin,undefined);
  const hostileWrapper={classList:{contains:c=>c==="dom-widget"},clientHeight:2500};
  fresh._vmac.root.parentElement=hostileWrapper;
  const countBeforeHostile=fresh.nativeSizeCalls;
  Object.defineProperty(fresh,"height",{configurable:true,value:8000});
  Object.defineProperty(fresh,"width",{configurable:true,value:250});
  for(const [y,height] of [[1,2500],[24,5000],[146,5000],[208,8000],[400,660],[0,20]]){
    assert.equal(fresh._vmac.root.dataset.layout,"static");
    freshEditor.y=y;freshEditor.last_y=y;freshEditor.computedHeight=height;
    hostileWrapper.clientHeight=height;
    freshEditor.options.onDraw();freshEditor.options.afterResize();fresh._vmac.resizeObserver.fn();
    assert.equal(freshEditor.options.getHeight(),132);
    assert.equal(fresh._vmac.root.style.values["--vmac-editor-height"],"112px");
    assert.equal(fresh._vmac.root.style.values["--vmac-display-height"],"112px");
    assert.deepEqual(dimensions(fresh),[560,490]);
    assert.equal(freshEditor.width,560,"no stale rendered width during static startup");
    assert(!fresh._vmac.resizeObserver.observed.has(hostileWrapper));
  }
  delete fresh.width;delete fresh.height;
  flushLayout();
  assert.equal(fresh.nativeSizeCalls,countBeforeHostile,"empty observers and paint must not invoke setSize");
  assert.equal(fresh.arrangeCalls,0,"empty host y changes must not schedule arrange");
  delete fresh._vmac.root.parentElement;delete freshEditor.y;delete freshEditor.last_y;delete freshEditor.computedHeight;
  assert.equal(fresh._vmac.root.style.values["--comfy-widget-max-height"],undefined);
  fresh.forceNativeMin=700;fresh.setSize([560,490]);assert.deepEqual(dimensions(fresh),[560,490]);
  fresh.forceNativeMin=1500;fresh.setSize([560,490]);assert.deepEqual(dimensions(fresh),[560,490]);
  fresh.forceNativeMin=null;

  assert(freshEditor.options.getMinHeight()===132);
  for(const height of [660,700,780,870,960,1100,2050]){
    fresh.setSize([640,height]);assert.deepEqual(dimensions(fresh),[560,490]);
    fresh.size.set([630,height]);freshEditor.options.onDraw();
    assert.deepEqual(dimensions(fresh),[560,490]);
    assert.equal(freshEditor.options.getHeight(),132);
  }
  // Hosts that size to the compact widget plus native rows should not
  // shrink the intended nearly-square empty outline or grow it.
  fresh.setSize([560,freshEditor.options.getHeight()+192]);
  assert.deepEqual(dimensions(fresh),[560,490]);
  // The legacy width is still allowed for an explicitly saved or manual size.
  const intentionalWide=make();intentionalWide.configure({size:[960,640]});
  const manualWide=make();await tick();flushLayout();
  globalThis.__vmacTestApp.canvas.resizing_node=manualWide;
  manualWide.setSize([960,640]);
  globalThis.__vmacTestApp.canvas.resizing_node=null;
  flushLayout();
  assert.deepEqual(intentionalWide.serialize().size,[960,640]);
  assert.deepEqual(manualWide.serialize().size,[960,640]);
  const switchRoot=fresh._vmac.root;
  assert.equal(switchRoot.dataset.release,"2.15.19");
  const titleGroup=switchRoot.children[0].children[0];
  const viewRow=switchRoot.children.find(el=>el.className==="vmac-views");
  assert(titleGroup.children[0].textContent.endsWith("2D REFERENCE"));
  assert.equal(titleGroup.children[1].className,"vmac-mode-switch");
  assert.equal(titleGroup.children[1].attributes["aria-pressed"],"false");assert.equal(titleGroup.children[1].hidden,true);
  assert.equal(viewRow.children.length,0);
  assert.equal(viewRow.hidden,true);
  drawNode(fresh);
  assert.equal(fresh._vmac.overview.ctx,undefined,"empty Orbit must never initialize a renderer");
  assert.equal(fresh._vmac.preview.ctx,undefined,"empty Front must never initialize a renderer");
  assert.equal(fresh._vmac.desiredCanvas.ctx,undefined,"empty Desired must never initialize a renderer");
  // Actual arrival/disconnection lifecycle; a linked port alone must not instantiate the canvases.
  const detached=make();await tick();flushLayout();
  const attachedGraph=detached.graph;
  detached.graph=null;
  assert.doesNotThrow(()=>detached._vmac.refreshSource(),"editor source refresh must also tolerate a temporarily detached graph");
  assert.doesNotThrow(()=>detached.computeSize());
  detached.graph=attachedGraph;detached.onRemoved();
  console.log("PASS: source preview refresh and layout tolerate temporary graph detachment");
  const lazy=make();await tick();flushLayout();
  let resolvePreview;
  const previewPending=new Promise(resolve=>{resolvePreview=resolve});
  const source={};
  lazy.inputs=[{name:"image",link:7}];
  lazy.getInputNode=()=>lazy.inputs[0].link!=null?source:null;
  lazy._vmac.setImage("mock://lazy","Preview","upstream",()=>previewPending);
  drawNode(lazy);
  assert.equal(lazy._vmac.views.children.length,0);
  assert.equal(lazy._vmac.overview.ctx,undefined);
  assert.deepEqual(dimensions(lazy),[560,490]);
  resolvePreview({naturalWidth:512,naturalHeight:512});
  await tick();drawNode(lazy);
  assert.equal(lazy._vmac.views.hidden,false);
  assert.equal(lazy._vmac.views.children.length,3);
  assert(lazy._vmac.overview.ctx);
  assert(lazy._vmac.preview.ctx);
  assert.deepEqual(dimensions(lazy),[560,532]);
  // Legacy allocation may be stale. Use the actual graph y and margins,
  // not computedHeight, so the editor ends at the outline's bottom inset.
  const lazyEditor=lazy.widgets.find(w=>w.name==="camera_editor");
  lazyEditor.y=150;lazyEditor.computedHeight=210;
  lazyEditor.options.onDraw();
  assert.equal(lazy._vmac.root.style.values["--vmac-display-height"],"358px");
  assert.equal(lazy._vmac.root.style.values["--vmac-editor-height"],"358px");
  assert.equal(lazyEditor.options.getHeight(),378);
  assert.deepEqual(dimensions(lazy),[560,532]);
  delete lazyEditor.y;
  lazy.inputs[0].link=null;lazy._vmac.refreshSource();drawNode(lazy);
  assert.equal(lazy._vmac.views.hidden,true);
  assert.equal(lazy._vmac.views.children.length,0);
  assert.equal(lazy._vmac.overview.height,1);
  assert.deepEqual(dimensions(lazy),[560,490]);
  assert.equal(lazy._vmac.root.style.values["--vmac-display-height"],"112px");
  assert.equal(lazy._vmac.info,null);
  delete lazyEditor.computedHeight;
  // A stale execution arriving after unplugging cannot remount the view.
  lazy.onExecuted({camera_preview:[{filename:"stale.png"}]});drawNode(lazy);
  assert.equal(lazy._vmac.viewsMounted,false);
  async function connectReference(n){
    n.inputs??=[{name:"image",link:1}];
    const src={};
    n.getInputNode=()=>src;
    n._vmac.setImage("mock://reference","Preview","upstream",()=>({naturalWidth:512,naturalHeight:512}));
    await tick();drawNode(n);flushLayout();
    assert.equal(n._vmac.viewsMounted,true);
  }
  lazy.inputs[0].link=7;await connectReference(lazy);
  const empty3d=make();await tick();flushLayout();
  empty3d._vmac.switchMode();flushLayout();drawNode(empty3d);
  assert.equal(empty3d._vmac.viewsMounted,false);
  assert.equal(empty3d._vmac.desiredCanvas.ctx,undefined);
  assert.deepEqual(dimensions(empty3d),[560,490]);
  await connectReference(empty3d);
  assert.equal(empty3d._vmac.viewsMounted,true);
  assert.deepEqual(dimensions(empty3d),[1080,790]);
  assert(empty3d._vmac.desiredCanvas.ctx);
  const manuallySized=make();await tick();flushLayout();
  manuallySized.onConfigure({size:[2000,2400]});
  await connectReference(manuallySized);
  assert.deepEqual(dimensions(manuallySized),[2000,2400]);
  manuallySized.inputs[0].link=null;manuallySized.getInputNode=()=>null;
  manuallySized._vmac.refreshSource();drawNode(manuallySized);
  assert.equal(manuallySized._vmac.viewsMounted,false);
  assert.deepEqual(dimensions(manuallySized),[2000,2400]);

  console.log("PASS: empty references skip DOM/canvas initialization; real preview mounts, unplugging unmounts and stale execution is ignored");
  const poseNative=fresh.widgets.find(w=>w.name==="pose_enabled");
  poseNative.hidden=false;
  fresh.widgets.find(w=>w.name==="camera_editor").options.onDraw();
  assert.equal(poseNative.hidden,true,"rehide native pose fields after host widget rebuild");
  poseNative.computeSize=()=>[200,30];poseNative.computeLayoutSize=()=>({minHeight:30,maxHeight:30,minWidth:200});
  fresh.widgets.find(w=>w.name==="camera_editor").options.onDraw();
  assert.deepEqual(poseNative.computeSize(),[0,-4]);
  assert.deepEqual(poseNative.computeLayoutSize(),{minHeight:0,maxHeight:0,minWidth:0});

  fresh.setSize([560,1400]);
  assert.deepEqual(dimensions(fresh),[560,490],"late reflow at the minimum width must be rejected");
  fresh.setSize([680,1800]);
  assert.deepEqual(dimensions(fresh),[560,490],"runaway widget height at the correct width must be rejected");
  fresh.size.set([340,1200]);
  fresh.widgets.find(w=>w.name==="camera_editor").options.onDraw();
  assert.deepEqual(dimensions(fresh),[560,490],"draw must repair a silent late provisional layout");
  fresh.size.set([330,1050]);
  assert.deepEqual(fresh.serialize().size,[560,490],"a late collapsed size must not be persisted");
  // A deliberately resized narrow portrait node, including an explicit
  // saved portrait, must never be treated as an automatic collapse.
  globalThis.__vmacTestApp.canvas.resizing_node=fresh;
  fresh.setSize([470,980]);
  globalThis.__vmacTestApp.canvas.resizing_node=null;
  assert.deepEqual(fresh.serialize().size,[470,980]);
  const narrowPortrait=make();narrowPortrait.configure(fresh.serialize());
  await tick();flushLayout();
  assert.deepEqual(dimensions(narrowPortrait),[470,980]);
  // Large saved workflows are intentional: keep the full height and width.
  const tall=make();tall.configure({size:[640,2050]});await tick();flushLayout();
  assert.deepEqual(dimensions(tall),[640,2050]);
  assert.deepEqual(tall.serialize().size,[640,2050]);
  const tallEditor=tall.widgets.find(w=>w.name==="camera_editor");
  assert.equal(tallEditor.options.getHeight(),132);
  assert.equal(tallEditor.options.getMaxHeight,undefined);
  assert.equal(tall._vmac.root.style.values["--vmac-editor-height"],"112px");
  tall.size.set([640,2400]);tallEditor.options.onDraw();
  assert.deepEqual(dimensions(tall),[640,2400]);
  assert.equal(tallEditor.options.getHeight(),132);
  assert.equal(tall._vmac.root.style.values["--vmac-editor-height"],"112px");
  tallEditor.y=1;tallEditor.computedHeight=12000;
  tall._vmac.root.parentElement={classList:{contains:c=>c==="dom-widget"},clientHeight:10000};
  tallEditor.options.onDraw();tallEditor.options.afterResize();tall._vmac.resizeObserver.fn();
  assert.equal(tallEditor.options.getHeight(),132);
  assert.equal(tall._vmac.root.style.values["--vmac-editor-height"],"112px");
  assert.equal(tall._vmac.root.style.values["--vmac-display-height"],"112px");
  assert.deepEqual(dimensions(tall),[640,2400]);
  delete tall._vmac.root.parentElement;delete tallEditor.y;delete tallEditor.computedHeight;tallEditor.options.onDraw();
  // Direct restore/undo and mode-specific geometry retain dimensions too.
  fresh.onConfigure({size:[2700,3000]});flushLayout();
  assert.deepEqual(dimensions(fresh),[2700,3000]);
  fresh.properties.vmac_mode_sizes={"2d":[640,2000],"3d":[2080,1800]};
  fresh.serialize();assert.deepEqual(fresh.properties.vmac_mode_sizes,{"2d":[640,2000],"3d":[2080,1800]});
  delete fresh.properties.vmac_mode_sizes;
  // Independent resizing is preserved; no square lock, no change to camera data.
  landscape.setSize([1040,710]);
  const saved=JSON.parse(JSON.stringify(landscape.serialize()));
  assert.deepEqual(saved.size,[1040,710]);
  const reopened=make();reopened.configure(saved);await tick();flushLayout();
  assert.deepEqual(dimensions(reopened),[1040,710]);
  assert.equal(reopened.widgets.find(w=>w.name==="camera_editor").width,1040);
  const oldStretched=make();oldStretched.configure({size:[560,1900]});await tick();flushLayout();
  assert.deepEqual(dimensions(oldStretched),[560,1900]);
  const findCompact=(e)=>e.textContent==="Compact"?e:e.children?.map(findCompact).find(Boolean);
  findCompact(oldStretched._vmac.root).dispatch("click");flushLayout();
  assert.deepEqual(dimensions(oldStretched),[560,490],"Compact actually resets the host node outline");
  // Newer native canvas hosts do not always expose resizing_node. Exercise
  // the real corner gesture fallback, unrestricted size, and listener cleanup.
  class Target{
    constructor(){this.handlers=new Map();}
    addEventListener(name,fn){if(!this.handlers.has(name))this.handlers.set(name,new Set());this.handlers.get(name).add(fn);}
    removeEventListener(name,fn){this.handlers.get(name)?.delete(fn);}
    emit(name,e){for(const fn of this.handlers.get(name)||[])fn({type:name,...e});}
    getBoundingClientRect(){return {left:0,top:0};}
  }
  const host=globalThis.__vmacTestApp.canvas,canvasTarget=new Target(),windowTarget=new Target();
  host.canvas=canvasTarget;host.convertEventToCanvasOffset=e=>[e.clientX,e.clientY];
  window.addEventListener=windowTarget.addEventListener.bind(windowTarget);
  window.removeEventListener=windowTarget.removeEventListener.bind(windowTarget);
  const manualGesture=make();manualGesture.pos=[100,100];await tick();flushLayout();
  canvasTarget.emit("pointerdown",{button:0,pointerId:51,clientX:655,clientY:585});
  manualGesture.setSize([730,780]);assert.deepEqual(dimensions(manualGesture),[730,780]);
  manualGesture.setSize([2100,2300]);assert.deepEqual(dimensions(manualGesture),[2100,2300]);
  windowTarget.emit("pointerup",{pointerId:51});
  manualGesture.setSize([730,1250]);assert.deepEqual(dimensions(manualGesture),[730,1250]);
  // The window-level capture also covers DOM-rendered resize handles.
  const domGesture=make();domGesture.pos=[200,200];await tick();flushLayout();
  windowTarget.emit("pointerdown",{button:0,pointerId:52,clientX:755,clientY:685});
  domGesture.setSize([1800,532]);assert.deepEqual(dimensions(domGesture),[1800,532]);
  domGesture.setSize([1800,2500]);assert.deepEqual(dimensions(domGesture),[1800,2500]);
  windowTarget.emit("pointerup",{pointerId:52});
  const largeSaved=JSON.parse(JSON.stringify(domGesture.serialize()));
  assert.deepEqual(largeSaved.size,[1800,2500]);
  domGesture.configure(largeSaved);flushLayout();assert.deepEqual(dimensions(domGesture),[1800,2500]);
  domGesture.onRemoved();
  assert.equal(canvasTarget.handlers.get("pointerdown").size,1);
  manualGesture.onRemoved();assert.equal(canvasTarget.handlers.get("pointerdown").size,0);
  delete host.canvas;delete host.convertEventToCanvasOffset;
  // Direct restore/undo on a fully attached node must still preserve dimensions.
  reopened.configure({size:[650,960]});flushLayout();
  assert.deepEqual(dimensions(reopened),[650,960]);
  assert.equal(reopened.editorAttachments,1);
  assert.equal(reopened.widgets.find(w=>w.name==="camera_editor").width,650);
  // Multiple save/reload cycles must not drift in either direction.
  for(let i=0;i<3;i++){reopened.configure(reopened.serialize());flushLayout();assert.deepEqual(dimensions(reopened),[650,960]);}
  // Normal batch opens fullscreen without changing the saved node size.
  const batchNode=make();await tick();flushLayout();await connectReference(batchNode);
  const tool=batchNode._vmac.root.children.flatMap(x=>x.children||[])
    .flatMap(x=>x.children||[]).find(x=>String(x.textContent).startsWith("Batch angles"));
  const normalSize=dimensions(batchNode);
  assert.ok(tool);tool.dispatch("click");
  assert(batchNode._vmac.maximized);assert(batchNode._vmac.batchOpen);
  assert.deepEqual(batchNode.serialize().size,normalSize);
  batchNode._vmac.maximizer.restore();assert(!batchNode._vmac.maximized);
  // The actual pose switch in the registered node writes native, persisted
  // workflow widgets while leaving the old profile/camera values unchanged.
  const scan=(e,fn)=>fn(e)?e:(e.children||[]).map(x=>scan(x,fn)).find(Boolean);
  const mode=scan(batchNode._vmac.root,e=>e.attributes?.["aria-label"]==="Switch 2D / 3D reference mode");
  assert(mode);assert.equal(mode.attributes["aria-pressed"],"false");
  assert.equal(batchNode._vmac.root.dataset.mode,"2d");
  const contextMenu=[];batchNode.getExtraMenuOptions(null,contextMenu);
  assert(contextMenu.some(item=>item.content==="Activate 3D pose editor"));
  const w=name=>batchNode.widgets.find(x=>x.name===name);
  const oldAz=w("azimuth").value,oldBatch=w("batch_angles").value;
  mode.dispatch("click");flushLayout();
  assert.equal(w("pose_enabled").value,true);
  assert.equal(mode.attributes["aria-pressed"],"true");
  assert.equal(batchNode._vmac.root.dataset.mode,"3d");
  assert.equal(batchNode._vmac.currentPosePanel.controls.hidden,true);
  assert.equal(batchNode._vmac.currentPosePanel.header.hidden,false);
  drawNode(batchNode);
  const panes=batchNode._vmac.root.children.find(e=>e.className==="vmac-views").children;
  assert(panes.every(p=>p.children[0].className==="vmac-pane-head"));
  assert(panes[1].children[0].children[0].textContent.includes("FRONT · CURRENT POSE"));
  assert(panes[2].children[0].children[0].textContent.startsWith("DESIRED · AZ "));
  assert(panes[0].children[0].children[0].textContent.startsWith("ORBIT"));
  assert(panes[1].children[0].children[1].children[0].children.some(c=>c.attributes["aria-label"]==="Current pose library"));
  assert.deepEqual(dimensions(batchNode),[1080,790]);
  const savedPose=w("pose_json").value;
  assert.equal(JSON.parse(savedPose).people[0].pose_keypoints_2d.length,54);
  assert(JSON.parse(batchNode.properties.vmac_source_pose).people.length);
  assert.equal(w("azimuth").value,oldAz);assert.equal(w("batch_angles").value,oldBatch);
  {
    const facing=scan(batchNode._vmac.root,e=>e.attributes?.["aria-label"]==="Reverse Current pose facing");
    assert(facing&&!facing.hidden);
    const before=batchNode.properties.vmac_source_pose;
    const {referenceHeading}=await import(pathToFileURL(join(tmp,"extensions","camera","v21519","pose_orientation.js")).href);
    facing.dispatch("click");drawNode(batchNode);
    const after=batchNode.properties.vmac_source_pose;
    assert.notEqual(after,before);
    assert(Math.abs(Math.abs(referenceHeading(JSON.parse(after)))-180)<1e-6);
    assert.equal(w("pose_json").value,savedPose);
    assert.equal(w("azimuth").value,oldAz);assert.equal(w("batch_angles").value,oldBatch);
    batchNode._vmac.currentPosePanel.undo();drawNode(batchNode);
    assert.equal(batchNode.properties.vmac_source_pose,before,"plain IMAGE facing is a single undoable edit");
  }

  batchNode.setSize([1170,790]);
  mode.dispatch("click");flushLayout();
  assert.equal(w("pose_enabled").value,false);assert.equal(w("pose_json").value,savedPose);
  assert.equal(batchNode._vmac.currentPosePanel.controls.hidden,true);
  drawNode(batchNode);
  assert.equal(panes[1].children[0].children[0].textContent,"FRONT");
  assert.deepEqual(dimensions(batchNode),normalSize);
  mode.dispatch("click");flushLayout();
  assert.equal(w("pose_enabled").value,true);assert.equal(w("pose_json").value,savedPose);
  assert.deepEqual(dimensions(batchNode),[1170,790]);
  // Direct restore retains mode and the explicitly saved geometry, not a new
  // default 3D width. Existing 2D workflow values and ports stay intact.
  batchNode.onConfigure({size:[950,680]});flushLayout();
  assert.equal(batchNode._vmac.root.dataset.mode,"3d");
  assert.deepEqual(dimensions(batchNode),[950,680]);
  {
  const edited=JSON.parse(savedPose);edited.people[0].pose_keypoints_2d[12]+=20;
  const panel=batchNode._vmac.desiredPosePanel;
  assert(panel.commitPose(edited));const editedRaw=w("pose_json").value;
  batchNode.onConfigure({size:[950,680]});flushLayout();
  const undo=scan(panel.controls,e=>e.textContent==="Undo"),redo=scan(panel.controls,e=>e.textContent==="Redo");
  assert(!undo.disabled);undo.dispatch("click");assert.equal(w("pose_json").value,savedPose);
  assert(!redo.disabled);redo.dispatch("click");assert.equal(w("pose_json").value,editedRaw);
  undo.dispatch("click");assert.equal(w("pose_json").value,savedPose);
  }
  // An old positional placeholder cannot accidentally turn the pose on.
  w("pose_enabled").value="";batchNode.onConfigure({size:[560,750]});
  assert.equal(w("pose_enabled").value,false);
  console.log("PASS: actual mode switch, source/desired persistence, independent mode sizes and legacy placeholder migration");
  const detectedNode=make();await tick();flushLayout();
  detectedNode.inputs=[{name:"image",link:1},{name:"pose_input",link:2}];await connectReference(detectedNode);
  const {presetPose,addDetailGuide,projectPose}=await import(pathToFileURL(join(tmp,"extensions","camera","v21519","pose_core.js")).href);
  const external=presetPose("standing");addDetailGuide(external,0,"face_keypoints_2d");
  const packet={source:external,desired:external,label:"Anima WholeBody-133",frames:1,signature:"detector-a"};
  const msg={pose_detection:[JSON.stringify(packet)]};
  detectedNode.onExecuted(msg);flushLayout();drawNode(detectedNode);
  const dw=name=>detectedNode.widgets.find(x=>x.name===name);
  assert.equal(dw("pose_enabled").value,true,"first connected detection opens 3D mode");
  assert.equal(dw("pose_auto").value,true);
  assert.deepEqual(dimensions(detectedNode),[1080,790]);
  assert.equal(JSON.parse(dw("pose_json").value).people[0].face_keypoints_2d.length,210);
  const before=dw("pose_json").value;
  const edit=JSON.parse(before);edit.valhalla_pose.name="Manual detail edit";dw("pose_json").value=JSON.stringify(edit);dw("pose_auto").value=false;
  const current=JSON.parse(detectedNode.properties.vmac_source_pose);current.valhalla_pose.name="Current correction";
  detectedNode.properties.vmac_source_pose=JSON.stringify(current);
  detectedNode.onExecuted(msg);assert.equal(detectedNode.properties.vmac_source_pose,JSON.stringify(current));
  const next=presetPose("seated");
  detectedNode.onExecuted({pose_detection:[JSON.stringify({...packet,source:next,desired:next,signature:"detector-b",label:"OpenPose / DWPose"})]});
  assert.equal(dw("pose_json").value,JSON.stringify(edit),"new reference must not overwrite manual Desired");
  assert.equal(JSON.parse(detectedNode.properties.vmac_source_pose).valhalla_pose.name,"Seated");
  detectedNode.onExecuted({pose_detection_error:["No person detected"]});
  assert.equal(detectedNode._vmac.detectionError,"No person detected");
  detectedNode.onExecuted({pose_detection:[JSON.stringify({...packet,source:next,desired:next,signature:"detector-b"})]});
  assert.equal(detectedNode._vmac.detectionError,null);
  console.log("PASS: real extension detection lifecycle, compact mode auto-expand, rerun correction retention, new-image import, desired protection and recovery");
  // Actual extension connection path: no execution message is necessary.
  const cropped=make();await tick();flushLayout();
  const upstream={_valhallaLocal:{preview:{src:"full.jpg",complete:true,naturalWidth:640}},widgets:Object.entries({directory:"C:/refs",image:"Jasmin.png",crop_box:"crop A",rotation:0,max_dimension:2000}).map(([name,value])=>({name,value}))};
  cropped.getInputNode=()=>upstream;
  const previousFetch=globalThis.fetch,previousImage=globalThis.Image;
  globalThis.fetch=async url=>{
    const params=new URL(url,"http://localhost").searchParams;
    const second=params.get("crop_box")==="crop B";
    return {ok:true,json:async()=>({width:1448,height:1088,crop_x:48,crop_y:4,crop_width:second?280:366,crop_height:1034,canvas_width:second?280:366,canvas_height:1034})};
  };
  globalThis.Image=class{
    constructor(){this.naturalWidth=640;this.naturalHeight=481;}
    set src(value){this.url=value;queueMicrotask(()=>this.onload?.());}
  };
  const oldContext=Element.prototype.getContext;
  Element.prototype.getContext=function(){const ctx=oldContext.call(this);ctx.drawImage??=()=>{};return ctx;};
  cropped._vmac.refreshSource();await tick();await tick();
  assert.equal(cropped._vmac.sourceKind,"upstream");assert.equal(cropped._vmac.image.naturalWidth,366);
  assert.equal(cropped._vmac.image.naturalHeight,1034);
  upstream.widgets.find(w=>w.name==="crop_box").value="crop B";
  cropped._vmac.refreshSource();await tick();await tick();
  assert.equal(cropped._vmac.image.naturalWidth,280);
  globalThis.fetch=previousFetch;globalThis.Image=previousImage;Element.prototype.getContext=oldContext;
  console.log("PASS: connected Local Image Browser crop preview changes before workflow execution");
  // Both image sockets are connected: the sheet port must take priority.
  const sheetNode=make();await tick();flushLayout();
  sheetNode.inputs=[{name:"image",link:1},{name:"pose_input",link:null},{name:"character_sheet",link:2}];
  const ordinary={comfyClass:"LoadImage",widgets:[{name:"image",value:"ordinary.png"}]};
  const sheet={comfyClass:"LoadImage",widgets:[{name:"image",value:"sheet.webp"}]};
  sheetNode.getInputNode=i=>sheetNode.inputs[i]?.link==null?null:i===2?sheet:ordinary;
  globalThis.Image=class{
    set src(url){this.naturalWidth=url.includes("sheet.webp")?1448:200;this.naturalHeight=url.includes("sheet.webp")?1086:600;queueMicrotask(()=>this.onload?.());}
  };
  Element.prototype.getContext=function(){
    const ctx=oldContext.call(this);
    for(const fn of ["drawImage","translate","scale","clearRect","transform","clip"])ctx[fn]??=()=>{};
    ctx.getTransform??=()=>({});ctx.canvas=this;
    return ctx;
  };
  sheetNode._vmac.refreshSource();await tick();await tick();
  assert.equal(sheetNode._vmac.sheetImage.naturalWidth,1448);
  drawNode(sheetNode);
  assert.equal(sheetNode._vmac.image,null);
  assert.equal(sheetNode._vmac.viewsMounted,false);
  assert.equal(sheetNode._vmac.views.children.length,0);
  assert.deepEqual(dimensions(sheetNode),[720,662]);
  const sheetWidgets=name=>sheetNode.widgets.find(w=>w.name===name);
  assert.equal(sheetWidgets("character_masks").type,"hidden");
  assert.equal(sheetWidgets("character_masks").options.socketless,true);
  const inline=sheetNode._vmac.sheetEditor;
  assert(inline);assert.equal(inline.apply.disabled,true);assert.equal(Object.keys(inline.config.masks).length,0);
  assert.equal(inline.canvas.ctx.canvas,inline.canvas);
  // Four required boxes are explicitly drawn in the inline panel; first 3 cannot open camera.
  const rects=[[0,0,.25,1],[.25,0,.5,1],[.5,0,.75,1],[.75,0,1,1]];
  for(let i=0;i<rects.length;i++){
    const [x0,y0,x1,y1]=rects[i];
    inline.canvas.dispatch("pointerdown",{button:0,pointerId:1,clientX:x0*320,clientY:y0*400});
    inline.canvas.dispatch("pointerup",{button:0,pointerId:1,clientX:x1*320,clientY:y1*400});
    assert.equal(inline.apply.disabled,i<3);
  }
  assert.equal(sheetNode._vmac.viewsMounted,false,"must explicitly apply before showing camera");
  inline.apply.dispatch("click");drawNode(sheetNode);
  assert.equal(sheetNode._vmac.sheetEditor,null);
  assert.equal(sheetNode._vmac.viewsMounted,true);assert.equal(sheetNode._vmac.image.naturalWidth,362);
  assert.equal(Object.keys(JSON.parse(sheetWidgets("character_masks").value).masks).length,4);
  const required={three_quarter:[.25,0,.5,1],side:[.5,0,.75,1],back:[.75,0,1,1]};
  const scanMask=(e,p)=>p(e)?e:e.children?.map(x=>scanMask(x,p)).find(Boolean);
  scanMask(sheetNode._vmac.root,e=>e.className==="vmac-sheet-button").dispatch("click");drawNode(sheetNode);
  assert(sheetNode._vmac.sheetEditor&&sheetNode._vmac.viewsMounted===false);
  assert.equal(sheetNode._vmac.sheetEditor.apply.disabled,false);
  scanMask(sheetNode._vmac.sheetEditor.root,e=>e.textContent==="Cancel").dispatch("click");drawNode(sheetNode);
  assert.equal(sheetNode._vmac.viewsMounted,true);

  for(const [a,view] of [[0,"front"],[45,"three_quarter"],[90,"side"],[180,"back"],[270,"side"]]){
    sheetWidgets("azimuth").value=a;sheetNode._vmac.requestDraw();drawNode(sheetNode);
    const key=view+":"+(a===270);assert(sheetNode._vmac.sheetCache.has(key));
    assert.equal(sheetNode._vmac.info.sheetOrbitView,"front");
    assert.equal(sheetNode._vmac.info.sheetLookView,view);
    assert.equal(sheetNode._vmac.image,sheetNode._vmac.sheetCache.get("front:false"));
    assert(sheetNode._vmac.info.sheetLookCorners.length===4);
  }
  // Different elevations, same selected horizontal sheet and fixed orbit.
  sheetWidgets("azimuth").value=90;
  sheetWidgets("elevation").value=30;sheetNode._vmac.requestDraw();drawNode(sheetNode);
  const cornersHigh=sheetNode._vmac.info.sheetLookCorners;
  const orbitCamHigh=sheetNode._vmac.info.cam.position;
  sheetWidgets("elevation").value=-30;sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert.equal(sheetNode._vmac.info.sheetLookView,"side");
  assert.equal(sheetNode._vmac.info.sheetOrbitView,"front");
  assert.notDeepEqual(sheetNode._vmac.info.sheetLookCorners,cornersHigh);
  assert.notDeepEqual(sheetNode._vmac.info.cam.position,orbitCamHigh);
  sheetWidgets("elevation").value=0;
  sheetWidgets("character_masks").value=JSON.stringify({masks:{...required,front:[.03,.01,.23,.90]}});
  sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert.equal(sheetNode._vmac.image.naturalWidth,290);
  // Saved optional views must replace the mirrored cache with their own crop.
  sheetWidgets("character_masks").value=JSON.stringify({masks:{...required,front:[.03,.01,.23,.90],opposite_side:[.7,.1,.8,.9],opposite_three_quarter:[.8,.1,.95,.9]}});
  sheetWidgets("azimuth").value=270;sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert(sheetNode._vmac.sheetCache.has("opposite_side:false"));
  assert(!sheetNode._vmac.sheetCache.has("side:true"));
  sheetWidgets("azimuth").value=315;sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert(sheetNode._vmac.sheetCache.has("opposite_three_quarter:false"));
  assert.equal(sheetNode._vmac.sheetCache.get("opposite_three_quarter:false").naturalWidth,Math.round(.95*1448)-Math.round(.8*1448));
  sheetWidgets("character_masks").value=JSON.stringify({masks:{...required,front:[.03,.01,.23,.90]}});
  sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert(sheetNode._vmac.sheetCache.has("three_quarter:true"));
  // Batch Orbit follows actual inspection, without substituting a new
  // canonical image/plane, moving markers, or editing saved generation data.
  {
    const st=sheetNode._vmac;
    const find=pred=>scanMask(st.maximizer.surface,pred);
    const batchButton=find(e=>String(e.textContent).startsWith("Batch angles ·"));
    batchButton.dispatch("click");drawNode(sheetNode);
    const add=find(e=>e.textContent==="Add current");
    assert(add);
    sheetWidgets("azimuth").value=0;sheetWidgets("elevation").value=0;add.dispatch("click");drawNode(sheetNode);
    sheetWidgets("azimuth").value=90;add.dispatch("click");drawNode(sheetNode);
    sheetWidgets("pivot_x").value=.31;sheetWidgets("pivot_y").value=.67;st.requestDraw();drawNode(sheetNode);
    assert(st.info.batchMode);assert.equal(st.info.batchCameras.length,2);
    assert.equal(st.info.sheetOrbitView,"side");
    const canonical=st.image;
    const fields=["batch_angles","azimuth","elevation","framing","pivot_x","pivot_y","pose_json"];
    const generation=()=>fields.map(k=>sheetWidgets(k).value);
    const saved=generation();
    const spatial=()=>({plane:st.info.plane,target:st.info.target,cam:st.info.cam,cameras:st.info.batchCameras.map(c=>[c.azimuth,c.elevation,c.position]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])});
    const initial=spatial();
    let pointerId=90;
    const rotate=(cv,angle,extra={})=>{
      const dx=(((angle-st.overviewAz)%360+540)%360-180)/.9,id=pointerId++;
      cv.dispatch("pointerdown",{button:0,pointerId:id,clientX:110,clientY:100,...extra});
      cv.dispatch("pointermove",{pointerId:id,clientX:110+dx,clientY:100,...extra});
      drawNode(sheetNode); // the crop must follow even during the drag
      cv.dispatch("pointerup",{pointerId:id,clientX:110+dx,clientY:100,type:"pointerup",...extra});
      drawNode(sheetNode);
    };
    for(const [angle,view,mirrored] of [[180,"back",false],[270,"side",true],[315,"three_quarter",true],[0,"front",false],[45,"three_quarter",false],[90,"side",false]]){
      rotate(st.overview,angle);
      assert.equal(st.info.sheetOrbitView,view);
      assert.equal(st.info.sheetOrbitMirrored,mirrored);
      assert.equal(st.info.sheetLookView,view);
      assert.deepEqual(spatial(),initial);assert.deepEqual(generation(),saved);assert.equal(st.image,canonical);
    }
    // Real opposite photographs override mirrored fallbacks and may have
    // different dimensions to the canonical front card.
    const originalMasks=sheetWidgets("character_masks").value;
    sheetWidgets("character_masks").value=JSON.stringify({masks:{...required,front:[.03,.01,.23,.90],opposite_side:[.7,.1,.8,.9],opposite_three_quarter:[.8,.1,.95,.9]}});
    st.requestDraw();drawNode(sheetNode);
    rotate(st.preview,270);
    assert.equal(st.info.sheetOrbitView,"opposite_side");
    assert.equal(st.info.sheetOrbitMirrored,false);
    assert(st.sheetCache.has("opposite_side:false"));assert.deepEqual(spatial(),initial);
    rotate(st.overview,315);assert.equal(st.info.sheetOrbitView,"opposite_three_quarter");assert.equal(st.info.sheetOrbitMirrored,false);
    assert.deepEqual(spatial(),initial);assert.deepEqual(generation(),saved);
    // Lock home orientation; independent preview rotation cannot change the
    // Orbit crop. Unlock resumes linked nearest-view inspection.
    const lockLabel=find(e=>e.children?.some(c=>c.textContent==="Lock orbit"));
    assert(lockLabel);const lock=lockLabel.children.find(c=>c.tagName==="input");assert(lock);
    lock.checked=true;lock.dispatch("change");drawNode(sheetNode);
    assert.equal(st.info.orbitLocked,true);assert.equal(st.info.sheetOrbitView,"three_quarter");
    rotate(st.preview,180);assert.equal(st.info.sheetLookView,"back");assert.equal(st.info.sheetOrbitView,"three_quarter");
    rotate(st.overview,90);assert.equal(st.info.sheetOrbitView,"three_quarter");assert.equal(st.info.sheetLookView,"back");
    lock.checked=false;lock.dispatch("change");drawNode(sheetNode);assert.equal(st.info.sheetOrbitView,"back");
    assert.deepEqual(spatial(),initial);assert.deepEqual(generation(),saved);
    // 3D editor uses the same Orbit card logic. Current still owns its
    // photo/pose canvas and should not receive any scene/pose-data edits.
    st.switchMode();flushLayout();drawNode(sheetNode);
    const poseBefore=sheetWidgets("pose_json").value,sourceBefore=sheetNode.properties.vmac_source_pose;
    let desiredView,currentView,desiredParams;
    const cdraw=st.currentPosePanel.draw,ddraw=st.desiredPosePanel.draw;
    st.currentPosePanel.draw=p=>currentView=cdraw(p);
    st.desiredPosePanel.draw=p=>{desiredParams=p;return desiredView=ddraw(p);};
    for(const angle of [90,180,270,0,45]){
      rotate(st.overview,angle);
      assert(Math.abs(desiredView.az-angle)<1e-7);
      assert.equal(desiredView.az,currentView.az);assert.equal(desiredView.el,currentView.el);
      assert.equal(sheetWidgets("pose_json").value,poseBefore);assert.equal(sheetNode.properties.vmac_source_pose,sourceBefore);
    }
    const beforeHits=desiredView.hits.map(q=>q.point);
    const id=pointerId++;
    st.overview.dispatch("pointerdown",{button:0,pointerId:id,clientX:110,clientY:100});
    st.overview.dispatch("pointermove",{pointerId:id,clientX:110,clientY:50});drawNode(sheetNode);
    st.overview.dispatch("pointerup",{pointerId:id,type:"pointerup",clientX:110,clientY:50});drawNode(sheetNode);
    assert.equal(desiredView.el,currentView.el);assert.notDeepEqual(desiredView.hits.map(q=>q.point),beforeHits);
    assert.deepEqual(generation().slice(0,6),saved.slice(0,6));
    // Empty Desired canvas drag also updates the inspection angles, not the
    // generated batch nor the skeleton. Existing point editing keeps priority.
    const empty=[3,3],pid=pointerId++;
    st.desiredCanvas.dispatch("pointerdown",{button:0,pointerId:pid,clientX:empty[0],clientY:empty[1]});
    st.desiredCanvas.dispatch("pointermove",{pointerId:pid,clientX:empty[0]+50,clientY:empty[1]+35});
    st.desiredCanvas.dispatch("pointerup",{pointerId:pid,type:"pointerup",clientX:empty[0]+50,clientY:empty[1]+35});drawNode(sheetNode);
    assert.equal(desiredView.az,currentView.az);assert.equal(desiredView.el,currentView.el);
    assert.notEqual(desiredView.az,45);assert.equal(sheetWidgets("pose_json").value,poseBefore);
    assert.deepEqual(generation().slice(0,6),saved.slice(0,6));
    // Lock orbit keeps the left canvas fixed, while the two pose panes
    // continue to follow the independent inspection angle.
    lock.checked=true;lock.dispatch("change");drawNode(sheetNode);
    const lp=pointerId++;st.desiredCanvas.dispatch("pointerdown",{button:0,pointerId:lp,clientX:3,clientY:3});
    st.desiredCanvas.dispatch("pointermove",{pointerId:lp,clientX:43,clientY:3});st.desiredCanvas.dispatch("pointerup",{pointerId:lp,type:"pointerup",clientX:43,clientY:3});drawNode(sheetNode);
    assert.equal(st.info.sheetOrbitView,"three_quarter");
    assert.equal(desiredView.az,currentView.az);
    lock.checked=false;lock.dispatch("change");drawNode(sheetNode);
    // Format selector writes the actual backend widget and native socket.
    const toggle=find(e=>e.attributes?.["aria-label"]==="Toggle pose data format JSON / KPS");
    const slot=sheetNode.outputs[6];assert.equal(slot.name,"pose_data");
    assert.equal(slot.type,"STRING");assert.equal(sheetWidgets("pose_data_format").value,"JSON");
    toggle.dispatch("click");drawNode(sheetNode);
    assert.equal(slot.type,"POSE_KEYPOINT");assert.equal(sheetWidgets("pose_data_format").value,"KPS");
    slot.links=[999];st.requestDraw();drawNode(sheetNode);assert(toggle.disabled);
    toggle.dispatch("click");drawNode(sheetNode);assert.equal(slot.type,"POSE_KEYPOINT");
    slot.links=null;st.requestDraw();drawNode(sheetNode);assert(!toggle.disabled);
    toggle.dispatch("click");drawNode(sheetNode);assert.equal(slot.type,"STRING");assert.equal(sheetWidgets("pose_data_format").value,"JSON");
    // Loading a migrated KPS output restores the execution widget even if
    // the positional data contains the default format instead.
    const restored=sheetNode.outputs.map(q=>({...q}));restored[6].type="POSE_KEYPOINT";
    sheetNode.onConfigure({size:Array.from(sheetNode.size),outputs:restored});drawNode(sheetNode);
    assert.equal(slot.type,"POSE_KEYPOINT");assert.equal(sheetWidgets("pose_data_format").value,"KPS");
    toggle.dispatch("click");drawNode(sheetNode);assert.equal(slot.type,"STRING");
    st.currentPosePanel.draw=cdraw;st.desiredPosePanel.draw=ddraw;
    st.switchMode();flushLayout();drawNode(sheetNode);
    find(e=>e.textContent==="Clear batch").dispatch("click");drawNode(sheetNode);
    assert.equal(st.info.batchMode,false);assert.equal(st.info.sheetOrbitView,"front");
    sheetWidgets("character_masks").value=originalMasks;st.requestDraw();drawNode(sheetNode);
    batchButton.dispatch("click");drawNode(sheetNode);st.maximizer.restore();
  }
  console.log("PASS: sheet Orbit batch drag in 2D and 3D, all six angles, mirrored/real opposite crops, lock/unlock, immutable generation and spatial markers, restored fixed Front");
  // Current's real sheet crop must stay at the locked front angle.
  sheetWidgets("azimuth").value=45;sheetNode._vmac.switchMode();flushLayout();
  let currentSheet,currentRendered;
  const previousCurrentDraw=sheetNode._vmac.currentPosePanel.draw;
  sheetNode._vmac.currentPosePanel.draw=params=>{currentSheet=params;return (currentRendered=previousCurrentDraw(params));};
  drawNode(sheetNode);
  assert.equal(currentSheet.sheetReference,true);assert.equal(currentSheet.az,45);
  const neutralPose=sheetNode.properties.vmac_source_pose;
  const neutralCorners=currentRendered.referenceCorners,neutralHits=currentRendered.hits;
  sheetWidgets("elevation").value=30;sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert.equal(currentSheet.el,30);assert.notDeepEqual(currentRendered.referenceCorners,neutralCorners);
  assert.notDeepEqual(currentRendered.hits,neutralHits);
  assert.equal(sheetNode._vmac.info.sheetOrbitView,"front");
  const highCorners=currentRendered.referenceCorners;
  sheetWidgets("elevation").value=-30;sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert.notDeepEqual(currentRendered.referenceCorners,highCorners);
  assert.equal(sheetNode.properties.vmac_source_pose,neutralPose,"camera movement does not edit canonical pose");
  sheetWidgets("elevation").value=0;sheetNode._vmac.requestDraw();drawNode(sheetNode);
  const scanSheet=(e,p)=>p(e)?e:e.children?.map(x=>scanSheet(x,p)).find(Boolean);
  // Exercise the real registered Current library callback with a saved pose
  // whose old target yaw was 180°. Loading must align once, independently of
  // camera/Desired. Shift-click Step forward follows the current crop's nose.
  {
    const st=sheetNode._vmac, BODY="pose_keypoints_2d";
    const {presetPose,posePoint}=await import(pathToFileURL(join(tmp,"extensions","camera","v21519","pose_core.js")).href);
    const oldSource=sheetNode.properties.vmac_source_pose,oldDesired=sheetWidgets("pose_json").value,oldMasks=sheetWidgets("character_masks").value;
    const saved=presetPose("standing");saved.valhalla_pose.rotation=[-1,0,0,0,1,0,0,0,-1];
    const response=globalThis.__vmacCatalogResponse;
    globalThis.__vmacCatalogResponse=Promise.resolve({ok:true,json:async()=>({schema_version:1,poses:[{id:"rotated-standing-test",category:"Standing",name:"Rotated standing test",pose:saved}],favorites:[]})});
    const find=label=>scanSheet(document.body,e=>e.attributes?.["aria-label"]===label);
    const options=label=>scanSheet(st.currentPosePanel.controls,e=>e.textContent===label);
    let id=700;
    // User reproduction: incorrectly assigned original side photograph
    // faces RIGHT. Open the library at front AZ 0 / EL 0, select a standing
    // pose, orbit the camera, Shift-click the knee and choose Step forward.
    // No click on the facing override and no camera-dependent pose rebake.
    {
      const {profilePixels}=await import("./sheet_facing_fixture.mjs");
      const {sketchGeometry}=await import(pathToFileURL(join(tmp,"extensions","camera","v21519","pose_sketch.js")).href);
      const context=Element.prototype.getContext;
      Element.prototype.getContext=function(){
        const ctx=context.call(this);
        ctx.getImageData=()=>({data:profilePixels(this.width,this.height,{nose:"right"})});
        return ctx;
      };
      try{
        const {masks}=JSON.parse(oldMasks);
        const legacy={side:"right",mirror:true,masks};
        sheetNode.properties.vmac_sheet_facing={profiles:true}; // obsolete preview-only correction
        sheetWidgets("character_masks").value=JSON.stringify(legacy);
        sheetWidgets("azimuth").value=0;sheetWidgets("elevation").value=0;
        st.requestDraw();drawNode(sheetNode);
        const corrected=JSON.parse(sheetWidgets("character_masks").value);
        assert.equal(corrected.side,"left");assert.equal(corrected.facing_mode,"auto");
        assert.deepEqual(corrected.masks,masks);
        assert.equal(sheetNode.properties.vmac_sheet_facing.profiles,undefined,"remove obsolete double reversal");
        scanSheet(st.currentPosePanel.header,e=>e.attributes?.["aria-label"]==="Current pose library").dispatch("click");
        await tick();await tick();
        find("Load Rotated standing test").dispatch("click");drawNode(sheetNode);
        assert.equal(currentRendered.projectionAz,0);
        const loaded=sheetNode.properties.vmac_source_pose;
        const hit=j=>currentRendered.hits.find(h=>h.key===BODY&&h.j===j)?.point;
        // Real original side is now assigned to camera 270, and its
        // mirrored image to 90. Directions are specified independently
        // from the mask metadata, using the synthetic photo's known nose.
        for(const [az,expected,mirrored] of [[270,1,false],[90,-1,true]]){
          sheetWidgets("azimuth").value=az;st.requestDraw();drawNode(sheetNode);
          assert.equal(currentSheet.image,st.sheetCache.get("side:"+mirrored));
          assert.equal(currentRendered.projectionAz,az);
          assert.equal(sheetNode.properties.vmac_source_pose,loaded,"orbit is not a pose edit");
          assert.equal(Math.sign(hit(0)[0]-hit(16)[0]),expected);
          const sketch=sketchGeometry(JSON.parse(loaded),currentRendered.projection,currentRendered.g);
          const foot=sketch.shapes.at(-1),center=foot.reduce((a,b)=>a+b[0]/foot.length,0);
          assert.equal(Math.sign(center-hit(13)[0]),expected,"procedural foot sketch matches reference");
          const knee=hit(9),e={button:0,shiftKey:true,pointerId:id++,clientX:knee[0],clientY:knee[1]};
          st.preview.dispatch("pointerdown",{...e,type:"pointerdown"});st.preview.dispatch("pointerup",{...e,type:"pointerup"});drawNode(sheetNode);
          const preset=scanSheet(st.currentPosePanel.connectionMenu,q=>q.attributes?.["aria-label"]==="Current anatomical preset");
          preset.value="forward";preset.dispatch("change");drawNode(sheetNode);
          const changed=JSON.parse(sheetNode.properties.vmac_source_pose),prior=JSON.parse(loaded);
          const moved=[10,13].find(j=>JSON.stringify(posePoint(changed.people[0],j))!==JSON.stringify(posePoint(prior.people[0],j))||changed.valhalla_pose.depths[0][j]!==prior.valhalla_pose.depths[0][j]);
          assert(moved);assert.equal(Math.sign(hit(moved)[0]-hit(moved===10?8:11)[0]),expected,"Step forward matches actual photo");
          options("Undo").dispatch("click");drawNode(sheetNode);assert.equal(sheetNode.properties.vmac_source_pose,loaded);
        }
        // Persistence and manual override are distinct.
        const sideRaw=sheetWidgets("character_masks").value;
        sheetNode.properties=JSON.parse(JSON.stringify(sheetNode.properties));st.sync();drawNode(sheetNode);
        assert.equal(sheetWidgets("character_masks").value,sideRaw);
        assert.equal(sheetWidgets("pose_json").value,oldDesired);
        options("Undo").dispatch("click");drawNode(sheetNode);assert.equal(sheetNode.properties.vmac_source_pose,oldSource);
        sheetWidgets("character_masks").value=JSON.stringify({...corrected,side:"right",facing_mode:"manual"});
        st.requestDraw();drawNode(sheetNode);
        assert.equal(st.sheetConfig.side,"right");assert.equal(currentSheet.image,st.sheetCache.get("side:false"));
      }finally{
        Element.prototype.getContext=context;
        sheetWidgets("character_masks").value=oldMasks;st.requestDraw();drawNode(sheetNode);
        st.currentPosePanel.clearHistory();
      }
      console.log("PASS: exact front-library-load → side orbit → Shift-click knee → Step forward; legacy physical side auto-correction, opposite view, independent Desired, undo, persistence and manual override");
    }
    for(const mirror of [true,false]){
      sheetWidgets("character_masks").value=JSON.stringify({...JSON.parse(oldMasks),side:"right",mirror});
      sheetWidgets("azimuth").value=270;st.requestDraw();drawNode(sheetNode);
      scanSheet(st.currentPosePanel.header,e=>e.attributes?.["aria-label"]==="Current pose library").dispatch("click");
      await tick();await tick();
      const load=find("Load Rotated standing test");assert(load,"actual saved library record must be available");load.dispatch("click");drawNode(sheetNode);
      const loaded=sheetNode.properties.vmac_source_pose;
      assert.equal(JSON.parse(loaded).valhalla_pose.rotation,undefined);
      assert.equal(JSON.parse(loaded).valhalla_pose.library_ref.id,"rotated-standing-test");
      assert.equal(sheetWidgets("pose_json").value,oldDesired);
      assert.equal(sheetWidgets("azimuth").value,270);
      assert.equal(currentRendered.projectionAz,mirror?270:90);
      const hit=j=>currentRendered.hits.find(h=>h.key===BODY&&h.j===j)?.point;
      const initialNoseDir=Math.sign(hit(0)[0]-hit(16)[0]);assert.equal(initialNoseDir,mirror?1:-1);
      const facing=scanSheet(st.root,e=>e.attributes?.["aria-label"]==="Reverse Current pose facing");
      assert(facing&&!facing.hidden);
      const photo=currentSheet.image,photoCorners=currentRendered.referenceCorners,angle=currentSheet.az,el=currentSheet.el,rawMasks=sheetWidgets("character_masks").value,rawBatch=sheetWidgets("batch_angles").value;
      facing.dispatch("click");drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,mirror?90:270);
      assert.equal(currentSheet.image,photo);assert.deepEqual(currentRendered.referenceCorners,photoCorners);
      assert.equal(currentSheet.az,angle);assert.equal(currentSheet.el,el);
      assert.equal(sheetWidgets("character_masks").value,rawMasks);assert.equal(sheetWidgets("batch_angles").value,rawBatch);
      assert.equal(sheetNode.properties.vmac_source_pose,loaded);assert.equal(sheetWidgets("pose_json").value,oldDesired);
      assert.equal(facing.attributes["aria-pressed"],"true");
      // Workflow property JSON roundtrip, exactly as with saved/current graph.
      sheetNode.properties=JSON.parse(JSON.stringify(sheetNode.properties));st.sync();drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,mirror?90:270);
      const noseDir=Math.sign(hit(0)[0]-hit(16)[0]);assert.equal(noseDir,-initialNoseDir);

      const knee=hit(9);assert(knee);
      const e={button:0,shiftKey:true,pointerId:id++,clientX:knee[0],clientY:knee[1]};
      st.preview.dispatch("pointerdown",{...e,type:"pointerdown"});st.preview.dispatch("pointerup",{...e,type:"pointerup"});drawNode(sheetNode);
      const preset=scanSheet(st.currentPosePanel.connectionMenu,q=>q.attributes?.["aria-label"]==="Current anatomical preset");assert(preset);
      preset.value="forward";preset.dispatch("change");drawNode(sheetNode);
      const changed=JSON.parse(sheetNode.properties.vmac_source_pose),prior=JSON.parse(loaded);
      const moved=[10,13].find(j=>JSON.stringify(posePoint(changed.people[0],j))!==JSON.stringify(posePoint(prior.people[0],j))||changed.valhalla_pose.depths[0][j]!==prior.valhalla_pose.depths[0][j]);
      assert(moved);assert.equal(Math.sign(hit(moved)[0]-hit(moved===10?8:11)[0]),noseDir);
      options("Undo").dispatch("click");drawNode(sheetNode);assert.equal(sheetNode.properties.vmac_source_pose,loaded);
      options("Undo").dispatch("click");drawNode(sheetNode);assert.equal(sheetNode.properties.vmac_source_pose,oldSource);
      assert.equal(sheetWidgets("pose_json").value,oldDesired);
      // The reference-facing correction outlives individual pose undo and
      // does not modify camera/source data. Front/back remains independent.
      assert.equal(sheetNode.properties.vmac_sheet_facing.profiles,true);
      sheetWidgets("azimuth").value=0;st.requestDraw();drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,0);
      facing.dispatch("click");drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,180);
      sheetWidgets("azimuth").value=180;st.requestDraw();drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,0);
      facing.dispatch("click");drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,180);
      sheetWidgets("azimuth").value=270;st.requestDraw();drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,mirror?90:270);
      // Loading a different record while calibrated cannot reset facing.
      scanSheet(st.currentPosePanel.header,e=>e.attributes?.["aria-label"]==="Current pose library").dispatch("click");
      await tick();await tick();
      find("Load Rotated standing test").dispatch("click");drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,mirror?90:270);
      assert.equal(Math.sign(hit(0)[0]-hit(16)[0]),noseDir);
      options("Undo").dispatch("click");drawNode(sheetNode);
      assert.equal(sheetNode.properties.vmac_source_pose,oldSource);
      facing.dispatch("click");drawNode(sheetNode);
      assert.equal(currentRendered.projectionAz,mirror?270:90);
    }
    globalThis.__vmacCatalogResponse=response;
    sheetWidgets("character_masks").value=oldMasks;sheetWidgets("azimuth").value=45;st.requestDraw();drawNode(sheetNode);
    st.currentPosePanel.clearHistory();
    console.log("PASS: actual registered Current saved-library load, mirrored and unmirrored sheet fallback, Shift-click Step forward, two single-step undos and independent Desired");
  }
  scanSheet(sheetNode._vmac.root,e=>e.className==="vmac-front-lock").dispatch("click");
  const target=JSON.parse(sheetWidgets("pose_json").value);
  target.valhalla_pose.target_camera={session:sheetNode.properties.vmac_front_lock.session,azimuth:180,elevation:0};
  sheetWidgets("pose_json").value=JSON.stringify(target);sheetNode._vmac.requestDraw();drawNode(sheetNode);
  assert.equal(currentSheet.az,45);
  assert.equal(sheetNode._vmac.info.sheetOrbitView,"front");
  assert.equal(sheetNode._vmac.sheetCache.has("back:false"),false,"locked target rotation must not change the fixed reference or Current crop");
  scanSheet(sheetNode._vmac.root,e=>e.className==="vmac-front-lock").dispatch("click");
  drawNode(sheetNode);assert.equal(currentSheet.az,180);assert(sheetNode._vmac.sheetCache.has("back:false"));assert.equal(sheetNode._vmac.info.sheetOrbitView,"front");
  assert.equal(sheetWidgets("azimuth").value,180);
  // Disconnection restores normal image immediately.
  sheetNode.inputs[2].link=null;sheetNode._vmac.refreshSource();await tick();await tick();
  assert.equal(sheetNode._vmac.sheetImage,null);assert.equal(sheetNode._vmac.image.naturalWidth,200);
  const savedMap=sheetWidgets("character_masks").value;
  sheetNode.inputs[2].link=2;sheetNode._vmac.refreshSource();await tick();await tick();drawNode(sheetNode);
  assert.equal(sheetWidgets("character_masks").value,savedMap);
  assert.equal(sheetNode._vmac.viewsMounted,true);
  sheet.widgets[0].value="different-sheet.webp";sheetNode._vmac.refreshSource();await tick();await tick();drawNode(sheetNode);
  assert.equal(sheetWidgets("character_masks").value,"");
  assert(sheetNode._vmac.sheetEditor);
  assert.equal(sheetNode._vmac.viewsMounted,false);
  // Actual Valhalla Local Folder source without a frontend preview yet:
  // use the source's read-only crop endpoint. No execution needed.
  const localSheetNode=make();await tick();flushLayout();
  const localSheet={id:81,comfyClass:"ValhallaLocalImageBrowser",widgets:Object.entries({directory:"C:/refs",image:"sheet.png",crop_box:"",rotation:0,max_dimension:2000}).map(([name,value])=>({name,value}))};
  localSheetNode.inputs=[{name:"image",link:null},{name:"pose_input",link:null},{name:"character_sheet",link:11}];
  localSheetNode.getInputNode=i=>i===2?localSheet:null;
  globalThis.fetch=async()=>({ok:true,json:async()=>({width:1448,height:1086,crop_x:0,crop_y:0,crop_width:1448,crop_height:1086,canvas_width:1448,canvas_height:1086})});
  globalThis.Image=class{set src(url){this.naturalWidth=640;this.naturalHeight=480;queueMicrotask(()=>this.onload?.());}};
  localSheetNode._vmac.refreshSource();await tick();await tick();drawNode(localSheetNode);
  assert(localSheetNode._vmac.sheetEditor);
  assert.equal(localSheetNode._vmac.sheetImage.naturalWidth,1448);
  assert.equal(localSheetNode._vmac.viewsMounted,false);
  assert.equal(localSheetNode._vmac.overview.ctx,undefined);
  globalThis.fetch=previousFetch;

  {
  // The actual registered frontend accepts ordered tensor previews only.
  const batchNode=make();await tick();flushLayout();
  const upstreamBatch={id:82,comfyClass:"BatchImagesNode"};
  batchNode.inputs=[{name:"image",link:1},{name:"pose_input",link:null},{name:"character_sheet",link:2},{name:"character_views",link:3}];
  batchNode.getInputNode=i=>batchNode.inputs[i]?.link==null?null:i===3?upstreamBatch:i===2?sheet:ordinary;
  const bw=name=>batchNode.widgets.find(w=>w.name===name),bs=batchNode._vmac;
  const priorMasks=JSON.stringify({masks:{...required,front:[0,0,.25,1]}});
  bw("character_masks").value=priorMasks;
  globalThis.Image=class{
    set src(url){this.url=url;this.naturalWidth=200;this.naturalHeight=600;queueMicrotask(()=>this.onload?.());}
  };
  bs.refreshSource();await tick();drawNode(batchNode);
  assert(bs.viewsInput);assert(!bs.sheetEditor&&!bs.viewsMounted);
  assert.equal(bw("character_view_map").type,"hidden");
  const receiveFrames=count=>batchNode.onExecuted({character_views_count:[count],character_view_previews:Array.from({length:count},(_,i)=>({filename:"batch-"+count+"-"+i+".png"}))});
  receiveFrames(4);await tick();drawNode(batchNode);
  assert(bs.sheetEditor&&!bs.viewsMounted);
  const assign=(i,angle)=>{
    const select=scanMask(bs.sheetEditor.root,e=>e.attributes?.["aria-label"]==="Assign image "+(i+1));
    assert(select);select.value=String(angle);select.dispatch("change");
  };
  assign(0,270);assign(1,180);assign(2,0);assign(3,45);
  assert.equal(bs.sheetEditor.apply.disabled,false);
  bs.sheetEditor.apply.dispatch("click");drawNode(batchNode);
  assert(bs.viewsMounted);assert.equal(bs.image,bs.batchViewImages[2]);
  assert.equal(bw("character_masks").value,priorMasks);
  const savedViews=bw("character_view_map").value;
  bw("azimuth").value=90;bs.requestDraw();drawNode(batchNode);
  assert(bs.sheetCache.has("frame:0:true"));
  bw("azimuth").value=270;bs.requestDraw();drawNode(batchNode);
  assert(bs.sheetCache.has("frame:0:false"));
  // Four -> six must require a deliberate new mapping.
  receiveFrames(6);await tick();drawNode(batchNode);
  assert(bs.sheetEditor&&!bs.viewsMounted);assert(bs.sheetEditor.apply.disabled);
  [315,0,45,90,180,270].forEach((a,i)=>assign(i,a));
  bs.sheetEditor.apply.dispatch("click");drawNode(batchNode);
  assert(bs.viewsMounted);assert.equal(bs.image,bs.batchViewImages[1]);
  bw("azimuth").value=315;bs.requestDraw();drawNode(batchNode);
  assert(bs.sheetCache.has("frame:0:false"));
  const sixMap=bw("character_view_map").value;
  batchNode.inputs[3].link=null;bs.refreshSource();await tick();drawNode(batchNode);
  assert(!bs.viewsInput);assert.equal(bw("character_masks").value,priorMasks);
  assert.equal(bw("character_view_map").value,sixMap);
  batchNode.inputs[3].link=3;bs.refreshSource();await tick();
  receiveFrames(6);await tick();drawNode(batchNode);
  assert(bs.viewsMounted);assert(!bs.sheetEditor);assert.equal(bw("character_view_map").value,sixMap);
  assert.notEqual(savedViews,sixMap);
  console.log("PASS: actual batch preview assignment, opposite mirroring, six real views, count mismatch, independent mask persistence");
  }
  globalThis.Image=previousImage;Element.prototype.getContext=oldContext;
  console.log("PASS: registered sheet input priority, all camera crops, mask restoration, locked Current and normal input fallback");

  // Check that the normal camera node now passes the actual resolved
  // generation orientation to both inline editors, not just Desired.
  const linked=make();await tick();flushLayout();await connectReference(linked);linked._vmac.switchMode();flushLayout();
  let currentAngles,desiredAngles;
  const currentPanel=linked._vmac.currentPosePanel,desiredPanel=linked._vmac.desiredPosePanel;
  const cdraw=currentPanel.draw,ddraw=desiredPanel.draw;
  currentPanel.draw=params=>{currentAngles=params;return cdraw(params);};
  desiredPanel.draw=params=>{desiredAngles=params;return ddraw(params);};
  const sourcePose=linked.properties.vmac_source_pose,targetRaw=linked.widgets.find(w=>w.name==="pose_json").value;
  linked.widgets.find(w=>w.name==="azimuth").value=90;
  linked._vmac.requestDraw();drawNode(linked);
  assert.equal(currentAngles.az,90);assert.equal(desiredAngles.el,currentAngles.el);assert.equal(desiredAngles.az,90);
  for(const [a,e,da,de] of [[30,30,330,-30],[330,-30,30,30],[0,0,0,0],[180,90,180,-90],[359,-90,1,90]]){
    linked.widgets.find(w=>w.name==="azimuth").value=a;
    linked.widgets.find(w=>w.name==="elevation").value=e;
    linked._vmac.requestDraw();drawNode(linked);
    assert.equal(currentAngles.az,a);assert.equal(currentAngles.el,e);
    assert.equal(desiredAngles.az,a);assert.equal(desiredAngles.el,e);
    assert.equal(desiredAngles.fixedWorldGuides,true);
    assert.equal(linked._vmac.views.children[2].children[0].children[0].textContent,"DESIRED · AZ "+da+"° / EL "+de+"°");
  }
  linked.widgets.find(w=>w.name==="azimuth").value=90;
  linked.widgets.find(w=>w.name==="elevation").value=0;
  linked._vmac.requestDraw();drawNode(linked);
  assert.equal(linked.properties.vmac_source_pose,sourcePose);assert.equal(linked.widgets.find(w=>w.name==="pose_json").value,targetRaw);
  console.log("PASS: registered camera passes rotation to Current and Desired without changing canonical poses");
  // Actual registered orbit handlers: address the bottom of the reference,
  // freeze the exact camera and prompt, then rotate/roll only Desired.
  const orbit=linked._vmac.overview,widgets=name=>linked.widgets.find(w=>w.name===name);
  const event=(type,x,y,extra={})=>{
    const e={type,target:orbit,currentTarget:orbit,pointerId:10,button:0,clientX:x,clientY:y,
      preventDefault(){},stopPropagation(){},...extra};
    for(const fn of orbit.listeners[type]||[])fn(e);
  };
  const drag=(dx,dy,extra={})=>{event("pointerdown",30,30,extra);event("pointermove",30+dx,30+dy,extra);event("pointerup",30+dx,30+dy,extra);drawNode(linked);};
  // Sensitivity slider is immediately after the Sketch width controls.
  // Min uses real camera screen tracking, including at a different zoom.
  const sensitivity=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Orbit mouse sensitivity");
  assert(sensitivity);assert.equal(sensitivity.value,"100");
  const sensitivityParent=scan(linked._vmac.root,e=>e.children?.some(c=>c.children?.includes(sensitivity)));
  assert(sensitivityParent);
  const sensitivityIndex=sensitivityParent.children.findIndex(c=>c.children?.includes(sensitivity));
  assert.equal(sensitivityParent.children[sensitivityIndex-1].className,"vmac-sketch-options");
  const setSensitivity=n=>{sensitivity.value=String(n);sensitivity.dispatch("input");};
  const {camera:orbitCamera}=await import(pathToFileURL(join(tmp,"extensions","camera","v21519","camera_core.js")).href);
  const preciseDrag=(a,e)=>{
    const info=linked._vmac.info,from=info.handles.camera,to=info.project(orbitCamera(a,e,2.6,info.target).position);
    const rect=orbit.getBoundingClientRect(),toClient=p=>[rect.left+p[0]*rect.width/(orbit.clientWidth||rect.width),rect.top+p[1]*rect.height/(orbit.clientHeight||rect.height)];
    const start=toClient(from),finish=toClient(to);
    event("pointerdown",...start);event("pointermove",...finish);drawNode(linked);
    const actual=linked._vmac.info.handles.camera;
    assert(Math.hypot(actual[0]-to[0],actual[1]-to[1])<.001,"Min camera marker follows cursor pixel-for-pixel: "+JSON.stringify({actual,to,start,finish,mode:linked._vmac.drag?.mode,direct:!!linked._vmac.drag?.direct,az:desiredAngles.az,el:desiredAngles.el}));
    event("pointerup",...finish);drawNode(linked);
  };
  setSensitivity(0);
  assert.equal(linked.properties.vmac_view.orbitSensitivity,0);
  for(const zoom of [1,2.3]){
    widgets("azimuth").value=90;widgets("elevation").value=5;
    linked.properties.vmac_view.orbitZoom=zoom;linked._vmac.requestDraw();drawNode(linked);
    preciseDrag(94,8);
    assert.equal(widgets("azimuth").value,94);assert.equal(widgets("elevation").value,8);
    assert.equal(widgets("pose_json").value,targetRaw);
  }
  linked.properties=JSON.parse(JSON.stringify(linked.properties));
  linked._vmac.sync();drawNode(linked);assert.equal(sensitivity.value,"0");
  // A locked Front keeps the screenshot/prompt and target geometry fixed.
  const fineLock=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Lock front pose and prompt");
  fineLock.dispatch("click");drawNode(linked);
  preciseDrag(97,10);
  assert.equal(widgets("azimuth").value,94);assert.equal(widgets("elevation").value,8);
  assert.equal(desiredAngles.az,97);assert.equal(desiredAngles.el,10);
  const lockedPose=JSON.parse(widgets("pose_json").value);delete lockedPose.valhalla_pose.target_camera;
  assert.deepEqual(lockedPose,JSON.parse(targetRaw));
  fineLock.dispatch("click");drawNode(linked);
  setSensitivity(100);linked.properties.vmac_view.orbitZoom=1;
  widgets("azimuth").value=90;widgets("elevation").value=0;
  linked._vmac.requestDraw();drawNode(linked);
  assert.equal(sensitivity.value,"100");assert.equal(linked.properties.vmac_view.orbitSensitivity,100);
  console.log("PASS: actual sensitivity slider placement, persistence, pixel-perfect camera drag and independent Front Lock");
  drag(0,200);
  assert.equal(widgets("elevation").value,-90,"free pose camera reaches bottom even outside LoRA support");
  assert.equal(currentAngles.el,-90);assert.equal(desiredAngles.el,-90);
  assert.equal(linked._vmac.info.cam.position[1],-3.9);
  drag(0,-90/.65);
  assert.equal(widgets("elevation").value,0);
  const lock=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Lock front pose and prompt");
  assert.ok(lock);
  assert(!scan(linked._vmac.root,e=>e.className==="vmac-text"),"inline prompt preview removed");
  const frozenAz=widgets("azimuth").value, frozenEl=widgets("elevation").value;
  const beforeTarget=widgets("pose_json").value;
  lock.dispatch("click");drawNode(linked);
  assert.equal(lock.attributes["aria-pressed"],"true");
  assert.doesNotThrow(()=>JSON.stringify(linked.properties));
  const ghost=structuredClone(linked._vmac.info.frontLockCamera);
  const initialCamera=structuredClone(linked._vmac.info.cam.position);
  assert(ghost&&linked._vmac.info.handles.az&&linked._vmac.info.handles.el);
  assert.equal(ghost.azimuth,frozenAz);
  assert.equal(ghost.elevation,frozenEl);
  event("pointerdown",30,30);event("pointermove",80,90);drawNode(linked);
  assert.deepEqual(linked._vmac.info.frontLockCamera,ghost,"locked marker stays fixed during live drag");
  assert.notDeepEqual(linked._vmac.info.cam.position,initialCamera,"active camera moves during live drag");
  assert.equal(widgets("pose_json").value,beforeTarget,"live drag is not serialized yet");
  assert(!scan(linked._vmac.root,e=>e.className==="vmac-text"));
  assert.equal(currentAngles.az,frozenAz);assert.equal(currentAngles.el,frozenEl);
  event("pointerup",80,90);drawNode(linked);
  const targetView=JSON.parse(widgets("pose_json").value).valhalla_pose.target_camera;
  assert.equal(targetView.azimuth,(frozenAz+45)%360);
  assert.equal(targetView.elevation,frozenEl-39);
  assert.equal(targetView.view,"orbit");
  assert.equal(desiredAngles.az,targetView.azimuth);assert.equal(desiredAngles.el,targetView.elevation);
  const fixedWorld=p=>{const out=JSON.parse(p);delete out.valhalla_pose.target_camera;return out;};
  assert.deepEqual(fixedWorld(widgets("pose_json").value),fixedWorld(beforeTarget),"locked camera drag does not change any world geometry");
  assert.deepEqual(linked._vmac.info.frontLockCamera,ghost);
  const afterMove=widgets("pose_json").value,afterCamera=structuredClone(linked._vmac.info.cam.position);
  const undo=scan(linked._vmac.desiredPosePanel.controls,e=>e.attributes?.["aria-label"]==="Undo last pose edit"||e.textContent==="Undo");
  const redo=scan(linked._vmac.desiredPosePanel.controls,e=>e.attributes?.["aria-label"]==="Redo last undone edit"||e.textContent==="Redo");
  assert(undo&&redo);undo.dispatch("click");drawNode(linked);
  assert.equal(widgets("pose_json").value,beforeTarget);
  assert.deepEqual(linked._vmac.info.cam.position,initialCamera);
  redo.dispatch("click");drawNode(linked);
  assert.equal(widgets("pose_json").value,afterMove);
  assert.deepEqual(linked._vmac.info.cam.position,afterCamera);
  // A drag on the active AZ handle constrains the motion to AZ only.
  const [hx,hy]=linked._vmac.info.handles.az;
  event("pointerdown",hx,hy);event("pointermove",hx+35,hy+45);event("pointerup",hx+35,hy+45);drawNode(linked);
  const azOnly=JSON.parse(widgets("pose_json").value).valhalla_pose.target_camera;
  assert.equal(azOnly.elevation,targetView.elevation);
  assert.notEqual(azOnly.azimuth,targetView.azimuth);
  const beforeRollCamera=structuredClone(linked._vmac.info.cam.position);
  drag(100,0,{shiftKey:true});
  assert.deepEqual(linked._vmac.info.cam.position,beforeRollCamera,"roll does not change the orbit position");
  assert.deepEqual(linked._vmac.info.frontLockCamera,ghost);
  assert.equal(widgets("azimuth").value,frozenAz);
  assert.equal(widgets("elevation").value,frozenEl);
  assert.equal(currentAngles.az,frozenAz);assert.equal(currentAngles.el,frozenEl);
  assert(!scan(linked._vmac.root,e=>e.className==="vmac-text"));
  assert.equal(linked.properties.vmac_source_pose,sourcePose);
  const rotated=JSON.parse(widgets("pose_json").value);
  assert.equal(rotated.valhalla_pose.rotation.length,9);
  assert.deepEqual(rotated.people,JSON.parse(beforeTarget).people);
  assert.equal(widgets("pose_auto").value,false);
  // Changes to the native profile are rejected while the front is locked.
  const frozenProfile=widgets("lora_profile").value;
  widgets("lora_profile").value=raw.profiles[1].name;widgets("lora_profile").callback();
  drawNode(linked);assert.equal(widgets("lora_profile").value,frozenProfile);assert(!scan(linked._vmac.root,e=>e.className==="vmac-text"));
  const beforeCancel=widgets("pose_json").value;
  event("pointerdown",30,30);event("pointermove",60,80);event("pointercancel",60,80);drawNode(linked);
  assert.equal(widgets("pose_json").value,beforeCancel);
  // The snapshot is JSON-safe and is restored upon configuration.
  linked.properties=JSON.parse(JSON.stringify(linked.properties));
  const savedCamera=structuredClone(linked._vmac.info.cam.position);
  linked._vmac.sync();drawNode(linked);
  assert.equal(lock.attributes["aria-pressed"],"true");assert(!scan(linked._vmac.root,e=>e.className==="vmac-text"));
  assert.deepEqual(linked._vmac.info.cam.position,savedCamera);
  assert.deepEqual(linked._vmac.info.frontLockCamera,ghost);
  lock.dispatch("click");drawNode(linked);
  assert.equal(lock.attributes["aria-pressed"],"false");assert.equal(linked.properties.vmac_front_lock,undefined);
  assert.equal(linked._vmac.info.frontLockCamera,undefined);
  const released=JSON.parse(widgets("pose_json").value);
  const oldPose=JSON.parse(beforeCancel),activeView=oldPose.valhalla_pose.target_camera;
  assert.equal(widgets("azimuth").value,activeView.azimuth);
  assert.equal(widgets("elevation").value,activeView.elevation);
  assert.equal(desiredAngles.az,currentAngles.az);assert.equal(desiredAngles.el,currentAngles.el);
  assert.equal(currentAngles.az,activeView.azimuth);assert.equal(currentAngles.el,activeView.elevation);
  assert.deepEqual(linked._vmac.info.cam.position,savedCamera,"unlock must not move active camera");
  assert.deepEqual(projectPose(released,desiredAngles.az,desiredAngles.el),projectPose(oldPose,desiredAngles.az,desiredAngles.el),"unlock keeps Desired projection, including roll");
  assert.deepEqual(released.people,oldPose.people);
  assert.deepEqual(released.valhalla_pose.rotation,oldPose.valhalla_pose.rotation,"unlock does not rotate the object");
  assert.equal(released.valhalla_pose.target_camera,undefined);
  assert.equal(linked.properties.vmac_source_pose,sourcePose);
  assert(!scan(linked._vmac.root,e=>e.className==="vmac-text"));
  // Existing footer controls reach BOTH pose canvases, including when a
  // workflow is reloaded or a pose is rotated.
  const opacity=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Backside opacity");
  const mirror=scan(linked._vmac.root,e=>e.title?.startsWith("Show the mirrored reference"));
  assert(opacity&&mirror);opacity.value="22";opacity.dispatch("input");mirror.checked=false;mirror.dispatch("change");drawNode(linked);
  assert.equal(currentAngles.backOpacity,.22);assert.equal(desiredAngles.backOpacity,.22);
  assert.equal(currentAngles.mirror,false);assert.equal(desiredAngles.mirror,false);
  assert.deepEqual(linked.properties.vmac_view.backOpacity,.22);
  // Both footer toggles propagate independently and legacy Outline is
  // discarded (without affecting the distinct Sketch outline control).
  linked.properties.vmac_view.outline=true;linked._vmac.sync();drawNode(linked);
  assert(!Object.hasOwn(linked.properties.vmac_view,"outline"));
  assert(!scan(linked._vmac.root,e=>e.textContent==="Outline"));
  const xyzToggle=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="XYZ");
  const labelsToggle=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Labels");
  assert(xyzToggle&&labelsToggle);
  xyzToggle.checked=true;xyzToggle.dispatch("change");drawNode(linked);
  assert.equal(currentAngles.axes,true);assert.equal(desiredAngles.axes,true);assert.equal(currentAngles.labels,false);
  labelsToggle.checked=true;labelsToggle.dispatch("change");drawNode(linked);
  assert.equal(currentAngles.labels,true);assert.equal(desiredAngles.labels,true);
  xyzToggle.checked=false;xyzToggle.dispatch("change");drawNode(linked);
  assert.equal(currentAngles.axes,false);assert.equal(desiredAngles.axes,false);assert.equal(currentAngles.labels,true);assert.equal(desiredAngles.labels,true);
  labelsToggle.checked=false;labelsToggle.dispatch("change");drawNode(linked);

  const sketch=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Sketch overlay");
  const charSelect=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Sketch character"),
    color=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Sketch color"),
    width=scan(linked._vmac.root,e=>e.attributes?.["aria-label"]==="Sketch outline width");
  assert(sketch&&charSelect&&color&&width);
  assert.equal(width.min,"75");assert.equal(width.max,"170");
  const widthLabel=scan(linked._vmac.root,e=>e.className==="vmac-sketch-width");
  assert.deepEqual(widthLabel.children.map(e=>e===width?"slider":e.textContent),["Min","slider","Max"]);
  assert(!scan(linked._vmac.root,e=>e.className==="vmac-sketch-width-value"));assert.equal(sketch.checked,false);assert.equal(charSelect.disabled,true);
  const oldSketchPose=widgets("pose_json").value;
  const multi=JSON.parse(oldSketchPose);
  multi.people.push(structuredClone(multi.people[0]));
  for(const key of ["depths","detail_depths","custom_graph"])if(multi.valhalla_pose[key])multi.valhalla_pose[key].push(structuredClone(multi.valhalla_pose[key][0]));
  widgets("pose_json").value=JSON.stringify(multi);linked._vmac.sync();drawNode(linked);
  assert.deepEqual(charSelect.children.map(o=>o.textContent),["Character 1","Character 2"]);
  const sketchPose=widgets("pose_json").value;
  sketch.checked=true;sketch.dispatch("change");
  color.value="#dc4f4f";color.dispatch("input");width.value="170";width.dispatch("input");
  charSelect.value="1";charSelect.dispatch("change");
  assert.equal(color.value,"#78bbe8");assert.equal(width.value,"100");
  color.value="#3366ee";color.dispatch("input");width.value="75";width.dispatch("input");drawNode(linked);
  assert.equal(width.attributes["aria-valuetext"],"Min");
  assert.equal(currentAngles.sketch,true);assert.equal(desiredAngles.sketch,true);
  const expectedProfiles={0:{color:"#dc4f4f",width:170},1:{color:"#3366ee",width:75}};
  assert.deepEqual(currentAngles.sketchProfiles,expectedProfiles);assert.deepEqual(desiredAngles.sketchProfiles,expectedProfiles);
  assert.equal(widgets("pose_json").value,sketchPose);
  linked.properties=JSON.parse(JSON.stringify(linked.properties));linked._vmac.sync();drawNode(linked);
  assert.equal(sketch.checked,true);assert.equal(charSelect.value,"1");assert.equal(color.value,"#3366ee");assert.equal(width.value,"75");
  charSelect.value="0";charSelect.dispatch("change");assert.equal(color.value,"#dc4f4f");assert.equal(width.value,"170");assert.equal(width.attributes["aria-valuetext"],"Max");
  // A pose with fewer people clamps the selector but retains the other slot
  // preferences for workflows that add those numbered characters later.
  widgets("pose_json").value=oldSketchPose;linked._vmac.sync();drawNode(linked);
  assert.deepEqual(charSelect.children.map(o=>o.textContent),["Character 1"]);
  assert.deepEqual(linked.properties.vmac_view.sketchProfiles,expectedProfiles);
  sketch.checked=false;sketch.dispatch("change");drawNode(linked);assert.equal(currentAngles.sketch,false);

  drag(-40,-20);assert.notEqual(widgets("azimuth").value,frozenAz);
  lock.dispatch("click");drawNode(linked);
  const resetTarget=scan(linked._vmac.root,e=>e.textContent==="Reset target");
  const editedRotation=JSON.parse(widgets("pose_json").value).valhalla_pose.rotation;
  resetTarget.dispatch("click");drawNode(linked);
  assert.deepEqual(JSON.parse(widgets("pose_json").value).valhalla_pose.rotation,editedRotation);
  assert.equal(JSON.parse(widgets("pose_json").value).valhalla_pose.target_camera,undefined);
  assert.equal(lock.attributes["aria-pressed"],"true");
  linked._vmac.switchMode();drawNode(linked);assert.equal(linked.properties.vmac_front_lock,undefined);
  console.log("PASS: bottom orbit, front/prompt lock, independent target roll, cancel, JSON restore, synchronized unlock without visual jump, shared mirror and opacity controls, reset target, 2D transition");
  // Shared camera gesture arbitration: blank-space drags on either pose
  // canvas must run the same controller as Orbit, never edit landmarks.
  {
  const gestureNode=make();await tick();flushLayout();await connectReference(gestureNode);
  const gw=name=>gestureNode.widgets.find(w=>w.name===name);
  const gs=gestureNode._vmac,gn=()=>drawNode(gestureNode);
  const eye=name=>scan(gs.root,e=>e.className==="vmac-pane-eye"&&e.attributes["aria-label"].endsWith(name+" view"));
  const grid=()=>gs.views.style.gridTemplateColumns;
  const dragCanvas=(cv,start,dx,dy,extra={},endType="pointerup")=>{
    const ev=(type,x,y)=>cv.dispatch(type,{type,button:0,pointerId:100,clientX:x,clientY:y,...extra});
    ev("pointerdown",...start);ev("pointermove",start[0]+dx,start[1]+dy);gn();
    ev(endType,start[0]+dx,start[1]+dy);gn();
  };
  const blank=[12,25];
  const size2=dimensions(gestureNode);
  assert.equal(grid(),"minmax(0,1.3fr) minmax(0,1fr)");
  eye("Orbit").dispatch("click");gn();
  assert.equal(gs.overview.hidden,true);assert.equal(gs.views.children[0].dataset.collapsed,"true");
  assert.equal(grid(),"28px minmax(0,1fr)");
  assert.equal(eye("Orbit").attributes["aria-expanded"],"false");
  assert.deepEqual(dimensions(gestureNode),size2);
  // 2D Front is still the ordinary camera driver with Orbit hidden.
  dragCanvas(gs.preview,blank,100,0);
  assert.equal(gw("azimuth").value,90);
  eye("Orbit").dispatch("click");gn();
  gestureNode._vmac.switchMode();flushLayout();gn();
  const size3=dimensions(gestureNode);
  const gestureEditor=gw("camera_editor");
  const expectedBudget=size3[1]-212;
  // Actual widget origin differs from the old assumed slot overhead.
  // An obsolete allocation cannot make the editor overflow the outline.
  gestureEditor.y=148;gestureEditor.computedHeight=250;
  const initialMode=gestureNode.serialize().size;
  gestureEditor.options.onDraw();
  assert.equal(gs.root.style.values["--vmac-display-height"],(size3[1]-172)+"px");
  assert.equal(gestureEditor.options.getHeight(),size3[1]-152);
  assert.equal(gs.root.style.values["--comfy-widget-height"],(size3[1]-152)+"px");
  assert.deepEqual(gestureEditor.computeSize(),[size3[0],size3[1]-152]);
  assert.deepEqual(gestureNode.serialize().size,initialMode);
  eye("Orbit").dispatch("click");eye("Desired pose").dispatch("click");gn();
  assert.equal(grid(),"28px minmax(0,1fr) 28px");
  assert.equal(gs.root.style.values["--vmac-display-height"],(size3[1]-172)+"px");
  eye("Orbit").dispatch("click");eye("Desired pose").dispatch("click");gn();
  // Ignore oversized, stale or absent allocations; repeated redraws must
  // never turn added visual room into a larger requested native height.
  delete gestureEditor.y;
  for(const height of [4000,NaN,0,50,undefined]){
    gestureEditor.computedHeight=height;
    for(let i=0;i<5;i++){
      gestureEditor.options.onDraw();gestureEditor.options.afterResize();gs.resizeObserver.fn();
      assert.equal(gs.root.style.values["--vmac-display-height"],expectedBudget+"px");
      assert.equal(gestureEditor.options.getHeight(),expectedBudget+20);
      assert.deepEqual(dimensions(gestureNode),size3);
    }
  }
  gs.root.parentElement={classList:{contains:c=>c==="dom-widget-wrapper"},clientHeight:4000};
  gestureEditor.y=3;gestureEditor.computedHeight=4000;
  let currentView,desiredView,cPaints=0,dPaints=0;
  const gc=gs.currentPosePanel.draw,gd=gs.desiredPosePanel.draw;
  gs.currentPosePanel.draw=p=>{cPaints++;return currentView=gc(p);};
  gs.desiredPosePanel.draw=p=>{dPaints++;return desiredView=gd(p);};
  const angle=[gw("azimuth").value,gw("elevation").value],originalCurrent=gestureNode.properties.vmac_source_pose,originalDesired=gw("pose_json").value;
  const {cameraBasis}=await import(pathToFileURL(join(tmp,"extensions","camera","v21519","pose_rotation.js")).href);
  const assertWorldAxes=()=>{
    const expected=cameraBasis(desiredView.az,desiredView.el);
    expected.forEach((v,i)=>{
      assert(Math.abs(v-desiredView.orientationProjection.basis[i])<1e-8,"Desired axes must be fixed world axes");
      assert(Math.abs(v-desiredView.guideProjection.basis[i])<1e-8,"Desired grid must share XYZ camera");
    });
  };
  gs.requestDraw();gn();assertWorldAxes();
  for(const cv of [gs.overview,gs.preview,gs.desiredCanvas]){
    gw("azimuth").value=angle[0];gw("elevation").value=angle[1];gs.requestDraw();gn();
    dragCanvas(cv,blank,40,-30);
    assertWorldAxes();
    assert.equal(gw("azimuth").value,(angle[0]+36)%360);
    assert.equal(gw("elevation").value,Math.round(angle[1]+19.5));
    assert.equal(desiredView.az,currentView.az);assert.equal(desiredView.el,currentView.el);
    assert.equal(gestureNode.properties.vmac_source_pose,originalCurrent);
    assert.equal(gw("pose_json").value,originalDesired);
  }
  // Local orbit intercepts actual selected joints, never the existing
  // linked camera gesture. Both remain independently usable in one session.
  {
    const panel=gs.desiredPosePanel,cv=gs.desiredCanvas,elbow=desiredView.hits.find(h=>h.key==="pose_keypoints_2d"&&h.j===3);
    const toggle=scan(panel.localOrbit,e=>e.attributes?.["aria-label"]==="Desired local orbit");
    cv.dispatch("pointerdown",{button:2,ctrlKey:true,pointerId:102,clientX:elbow.point[0],clientY:elbow.point[1]});gn();
    toggle.dispatch("click");gn();
    const group=desiredView.hits.filter(h=>h.orbitSelected).map(h=>[h.key,h.j]);
    assert(group.length>=2);assert(desiredView.hits.some(h=>h.dimmed));
    const a=gw("azimuth").value,el=gw("elevation").value;
    dragCanvas(cv,blank,30,-15);
    assert.equal(gw("azimuth").value,(a+27)%360);assert.notEqual(gw("elevation").value,el);
    assert.deepEqual(desiredView.hits.filter(h=>h.orbitSelected).map(h=>[h.key,h.j]),group);
    assert.equal(gw("pose_json").value,originalDesired);assert.equal(desiredView.az,currentView.az);
    const newAngle=gw("azimuth").value,newEl=gw("elevation").value,root=desiredView.orbitPivot;
    dragCanvas(cv,root.point,20,10);
    assertWorldAxes();
    assert.notEqual(gw("pose_json").value,originalDesired);
    assert.equal(gw("azimuth").value,newAngle);assert.equal(gw("elevation").value,newEl);
    panel.undo();gn();assert.equal(gw("pose_json").value,originalDesired);
    assert.equal(toggle.attributes["aria-pressed"],"true");
    toggle.dispatch("click");cv.dispatch("keydown",{key:"Escape"});gn();
    assert(desiredView.hits.every(h=>!h.dimmed));assert.equal(toggle.attributes["aria-pressed"],"false");
    assert.deepEqual(dimensions(gestureNode),size3);
  }
  console.log("PASS: real registered camera and direct local orbit gestures coexist, preserved selection, isolated undo and unchanged native geometry");
  // Existing drag gestures take priority over blank-space camera handling.
  let a0=gw("azimuth").value,e0=gw("elevation").value;
  const hit=desiredView.hits.find(h=>h.j===4);
  dragCanvas(gs.desiredCanvas,hit.point,15,12);
  assert.notEqual(gw("pose_json").value,originalDesired);
  assert.equal(gw("azimuth").value,a0);assert.equal(gw("elevation").value,e0);
  // A cancelled drag does not persist the draft camera.
  dragCanvas(gs.preview,blank,40,30,{},"pointercancel");
  assert.equal(gw("azimuth").value,a0);assert.equal(gw("elevation").value,e0);
  const gLock=scan(gs.root,e=>e.className==="vmac-front-lock");
  gLock.dispatch("click");gn();
  const frozenRaw=gw("pose_json").value;
  dragCanvas(gs.preview,blank,60,30);
  assert.equal(gw("pose_json").value,frozenRaw);assert.equal(gw("azimuth").value,a0);assert.equal(gw("elevation").value,e0);
  const cp0=cPaints,dp0=dPaints;
  eye("Orbit").dispatch("click");eye("Front").dispatch("click");gn();
  assert.equal(grid(),"28px 28px minmax(0,1fr)");
  gestureEditor.options.onDraw();gestureEditor.options.afterResize();gs.resizeObserver.fn();
  assert.equal(gestureEditor.options.getHeight(),expectedBudget+20);
  assert.equal(gs.root.style.values["--vmac-editor-height"],expectedBudget+"px");
  assert(!gs.resizeObserver.observed.has(gs.root.parentElement));
  assert.equal(cPaints,cp0,"hidden Front skips rendering");assert(dPaints>dp0);
  assert.equal(gs.info.handles,undefined,"hidden Orbit skips rendering");
  dragCanvas(gs.desiredCanvas,blank,50,-40);
  const target=JSON.parse(gw("pose_json").value).valhalla_pose.target_camera;
  assert.equal(target.azimuth,(a0+45)%360);assert.equal(target.elevation,Math.min(90,e0+26));
  assert.equal(gw("azimuth").value,a0);assert.equal(gw("elevation").value,e0);
  assert(!scan(gs.root,e=>e.className==="vmac-text"));
  assert.equal(gestureNode.properties.vmac_source_pose,originalCurrent);
  assert.deepEqual(dimensions(gestureNode),size3);
  const heldTarget=gw("pose_json").value;
  eye("Desired pose").dispatch("click");gn();
  assert.equal(grid(),"28px 28px 28px");
  assert.equal(gs.desiredCanvas.hidden,true);
  const serializedPrefs=JSON.parse(JSON.stringify(gestureNode.properties));
  assert.equal(serializedPrefs.vmac_view.hiddenOrbit,true);
  assert.equal(serializedPrefs.vmac_view.hiddenFront,true);
  assert.equal(serializedPrefs.vmac_view.hiddenDesired,true);
  gestureNode.properties=serializedPrefs;gs.sync();gn();
  assert.equal(grid(),"28px 28px 28px");
  eye("Front").dispatch("click");gn();assert.equal(grid(),"28px minmax(0,1fr) 28px");
  assert.equal(currentView.az,a0);assert.equal(currentView.el,e0);
  eye("Desired pose").dispatch("click");gn();assert.equal(grid(),"28px minmax(0,1fr) minmax(0,1fr)");
  eye("Orbit").dispatch("click");gn();assert.equal(grid(),"minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)");
  assert.equal(gw("pose_json").value,heldTarget);
  assert(!scan(gs.root,e=>e.className==="vmac-text"));
  assert.deepEqual(dimensions(gestureNode),size3);
  gLock.dispatch("click");gn();
  assert.equal(currentView.az,target.azimuth);assert.equal(desiredView.az,target.azimuth);
  assert.equal(currentView.el,target.elevation);assert.equal(desiredView.el,target.elevation);
  // Desired's visibility persists when switching to 2D and restoring 3D.
  eye("Desired pose").dispatch("click");gn();gs.switchMode();flushLayout();gn();
  assert.equal(grid(),"minmax(0,1.3fr) minmax(0,1fr)");assert.equal(gs.views.children[2].hidden,true);
  gs.switchMode();flushLayout();gn();assert.equal(grid(),"minmax(0,1fr) minmax(0,1fr) 28px");
  console.log("PASS: shared blank-space camera drag, joint priority, locked target rotation with Orbit hidden, all eye combinations, layout and JSON persistence, mode switch");
  }
  // Reproduce the outline/DOM mismatch with a native host that reserves
  // a different number of rows and caches the previous widget allocation.
  // A real socket notification must arrange the node before and after the
  // asynchronous image arrives (not just mutate the CSS or wait for Queue).
  {
    const n=make();await tick();flushLayout();
    const st=n._vmac,w=st.editor;
    n.inputs=[{name:"image",link:null},{name:"pose_input",link:null},{name:"character_sheet",link:null}];
    const sources=[
      {comfyClass:"LoadImage",widgets:[{name:"image",value:"resize-normal.png"}]},
      null,
      {comfyClass:"LoadImage",widgets:[{name:"image",value:"resize-sheet.png"}]}
    ];
    n.getInputNode=i=>n.inputs[i]?.link==null?null:sources[i];
    let nativeOrigin=146,arrangements=0;
    n.arrange=()=>{arrangements++;w.y=nativeOrigin;w.computedHeight=w.options.getHeight();};
    const verify=(width,height,y,margin=10)=>{
      assert.deepEqual(dimensions(n),[width,height]);
      assert.equal(w.width,width);
      const inner=height-y-2*margin-4,outer=height-y-4;
      assert.equal(w.options.getHeight(),outer);
      assert.equal(parseInt(st.root.style.values["--vmac-display-height"]),inner);
      assert.equal(parseInt(st.root.style.values["--comfy-widget-height"]),outer);
      assert.equal(y+margin+inner,height-margin-4,"visual editor bottom follows native outline");
    };
    const previous=globalThis.Image,loads=[];
    globalThis.Image=class{
      set src(url){this.naturalWidth=url.includes("sheet")?1448:300;this.naturalHeight=url.includes("sheet")?1086:600;loads.push(()=>this.onload?.());}
    };
    try{
      // Unrelated pose connection and a quick image connect/disconnect
      // before the next animation frame cannot activate the resize system.
      n.inputs[1].link=99;n.onConnectionsChange(1,1,true);flushLayout();
      assert.equal(arrangements,0);assert.equal(st.root.dataset.layout,"static");
      n.inputs[0].link=100;n.onConnectionsChange(1,0,true);
      n.inputs[0].link=null;n.onConnectionsChange(1,0,false);flushLayout();
      assert.equal(arrangements,0);assert.deepEqual(dimensions(n),[560,490]);
      n.inputs[1].link=null;
      n.inputs[0].link=100;n.onConnectionsChange(1,0,true);
      flushLayout();assert(arrangements>0,"connecting image schedules native layout before preview");
      await new Promise(resolve=>setTimeout(resolve,30));
      assert.equal(st.viewsMounted,false);
      assert.equal(st.root.dataset.layout,"static");
      assert.deepEqual(dimensions(n),[560,490]);
      assert.equal(w.options.getHeight(),132);
      assert.equal(loads.length,1);const beforeImage=arrangements;
      loads.shift()();flushLayout();drawNode(n);flushLayout();
      assert(st.viewsMounted);assert.equal(st.root.dataset.layout,"active");assert(arrangements>beforeImage,"decoded image must arrange again");
      verify(560,532,146);
      // A stale computed allocation cannot shorten or enlarge the editor.
      for(const allocation of [120,9000,undefined]){
        w.computedHeight=allocation;w.options.onDraw();
        verify(560,532,146);
      }
      // Manual horizontal and vertical resizes use the exact same geometry
      // contract. A late host allocation and a changed native y both heal.
      globalThis.__vmacTestApp.canvas.resizing_node=n;
      n.setSize([840,960]);w.width=310;w.computedHeight=220;w.options.onDraw();
      verify(840,960,146);
      globalThis.__vmacTestApp.canvas.resizing_node=null;
      nativeOrigin=208;w.y=nativeOrigin;w.options.onDraw();flushLayout();
      verify(840,960,208);
      assert.equal(w.computedHeight,748);
      const stable=arrangements;
      for(let i=0;i<20;i++){st.resizeObserver.fn();w.options.onDraw();w.options.afterResize();}
      flushLayout();assert.equal(arrangements,stable,"steady DOM observers must not resize the node");
      // A character sheet connected alongside image has priority. Keep
      // the manually resized outline, but reallocate the mask editor.
      const beforeSheet=arrangements;
      n.inputs[2].link=101;n.onConnectionsChange(1,2,true);
      flushLayout();await new Promise(resolve=>setTimeout(resolve,30));
      assert(loads.length>=1);
      loads.splice(0).forEach(load=>load());flushLayout();drawNode(n);flushLayout();
      assert(st.sheetEditor);assert(arrangements>beforeSheet);
      verify(840,960,208);
      // Vertical shrink and growing width must not leave the old allocation.
      globalThis.__vmacTestApp.canvas.resizing_node=n;
      n.setSize([1040,740]);w.options.onDraw();
      globalThis.__vmacTestApp.canvas.resizing_node=null;
      verify(1040,740,208);
      assert.deepEqual(n.serialize().size,[1040,740]);
      // A separate render-model height must only change what is painted;
      // do not save it or turn it into a new native height request.
      Object.defineProperty(n,"height",{configurable:true,value:900});
      w.options.onDraw();
      assert.equal(st.root.style.values["--vmac-display-height"],"668px");
      assert.deepEqual(n.serialize().size,[1040,740]);
      assert.equal(w.options.getHeight(),528);
      delete n.height;w.options.onDraw();
      verify(1040,740,208);
      n.inputs[2].link=null;n.inputs[0].link=null;n.onConnectionsChange(1,2,false);
      await new Promise(resolve=>setTimeout(resolve,30));flushLayout();drawNode(n);flushLayout();
      assert(!st.sheetEditor&&!st.viewsMounted);
      assert.deepEqual(dimensions(n),[1040,740]);
      const afterDisconnect=arrangements;
      for(let i=0;i<8;i++){w.options.onDraw();st.resizeObserver.fn();}flushLayout();
      assert.equal(arrangements,afterDisconnect,"disconnect must disable all active native refresh callbacks");
      assert.equal(st.root.dataset.layout,"static");
      assert.equal(st.root.style.values["--vmac-display-height"],"112px");
      assert.equal(w.options.getHeight(),132);
      assert.equal(w.width,1040);
    }finally{
      globalThis.Image=previous;
      globalThis.__vmacTestApp.canvas.resizing_node=null;
    }
    console.log("PASS: actual image/sheet connection reflow, async preview, native y/margin allocation, stale host width/height, grow/shrink, independent rendered height, no resize feedback");
  }
  // Maximization transfers the same live controls/canvases to a native
  // dialog and never exposes the host widget to window-space dimensions.
  {
    const n=make();await tick();flushLayout();
    const st=n._vmac,button=scan(st.root,e=>e.attributes?.["aria-label"]==="Maximize editor");
    assert(button.hidden);button.dispatch("click");assert(!st.maximized);
    await connectReference(n);drawNode(n);flushLayout();assert(!button.hidden);
    st.switchMode();flushLayout();drawNode(n);flushLayout();
    const options=scan(st.root,e=>e.className==="vmac-opts"),catalog=scan(st.root,e=>e.className==="vmac-catalog"),note=scan(st.root,e=>e.className==="vmac-profile-note"),hint=st.root.children.find(e=>e.className==="vmac-hint"),title=scan(st.root,e=>e.className==="vmac-title"),batchPanel=scan(st.root,e=>e.className==="vmac-batch"),formatButton=scan(st.root,e=>e.className==="vmac-full-pose-format"),infoButton=scan(st.root,e=>e.className==="vmac-full-info");
    assert.equal(st.root.dataset.presentation,"normal");
    for(const e of [options,catalog,note,hint,batchPanel,formatButton,infoButton])assert(e?.hidden,e?.className);
    assert.equal(title.textContent,"MULTI-ANGLE CAMERA • 3D REFERENCE");
    const rawPose=n.widgets.find(w=>w.name==="pose_json"),originalPose=rawPose.value;
    const savedSize=dimensions(n),nativeCalls=n.nativeSizeCalls,children=[...st.root.children],nativeHeight=st.root.style.values["--vmac-display-height"];
    const panel=st.desiredPosePanel,p=JSON.parse(originalPose);p.people[0].pose_keypoints_2d[12]+=20;panel.commitPose(p);
    const edited=rawPose.value,viewPrefs=JSON.stringify(n.properties.vmac_view);
    button.dispatch("click");flushLayout();drawNode(n);assert(st.maximized);
    const modal=document.body.children.find(e=>e.className==="vmac-maximized-dialog"),stage=st.maximizer.surface;
    assert(modal?.open);assert.equal(modal.children[0],stage);assert.equal(stage.dataset.mode,"3d");
    assert.equal(stage.dataset.presentation,"full");
    for(const e of [options,catalog,note,hint,formatButton,infoButton])assert(!e.hidden,e.className);
    assert.equal(title.textContent,"MULTI-ANGLE CAMERA • 3D REFERENCE");assert(batchPanel.hidden);
    assert(stage.children.length===children.length);assert(children.every((c,i)=>stage.children[i]===c));
    assert.deepEqual(st.root.children.map(c=>c.className),["vmac-maximized-placeholder"]);
    assert.equal(st.editor.root,st.root);assert.equal(st.root.style.values["--vmac-display-height"],nativeHeight);
    assert.equal(button.attributes["aria-label"],"Restore normal editor");
    const profileSelect=scan(stage,e=>e.attributes?.["aria-label"]==="LoRA profile");
    assert.equal(profileSelect.value,n.widgets.find(w=>w.name==="lora_profile").value);
    const lock=scan(stage,e=>e.attributes?.["aria-label"]==="Lock front pose and prompt");
    lock.dispatch("click");drawNode(n);assert(profileSelect.disabled);
    lock.dispatch("click");drawNode(n);assert(!profileSelect.disabled);

    assert.equal(rawPose.value,edited);assert.equal(JSON.stringify(n.properties.vmac_view),viewPrefs);
    assert.equal(n.nativeSizeCalls,nativeCalls);assert.deepEqual(dimensions(n),savedSize);
    // Window observer and redraw don't write native resize. Batch controls
    // and 2D/3D switches work in the modal without enlarging graph geometry.
    st.resizeObserver.fn();drawNode(n);flushLayout();
    const maxBatch=scan(stage,e=>String(e.textContent).startsWith("Batch angles ·"));
    maxBatch.dispatch("click");drawNode(n);assert(st.batchOpen);assert(!batchPanel.hidden);
    assert.deepEqual(dimensions(n),savedSize);
    const eye=scan(stage,e=>e.attributes?.["aria-label"]==="Hide Orbit view");
    eye.dispatch("click");drawNode(n);assert(n.properties.vmac_view.hiddenOrbit);
    panel.undo();assert.equal(rawPose.value,originalPose);
    panel.redo();assert.equal(rawPose.value,edited);
    st.switchMode();drawNode(n);assert.equal(stage.dataset.mode,"2d");assert.deepEqual(dimensions(n),savedSize);
    st.switchMode();drawNode(n);assert.equal(stage.dataset.mode,"3d");assert.deepEqual(dimensions(n),savedSize);
    assert.equal(rawPose.value,edited);
    button.dispatch("click");flushLayout();drawNode(n);assert(!st.maximized);
    assert(!modal.open);assert(!document.body.children.includes(modal));
    assert.equal(st.root.dataset.presentation,"normal");
    for(const e of [options,catalog,note,hint,batchPanel,formatButton,infoButton])assert(e.hidden,e.className);
    assert(st.batchOpen);
    assert(children.every((c,i)=>st.root.children[i]===c));assert.equal(button.attributes["aria-label"],"Maximize editor");
    assert.deepEqual(dimensions(n),savedSize);assert.deepEqual(n.serialize().size,savedSize);
    assert(n.properties.vmac_view.hiddenOrbit);assert.equal(rawPose.value,edited);
    // Native Escape/cancel restores, while external close is also handled.
    button.dispatch("click");let active=document.body.children.find(e=>e.className==="vmac-maximized-dialog");
    active.dispatch("cancel");assert(!st.maximized);assert.equal(st.root.children[0],children[0]);
    button.dispatch("click");active=document.body.children.find(e=>e.className==="vmac-maximized-dialog");
    active.close();assert(!st.maximized);
    button.dispatch("click");active=document.body.children.find(e=>e.className==="vmac-maximized-dialog");
    n.inputs[0].link=null;st.setImage(null);drawNode(n);flushLayout();assert(!st.maximized);assert(!active.open);assert(button.hidden);
    assert.deepEqual(st.root.children.map(c=>c.className),children.map(c=>c.className));
    n.inputs[0].link=1;await connectReference(n);drawNode(n);flushLayout();
    button.dispatch("click");active=document.body.children.find(e=>e.className==="vmac-maximized-dialog");
    n.onRemoved();assert(!active.open);assert(!document.body.children.includes(active));
    console.log("PASS: maximized modal uses live controls, keeps native graph geometry and state, preserves history, supports mode/batch/eye, restores via button/Escape/close and disposes with node");
  }
  // No fixed 680x660 resize floor after startup. Reset is explicit.
  assert.ok(reopened.computeSize()[0]<680);
  const menu=[];reopened.getExtraMenuOptions(null,menu);menu.find(x=>x.content.startsWith("Reset camera node size")).callback();
  assert.deepEqual(dimensions(reopened),[560,490]);
  flushLayout();
  globalThis.__vmacTestApp.canvas.resizing_node=reopened;
  reopened.setSize([640,650]);
  globalThis.__vmacTestApp.canvas.resizing_node=null;
  flushLayout();assert.deepEqual(reopened.serialize().size,[640,650]);
  console.log("PASS: compact creation, factory computeSize and late reflows, native configure override, landscape/portrait restore, pending resize, reset, duplication/reload, batch and user resizing");
}finally{
  for(const n of nodes)n.onRemoved?.();
  delete globalThis.__vmacSizeExtension;delete globalThis.__vmacCatalogResponse;delete globalThis.__vmacTestApp;
  await rm(tmp,{recursive:true,force:true});
}

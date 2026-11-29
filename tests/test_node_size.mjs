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
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.listeners={};this.hidden=false;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=[...nodes];}
  setAttribute(key,value){this.attributes[key]=value;}
  addEventListener(key,fn){(this.listeners[key]??=[]).push(fn);}
  dispatch(key){for(const fn of this.listeners[key]||[])fn({target:this,currentTarget:this});}
}
globalThis.document={
  head:new Element("head"),
  createElement:tag=>new Element(tag),
  createTextNode:text=>({textContent:text}),
  getElementById:id=>document.head.children.find(el=>el.id===id),
};
globalThis.ResizeObserver=class{observe(){}disconnect(){}};
let frames=0;
// Geometry test: do not invoke canvas drawing without a real canvas renderer.
const layoutFrames=new Map();
globalThis.requestAnimationFrame=fn=>{const id=++frames;if(fn.name!=="draw")layoutFrames.set(id,fn);return id;};
globalThis.cancelAnimationFrame=id=>layoutFrames.delete(id);
function flushLayout(){for(let i=0;i<6;i++){const callbacks=[...layoutFrames.values()];layoutFrames.clear();for(const fn of callbacks)fn();}}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
try {
  await writeFile(join(tmp,"package.json"),'{"type":"module"}');
  await mkdir(join(tmp,"scripts"),{recursive:true});
  await writeFile(join(tmp,"scripts","app.js"),
    'export const app=globalThis.__vmacTestApp={canvas:{},registerExtension(ext){globalThis.__vmacSizeExtension=ext}};');
  await writeFile(join(tmp,"scripts","api.js"),
    'export const api={fetchApi:()=>globalThis.__vmacCatalogResponse};');
  await mkdir(join(tmp,"extensions"),{recursive:true});
  await cp(new URL("../web/",import.meta.url),join(tmp,"extensions","camera"),{recursive:true});
  await import(pathToFileURL(join(tmp,"extensions","camera","valhalla_multi_angle.js")).href);
  const ext=globalThis.__vmacSizeExtension;
  class NativeNode {
    constructor(){
      this.size=new Float32Array(this.constructor.size??[330,950]);
      this.properties={};
      this.widgets=Object.entries({
        lora_profile:raw.profiles[0].name,azimuth:0,elevation:0,framing:"normal",
        pivot_x:.5,pivot_y:.5,snap_to_lora:true,batch_angles:"{}",steps_override:0,subject_description:"",
      }).map(([name,value])=>({name,value,options:{}}));
      this.outputs=[];this.editorAttachments=0;
    }
    get width(){return this.size[0];}
    setSize(size){this.size.set(size);this.onResize?.(this.size);}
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
    serialize(){const info={size:Array.from(this.size)};this.onSerialize?.(info);return info;}
    setDirtyCanvas(){}
  }
  await ext.beforeRegisterNodeDef(NativeNode,{name:"ValhallaMultiAngleCamera"});
  function make(){
    const n=new NativeNode();nodes.push(n);
    // The factory itself asks for the initial dimensions, both before and
    // after onNodeCreated. A legacy frontend also calls setSize late.
    assert.deepEqual(n.computeSize(),[960,680]);
    n.onNodeCreated();
    assert.deepEqual(n.computeSize(),[960,680]);
    n.setSize([330,950]);
    n.onAdded();
    return n;
  }
  const dimensions=n=>Array.from(n.size);
  const fresh=make();
  assert.deepEqual(dimensions(fresh),[960,680],"new node must match the wide default before profiles resolve");
  const landscape=make();
  const original={size:[980,640],properties:{existing:true}};
  assert.equal(landscape.configure(original),42);
  assert.deepEqual(original.size,[980,640],"workflow input must not be mutated");
  assert.deepEqual(dimensions(landscape),[980,640],"native configure must retain saved dimensions");
  assert.deepEqual(landscape.serialize().size,[980,640]);
  const portrait=make();portrait.configure({size:[620,860]});
  const legacy=make();legacy.configure({size:[0,null]});
  assert.deepEqual(dimensions(legacy),[960,680]);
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
  assert.deepEqual(fresh.computeSize(),[960,680]);
  assert.deepEqual(landscape.computeSize(),[980,640]);
  releaseCatalog({ok:true,json:async()=>({...raw,filename:"camera_lora_profiles.json",warnings:[]})});
  await tick();await tick();
  // A late reflow after addDOMWidget must not replace the intended size.
  fresh.setSize([360,1040]);landscape.setSize([390,1170]);
  assert.deepEqual(fresh.serialize().size,[960,680]);
  flushLayout();
  for(const [node,size] of [[fresh,[960,680]],[landscape,[980,640]],[portrait,[620,860]],
    [pending,[835,695]],[legacy,[960,680]],[direct,[780,900]]]){
    assert.ok(node._vmac,"real editor must attach");
    assert.equal(node.editorAttachments,1);
    assert.deepEqual(dimensions(node),size,"DOM-widget attachment must not overwrite geometry");
    assert.deepEqual(node.serialize().size,size);
    assert.equal(node.widgets.find(w=>w.name==="camera_editor").width,size[0]);
  }
  assert.equal(removed.editorAttachments,0);
  // Independent resizing is preserved; no square lock, no change to camera data.
  landscape.setSize([1040,710]);
  const saved=JSON.parse(JSON.stringify(landscape.serialize()));
  assert.deepEqual(saved.size,[1040,710]);
  const reopened=make();reopened.configure(saved);await tick();flushLayout();
  assert.deepEqual(dimensions(reopened),[1040,710]);
  assert.equal(reopened.widgets.find(w=>w.name==="camera_editor").width,1040);
  // Direct restore/undo on a fully attached node must still preserve dimensions.
  reopened.configure({size:[650,960]});flushLayout();
  assert.deepEqual(dimensions(reopened),[650,960]);
  assert.equal(reopened.editorAttachments,1);
  assert.equal(reopened.widgets.find(w=>w.name==="camera_editor").width,650);
  // Multiple save/reload cycles must not drift in either direction.
  for(let i=0;i<3;i++){reopened.configure(reopened.serialize());flushLayout();assert.deepEqual(dimensions(reopened),[650,960]);}
  // Batch controls retain their deliberate height expansion, which is saved.
  const batchNode=make();await tick();flushLayout();
  const tool=batchNode._vmac.root.children.flatMap(x=>x.children||[])
    .flatMap(x=>x.children||[]).find(x=>String(x.textContent).startsWith("Batch angles"));
  assert.ok(tool);tool.dispatch("click");
  assert.deepEqual(batchNode.serialize().size,[960,750]);
  // No fixed 960x680 resize floor after startup. Reset is explicit.
  assert.ok(reopened.computeSize()[0]<960);
  const menu=[];reopened.getExtraMenuOptions(null,menu);menu.find(x=>x.content==="Reset camera node size").callback();
  assert.deepEqual(dimensions(reopened),[960,680]);
  flushLayout();
  reopened.setSize([640,650]);
  flushLayout();assert.deepEqual(reopened.serialize().size,[640,650]);
  console.log("PASS: wide creation, factory computeSize and late reflows, native configure override, landscape/portrait restore, pending resize, reset, duplication/reload, batch and user resizing");
}finally{
  for(const n of nodes)n.onRemoved?.();
  delete globalThis.__vmacSizeExtension;delete globalThis.__vmacCatalogResponse;delete globalThis.__vmacTestApp;
  await rm(tmp,{recursive:true,force:true});
}

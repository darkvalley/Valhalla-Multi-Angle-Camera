import {effectiveBatchCounts} from "./batch_counts.js";
import {captureBones,volumeSnapshot,anatomyIssues,normalizeContact,CONTACT_POSTURES,CONTACT_SUPPORTS,CONTACT_PARTS} from "./pose_constraints.js";
import {createSketchControls,migrateSketchSettings} from "./sketch_profiles.js";
import {normalizeViewMap,viewMapComplete,selectBatchView,batchViewPreview,createBatchViewEditor} from "./character_views.js";
import {sourcePoseFromLibrary,reverseSourceFacing,fitPoseToReference} from "./pose_orientation.js";
import {createEditorMaximizer} from "./editor_maximize.js";
import {normalizeMasks,selectSheetView,sheetPoseAzimuth,sheetFacingGroup,sheetFacingLabel,sheetLabel,cropSheetPreview,detectSheetFacing,explicitMasks,sheetMasksComplete,createInlineSheetEditor} from "./character_sheet.js";
import {desiredDisplayAngles,rotateTarget,setTargetOrbit,migrateTargetOrbit,releaseTargetOrbit,normalizeBatchFacing,relativeCameraBasis} from "./pose_rotation.js";
import {localPreviewSource} from "./source_preview.js";
import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";
import { clamp, wrap, resolveProfile, suggestedSteps, normalizeStepsOverride, supportsPose, batchRangeSelection, ORBIT_HOME, syncCameraWidgetWidth } from "./camera_core.js";
import { renderCameraViews } from "./camera_renderer.js";
import {beginOrbitDrag,orbitDragAngles,orbitDragFactor,orbitSensitivity} from "./orbit_drag.js";
import { showCameraInfo } from "./camera_info.js";
import { openPoseEditor } from "./pose_editor.js";
import {configurePoseLibrary,openPoseLibrary} from "./pose_library.js";
import { normalizePose, presetForReference, desiredFromReference, pointName } from "./pose_core.js";
import { inlinePosePanel } from "./pose_inline.js";
import { receivePoseDetection } from "./pose_detection.js";
import { CAMERA_NODE_ID, LEGACY_CAMERA_NODE_ID, PREVIOUS_CAMERA_NODE_ID, migrateCameraWorkflowIdentity, repairCameraWorkflowPorts, prepareCameraNodeConfiguration } from "./camera_workflow.js";

const NODE=CAMERA_NODE_ID;
configurePoseLibrary((path,options)=>api.fetchApi(path,options));
const FRONTEND_VERSION="2.15.42";
const DEFAULT_VIEW={axes:false,grid:false,poseSnap:true,posePointScale:1,labels:false,frustum:false,mirror:true,backOpacity:.65,orbitSensitivity:100,orbitZoom:1,lookZoom:1,orbitLocked:false,sketch:false,depthShading:true,sketchCharacter:0,hiddenOrbit:false,hiddenFront:false,hiddenDesired:false};
// Width and height are native LiteGraph graph units (not DOM/CSS pixels).
// Keep a snapshot across async catalog loading and DOM-widget registration,
// which can recalculate the node's geometry before the editor is available.
const MIN_NODE_WIDTH=560;
const MIN_2D_EDITOR_HEIGHT=320;
const MIN_EMPTY_EDITOR_HEIGHT=112;
const MIN_SHEET_EDITOR_HEIGHT=450;
const DEFAULT_SHEET_SIZE=Object.freeze([720,MIN_SHEET_EDITOR_HEIGHT+212]);
// Screenshot default: nearly square outline with a small connect panel.
// The remaining grey space is intentional until a real source is ready.
const DEFAULT_NODE_SIZE=Object.freeze([MIN_NODE_WIDTH,320]);
const DEFAULT_POSE_SIZE=Object.freeze([1080,790]); // explicit 3D mode, three panes
const validNodeSize=size=>Number.isFinite(size?.[0])&&size[0]>0&&Number.isFinite(size?.[1])&&size[1]>0?[size[0],size[1]]:null;
const geometry=node=>node._vmacGeometry??={size:[...DEFAULT_NODE_SIZE],depth:0,ready:false,fresh:true,layoutRaf:0,layoutToken:0};
const sameSize=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const userResizing=node=>app.canvas?.resizing_node===node||app.canvas?.resizingNode===node||geometry(node).resizePointer!=null;
// Newer canvas hosts may not expose resizing_node; track a real pointer
// press at this node's resize corner as an independent user-intent signal.
function trackResizeGesture(node){
  const host=app.canvas,canvas=host?.canvas;
  if(!canvas?.addEventListener||!globalThis.window?.addEventListener)return ()=>{};
  const g=geometry(node);
  const start=e=>{
    if(e.button!==0||node.flags?.collapsed||node._vmacRemoved||!node.pos)return;
    const rect=canvas.getBoundingClientRect?.(),scale=host.ds?.scale||1,offset=host.ds?.offset||[0,0];
    let point;
    try{point=host.convertEventToCanvasOffset?.(e);}catch{}
    if((!point||!Number.isFinite(point[0])||!Number.isFinite(point[1]))&&rect)point=[(e.clientX-rect.left)/scale-offset[0],(e.clientY-rect.top)/scale-offset[1]];
    if(!point||!Number.isFinite(point[0])||!Number.isFinite(point[1]))return;
    const x=node.pos[0]+node.size[0],y=node.pos[1]+node.size[1];
    // The usual lower-right resize handle, including the edge just outside.
    if(point[0]>=x-24&&point[0]<=x+10&&point[1]>=y-24&&point[1]<=y+10)g.resizePointer=e.pointerId??"mouse";
  };
  const end=e=>{if(g.resizePointer!=null&&(e.type==="blur"||e.pointerId==null||e.pointerId===g.resizePointer))g.resizePointer=null;};
  canvas.addEventListener("pointerdown",start,true);
  window.addEventListener("pointerdown",start,true);
  for(const name of ["pointerup","pointercancel","blur"])window.addEventListener(name,end);
  return ()=>{canvas.removeEventListener("pointerdown",start,true);window.removeEventListener("pointerdown",start,true);for(const name of ["pointerup","pointercancel","blur"])window.removeEventListener(name,end);g.resizePointer=null;};
}
// The node has ten output slots, three image/keypoint inputs, one visible
// profile row, padding and DOM margin. Derive a budget from graph geometry,
// never from the CSS height or image/canvas intrinsic dimensions.
function nativeOverhead(node){
  const rows=Math.max(8,node.inputs?.length||0,node.outputs?.length||0);
  return 52+20*rows;
}
function minimumNewNodeSize(node,hasReference=Boolean(node._vmac?.viewsMounted)){

  return [...DEFAULT_NODE_SIZE];
}
// A DOM widget's host allocation includes both margins, whereas its HTML
// element does not. The native widget's laid-out y is in graph units; use
// it rather than an assumed number of rows whenever it is available.
// Do not use the reported computedHeight or any measured DOM height as a
// native size request: they can be stale and create a resize feedback loop.
const WIDGET_MARGIN=10;
const BOTTOM_INSET=4;
function editorViewport(node,editor,height=geometry(node).size[1]){
  const fallback=nativeOverhead(node);
  const rawMargin=editor?.margin??editor?.options?.margin??WIDGET_MARGIN;
  const margin=Number.isFinite(rawMargin)&&rawMargin>=0&&rawMargin<=32?rawMargin:WIDGET_MARGIN;
  const rows=Math.max(8,node.inputs?.length||0,node.outputs?.length||0);
  // Zero/very early y is a common pre-layout sentinel. A valid origin,
  // even with additional native chrome, must not be replaced by an estimate.
  const validY=y=>Number.isFinite(y)&&y>=rows*10&&y<height-margin;
  const y=validY(editor?.y)?editor.y:validY(editor?.last_y)?editor.last_y:null;
  const overhead=y===null?fallback:y+2*margin+BOTTOM_INSET;
  const inner=Math.max(1,Math.floor(height-overhead));
  return {inner,outer:inner+2*margin,overhead,margin,y};
}
function nativeMinimum(node){
  const widgetHeight=node._vmac?.minHeight?.()??MIN_EMPTY_EDITOR_HEIGHT;
  const overhead=node._vmac?.layoutActive?.()?editorViewport(node,node._vmac?.editor).overhead:nativeOverhead(node);
  return [MIN_NODE_WIDTH,Math.max(320,widgetHeight+overhead)];
}
function writeSize(out,size){
  if(out&&typeof out==="object"){out[0]=size[0];out[1]=size[1];return out;}
  return [...size];
}
function preserveGeometry(node,desired,operation){
  const g=geometry(node);
  if(desired)g.size=validNodeSize(desired)??g.size;
  g.size=validNodeSize(g.size)??[...DEFAULT_NODE_SIZE];
  g.depth++;
  try{return operation();}
  finally{
    try{
      if(g.depth===1){
        const current=validNodeSize(node.size);
        if(!sameSize(current,g.size)){
          node.setSize?.([...g.size]);
          // Some native minimum-layout implementations overwrite setSize.
          // Do not repeatedly request the same resize during construction:
          // the editor already has an allocated viewport and can scroll.
          if(!sameSize(validNodeSize(node.size),g.size)&&node.size){
            // Assign through the host's size setter, rather than mutating its
            // array behind the layout store. This also updates the outline.
            try{node.size=node.size instanceof Float32Array?new Float32Array(g.size):[...g.size];}catch{}
          }
        }
        node._vmac?.resizeEditor?.();
        dirty(node);
      }
    }finally{g.depth--;}
  }
}
// Called both by the native resize hook and by the DOM draw path. Some
// frontends change the live size array without invoking onResize.
function reconcileGeometry(node){
  const g=geometry(node),actual=validNodeSize(node.size);
  if(g.depth)return false;
  if(!actual){preserveGeometry(node,null,()=>{});return true;}
  g.size=validNodeSize(g.size)??[...DEFAULT_NODE_SIZE];
  if(sameSize(actual,g.size))return false;
  if(userResizing(node)){
    // Resize gestures are authoritative even if a pending catalog or native
    // startup layout has not finished. There is no upper dimension limit.
    g.size=actual;g.fresh=false;node._vmac?.resizeEditor?.();
    return false;
  }
  // Protect new, untouched nodes and the short construction/restore
  // transaction. After a user resize or workflow restore, every valid
  // dimension is authoritative, including very tall or very wide nodes.
  // The numeric viewport budget prevents height feedback instead of using
  // aspect-ratio heuristics that can reject legitimate user layouts.
  if(!g.ready||g.fresh){
    preserveGeometry(node,null,()=>{});
    return true;
  }
  g.size=actual;node._vmac?.resizeEditor?.();
  return false;
}
// A native create/configure may finish its own layout AFTER onNodeCreated or
// after the DOM widget is registered. Restore only during a bounded startup
// window; once settled, never keep the node in an enforced aspect ratio.
function settleGeometry(node){
  const g=geometry(node),token=++g.layoutToken;
  if(g.layoutRaf)cancelAnimationFrame(g.layoutRaf);
  g.ready=false;
  let passes=0;
  const settle=()=>{
    if(node._vmacRemoved||g.layoutToken!==token)return;
    preserveGeometry(node,null,()=>{});
    if(++passes<3)g.layoutRaf=requestAnimationFrame(settle);
    else{g.layoutRaf=0;g.ready=Boolean(node._vmac);node._vmac?.resizeEditor?.();}
  };
  g.layoutRaf=requestAnimationFrame(settle);
}
function resetGeometry(node){
  const g=geometry(node);
  ++g.layoutToken;
  if(g.layoutRaf)cancelAnimationFrame(g.layoutRaf);
  g.layoutRaf=0;
  g.ready=false;g.fresh=true;
  preserveGeometry(node,minimumNewNodeSize(node),()=>{});
  settleGeometry(node);
  node.graph?.incrementVersion?.();
}
const hiddenWidgets=new WeakMap();
const INTERNAL_FIELDS=["lora_profile","azimuth","elevation","framing","pivot_x","pivot_y","snap_to_lora","batch_angles","steps_override","subject_description","pose_enabled","pose_json","pose_auto","character_masks","pose_data_format","character_view_map"];
// Hide technical native widgets synchronously, not after fetching the LoRA
// catalog. Otherwise the native factory can size the node for eleven widgets
// that are never displayed. Keep their original types and serialized values.
function removeLegacyMaskSocket(node){
  for(const name of ["character_masks","pose_data_format","character_view_map"]){
    const i=node.inputs?.findIndex(slot=>slot.name===name)??-1;
    if(i>=0&&typeof node.removeInput==="function"&&node.inputs[i]?.link==null)node.removeInput(i);
  }
}
function hideInternalWidgets(node){
  for(const key of INTERNAL_FIELDS){
    const w=widget(node,key);if(!w)continue;
    w.options??={};w.hidden=true;w.options.hidden=true;w.options.hideInPanel=true;
    if(key==="character_masks"||key==="pose_data_format"||key==="character_view_map")w.options.socketless=true;
    w.options.surfaces={canvas:"never",vueNode:"never",panel:"never"};
    // Old LiteGraph draw paths use the type, not the hidden flag.
    if(key==="character_masks"||w.type!=="hidden")w.type="hidden";
    w.syncLiveVisibilityOptions?.();
    let sizing=hiddenWidgets.get(w);
    if(!sizing){sizing={legacy:()=>[0,-4],modern:()=>({minHeight:0,maxHeight:0,minWidth:0})};hiddenWidgets.set(w,sizing);}
    w.computeSize=sizing.legacy; // legacy canvas
    w.computeLayoutSize=sizing.modern; // modern layout
  }
}
let profilePromise, globalViewDefaults={};
const SETTINGS_PATH="/valhalla/multi-angle-camera/v21542/editor-settings";
async function profiles(){
  if(!profilePromise){
    profilePromise=api.fetchApi("/valhalla/multi-angle-camera/v21542/profiles",{cache:"no-store"})
      .then(r=>{if(!r.ok)throw new Error("Cannot load LoRA profiles: "+r.status);return r.json();})
      .then(data=>{if(data.schema_version!==1||!data.profiles?.length)throw new Error("Invalid camera profiles");
        if(data.node_version!==FRONTEND_VERSION||data.node_type!==NODE)throw new Error("Camera backend/frontend identity mismatch: expected "+FRONTEND_VERSION+" / "+NODE+". Restart ComfyUI and install the full package.");
        return data;})
      .catch(e=>{profilePromise=null;throw e;});
  }
  return profilePromise;
}
const widget=(node,name)=>node.widgets?.find(w=>w.name===name);
const val=(node,name,fallback)=>widget(node,name)?.value??fallback;
const set=(node,name,value)=>{const w=widget(node,name);if(w)w.value=value;};
// Normalize the underlying ComfyUI INT widget, not just the HTML readout.
// This runs before the asynchronous profile fetch and guards graph-to-prompt
// serialization too, including workflows restored from older positional data.
const stepSerializers=new WeakSet();
function repairStepsWidget(node,configuration){
  const w=widget(node,"steps_override");
  if(!w)return 0;
  const named=configuration?.widgets_values_named;
  const value=normalizeStepsOverride(named&&Object.hasOwn(named,"steps_override")?named.steps_override:w.value);
  if(w.value!==value)w.value=value;
  if(!stepSerializers.has(w)){
    w.serializeValue=function(){
      const normalized=normalizeStepsOverride(this.value);
      if(this.value!==normalized)this.value=normalized;
      return normalized;
    };
    stepSerializers.add(w);
  }
  return value;
}
// Appended native widgets must never inherit an old non-serialized DOM
// placeholder restored into a positional workflow value.
function repairPoseWidgets(node){
  const enabled=widget(node,"pose_enabled"),raw=widget(node,"pose_json");
  if(enabled&&typeof enabled.value!=="boolean")enabled.value=false;
  if(raw&&typeof raw.value!=="string")raw.value="";
  const masks=widget(node,"character_masks");if(masks&&typeof masks.value!=="string")masks.value="";
  const viewMap=widget(node,"character_view_map");if(viewMap&&typeof viewMap.value!=="string")viewMap.value="";
  const auto=widget(node,"pose_auto");if(auto&&typeof auto.value!=="boolean")auto.value=false;
  if(enabled?.value===true&&!raw?.value?.trim())enabled.value=false;
}
const element=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
// A concrete frontend socket type prevents invalid connections; backend
// validation advertises a union of just the supported JSON and KPS types.
const formatSerializers=new WeakSet();
const poseDataSlot=node=>node.outputs?.find(s=>s.name==="pose_data");
function syncPoseDataFormat(node,configuration){
  const w=widget(node,"pose_data_format"),slot=poseDataSlot(node);
  const saved=configuration?.outputs?.find(s=>s.name==="pose_data");
  const explicit=saved?.type??slot?.type;
  const format=explicit==="POSE_KEYPOINT"?"KPS":explicit==="STRING"?"JSON":w?.value==="KPS"?"KPS":"JSON";
  if(w&&w.value!==format)w.value=format;
  if(w&&!formatSerializers.has(w)){
    w.serializeValue=()=>syncPoseDataFormat(node);
    formatSerializers.add(w);
  }
  const type=format==="KPS"?"POSE_KEYPOINT":"STRING";
  if(slot&&slot.type!==type)slot.type=type;
  return format;
}
function changePoseDataFormat(node){
  const slot=poseDataSlot(node),w=widget(node,"pose_data_format");
  // Never silently disconnect the graph or deliver a different type to an
  // already connected consumer. Switch freely once pose_data is disconnected.
  if(!w||!slot||slot.links?.length)return false;
  const next=syncPoseDataFormat(node)==="JSON"?"KPS":"JSON";
  w.value=next;slot.type=next==="KPS"?"POSE_KEYPOINT":"STRING";
  node.graph?.incrementVersion?.();dirty(node);return true;
}
const dirty=node=>{node.setDirtyCanvas?.(true,true);node.graph?.setDirtyCanvas?.(true,true);};
const viewURL=path=>api.apiURL?.(path)??path;
function imageURL(meta){
  if(!meta?.filename)return null;
  return viewURL("/view?"+new URLSearchParams({filename:meta.filename,subfolder:meta.subfolder||"",type:meta.type||"temp"}).toString());
}
function sheetConnected(node){return node.inputs?.some(slot=>slot.name==="character_sheet"&&slot.link!=null)===true;}
function viewsConnected(node){return node.inputs?.some(slot=>slot.name==="character_views"&&slot.link!=null)===true;}
function sourcePort(node){
  const idx=node.inputs?.findIndex(slot=>slot.name===(viewsConnected(node)?"character_views":sheetConnected(node)?"character_sheet":"image"));
  return idx>=0?idx:0;
}
function sourceNode(node){
  // LiteGraph can calculate layout or initialize widgets before attaching
  // a new node to a graph (and after detaching it). Optional chaining the
  // methods does not help: getInputNode/getInputLink throw NullGraphError.
  const graph=node.graph;
  if(!graph)return null;
  const port=sourcePort(node);
  const direct=node.getInputNode?.(port);
  if(direct)return direct;
  // Some frontend versions restore an input link before populating the
  // getInputNode helper; resolve via the actual graph rather than guessing.
  const id=node.inputs?.[port]?.link,links=graph.links;
  const link=node.getInputLink?.(port)??(id!=null?(links?.get?.(id)??links?.[id]):null);
  return link?.origin_id!=null?graph.getNodeById?.(link.origin_id):null;
}
function referenceConnected(node){
  const slots=node.inputs?.filter(slot=>slot.name==="image"||slot.name==="character_sheet"||slot.name==="character_views");
  // A stale upstream object or a linked pose_input cannot activate camera
  // layout. Use the actual image sockets when the host exposes them.
  return slots?.length?slots.some(slot=>slot.link!=null):Boolean(sourceNode(node));
}
function inputSource(node){
  if(viewsConnected(node))return null; // Only the executed tensor reveals all actual frames.
  const upstream=sourceNode(node);
  if(!upstream)return null;
  // Prefer the actual source preview already present in ComfyUI. For the
  // Valhalla local browser, reuse its selected preview without another render.
  const cropped=localPreviewSource(upstream,val,viewURL);
  if(cropped)return cropped;
  const local=upstream._valhallaLocal?.preview;
  if(local?.complete&&local.naturalWidth)return {url:local.src,label:"Valhalla source preview"};
  if((upstream.comfyClass||upstream.type)==="LoadImage"){
    let path=String(val(upstream,"image","")).trim();
    if(path){
      let type="input";
      const annotation=path.match(/\s+\[(input|output|temp)\]$/);
      if(annotation){type=annotation[1];path=path.slice(0,annotation.index);}
      const parts=path.replaceAll("\\","/").split("/");
      return {url:imageURL({filename:parts.pop(),subfolder:parts.join("/"),type}),label:"Load Image preview"};
    }
  }
  const standard=upstream.imgs?.find(i=>i?.complete&&i.naturalWidth);
  if(standard?.src)return {url:standard.src,label:"Upstream preview"};
  return null;
}
function style(){
  if(document.getElementById("valhalla-mac-style-v21542"))return;
  const s=element("style");s.id="valhalla-mac-style-v21542";
  s.textContent=`
  .vmac-native-v21542 { box-sizing:border-box; width:100%; max-width:100%; min-width:0; align-self:stretch; height:var(--vmac-display-height,112px); max-height:none; min-height:0; flex:0 0 auto; contain:size layout; --comfy-widget-height:132px; --comfy-widget-min-height:132px; display:flex; flex-direction:column; gap:5px; font:12px system-ui,sans-serif; color:#dce8f4; background:#192331; padding:6px; border:1px solid #3c4d62; border-radius:7px; overflow:auto; overflow-x:hidden; scrollbar-width:thin; }
  .vmac-native-v21542 * { box-sizing:border-box; }
  .vmac-native-v21542[data-layout="static"] { height:112px !important; max-height:112px !important; }
  .vmac-native-v21542 .vmac-top,.vmac-native-v21542 .vmac-tools,.vmac-native-v21542 .vmac-opts,.vmac-native-v21542 .vmac-readout { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
  .vmac-native-v21542 .vmac-top { justify-content:space-between; flex-wrap:nowrap; }
  .vmac-native-v21542 .vmac-top .vmac-status { margin-left:auto; flex:0 1 auto; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .vmac-native-v21542 .vmac-full-info { flex:0 0 28px;width:28px;height:28px;padding:0;border-radius:50%;font-size:17px;line-height:1; }
  .vmac-native-v21542 .vmac-full-pose-format { flex:0 0 auto;white-space:nowrap;font-size:12px; }
  .vmac-native-v21542[data-presentation="normal"] .vmac-toolbar { gap:4px 6px; }
  .vmac-native-v21542[data-presentation="normal"] .vmac-toolbar button,.vmac-native-v21542[data-presentation="normal"] .vmac-toolbar select { padding:4px 6px; }
  .vmac-native-v21542 .vmac-top .vmac-title-group { flex:1 1 auto; min-width:0; }
  .vmac-native-v21542 .vmac-top .vmac-title { min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .vmac-native-v21542 .vmac-max-toggle { position:relative; flex:0 0 26px; width:26px; height:24px; padding:0; color:#d5e5f5; }
  .vmac-native-v21542 .vmac-max-toggle::before,.vmac-native-v21542 .vmac-max-toggle::after { content:""; position:absolute; box-sizing:border-box; border:1.5px solid currentColor; border-radius:1px; }
  .vmac-native-v21542 .vmac-max-toggle::before { width:13px; height:11px; left:6px; top:5px; }
  .vmac-native-v21542 .vmac-max-toggle::after { display:none; }
  .vmac-native-v21542 .vmac-max-toggle[aria-pressed=true]::before { width:10px; height:9px; top:4px; left:10px; }
  .vmac-native-v21542 .vmac-max-toggle[aria-pressed=true]::after { display:block; width:10px; height:9px; top:8px; left:5px; background:#283a4f; }
  .vmac-compact-launcher{width:100%;height:76px;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:6px;box-sizing:border-box}
  .vmac-launch-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;text-align:center;color:#dce7f1;font:12px system-ui}.vmac-launch-stat{background:#242d38;border:1px solid #485565;border-radius:4px;padding:3px 4px;line-height:1.15;display:flex;flex-direction:column;gap:2px}.vmac-launch-stat strong{font-size:15px;font-variant-numeric:tabular-nums;color:#d9e9fa}.vmac-launch-stat:last-child strong{color:#8edecb}.vmac-launch-stats[data-warning="true"] .vmac-launch-stat:last-child strong{color:#f3be75}
  .vmac-native-v21542 .vmac-batch-poses{border:1px solid #435b72;border-radius:5px;padding:5px 7px;display:flex;flex-direction:column;gap:4px}.vmac-native-v21542 .vmac-batch-pose-list{display:flex;flex-wrap:wrap;gap:4px;max-height:88px;overflow:auto}.vmac-native-v21542 .vmac-batch-pose-item{display:flex;align-items:center;gap:3px;padding:3px 5px;background:#223246;border-radius:4px;font-size:12px}.vmac-native-v21542 .vmac-batch-pose-item span{max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.vmac-native-v21542 .vmac-batch-pose-item button{padding:1px 5px;min-width:22px}.vmac-native-v21542 .vmac-batch-pose-hint{font-size:11px;color:#a8bed0}
  .vmac-compact-launcher button{width:100%;height:32px;background:#283a4f;color:#e3edf6;border:1px solid #53677e;border-radius:6px;cursor:pointer;font:600 13px system-ui}
  .vmac-native-v21542 .vmac-view-settings{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px;border:1px solid #53677e;background:#172738;border-radius:6px;flex:none}
  .vmac-native-v21542 .vmac-view-settings[hidden]{display:none!important}
  .vmac-native-v21542 .vmac-toolbar.vmac-ux-toolbar{display:flex;flex-direction:column;flex-wrap:nowrap;align-items:stretch;gap:4px;max-height:42vh;overflow:auto;min-height:0}
  .vmac-native-v21542 .vmac-ux-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}
  .vmac-native-v21542 .vmac-ux-tabs button{font-weight:600;padding:7px;min-height:30px}
  .vmac-native-v21542 .vmac-ux-tabs button[aria-selected=true]{background:#365772;border-color:#86b7d9;color:#eef6ff}
  .vmac-native-v21542 .vmac-ux-page{padding:6px;background:#1c293a;border-radius:4px;display:flex;flex-direction:column;gap:5px}
  .vmac-native-v21542 .vmac-ux-page[hidden],.vmac-native-v21542 .vmac-ux-setting-body[hidden],.vmac-native-v21542 .vmac-ux-sheet[hidden],.vmac-native-v21542 .vmac-ux-warning[hidden],.vmac-native-v21542 .vmac-ux-pane-tools[hidden]{display:none!important}
  .vmac-native-v21542 .vmac-ux-row,.vmac-native-v21542 .vmac-ux-pane-tools{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
  .vmac-native-v21542 .vmac-ux-pane-tools{padding:3px 5px;background:#172333;border-top:1px solid #3c4d62;font-size:11px;flex:none}
  .vmac-native-v21542 .vmac-ux-pane-tools button{padding:3px 5px}
  .vmac-native-v21542 .vmac-ux-status{display:flex;align-items:center;flex-wrap:wrap;gap:8px;flex:none;font-size:11px;color:#b9c9dc;padding:4px 6px;background:#101723;border-radius:4px}
  .vmac-native-v21542 .vmac-ux-warning{flex:0 0 100%;white-space:pre-line;color:#efc37d;max-height:100px;overflow:auto}
  .vmac-native-v21542 .vmac-ux-settings{position:absolute;top:48px;right:12px;width:min(460px,calc(100% - 24px));max-height:calc(100% - 72px);overflow:auto;z-index:20;display:flex;flex-direction:column;align-items:stretch;box-shadow:0 8px 24px #0009}
  .vmac-native-v21542 .vmac-ux-setting-group{display:flex;flex-direction:column;gap:4px}.vmac-native-v21542 .vmac-ux-setting-group>button{text-align:left;font-weight:600}
  .vmac-native-v21542 .vmac-ux-setting-body{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:7px;background:#202d40;border-radius:4px}
  .vmac-native-v21542 .vmac-ux-setting-body label{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
  .vmac-native-v21542 .vmac-ux-setting-actions{display:flex;flex-wrap:wrap;gap:6px}.vmac-native-v21542 .vmac-ux-note{font-size:11px;color:#b7c8da}
  .vmac-native-v21542 .vmac-ux-sheet-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(105px,1fr));gap:5px;max-height:30vh;overflow:auto}
  .vmac-native-v21542 .vmac-ux-thumb{display:flex;flex-direction:column;align-items:center;min-width:0;gap:3px}.vmac-native-v21542 .vmac-ux-thumb img{width:100%;height:100px;object-fit:contain;background:#000}.vmac-native-v21542 .vmac-ux-thumb span{font-size:10px}
  .vmac-native-v21542 .vmac-joint-menu{position:absolute;z-index:12;display:flex;flex-direction:column;gap:4px;padding:7px;min-width:145px;max-width:210px;background:#243347;border:1px solid #62778f;border-radius:5px;box-shadow:0 4px 14px #0009}.vmac-native-v21542 .vmac-joint-menu[hidden]{display:none!important}.vmac-native-v21542 .vmac-joint-menu button{text-align:left;font-size:11px}

  dialog.vmac-maximized-dialog { position:fixed; inset:0; margin:auto; box-sizing:border-box; width:calc(100vw - 12px); height:calc(100vh - 12px); width:calc(100dvw - 12px); height:calc(100dvh - 12px); max-width:none; max-height:none; padding:0; overflow:hidden; background:#192331; border:1px solid #53677e; border-radius:8px; color:#dce8f4; }
  dialog.vmac-maximized-dialog::backdrop { background:#09111cbd; }
  .vmac-native-v21542.vmac-maximized-stage { position:relative; width:100%; min-width:0; height:100%!important; max-height:100%!important; contain:layout; box-sizing:border-box; padding:12px; gap:9px; font-size:14px; border:none; border-radius:7px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-top { flex-wrap:nowrap; min-height:32px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-title-group { flex:1 1 auto; flex-wrap:wrap; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-status { text-align:right; font-size:12px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-max-toggle { flex-basis:32px; width:32px; height:30px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-max-toggle::before { top:7px; left:13px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-max-toggle::after { top:12px; left:8px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-pane-head { height:36px; flex-basis:36px; grid-template-columns:minmax(0,1fr) 24px minmax(0,1fr); }
  .vmac-native-v21542.vmac-maximized-stage .vmac-pane-title,.vmac-native-v21542.vmac-maximized-stage .vmac-pane-label,.vmac-native-v21542.vmac-maximized-stage .vmac-pose-header button { font-size:12px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-pose-controls { top:38px; max-height:calc(100% - 65px); padding:10px; gap:7px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-pose-controls input,.vmac-native-v21542.vmac-maximized-stage .vmac-pose-controls select,.vmac-native-v21542.vmac-maximized-stage .vmac-pose-controls button { font-size:14px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-opts,.vmac-native-v21542.vmac-maximized-stage .vmac-catalog,.vmac-native-v21542.vmac-maximized-stage .vmac-hint,.vmac-native-v21542.vmac-maximized-stage .vmac-profile-note { font-size:12px; }
  .vmac-native-v21542.vmac-maximized-stage .vmac-batch-scroll { max-height:min(200px,24vh); }
  .vmac-native-v21542.vmac-maximized-stage .vmac-orbit-lock { top:42px; }
  .vmac-native-v21542 .vmac-max-profile { display:flex; gap:7px; align-items:center; min-width:0; }
  .vmac-native-v21542 .vmac-max-profile select { max-width:min(420px,65vw); }
  .vmac-native-v21542 .vmac-maximized-placeholder { display:flex; flex:1 1 auto; align-items:center; justify-content:center; color:#9cb0c3; }

  .vmac-native-v21542 .vmac-release-label { color:#b3c5d8; white-space:nowrap; font-size:11px; flex:none; }
  .vmac-native-v21542 .vmac-batch-facing-bar { display:flex; flex:0 0 100%; align-items:center; flex-wrap:wrap; gap:5px 8px; padding:4px 6px; border:1px solid #53677e; border-radius:4px; background:#172738; }
  .vmac-native-v21542 .vmac-batch-facing-bar[hidden] { display:none!important; }
  .vmac-native-v21542 .vmac-batch-facing-bar button { white-space:nowrap; }
  .vmac-native-v21542 .vmac-batch-facing-bar button[aria-pressed=true] { background:#27694f; border-color:#81cfb1; color:#e4ffef; }
  .vmac-native-v21542 .vmac-batch-facing-status { color:#c2d5ea; font-size:11px; }
  .vmac-native-v21542 .vmac-toolbar { flex:0 0 auto; display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; }
  .vmac-native-v21542 .vmac-tools,.vmac-native-v21542 .vmac-readout { flex:0 0 auto; max-width:100%; }
  .vmac-native-v21542 .vmac-toolbar button,.vmac-native-v21542 .vmac-readout span,.vmac-native-v21542 .vmac-steps { white-space:nowrap; }
  .vmac-native-v21542 .vmac-catalog { flex:0 0 auto; font-size:10px; color:#9cb0c3; overflow-wrap:anywhere; }
  .vmac-native-v21542 .vmac-catalog[data-warning=true] { color:#f4c57a; }
  .vmac-native-v21542 .vmac-title { font-weight:700; letter-spacing:.045em; color:#a7c7e5; }
  .vmac-native-v21542 button,.vmac-native-v21542 select { color:#e2ecf8; background:#283a4f; border:1px solid #53677e; padding:5px 8px; border-radius:4px; font:inherit; cursor:pointer; }
  .vmac-native-v21542 button:hover,.vmac-native-v21542 button[aria-pressed=true] { background:#385c72; border-color:#72cde3; }
  .vmac-native-v21542 .vmac-empty-source { flex:0 0 auto; display:flex; align-items:center; justify-content:space-between; gap:5px; padding:7px; color:#b8cce1; font-size:11px; border:1px dashed #46556a; border-radius:4px; background:#101723; }
  .vmac-native-v21542 .vmac-empty-source button { font-size:10px; padding:3px 6px; flex:none; }
  .vmac-native-v21542 .vmac-sheet-host { flex:1 1 0; min-height:0; min-width:0; display:flex; flex-direction:column; }
  .vmac-native-v21542 .vmac-sheet-editor { display:flex; flex:1 1 0; flex-direction:column; gap:5px; min-height:0; min-width:0; }
  .vmac-native-v21542 .vmac-sheet-title,.vmac-native-v21542 .vmac-sheet-options,.vmac-native-v21542 .vmac-sheet-actions,.vmac-native-v21542 .vmac-sheet-tabs { display:flex; flex:0 0 auto; align-items:center; flex-wrap:wrap; gap:5px; }
  .vmac-native-v21542 .vmac-sheet-progress { margin-left:auto; color:#addbcf; font-size:11px; }
  .vmac-native-v21542 .vmac-sheet-tabs button { flex:1 1 auto; padding:4px 5px; font-size:11px; }
  .vmac-native-v21542 .vmac-sheet-stage { flex:1 1 0; position:relative; min-height:160px; min-width:0; overflow:hidden; background:#101723; border:1px solid #46556a; border-radius:4px; container-type:size; }
  .vmac-native-v21542 .vmac-sheet-canvas { position:absolute; inset:0; margin:auto; display:block; min-height:0; max-width:100%; max-height:100%; touch-action:none; cursor:crosshair; }
  .vmac-native-v21542 .vmac-sheet-options { font-size:11px; }
  .vmac-native-v21542 .vmac-sheet-actions { justify-content:flex-end; }
  .vmac-native-v21542 .vmac-sheet-apply { background:#245c4e; border-color:#4be4bd; }
  .vmac-native-v21542 .vmac-sheet-editor button:disabled { opacity:.45; cursor:not-allowed; }
  .vmac-native-v21542 .vmac-view-card-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr)); gap:7px; flex:1 1 0; min-height:0; overflow:auto; align-content:start; }
  .vmac-native-v21542 .vmac-view-card { display:flex; flex-direction:column; gap:5px; background:#101723; padding:6px; border:1px solid #46556a; border-radius:5px; min-width:0; }
  .vmac-native-v21542 .vmac-view-card[data-assigned=true] { border-color:#4bcaa8; }
  .vmac-native-v21542 .vmac-view-thumb { display:block; object-fit:contain; width:100%; height:clamp(90px,18vh,210px); }
  .vmac-native-v21542 .vmac-view-card select { width:100%; padding:4px; min-width:0; }
  .vmac-native-v21542 .vmac-views { display:grid; flex:1 1 0; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); grid-template-rows:minmax(0,1fr); width:100%; min-width:0; gap:6px; min-height:126px; }
  .vmac-native-v21542[data-mode="3d"] .vmac-views { grid-template-columns:repeat(3,minmax(0,1fr)); min-height:180px; }
  .vmac-native-v21542 .vmac-pane { min-width:0; min-height:0; position:relative; display:flex; flex-direction:column; background:#101723; border:1px solid #46556a; border-radius:5px; overflow:hidden; }
  .vmac-native-v21542 .vmac-pane[hidden],.vmac-native-v21542 .vmac-pose-controls[hidden] { display:none!important; }
  .vmac-native-v21542[data-mode="3d"] .vmac-pose-canvas { cursor:grab; }

    .vmac-native-v21542 .vmac-local-orbit{position:absolute;z-index:6;display:flex;align-items:center;touch-action:none}
    .vmac-native-v21542 .vmac-local-orbit[hidden]{display:none!important}
    .vmac-native-v21542 .vmac-orbit-toggle{font:600 11px system-ui!important;line-height:1.15;padding:5px 8px!important;color:#d7e5f0;background:#1a2939ee;border:1px solid #53677e;border-radius:5px;cursor:pointer;white-space:nowrap;box-shadow:0 2px 6px #0006}
    .vmac-native-v21542 .vmac-orbit-toggle[aria-pressed="true"]{color:#fff3cb!important;background:#574923!important;border-color:#e5c46e!important;box-shadow:0 0 0 1px #e5c46e55}
  .vmac-native-v21542 .vmac-pose-controls { position:absolute; z-index:5; left:3px; right:3px; top:31px; max-height:calc(100% - 57px); overflow:auto; display:flex; flex-direction:column; gap:4px; padding:6px; background:#192536; border:1px solid #53677e; border-radius:4px; box-shadow:0 3px 12px #0008; }
  .vmac-native-v21542 .vmac-pane-head { display:grid; grid-template-columns:minmax(0,1fr) 22px minmax(0,1fr); align-items:center; flex:0 0 29px; height:29px; gap:3px; padding:3px 5px; border-bottom:1px solid #3c4d62; min-width:0; background:#151e2b; }
  .vmac-native-v21542 .vmac-pane-head .vmac-pane-title { grid-column:1; grid-row:1; }
  .vmac-native-v21542 .vmac-pane-actions { grid-column:3; grid-row:1; display:flex; justify-content:flex-end; align-items:center; gap:3px; min-width:0; }
  .vmac-native-v21542 .vmac-pane-eye { grid-column:2; grid-row:1; justify-self:center; display:grid; place-items:center; width:22px; height:22px; padding:0; color:#b5c8dc; background:transparent; border:1px solid transparent; }
  .vmac-native-v21542 .vmac-pane-eye::before { content:""; display:block; width:15px; height:15px; background:currentColor; mask:center/contain no-repeat url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z'/%3E%3Ccircle cx='12' cy='12' r='3'/%3E%3C/svg%3E"); }
  .vmac-native-v21542 .vmac-pane-eye[aria-expanded=false]::before { mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9 5.5A11 11 0 0 1 12 5c6.3 0 10 7 10 7a15 15 0 0 1-3 3.8M6.2 6.2A17 17 0 0 0 2 12s3.7 7 10 7a10 10 0 0 0 4.1-.9'/%3E%3C/svg%3E"); }
  .vmac-native-v21542 .vmac-pane-eye:hover,.vmac-native-v21542 .vmac-pane-eye:focus-visible { color:#e4faff; border-color:#72cde3; background:#283a4f; }
  .vmac-native-v21542 .vmac-pane[data-collapsed=true] > :not(.vmac-pane-head),.vmac-native-v21542 .vmac-pane[data-collapsed=true] .vmac-pane-title,.vmac-native-v21542 .vmac-pane[data-collapsed=true] .vmac-pane-actions { display:none!important; }
  .vmac-native-v21542 .vmac-pane[data-collapsed=true] .vmac-pane-head { display:flex; justify-content:center; padding:2px; }
  .vmac-native-v21542 .vmac-pane[data-collapsed=true]::after { content:attr(data-short-label); writing-mode:vertical-rl; align-self:center; padding-top:9px; color:#92a9bd; text-transform:uppercase; font:10px system-ui,sans-serif; letter-spacing:.08em; pointer-events:none; }
  .vmac-native-v21542 .vmac-pane-title { flex:1 1 0; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#f0d093; font-size:11px; font-weight:650; }
  .vmac-native-v21542 .vmac-orbit-title { color:#a4b9cd; }
  .vmac-native-v21542 .vmac-pose-header { display:flex; flex:1 1 0; gap:3px; align-items:center; min-width:0; justify-content:flex-end; }
  .vmac-native-v21542 .vmac-pose-header .vmac-pose-library { flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; background:#283a4f; font-size:12px; }
  .vmac-native-v21542 .vmac-pose-header button { flex:0 0 auto; padding:1px 5px; min-width:22px; height:22px; font-size:12px; }
  .vmac-native-v21542 .vmac-connection-popup { position:absolute; z-index:6; display:flex; flex-direction:column; gap:3px; padding:4px; background:#1b2b3aee; border:1px solid #6b8ca6; border-radius:5px; box-shadow:0 2px 6px #0007; font:10px system-ui; min-width:0; }
  .vmac-native-v21542 .vmac-connection-popup select { padding:2px 4px; font:10px system-ui; width:100%; min-width:0; background:#101723; }
    .vmac-native-v21542 .vmac-quick-popup { padding:7px; gap:4px; font-size:12px; box-sizing:border-box; overflow:auto; }
    .vmac-native-v21542 .vmac-quick-popup select { display:block; box-sizing:border-box; width:100%; min-width:0; max-width:100%; font:12px system-ui; padding:4px 5px; background:#101723; color:#e2ecf8; border:1px solid #53677e; border-radius:4px; }
    .vmac-native-v21542 .vmac-quick-label { display:block; color:#badce7; font:600 11px system-ui; white-space:normal; }
    .vmac-native-v21542 .vmac-quick-alternates { display:flex; flex-direction:column; gap:6px; min-width:0; }
    .vmac-native-v21542 .vmac-quick-row { display:flex; flex-direction:column; gap:3px; min-width:0; }
  .vmac-native-v21542 .vmac-connection-head { display:flex; align-items:center; gap:4px; }
  .vmac-native-v21542 .vmac-connection-title { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#bcd8ec; }
  .vmac-native-v21542 .vmac-connection-head button { flex:0 0 auto; padding:0 4px; font:12px system-ui; }
  .vmac-native-v21542 .vmac-pose-header .vmac-pose-trash { color:#ffc0bf; background:#612f35; border-color:#bc7070; }
  .vmac-native-v21542 .vmac-detail-gallery { display:flex; flex-direction:column; gap:5px; background:#142331; border:1px solid #547f90; border-radius:6px; padding:6px; min-width:0; }
  .vmac-native-v21542 .vmac-detail-scope { font-size:11px; color:#f1ca79; }
  .vmac-native-v21542 .vmac-detail-tabs { display:flex; flex-wrap:wrap; gap:4px; }
  .vmac-native-v21542 .vmac-detail-tabs button[aria-pressed=true] { border-color:#65cbbb; background:#285e63; }
  .vmac-native-v21542 .vmac-detail-cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(88px,100%),1fr)); gap:5px; max-height:218px; overflow:auto; align-content:start; }
  .vmac-native-v21542 .vmac-detail-cards button.vmac-detail-card { padding:3px; display:flex; flex-direction:column; align-items:stretch; min-width:0; gap:3px; text-align:center; font-size:11px; line-height:1.2; white-space:normal; }
  .vmac-native-v21542 .vmac-detail-cards canvas.vmac-detail-preview { width:100%; height:auto; flex:none; aspect-ratio:116/78; cursor:pointer; min-height:0; border-radius:4px; }
  .vmac-native-v21542 .vmac-detail-card span { overflow-wrap:anywhere; min-height:2.4em; }
  .vmac-native-v21542 .vmac-face-filters { display:flex; flex-direction:column; gap:4px; min-width:0; }
  .vmac-native-v21542 .vmac-face-filters input,.vmac-native-v21542 .vmac-face-filters select { flex:0 0 auto; width:100%; min-width:0; }
  .vmac-native-v21542 .vmac-detail-gallery small { font-size:11px; color:#b4c7d9; }
  .vmac-native-v21542 .vmac-pose-row { display:flex; flex-wrap:wrap; gap:4px; align-items:center; min-width:0; }
  .vmac-native-v21542 .vmac-pose-controls input,.vmac-native-v21542 .vmac-pose-controls select { flex:1 1 90px; min-width:0; max-width:100%; background:#101723; color:#e2ecf8; border:1px solid #53677e; border-radius:4px; padding:4px 5px; font:13px system-ui; }
  .vmac-native-v21542 .vmac-pose-controls button { padding:5px 8px; font:13px system-ui; white-space:nowrap; }
  .vmac-native-v21542 .vmac-pose-controls input[type=number] { flex:0 1 74px; width:74px; }
  .vmac-native-v21542 .vmac-pose-controls input[type=file] { display:none!important; }
  .vmac-native-v21542 .vmac-pose-message { min-height:16px; font:12px system-ui; color:#b8cce1; white-space:normal; overflow-wrap:anywhere; }
  .vmac-native-v21542 .vmac-title-group { display:flex; align-items:center; gap:6px; min-width:0; }
  .vmac-native-v21542 .vmac-front-lock { flex:0 0 auto; padding:2px 6px; font-size:10px; white-space:nowrap; border-color:#4c657e; }
  .vmac-native-v21542 .vmac-front-lock[aria-pressed=true] { color:#e4ffef; background:#27694f; border-color:#81cfb1; }
  .vmac-native-v21542 .vmac-mode-switch { flex:0 0 auto; position:relative; width:39px; height:17px; padding:0; border-radius:10px; background:#253749; border:1px solid #62809c; font-size:0; }
  .vmac-native-v21542 .vmac-mode-switch::before { content:""; position:absolute; top:2px; left:2px; width:11px; height:11px; border-radius:50%; background:#b8cce1; transition:transform .15s ease; }
  .vmac-native-v21542 .vmac-mode-switch[aria-pressed=true] { background:#27694f; border-color:#81cfb1; }
  .vmac-native-v21542 .vmac-mode-switch[aria-pressed=true]::before { transform:translateX(21px); background:#e4ffef; }
  .vmac-native-v21542[data-mode="2d"] .vmac-toolbar button,.vmac-native-v21542[data-mode="2d"] .vmac-toolbar select { padding:4px 6px; }
  .vmac-native-v21542 .vmac-pane canvas { width:100%; height:0; min-height:0; flex:1 1 0; display:block; cursor:grab; touch-action:none; }
  .vmac-native-v21542 .vmac-pane canvas:active { cursor:grabbing; }
  .vmac-native-v21542 .vmac-pane[data-orbit-locked=true] canvas { cursor:default; }
  .vmac-native-v21542 .vmac-orbit-lock { position:absolute; top:34px; right:5px; z-index:1; display:flex; align-items:center; gap:4px; padding:3px 5px; border:1px solid #46556a; border-radius:4px; background:#182333e8; color:#dce8f4; font-size:10px; white-space:nowrap; cursor:pointer; user-select:none; }
  .vmac-native-v21542 .vmac-orbit-lock input { margin:0; accent-color:#52d1ec; cursor:pointer; }
  .vmac-native-v21542 .vmac-pane-label { flex:0 0 22px; width:100%; height:22px; color:#bacbe0; padding:4px 6px; font-size:10px; background:#233044; overflow:hidden; white-space:nowrap; }
  .vmac-native-v21542 .vmac-readout { font-weight:600; color:#e0edf7; font-variant-numeric:tabular-nums; }
  .vmac-native-v21542 .vmac-readout span { padding:3px 6px; border:1px solid #4e6075; border-radius:4px; }
  .vmac-native-v21542 .vmac-hint,.vmac-native-v21542 .vmac-status { font-size:10px; color:#9cb0c3; line-height:1.35; }
  .vmac-native-v21542 .vmac-opts { gap:4px 8px; font-size:10px; color:#c6d3e1; }
  .vmac-native-v21542 .vmac-opts label { display:flex; gap:3px; align-items:center; white-space:nowrap; }
  .vmac-native-v21542 .vmac-sketch-options { display:flex; flex-wrap:wrap; align-items:center; gap:5px 7px; }
  .vmac-native-v21542 .vmac-sketch-options select { font:inherit; min-width:90px; padding:3px 5px; }
  .vmac-native-v21542 .vmac-sketch-options input[type=color] { box-sizing:border-box; width:32px; height:24px; padding:2px; border:1px solid #53677e; background:#283a4f; border-radius:4px; cursor:pointer; }
  .vmac-native-v21542 .vmac-sketch-options input[type=range] { width:110px; }
  .vmac-native-v21542 .vmac-sketch-endpoint { color:#b8cce1; }
  .vmac-native-v21542 .vmac-sketch-options[hidden],.vmac-native-v21542 .vmac-snap-options[hidden] { display:none; }
  .vmac-native-v21542 .vmac-opts input[type=checkbox] { accent-color:#52d1ec; margin:0; }
  .vmac-native-v21542 .vmac-steps { flex:0 0 auto; display:flex; align-items:center; gap:4px; font-size:11px; font-weight:600; color:#e0edf7; font-variant-numeric:tabular-nums; }
  .vmac-native-v21542 .vmac-pose-toggle { display:flex;align-items:center;gap:4px;white-space:nowrap; }
  .vmac-native-v21542 .vmac-pose-toggle input { margin:0;accent-color:#52d1ec; }
  .vmac-native-v21542 .vmac-steps input { width:58px; background:#101723; border:1px solid #53677e; color:#dce8f4; padding:4px; border-radius:4px; font:inherit; }
  .vmac-native-v21542 .vmac-steps button { padding:3px 6px; font-size:10px; }
  .vmac-native-v21542 .vmac-opts input[type=range] { width:82px; accent-color:#82cfe3; margin:0; cursor:ew-resize; }
  .vmac-native-v21542 .vmac-batch { flex:0 0 auto; padding:6px; background:#111b29; border:1px solid #45566d; border-radius:5px; }
  .vmac-native-v21542 .vmac-batch[hidden] { display:none; }
  .vmac-native-v21542 .vmac-batch-controls { display:flex; align-items:center; flex-wrap:wrap; gap:5px; margin-bottom:5px; }
  .vmac-native-v21542 .vmac-batch-scroll { overflow:auto; max-height:155px; scrollbar-width:thin; }
  .vmac-native-v21542 .vmac-matrix { user-select:none; -webkit-user-select:none; touch-action:none; border-collapse:separate; border-spacing:2px; width:100%; font-size:10px; color:#b4c8dd; text-align:center; }
  .vmac-native-v21542 .vmac-matrix th { font-weight:500; padding:2px; white-space:nowrap; }
  .vmac-native-v21542 .vmac-matrix button { touch-action:none; user-select:none; width:100%; min-width:22px; min-height:22px; padding:1px 3px; font:11px system-ui; background:#1e2d40; }
  .vmac-native-v21542 .vmac-matrix button[aria-pressed=true] { color:#071b18; font-weight:700; background:#6ccfb3; border-color:#b1e5cc; }
  .vmac-native-v21542 .vmac-batch-count { color:#b6e5d2; font-weight:600; font-size:11px; }
  .vmac-native-v21542 .vmac-tools,.vmac-native-v21542 .vmac-readout,.vmac-native-v21542 .vmac-opts,.vmac-native-v21542 .vmac-hint,.vmac-native-v21542 .vmac-top { flex:0 0 auto; }
  .vmac-native-v21542 .vmac-batch-controls button { padding:3px 6px; }
  .vmac-native-v21542 .vmac-matrix button:disabled { opacity:.24; cursor:not-allowed; }
  .vmac-native-v21542 .vmac-profile-note { flex:0 0 auto; color:#a7bfd5; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .vmac-native-v21542 .vmac-description { flex:0 0 auto; display:flex; align-items:center; gap:6px; font-size:11px; }
  .vmac-native-v21542 .vmac-description input { min-width:0; flex:1; color:#dce8f4; background:#101723; border:1px solid #53677e; padding:5px; border-radius:4px; font:inherit; }
  .vmac-native-v21542 .vmac-sheet-button { flex:0 0 auto; padding:2px 6px; font-size:10px; white-space:nowrap; }
  .vmac-native-v21542 [hidden] { display:none!important; }

  `;document.head.append(s);
}
function bindEditor(node,catalog){
  const all=catalog.profiles;
  if(node._vmac||!node.addDOMWidget)return;
  style();node.properties??={};
  const settings=()=>{node.properties.vmac_view=migrateSketchSettings({...DEFAULT_VIEW,...(node._vmacConfigured?{}:globalViewDefaults),...(node.properties.vmac_view||{})});delete node.properties.vmac_view.outline;node.properties.vmac_view.orbitSensitivity=orbitSensitivity(node.properties.vmac_view.orbitSensitivity);return node.properties.vmac_view;};
  settings();
  const root=element("div","vmac-native-v21542");root.dataset.release=FRONTEND_VERSION;root.dataset.layout="static";root.dataset.presentation="normal";
  const header=element("div","vmac-top"),titleGroup=element("div","vmac-title-group"),headerTitle=element("span","vmac-title","MULTI-ANGLE CAMERA • 2D REFERENCE");titleGroup.append(headerTitle,element("span","vmac-release-label","v"+FRONTEND_VERSION));header.append(titleGroup);
  const status=element("span","vmac-status","Connect an IMAGE"),maxButton=element("button","vmac-max-toggle");
  const infoButton=element("button","vmac-full-info","ⓘ");
  infoButton.type="button";infoButton.hidden=true;infoButton.title="Usage instructions, output ports and MIT License";
  infoButton.setAttribute("aria-label","Info — help and license");
  maxButton.type="button";maxButton.hidden=false;header.append(status,infoButton,maxButton);root.append(header);
  const catalogStatus=element("div","vmac-catalog",
    "Profiles: "+catalog.filename+" · "+(catalog.profile_version==="legacy"?"legacy":"v"+catalog.profile_version)+" · "+all.length+" profiles");
  const warnings=[...(catalog.warnings||[])];
  const versionMismatch=catalog.node_version&&catalog.node_version!==FRONTEND_VERSION;
  catalogStatus.dataset.warning=String(warnings.length>0||!!versionMismatch);
  catalogStatus.title=warnings.length?"Skipped invalid catalog(s):\n"+warnings.join("\n"):
    "Active catalog selected by the ComfyUI backend. Restart ComfyUI after editing profiles.";
  if(warnings.length)catalogStatus.textContent+=" · ⚠ invalid catalog skipped";
  if(versionMismatch){
    catalogStatus.textContent+=" · ⚠ backend/frontend version mismatch";
    catalogStatus.title+="\nBackend "+catalog.node_version+" does not match frontend "+FRONTEND_VERSION+"; reinstall the complete package.";
  }
  catalogStatus.hidden=!warnings.length&&!versionMismatch;root.append(catalogStatus);
  const modeButton=element("button","vmac-mode-switch");
  modeButton.type="button";modeButton.setAttribute("aria-label","Switch 2D / 3D reference mode");
  titleGroup.append(modeButton);
  const sheetButton=element("button","vmac-sheet-button","Masks · 4/6");
  sheetButton.type="button";sheetButton.hidden=true;sheetButton.title="Edit four required and two optional character sheet masks";
  sheetButton.setAttribute("aria-label","Edit character sheet masks");
  titleGroup.append(sheetButton);
  const views=element("div","vmac-views"),overview=element("canvas"),preview=element("canvas","vmac-pose-canvas"),desiredCanvas=element("canvas","vmac-pose-canvas");
  overview.setAttribute("aria-label","Interactive camera orbit");preview.setAttribute("aria-label","Interactive perspective preview from selected camera");
  const orbitLabel=element("div","vmac-pane-label","ORBIT • drag camera / wheel zoom");
  const lookLabel=element("div","vmac-pane-label","CAMERA LOOK • drag camera / wheel zoom");
  const orbitPane=element("div","vmac-pane"),lookPane=element("div","vmac-pane"),desiredPane=element("div","vmac-pane");
  const paneHead=(text,cls="")=>{
    const head=element("div","vmac-pane-head"),title=element("span","vmac-pane-title "+cls,text),actions=element("div","vmac-pane-actions"),eye=element("button","vmac-pane-eye");
    eye.type="button";head.append(title,actions,eye);return {head,title,actions,eye};
  };
  const orbitHead=paneHead("ORBIT VIEW","vmac-orbit-title"),lookHead=paneHead("FRONT"),desiredHead=paneHead("DESIRED POSE");
  const panes=[
    {name:"Orbit",key:"hiddenOrbit",pane:orbitPane,header:orbitHead,canvas:overview},
    {name:"Front",key:"hiddenFront",pane:lookPane,header:lookHead,canvas:preview},
    {name:"Desired pose",key:"hiddenDesired",pane:desiredPane,header:desiredHead,canvas:desiredCanvas}
  ];
  for(const entry of panes){
    entry.pane.dataset.shortLabel=entry.name;
    entry.header.eye.addEventListener("click",()=>{
      const prefs=settings();prefs[entry.key]=prefs[entry.key]!==true;
      if(prefs[entry.key]){
        if(entry.canvas===preview)state.currentPosePanel?.cancel();
        else if(entry.canvas===desiredCanvas)state.desiredPosePanel?.cancel();
        if(state.drag?.canvas===entry.canvas)cancelCameraDrag();
      }
      syncPanelVisibility(Boolean(activePose()));node.graph?.incrementVersion?.();dirty(node);requestDraw();
    });
  }
  // View preferences are independent of node geometry and are JSON-safe.
  function syncPanelVisibility(enabled){
    const prefs=settings(),columns=[];
    for(const [i,entry] of panes.entries()){
      const collapsed=prefs[entry.key]===true;
      entry.pane.dataset.collapsed=String(collapsed);
      entry.canvas.hidden=collapsed;if(entry.settingCheckbox)entry.settingCheckbox.checked=!collapsed;
      const label=(collapsed?"Show ":"Hide ")+entry.name+" view";
      entry.header.eye.setAttribute("aria-expanded",String(!collapsed));
      entry.header.eye.setAttribute("aria-label",label);entry.header.eye.title=label;
      if(i!==2||enabled)columns.push(collapsed?"28px":!enabled&&i===0?"minmax(0,1.3fr)":"minmax(0,1fr)");
    }
    const grid=columns.join(" ");
    if(views.style.gridTemplateColumns!==grid)views.style.gridTemplateColumns=grid;
  }
  const facingButton=element("button","vmac-front-lock vmac-facing","↔");
  facingButton.type="button";facingButton.hidden=true;
  facingButton.setAttribute("aria-label","Reverse Current pose facing");
  facingButton.title="Reverse Current pose facing, without turning the camera or photograph";
  const frontLockButton=element("button","vmac-front-lock","🔓");
  frontLockButton.type="button";frontLockButton.setAttribute("aria-label","Lock front pose and prompt");
  frontLockButton.setAttribute("aria-pressed","false");
  frontLockButton.title="Lock front camera and prompt; drag Orbit to move the independent Desired camera";
  const desiredLabel=element("div","vmac-pane-label","DESIRED POSE • drag joints / wheel zoom");
  desiredCanvas.setAttribute("aria-label","Desired pose — projected joint editor");desiredPane.hidden=true;desiredPane.append(desiredHead.head,desiredCanvas,desiredLabel);
  const orbitLockLabel=element("label","vmac-orbit-lock"),orbitLock=element("input");
  orbitLock.type="checkbox";orbitLock.setAttribute("aria-label","Lock orbit movement");
  orbitLockLabel.title="Reset the orbit to its home orientation and lock rotation. Camera Look and wheel zoom remain available.";
  orbitLockLabel.hidden=true;
  orbitLockLabel.append(orbitLock,document.createTextNode("Lock orbit"));
  orbitPane.append(orbitHead.head,overview,orbitLabel,orbitLockLabel);lookPane.append(lookHead.head,preview,lookLabel);
  // Do not attach any canvas to the DOM until a real input preview exists.
  // Merely creating detached elements cannot contribute intrinsic size.
  views.hidden=true;
  const emptySource=element("div","vmac-empty-source");
  const emptyMessage=element("span",null,"Connect image, character_sheet or character_views to open the camera views.");
  const compactButton=element("button",null,"Compact");
  compactButton.type="button";compactButton.title="Reset the actual graph-node outline to the compact default";
  compactButton.addEventListener("click",()=>resetGeometry(node));
  emptySource.append(emptyMessage,compactButton);
  const sheetHost=element("div","vmac-sheet-host");sheetHost.hidden=true;
  root.append(views,sheetHost,emptySource);
  const toolbar=element("div","vmac-toolbar vmac-ux-toolbar");
  const tabRow=element("div","vmac-ux-tabs"),tabPages=element("div","vmac-ux-pages"),uxPages={},uxTabs={};
  for(const [id,title] of [["pose","Pose"],["camera","Camera"],["batch","Batch"],["output","Output"]]){
    const b=element("button",null,title),page=element("div","vmac-ux-page");b.type="button";b.setAttribute("role","tab");b.setAttribute("aria-controls",`vmac-${node.id??"new"}-${id}`);page.id=`vmac-${node.id??"new"}-${id}`;page.setAttribute("role","tabpanel");
    uxTabs[id]=b;uxPages[id]=page;tabRow.append(b);tabPages.append(page);b.addEventListener("click",()=>selectUXTab(id));
  }
  tabRow.setAttribute("role","tablist");tabRow.setAttribute("aria-label","Editor tasks");
  tabRow.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;const ids=Object.keys(uxTabs).filter(k=>!uxTabs[k].disabled);let i=ids.indexOf(state.uxTab);i=e.key==="Home"?0:e.key==="End"?ids.length-1:(i+(e.key==="ArrowLeft"?-1:1)+ids.length)%ids.length;e.preventDefault();selectUXTab(ids[i]);uxTabs[ids[i]].focus?.();});
  const uxStatus=element("div","vmac-ux-status"),uxSummary=element("span"),warningButton=element("button",null,"Anatomy"),warningDetails=element("div","vmac-ux-warning");warningDetails.hidden=true;warningButton.type="button";warningButton.addEventListener("click",()=>{warningDetails.hidden=!warningDetails.hidden;warningButton.setAttribute("aria-expanded",String(!warningDetails.hidden));});uxStatus.append(uxSummary,warningButton,warningDetails);
  function selectUXTab(id){if(!uxPages[id])return;state.uxTab=id;state.batchOpen=id==="batch";warningDetails.hidden=true;warningButton.setAttribute("aria-expanded","false");if(id!=="output"&&state.exactPreview)showExact(false);if(id!=="output")closeContactSheet();else if(activePose()&&!state.exactPreview){settings().hiddenDesired=false;syncPanelVisibility(true);showExact(true);}syncPresentation();renderBatch();requestDraw();}
  function syncUX(){const ready=state.displayMode==="camera",enabled=Boolean(activePose());if(!enabled&&["pose","output"].includes(state.uxTab))state.uxTab="camera";const id=state.uxTab||"camera";state.batchOpen=id==="batch";for(const k of Object.keys(uxPages)){uxTabs[k].disabled=!enabled&&(k==="pose"||k==="output");uxTabs[k].setAttribute("aria-selected",String(k===id));uxTabs[k].tabIndex=k===id?0:-1;uxPages[k].hidden=k!==id;}
    uxStatus.hidden=!ready;tabRow.hidden=!ready;tabPages.hidden=!ready;batchPanel.hidden=!state.maximized||!ready||id!=="batch";
  }
  const tools=element("div","vmac-tools"),reset=element("button",null,"Reset camera");
  const batchToggle=element("button",null,"Batch angles · 0");
  for(const b of [reset,batchToggle])b.type="button";
  tools.append(reset,batchToggle);toolbar.append(tools);
  const readout=element("div","vmac-readout"),az=element("span"),el=element("span"),frame=element("select");
  frame.title="LoRA-supported framing";frame.setAttribute("aria-label","Framing");
  const stepsLabel=element("label","vmac-steps"),stepsInput=element("input"),stepsReset=element("button",null,"Reset");
  stepsLabel.append(document.createTextNode("Suggested steps"));
  stepsInput.type="number";stepsInput.min="1";stepsInput.max="10000";stepsInput.step="1";stepsInput.setAttribute("aria-label","Suggested steps");
  stepsReset.type="button";stepsReset.title="Use the LoRA profile recommendation";stepsLabel.append(stepsInput,stepsReset);
  const maxProfileWrap=element("label","vmac-max-profile"),maxProfile=element("select");
  maxProfileWrap.hidden=true;maxProfile.setAttribute("aria-label","LoRA profile");
  for(const p of all){const o=element("option",null,p.name);o.value=p.name;maxProfile.append(o);}
  maxProfileWrap.append(document.createTextNode("LoRA profile"),maxProfile);
  maxProfile.addEventListener("change",()=>{
    if(frontLock()||!all.some(p=>p.name===maxProfile.value)){maxProfile.value=getProfile().name;return;}
    const w=widget(node,"lora_profile");if(!w)return;
    w.value=maxProfile.value;w.callback?.(w.value,app.canvas,node);
  });
  readout.append(az,el,frame);toolbar.append(readout,stepsLabel,maxProfileWrap);root.append(toolbar);
  const descriptionRow=element("label","vmac-description"),descriptionInput=element("input");
  descriptionRow.append(document.createTextNode("Subject description"));descriptionInput.type="text";descriptionInput.placeholder="One sentence describing the source image";descriptionInput.setAttribute("aria-label","Subject description");descriptionRow.append(descriptionInput);descriptionRow.hidden=true;root.append(descriptionRow);
  const profileNote=element("div","vmac-profile-note");profileNote.hidden=true;root.append(profileNote);
  const opts=element("div","vmac-opts"),optionInputs={};opts.hidden=true;
  for(const [key,label] of [["axes","XYZ"],["grid","Grid"],["labels","Labels"],["frustum","Frustum"],["mirror","Mirror back"]]){
    const l=element("label"),i=element("input");i.type="checkbox";i.checked=settings()[key];i.setAttribute("aria-label",label);optionInputs[key]=i;
    if(key==="axes")i.title="Show colored XYZ coordinate axes in Orbit, Current, Desired and Pose Composer.";
    if(key==="labels")i.title="Show directional labels in all camera and pose views (independent of XYZ).";
    if(key==="grid")i.title="Show the floor grid in Orbit, Current and Desired pose views.";
    if(key==="mirror")i.title="Show the mirrored reference image from behind; the skeleton always follows the real camera.";
    l.append(i,document.createTextNode(label));opts.append(l);i.addEventListener("change",()=>{settings()[key]=i.checked;if(key==="grid")snapInput.disabled=!i.checked;dirty(node);requestDraw();});
  }
  const snapWrap=element("label","vmac-snap-options"),snapInput=element("input");
  snapInput.type="checkbox";snapInput.setAttribute("aria-label","Snap pose to grid");
  snapInput.title="Snap moved pose landmarks to the world grid while Grid is on (switch off for fine manual edits). The floor remains a hard limit.";
  snapInput.checked=settings().poseSnap!==false;snapInput.disabled=!settings().grid;snapWrap.hidden=true;
  snapWrap.append(snapInput,document.createTextNode("Snap pose"));opts.append(snapWrap);
  snapInput.addEventListener("change",()=>{settings().poseSnap=snapInput.checked;dirty(node);requestDraw();});
  const snapEnabled=()=>settings().grid===true&&settings().poseSnap!==false;
  const opacityLabel=element("label");opacityLabel.append(document.createTextNode("Back opacity"));const opacity=element("input");opacity.type="range";opacity.min="0";opacity.max="100";opacity.step="1";opacity.setAttribute("aria-label","Backside opacity");opacity.title="Rear reference opacity, pose color brightness and ground grid opacity when looking up (EL < 0°).";opacity.value=String(Math.round(settings().backOpacity*100));opacityLabel.append(opacity);opts.append(opacityLabel);
  opacity.addEventListener("input",()=>{settings().backOpacity=clamp(Number(opacity.value),0,100)/100;dirty(node);requestDraw();});
  const sketchPrefs={getPrefs:settings,patchPrefs:patch=>{Object.assign(settings(),patch);dirty(node);requestDraw();},commit:()=>{syncOutputAppearance();node.graph?.incrementVersion?.();}};
  const sketchControls=createSketchControls(sketchPrefs),sketchWrap=sketchControls.root;opts.append(sketchWrap);
  const sensitivityLabel=element("label","vmac-orbit-sensitivity");
  const sensitivity=element("input");
  sensitivity.type="range";sensitivity.min="0";sensitivity.max="100";sensitivity.step="1";
  sensitivity.setAttribute("aria-label","Orbit mouse sensitivity");
  sensitivity.title="Min: grab the camera and move it with the pointer. Max: original fast orbit movement.";
  sensitivityLabel.append(document.createTextNode("Orbit sensitivity Min"),sensitivity,document.createTextNode("Max"));opts.append(sensitivityLabel);
  function syncSensitivity(){
    const n=settings().orbitSensitivity;
    sensitivity.value=String(n);
    sensitivity.setAttribute("aria-valuetext",n===0?"Min · direct camera tracking":n===100?"Max · original sensitivity":n+"%");
  }
  syncSensitivity();
  sensitivity.addEventListener("input",()=>{settings().orbitSensitivity=clamp(Number(sensitivity.value),0,100);syncSensitivity();dirty(node);});
  sensitivity.addEventListener("change",()=>node.graph?.incrementVersion?.());

  const poseFormatButton=element("button","vmac-full-pose-format","Pose data: JSON");
  poseFormatButton.type="button";poseFormatButton.setAttribute("aria-label","Toggle pose data format JSON / KPS");
  function syncPoseFormatButton(){
    const format=syncPoseDataFormat(node);
    poseFormatButton.textContent="Pose data: "+format;
    poseFormatButton.setAttribute("aria-pressed",String(format==="KPS"));
    poseFormatButton.disabled=Boolean(poseDataSlot(node)?.links?.length);
    poseFormatButton.title=poseFormatButton.disabled?"Disconnect pose_data before changing its output type":"Switch pose_data between JSON (STRING) and KPS (POSE_KEYPOINT)";
  }
  poseFormatButton.addEventListener("click",()=>{changePoseDataFormat(node);syncPoseFormatButton();requestDraw();});
  poseFormatButton.hidden=true;header.append(poseFormatButton);header.append(infoButton,maxButton);syncPoseFormatButton();
  const gear=element("button","vmac-full-info","⚙");gear.type="button";gear.title="View settings";gear.setAttribute("aria-label","View settings");header.insertBefore(gear,maxButton);
  const viewPanel=element("div","vmac-view-settings vmac-ux-settings");viewPanel.hidden=true;
  const saveDefaults=element("button",null,"Save as defaults"),settingsStatus=element("span",null,"");
  const panePrefs=element("div","vmac-opts");for(const entry of panes){const l=element("label"),i=element("input");i.type="checkbox";i.checked=settings()[entry.key]!==true;l.append(i,document.createTextNode("Show "+entry.name));panePrefs.append(l);i.addEventListener("change",()=>{settings()[entry.key]=!i.checked;syncPanelVisibility(Boolean(activePose()));dirty(node);requestDraw();});entry.settingCheckbox=i;}
  const groupsSettings={};
  function settingsGroup(name){const section=element("div","vmac-ux-setting-group"),toggle=element("button",null,name),body=element("div","vmac-ux-setting-body");toggle.type="button";toggle.setAttribute("aria-expanded","false");body.hidden=true;toggle.addEventListener("click",()=>{body.hidden=!body.hidden;toggle.setAttribute("aria-expanded",String(!body.hidden));});section.append(toggle,body);viewPanel.append(section);groupsSettings[name]=body;return body;}
  const displaySettings=settingsGroup("Display"),appearanceSettings=settingsGroup("Pose appearance"),interactionSettings=settingsGroup("Interaction"),generationSettings=settingsGroup("Generation defaults");
  displaySettings.append(opts,panePrefs);appearanceSettings.append(opacityLabel,sketchWrap);interactionSettings.append(snapWrap,sensitivityLabel);
  const pointSizeLabel=element("label",null,"Joint point size"),pointSizeInput=element("input");pointSizeInput.type="range";pointSizeInput.min="50";pointSizeInput.max="300";pointSizeInput.step="10";pointSizeInput.setAttribute("aria-label","Default joint point size");pointSizeLabel.append(pointSizeInput);appearanceSettings.append(pointSizeLabel);
  pointSizeInput.addEventListener("input",()=>{settings().posePointScale=Number(pointSizeInput.value)/100;dirty(node);requestDraw();});
  interactionSettings.append(element("div","vmac-ux-note","Drag a joint to edit · click for joint actions · right-drag to connect · Ctrl+click to select multiple · Shift+click to select an anatomical region · wheel to zoom."));
  const defaultProfile=element("select"),defaultSteps=element("input"),defaultProjection=element("select"),defaultFov=element("input"),defaultGaze=element("select"),defaultOrbit=element("select"),defaultRoll=element("input");
  const fillDefaults=(el,items)=>{for(const [v,t] of items){const o=element("option",null,t);o.value=v;el.append(o);}};
  fillDefaults(defaultProfile,[["","ComfyUI default"],...all.map(p=>[p.name,p.name])]);fillDefaults(defaultProjection,[["orthographic","Orthographic"],["perspective","Perspective"]]);fillDefaults(defaultGaze,[["freeze","Freeze pose + gaze"],["camera","Look at camera"],["legacy","Existing prompt (advanced)"]]);fillDefaults(defaultOrbit,[["orbit","3D orbit"],["fixed","Fixed axis (legacy)"]]);
  for(const [input,min,max] of [[defaultSteps,0,10000],[defaultFov,20,80],[defaultRoll,-180,180]]){input.type="number";input.min=String(min);input.max=String(max);}
  for(const [label,input] of [["LoRA profile",defaultProfile],["Steps (0 = auto)",defaultSteps],["Projection",defaultProjection],["Field of view",defaultFov],["Character behaviour",defaultGaze],["Camera mode",defaultOrbit],["Roll",defaultRoll]]){const l=element("label",null,label);l.append(input);generationSettings.append(l);input.addEventListener("change",()=>{const p=settings();p.generationDefaults={profile:defaultProfile.value,steps:Math.max(0,Math.min(10000,Number(defaultSteps.value)||0)),projection:defaultProjection.value,fov:Math.max(20,Math.min(80,Number(defaultFov.value)||40)),gaze:defaultGaze.value,orbit:defaultOrbit.value,roll:Math.max(-180,Math.min(180,Number(defaultRoll.value)||0))};p.batchGaze=p.generationDefaults.gaze;});}
  function syncDefaultControls(){pointSizeInput.value=String(Math.round((settings().posePointScale||1)*100));const d=settings().generationDefaults||{};defaultProfile.value=d.profile||"";defaultSteps.value=String(d.steps??0);defaultProjection.value=d.projection||"orthographic";defaultFov.value=String(d.fov??40);defaultGaze.value=d.gaze||settings().batchGaze||"legacy";defaultOrbit.value=d.orbit||"orbit";defaultRoll.value=String(d.roll??0);}
  const useCurrent=element("button",null,"Use current generation settings"),restoreDefaults=element("button",null,"Restore defaults");
  useCurrent.type=restoreDefaults.type="button";generationSettings.append(useCurrent);
  useCurrent.addEventListener("click",()=>{const a=activePose()?.valhalla_pose?.anatomy_options||{},b=batchFacing();settings().generationDefaults={profile:getProfile().name,steps:Number(val(node,"steps_override",0))||0,projection:a.projection_mode||"orthographic",fov:a.fov??40,gaze:a.batch_gaze||"legacy",orbit:b?.mode||"orbit",roll:b?.roll||0};settings().batchGaze=settings().generationDefaults.gaze;syncDefaultControls();});
  restoreDefaults.addEventListener("click",()=>{node.properties.vmac_view={...DEFAULT_VIEW,generationDefaults:{profile:"",steps:0,projection:"orthographic",fov:40,gaze:"legacy",orbit:"orbit",roll:0},batchGaze:"legacy",anatomyValidation:true,sketchProfiles:{}};syncDefaultControls();state.sync();syncOutputAppearance();settingsStatus.textContent="Defaults restored locally · save to apply to new nodes";});
  const settingsActions=element("div","vmac-ux-setting-actions");settingsActions.append(restoreDefaults,saveDefaults,settingsStatus);viewPanel.append(settingsActions);root.append(viewPanel);
  let openedViewSettings="";
  gear.addEventListener("click",()=>{viewPanel.hidden=!viewPanel.hidden;gear.setAttribute("aria-pressed",String(!viewPanel.hidden));if(!viewPanel.hidden){openedViewSettings=JSON.stringify(settings());syncDefaultControls();}else if(openedViewSettings!==JSON.stringify(settings()))saveDefaults.click();});
  saveDefaults.addEventListener("click",async()=>{saveDefaults.disabled=true;try{const response=await api.fetchApi(SETTINGS_PATH,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(settings())});const data=await response.json();if(!response.ok)throw Error(data.error||"Save failed");globalViewDefaults=data;settingsStatus.textContent="Saved for new nodes";}catch(e){settingsStatus.textContent="Save failed: "+e.message;}finally{saveDefaults.disabled=false;}});

  const batchPanel=element("div","vmac-batch");batchPanel.hidden=true;
  const batchControls=element("div","vmac-batch-controls"),batchFrame=element("select"),addCurrent=element("button",null,"Add current"),selectAll=element("button",null,"Select all shown"),clearBatch=element("button",null,"Clear batch"),batchCount=element("span","vmac-batch-count");
  batchFrame.setAttribute("aria-label","Batch framing filter");
  for(const b of [addCurrent,selectAll,clearBatch])b.type="button";
  const gazeSelect=element("select");gazeSelect.title="Batch prompt gaze policy; does not change the pose image";gazeSelect.setAttribute("aria-label","Batch gaze");
  for(const [v,t] of [["freeze","Freeze pose + gaze"],["camera","Look at camera"],["legacy","Existing prompt (advanced)"]]){const o=element("option",null,t);o.value=v;gazeSelect.append(o);}
  gazeSelect.addEventListener("change",()=>{settings().batchGaze=gazeSelect.value;editAnatomy(o=>{o.batch_gaze=gazeSelect.value;});});
  const behaviourLabel=element("label",null,"Character behaviour "),advancedGaze=element("button",null,"Advanced");advancedGaze.type="button";advancedGaze.title="Show compatibility prompt behaviour";let showLegacyGaze=false;advancedGaze.addEventListener("click",()=>{showLegacyGaze=!showLegacyGaze;syncGazeChoices();});
  function syncGazeChoices(){const legacy=Array.from(gazeSelect.children).find(o=>o.value==="legacy");if(legacy)legacy.hidden=!showLegacyGaze&&gazeSelect.value!=="legacy";advancedGaze.setAttribute("aria-pressed",String(showLegacyGaze));}
  behaviourLabel.append(gazeSelect);batchControls.append(behaviourLabel,advancedGaze,batchFrame,addCurrent,selectAll,clearBatch,batchCount);
  const batchScroll=element("div","vmac-batch-scroll"),matrix=element("table","vmac-matrix");
  batchScroll.append(matrix);batchPanel.append(batchControls,batchScroll,element("div","vmac-hint","Click or drag across a rectangle: start on an empty cell to select, or a checked cell to deselect. Release to apply. Other framings stay unchanged."));
  const viewHint=element("div","vmac-hint");
  root.append(batchPanel,viewHint);
  const state={uxTab:"camera",root,views,overview,preview,desiredCanvas,viewsMounted:false,image:null,imageURL:null,sourceKind:null,token:0,info:null,disposed:false,draft:null,drag:null,retainedLook:null,overviewAz:ORBIT_HOME.azimuth,overviewEl:ORBIT_HOME.elevation,raf:0,batchOpen:false,batchDrag:null,batchGrid:[],batchFrameByProfile:{},activeStepsProfile:null};
  node._vmac=state;
  const maximizer=createEditorMaximizer({root,button:maxButton,
    onBeforeMove:()=>{currentPanel.cancelGesture();desiredPanel.cancelGesture();cancelCameraDrag();cancelBatchDrag();},
    bindStage:surface=>bindEditorEvents(surface),
    onChange:(maximized,surface)=>{
      state.maximized=maximized;if(!maximized){closeContactSheet();state.launch?.focus?.();}maximizer.dataset("presentation",maximized?"full":"normal");maxProfile.value=getProfile().name;syncPresentation();renderBatch();
      if(maximized)state.resizeObserver?.observe(surface);
      else if(state.maximizedSurface)state.resizeObserver?.unobserve?.(state.maximizedSurface);
      state.maximizedSurface=maximized?surface:null;
      // Only a canvas redraw: never alter graph node size or mark workflow dirty.
      requestDraw();
    }
  });
  state.maximized=false;state.maximizer=maximizer;
  maxButton.addEventListener("click",()=>maximizer.toggle());

  function syncPresentation(){
    const full=state.maximized,ready=state.displayMode==="camera",mapping=state.displayMode==="mapping";
    const title=mapping?(state.viewsInput?"CHARACTER VIEWS":"CHARACTER SHEET"):activePose()?"3D REFERENCE":"2D REFERENCE";
    headerTitle.textContent="MULTI-ANGLE CAMERA • "+title;
    catalogStatus.hidden=!warnings.length&&!versionMismatch;
    infoButton.hidden=!full;poseFormatButton.hidden=!full;syncPoseFormatButton();
    maxProfileWrap.hidden=!full||!ready;
    gear.hidden=!full;opts.hidden=false;viewHint.hidden=true; if(!full){if(!viewPanel.hidden&&openedViewSettings!==JSON.stringify(settings()))saveDefaults.click();viewPanel.hidden=true;}
    syncUX();
    batchToggle.title=full?"Show or hide the batch-angle matrix":"Open batch-angle selection in the maximized editor";
    batchToggle.setAttribute("aria-pressed",String(full&&state.batchOpen));
    syncDescription();
  }

  state.viewsInput=viewsConnected(node);state.sheetMode=state.viewsInput||sheetConnected(node);
  state.batchViewImages=null;
  const mappingField=()=>state.viewsInput?"character_view_map":"character_masks";
  const mappingRaw=()=>val(node,mappingField(),"");
  const mappingSource=()=>state.viewsInput?state.batchViewImages:state.sheetImage;
  const mappingComplete=()=>state.viewsInput?viewMapComplete(mappingRaw(),state.batchViewImages?.length):sheetMasksComplete(mappingRaw());
  const facingProperty=()=>state.viewsInput?"vmac_batch_view_facing":"vmac_sheet_facing";
  state.sheetImage=null;state.sheetCache=new Map();state.sheetEditing=false;state.sheetEditor=null;
  function referenceReady(){
    return Boolean(referenceConnected(node)&&state.image?.naturalWidth>0&&state.image?.naturalHeight>0&&
      (!state.sheetMode||mappingComplete()&&!state.sheetEditing));
  }
  function disposeSheetEditor(){
    if(state.sheetEditor){state.sheetEditor.dispose();state.sheetEditor=null;}
    sheetHost.replaceChildren();
  }
  state.closeSheet=disposeSheetEditor;
  function sheetView(angle){
    if(state.viewsInput){
      if(!state.batchViewImages||!mappingComplete())return null;
      const raw=mappingRaw();
      if(state.sheetRaw!==raw||state.batchViewCacheSource!==state.batchViewImages){
        state.sheetRaw=raw;state.sheetConfig=normalizeViewMap(raw,state.batchViewImages.length);
        state.batchViewCacheSource=state.batchViewImages;state.sheetCache.clear();
      }
      const selected=selectBatchView(state.sheetConfig,angle);
      const key="frame:"+selected.index+":"+selected.mirrored;
      let image=state.sheetCache.get(key);
      if(!image){image=batchViewPreview(state.batchViewImages,selected);state.sheetCache.set(key,image);}
      return {...selected,image,label:sheetLabel(selected)+" · #"+(selected.index+1)};
    }
    if(!state.sheetMode||!state.sheetImage||!sheetMasksComplete(val(node,"character_masks","")))return null;
    let raw=val(node,"character_masks","");
    if(state.sheetRaw!==raw||state.sheetFacingImage!==state.sheetImage){
      const config=normalizeMasks(raw),detected=detectSheetFacing(state.sheetImage,config);
      state.sheetFacingImage=state.sheetImage;state.sheetFacingDetection=detected;
      // Migrate an old ambiguous "right view" assignment only if the
      // physical head AND foot silhouettes provide matching evidence.
      // The input crop and the backend share the corrected side; a camera
      // drag never rotates or rebakes the Current pose.
      let legacy=false;
      try{legacy=!JSON.parse(raw).facing_mode;}catch{}
      if(detected&&(config.side!==detected.side||legacy)){
        config.side=detected.side;
        if(node.properties.vmac_sheet_facing)delete node.properties.vmac_sheet_facing.profiles;
        raw=JSON.stringify(config);set(node,"character_masks",raw);
        node.graph?.incrementVersion?.();dirty(node);
      }
      state.sheetRaw=raw;state.sheetConfig=config;state.sheetCache.clear();
    }
    const selected=selectSheetView(state.sheetConfig,angle);
    const key=selected.view+":"+selected.mirrored;
    let image=state.sheetCache.get(key);
    if(!image){image=cropSheetPreview(state.sheetImage,selected);state.sheetCache.set(key,image);}
    return {...selected,image,label:sheetLabel(selected)};
  }
  function updateSheetFront(){
    if(!mappingSource())return;
    state.image=sheetView(0)?.image??null;
    if(!node.properties.vmac_source_pose)state.sourcePose=null;
  }
  function updateSheetMode(){
    const batch=viewsConnected(node),connected=batch||sheetConnected(node);
    sheetButton.hidden=!connected;
    sheetButton.setAttribute("aria-label",batch?"Assign character view images":"Edit character sheet masks");
    if(connected===state.sheetMode&&batch===state.viewsInput)return false;
    disposeSheetEditor();state.sheetEditing=false;state.sheetMode=connected;state.viewsInput=batch;
    state.lastExecSource=null;state.lastUpstream=null;state.lastUpstreamNode=null;
    setImage(null);return true;
  }
  function checkSheetSource(source,upstream){
    if(!state.sheetMode||!upstream)return;
    if(state.viewsInput){
      const key=upstream.id!=null?"node:"+upstream.id:null,old=node.properties.vmac_views_source;
      if(key&&old&&old!==key){
        set(node,"character_view_map","");state.sheetRaw=undefined;state.sheetCache.clear();
        delete node.properties.vmac_batch_view_facing;
        disposeSheetEditor();state.sheetEditing=false;node.graph?.incrementVersion?.();dirty(node);
      }
      if(key)node.properties.vmac_views_source=key;
      return;
    }
    // Local browser and ordinary load-image paths identify the actual file
    // and its crop/rotation; computed-node previews can have ephemeral URLs.
    const direct=upstream._valhallaLocal||["LoadImage","ValhallaLocalImageBrowser"].includes(upstream.comfyClass||upstream.type);
    const key=direct&&source?.url?source.url:upstream.id!=null?"node:"+upstream.id:source?.url;
    if(!key)return;
    const old=node.properties.vmac_sheet_source;
    if(old&&old!==key){
      set(node,"character_masks","");state.sheetRaw=undefined;state.sheetCache.clear();
      delete node.properties.vmac_sheet_facing;
      disposeSheetEditor();state.sheetEditing=false;
      node.graph?.incrementVersion?.();dirty(node);
    }
    node.properties.vmac_sheet_source=key;
  }
  function syncReferenceViews(){
    const connected=referenceConnected(node);
    const mapping=Boolean(connected&&state.sheetMode&&mappingSource()&&
      (state.sheetEditing||!mappingComplete()));
    if(mapping&&!state.sheetEditor){
      const source=mappingSource(),batch=state.viewsInput;
      const apply=config=>{
        if(state.disposed||mappingSource()!==source||state.viewsInput!==batch||!state.sheetMode)return;
        if(batch){
          if(mappingRaw()!==JSON.stringify(config))delete node.properties.vmac_batch_view_facing;
        }else{
          const previous=normalizeMasks(mappingRaw());
          if((previous.side!==config.side||previous.facing_mode!==config.facing_mode)&&node.properties.vmac_sheet_facing){
            delete node.properties.vmac_sheet_facing.profiles;
          }
        }
        set(node,mappingField(),JSON.stringify(config));state.sheetEditing=false;
        disposeSheetEditor();updateSheetFront();node.graph?.incrementVersion?.();dirty(node);requestDraw();
      };
      const cancel=mappingComplete()?()=>{state.sheetEditing=false;disposeSheetEditor();requestDraw();}:null;
      state.sheetEditor=(batch?createBatchViewEditor:createInlineSheetEditor)(source,mappingRaw(),apply,cancel);
      sheetHost.append(state.sheetEditor.root);
    }else if(!mapping&&state.sheetEditor)disposeSheetEditor();
    const ready=!mapping&&referenceReady();
    const mode=mapping?"mapping":ready?"camera":"empty";
    const changed=mode!==state.displayMode;
    state.displayMode=mode;
    maximizer.dataset("reference",mode);
    maxButton.hidden=false;
    sheetHost.hidden=!mapping;
    emptySource.hidden=mapping||ready;
    emptyMessage.textContent=connected
      ?(state.loadingSource?"Loading reference…":state.viewsInput?"Run this node once to receive the 4 or 6 images, then assign viewpoints.":state.sheetMode?"Waiting for character sheet preview. Run the node once if needed.":"Run the node once to receive the image, then the camera views will open.")
      :"Connect image, character_sheet or character_views to open the camera views.";
    // All camera controls are hidden along with their views, leaving the
    // actual native node small before a source is available.
    toolbar.hidden=!ready;
    syncPresentation();
    modeButton.hidden=!ready;sheetButton.hidden=!ready||!state.sheetMode;

    if(ready!==state.viewsMounted){
      state.viewsMounted=ready;views.hidden=!ready;
      if(ready){
        views.append(orbitPane,lookPane,desiredPane);
        for(const target of [views,overview,preview,desiredCanvas])state.resizeObserver?.observe(target);
      }else{
        state.info=null;currentPanel.cancel();desiredPanel.cancel();cancelCameraDrag();
        for(const target of [views,overview,preview,desiredCanvas])state.resizeObserver?.unobserve?.(target);
        views.replaceChildren();
        for(const cv of [overview,preview,desiredCanvas]){cv.width=1;cv.height=1;}
      }
    }
    if(!changed)return false;
    // One explicit native geometry transition. Once a user sets a size or
    // restores workflow geometry, leave it alone (the inner editor scrolls).
    state.resizeEditor?.();
    // The host may have laid out the widget before the mode changed.
    // Re-apply the current native size after the new DOM is mounted.
    state.scheduleLayoutRefresh?.();
    dirty(node);return true;
  }
  sheetButton.addEventListener("click",()=>{
    if(!mappingSource())return;
    state.sheetEditing=true;syncReferenceViews();requestDraw();
  });
  infoButton.addEventListener("click",()=>{state.closeInfo=showCameraInfo(infoButton);});
  function storedPose(){
    const raw=val(node,"pose_json","");
    if(state.poseRaw!==raw){
      state.poseRaw=raw;state.pose=null;
      if(typeof raw==="string"&&raw.trim())try{state.pose=normalizePose(raw);}catch(e){console.warn("[Valhalla pose]",e);}
    }
    return state.pose;
  }
  function activePose(){return val(node,"pose_enabled",false)===true?storedPose():null;}
  function sourcePose(){
    const raw=node.properties?.vmac_source_pose;
    if(state.sourcePoseRaw!==raw||!state.sourcePose){
      state.sourcePoseRaw=raw;
      try{state.sourcePose=raw?normalizePose(raw):presetForReference("standing",state.image);}catch{state.sourcePose=presetForReference("standing",state.image);}
    }
    return state.sourcePose;
  }
  function commitSourcePose(pose){
    node.properties.vmac_source_pose=JSON.stringify(pose);state.sourcePoseRaw=undefined;
    node.graph?.incrementVersion?.();dirty(node);requestDraw();
  }
  const detectorLinked=()=>node.inputs?.some(slot=>slot.name==="pose_input"&&slot.link!=null);
  function detectionStatus(){
    if(state.detectionError)return "Detector error: "+state.detectionError;
    if(state.detectionPending)return "Reference changed — queue detector again";
    const p=node.properties;
    if(detectorLinked()&&!p.vmac_detected_signature)return "Detector connected · Queue to detect (manual preset until then)";
    if(p.vmac_detected_label)return p.vmac_detected_label+" · "+(p.vmac_detected_frames>1?"first of "+p.vmac_detected_frames+" frames · ":"")+
      (state.preservedDesired?"Desired preserved; Copy current to replace":detectorLinked()?"Current loaded · edit or reset":"Last detection · detector disconnected");
    return "Manual pose · connect pose_input for detection";
  }
  const cameraDrag={start:onPointerDown,move:onPointerMove,end:endPointer,canStart:cv=>!(cv===preview&&frontLock())&&!state.drag};
  const pointSizePrefs={getPointScale:()=>settings().posePointScale,setPointScale:value=>{settings().posePointScale=value;dirty(node);requestDraw();}};
  const currentPanel=inlinePosePanel({...pointSizePrefs,canvas:preview,heading:false,source:true,getPose:sourcePose,setPose:commitSourcePose,isEnabled:()=>Boolean(activePose()),isSnapEnabled:snapEnabled,cameraDrag,requestDraw,
    libraryPoseFactory:pose=>sourcePoseFromLibrary(pose,state.image,{referencePose:sourcePose(),sheet:state.sheetMode}),
    fitReference:p=>state.image?fitPoseToReference(p,state.image):null,getReferenceImage:()=>state.image,
    getDetectionStatus:detectionStatus,onResetDetected:()=>node.properties.vmac_detected_pose?normalizePose(node.properties.vmac_detected_pose):null,
    onLibraryChanged:()=>desiredPanel.refreshLibrary()});
  const desiredPanel=inlinePosePanel({...pointSizePrefs,canvas:desiredCanvas,heading:false,getPose:storedPose,setPose:p=>setPose(JSON.stringify(p),true),isEnabled:()=>Boolean(activePose()),isSnapEnabled:snapEnabled,cameraDrag,requestDraw,
    contextualMenu:true,onJointSelected:pi=>{contactIndex=pi;syncContact(activePose());},libraryPoseFactory:p=>{p.valhalla_pose.fit_rotation=true;return p;},prepareLoadedPose:keepDesiredCamera,fitReference:p=>state.image?fitPoseToReference(p,state.image):null,getReferenceImage:()=>state.image,
    copyCurrent:()=>{state.preservedDesired=false;return keepDesiredCamera(desiredFromReference(sourcePose(),state.image));},onLibraryChanged:()=>currentPanel.refreshLibrary(),
    onAdvanced:(p,apply)=>{state.closePose=openPoseEditor({...pointSizePrefs,raw:JSON.stringify(p),onApply:apply,trigger:modeButton,gridEnabled:settings().grid,snapEnabled:settings().poseSnap!==false,sketchPrefs,referenceImage:state.image});}});
  lookHead.actions.append(currentPanel.header,facingButton,frontLockButton);desiredHead.actions.append(desiredPanel.header);
  const batchFacingButton=element("button","vmac-front-lock","Facing");
  batchFacingButton.type="button";
  batchFacingButton.setAttribute("aria-label","Lock character facing for batch");
  const batchFacingPreview=element("button","vmac-front-lock","Batch view");
  batchFacingPreview.type="button";
  batchFacingPreview.title="Inspect the locked facing at relative AZ 0 / EL 0; select batch cells to inspect their relative angles";
  const batchFacingBar=element("div","vmac-batch-facing-bar"),batchFacingStatus=element("span","vmac-batch-facing-status","Set Desired as batch reference");
  batchFacingBar.hidden=true;
  batchFacingBar.append(batchFacingButton,batchFacingPreview,batchFacingStatus);
  toolbar.prepend(batchFacingBar);
  const boneLock=element("button","vmac-front-lock","Bone Lock OFF"),volumeLock=element("button","vmac-front-lock","Volume Lock OFF"),validationToggle=element("button","vmac-front-lock","Anatomy check"),anatomyStatus=element("span","vmac-batch-facing-status",""),outputPreviewButton=element("button","vmac-front-lock","Output preview"),outputIndex=element("select"),orbitMode=element("select"),rollLabel=element("label",null,"Roll ° "),rollInput=element("input"),previewStatus=element("span","vmac-batch-facing-status","");
  for(const [value,text] of [["orbit","3D orbit"],["fixed","Fixed axis (legacy)"]]){const opt=element("option",null,text);opt.value=value;orbitMode.append(opt);}
  orbitMode.title="3D orbit: true elevation relative to locked horizon. Fixed axis: previous pitch-before-yaw behavior.";
  rollInput.type="number";rollInput.min="-180";rollInput.max="180";rollInput.step="5";rollInput.value="0";rollInput.style.width="65px";rollInput.title="Independent image-plane camera roll, in degrees";rollLabel.append(rollInput);
  outputIndex.title="Select the batch frame to inspect";
  const anatomyBar=element("div","vmac-batch-facing-bar");anatomyBar.append(boneLock,volumeLock,validationToggle,anatomyStatus,outputPreviewButton,outputIndex,previewStatus);toolbar.prepend(anatomyBar);
  batchFacingBar.append(orbitMode,rollLabel);
  const p2Bar=element("div","vmac-batch-facing-bar"),projectionMode=element("select"),fovLabel=element("label",null,"FOV ° "),fovInput=element("input"),reportButton=element("button","vmac-front-lock","Batch diagnostics"),reportStatus=element("span","vmac-batch-facing-status",""),frameDiag=element("span","vmac-batch-facing-status","");
  const contactPanel=element("div","vmac-batch-facing-bar"),contactPerson=element("select"),postureSelect=element("select"),supportSelect=element("select");
  function choices(select,items){for(const [v,t] of items){const o=element("option",null,t);o.value=v;select.append(o);}}
  choices(projectionMode,[["orthographic","Orthographic"],["perspective","Perspective"]]);projectionMode.title="Projection of Desired editor and batch_pose_image; Output preview shows exact surface occlusion";
  fovInput.type="number";fovInput.min="20";fovInput.max="80";fovInput.step="5";fovInput.value="40";fovInput.style.width="60px";fovInput.title="Perspective field of view (degrees), automatically sphere-framed";fovLabel.append(fovInput);
  choices(postureSelect,CONTACT_POSTURES.map(v=>[v,v==='auto'?'Posture: Auto':v]));postureSelect.title="Declared physical posture; independent of camera";
  choices(supportSelect,CONTACT_SUPPORTS.map(v=>[v,v==='auto'?'Support: Auto':v]));supportSelect.title="Declared support surface; unknown means no automatic foot contact inference";
  contactPerson.title="Character for support metadata";
  contactPanel.append(contactPerson,postureSelect,supportSelect);
  const legacyContactList=element("div","vmac-legacy-contacts");contactPanel.append(legacyContactList);
  const contactHint=element("span",null,"Select a Desired joint, then + Contact. Posture and support apply to the selected character.");contactPanel.append(contactHint);

  p2Bar.append(projectionMode,fovLabel,reportButton,reportStatus,frameDiag);toolbar.prepend(contactPanel);toolbar.prepend(p2Bar);
  contactPanel.hidden=true;let contactOpen=true,contactIndex=0,contactCount=0;
  const cameraControls=element("div","vmac-ux-row"),poseControls=element("div","vmac-ux-row"),outputControls=element("div","vmac-ux-row"),batchGen=element("div","vmac-ux-row");
  // Reparent live elements so native event callbacks and serialized state remain intact.
  const orbitTools=element("div","vmac-ux-pane-tools");orbitTools.append(reset,az,el);orbitPane.insertBefore(orbitTools,orbitLabel);
  const desiredTools=element("div","vmac-ux-pane-tools");desiredTools.append(batchFacingButton,batchFacingPreview);desiredPane.insertBefore(desiredTools,desiredLabel);
  const desiredWarning=element("button",null,"Anatomy");desiredWarning.type="button";desiredWarning.title="Inspect anatomy warnings";desiredWarning.addEventListener("click",()=>{selectUXTab("pose");warningDetails.hidden=false;});desiredTools.append(desiredWarning,outputPreviewButton);
  cameraControls.append(projectionMode,fovLabel,orbitMode,rollLabel,batchFacingStatus,frame);
  poseControls.append(boneLock,volumeLock,validationToggle);uxPages.pose.append(poseControls,contactPanel);
  uxPages.camera.append(cameraControls);
  const heightRow=element("div","vmac-ux-row"),heightLabel=element("label",null,"Camera height offset "),heightInput=element("input"),heightValue=element("span",null,"0%"),aimLabel=element("label",null,"Aim height "),aimInput=element("input"),aimValue=element("span",null,"50%"),resetHeight=element("button",null,"Reset height / aim");
  heightInput.type="range";heightInput.min="-35";heightInput.max="35";heightInput.step="1";heightInput.value="0";heightInput.setAttribute("aria-label","Camera height offset");heightInput.title="Translate the camera vertically by a percentage of its nominal orbit radius; it re-aims at the gold target. Shared by the entire batch.";
  aimInput.type="range";aimInput.min="0";aimInput.max="100";aimInput.step="1";aimInput.value="50";aimInput.setAttribute("aria-label","Camera aim height");aimInput.title="Move the gold aim point vertically, independently of camera height offset. 0% bottom, 100% top of reference plane.";
  heightLabel.append(heightInput,heightValue);aimLabel.append(aimInput,aimValue);heightRow.append(heightLabel,aimLabel,resetHeight);uxPages.camera.append(heightRow);
  heightInput.addEventListener("input",()=>{heightValue.textContent=heightInput.value+"%";});
  heightInput.addEventListener("change",()=>{writeHeight(Number(heightInput.value)/100);});
  aimInput.addEventListener("input",()=>{aimValue.textContent=aimInput.value+"%";});
  aimInput.addEventListener("change",()=>{set(node,"pivot_y",1-Number(aimInput.value)/100);node.graph?.incrementVersion?.();dirty(node);requestDraw();});
  resetHeight.type="button";resetHeight.addEventListener("click",()=>{set(node,"pivot_x",.5);set(node,"pivot_y",.5);writeHeight(0);});
  batchGen.append(stepsLabel,maxProfileWrap,descriptionRow);
  const batchPosePanel=element("div","vmac-batch-poses"),batchPoseControls=element("div","vmac-ux-row"),batchPoseTitle=element("strong",null,"Batch poses"),pickPoses=element("button",null,"Choose from Pose Library…"),clearPoses=element("button",null,"Clear poses"),batchPoseList=element("div","vmac-batch-pose-list"),batchPoseHint=element("div","vmac-batch-pose-hint");
  const launcherStats=element("div","vmac-launch-stats");launcherStats.setAttribute("aria-live","polite");
  const statLabels=[];const statValues=["Camera angles","Poses","Total images"].map(label=>{const box=element("div","vmac-launch-stat"),number=element("strong",null,"1"),caption=element("span",null,label);statLabels.push(caption);box.append(number,caption);launcherStats.append(box);return number;});
  pickPoses.type=clearPoses.type="button";batchPoseControls.append(batchPoseTitle,pickPoses,clearPoses);batchPosePanel.append(batchPoseControls,batchPoseList,batchPoseHint);uxPages.batch.append(batchGen,batchPosePanel,batchPanel);
  pickPoses.addEventListener("click",()=>{state.closeBatchPosePicker?.();state.closeBatchPosePicker=openPoseLibrary({trigger:pickPoses,title:"Select batch poses",batchSelection:batchPoseEntries(),onBatchSelect:writeBatchPoses});});
  clearPoses.addEventListener("click",()=>writeBatchPoses([]));
  const prevFrame=element("button",null,"‹ Previous"),nextFrame=element("button",null,"Next ›"),sheetButtonUX=element("button",null,"Contact sheet"),representation=element("select");
  for(const b of [prevFrame,nextFrame,sheetButtonUX])b.type="button";
  choices(representation,[["combined","Actual output"],["skeleton","Colored skeleton (inspection)"],["volume","Volume (inspection)"]]);representation.title="Inspection only; Actual output follows the conditioning mode below";
  const conditioningMode=element("select"),skeletonOpacityLabel=element("label",null,"Skeleton opacity "),skeletonOpacity=element("input"),skeletonOpacityReadout=element("span",null,"100%"),conditioningLabel=element("label",null,"Conditioning output ");
  choices(conditioningMode,[["colored_combined","Colored Combined"],["neutral_combined","Neutral Combined"],["volume_only","Volume Only"],["skeleton_only","Skeleton Only"]]);
  conditioningMode.setAttribute("aria-label","Conditioning output");conditioningMode.title="Changes batch_pose_image, not editor colors. Neutral Combined removes colored pigment; Volume Only removes all skeleton marks.";
  skeletonOpacity.type="range";skeletonOpacity.min="0";skeletonOpacity.max="100";skeletonOpacity.step="5";skeletonOpacity.value="100";skeletonOpacity.setAttribute("aria-label","Skeleton opacity");
  skeletonOpacityLabel.append(skeletonOpacity,skeletonOpacityReadout);conditioningLabel.append(conditioningMode);
  outputControls.append(conditioningLabel,skeletonOpacityLabel);
  conditioningMode.addEventListener("change",()=>{const mode=conditioningMode.value;editAnatomy(o=>{o.conditioning_mode=mode;});representation.value="combined";state.exactKey=null;requestDraw();});
  skeletonOpacity.addEventListener("input",()=>{skeletonOpacityReadout.textContent=skeletonOpacity.value+"%";});
  skeletonOpacity.addEventListener("change",()=>{const opacity=Number(skeletonOpacity.value);editAnatomy(o=>{o.skeleton_opacity=opacity;});representation.value="combined";state.exactKey=null;requestDraw();});
  outputControls.append(prevFrame,outputIndex,nextFrame,representation,sheetButtonUX,reportButton,reportStatus,previewStatus,frameDiag);uxPages.output.append(outputControls);
  const outputHint=element("div","vmac-ux-note","Choose the actual conditioning output and skeleton opacity, then inspect Actual output or Contact sheet. Editor colors remain unchanged.");uxPages.output.append(outputHint);
  toolbar.replaceChildren(tabRow,tabPages);root.append(uxStatus);
  // Keep the existing batch matrix toggle as an optional shortcut within Orbit.
  orbitTools.append(batchToggle);
  prevFrame.addEventListener("click",()=>stepExact(-1));nextFrame.addEventListener("click",()=>stepExact(1));representation.addEventListener("change",()=>{closeContactSheet();if(!state.exactPreview)showExact(true);state.exactKey=null;requestDraw();});
  function stepExact(delta){const n=batchFrameItems().length;state.exactAngleKey=null;state.exactIndex=Math.max(0,Math.min(n-1,(state.exactIndexActual??0)+delta));closeContactSheet();if(!state.exactPreview)showExact(true);requestDraw();}
  const sheetPreview=element("div","vmac-ux-sheet"),sheetGrid=element("div","vmac-ux-sheet-grid"),sheetNav=element("div","vmac-ux-row"),sheetPrev=element("button",null,"‹ Page"),sheetNext=element("button",null,"Page ›"),sheetClose=element("button",null,"Close sheet"),sheetStatus=element("span");sheetPreview.hidden=true;sheetNav.append(sheetPrev,sheetNext,sheetClose,sheetStatus);sheetPreview.append(sheetNav,sheetGrid);uxPages.output.append(sheetPreview);
  let sheetSerial=0,sheetURLs=[],sheetPage=0,sheetKey=null;
  function closeContactSheet(){sheetSerial++;sheetKey=null;for(const u of sheetURLs)URL.revokeObjectURL(u);sheetURLs=[];sheetPreview.hidden=true;sheetGrid.replaceChildren();}
  state.closeContactSheet=closeContactSheet;
  async function renderContactSheet(page=0){closeContactSheet();const entries=batchFrameItems(),n=entries.length,pages=Math.ceil(n/8);sheetPage=Math.max(0,Math.min(pages-1,page));const serial=sheetSerial;sheetKey=JSON.stringify({...previewPacket(0),representation:representation.value});sheetPreview.hidden=false;sheetPrev.disabled=sheetPage===0;sheetNext.disabled=sheetPage>=pages-1;sheetStatus.textContent=`Page ${sheetPage+1}/${pages} · ${n} frames`;const start=sheetPage*8,end=Math.min(n,start+8),packets=[];
    for(let i=start;i<end;i++){const e=entries[i],card=element("button","vmac-ux-thumb"),img=element("img"),label=element("span",null,batchFrameLabel(e,i));img.alt="Batch frame "+(i+1);card.append(img,label);sheetGrid.append(card);card.addEventListener("click",()=>{state.exactAngleKey=null;state.exactIndex=i;closeContactSheet();showExact(true);});packets.push({packet:{...previewPacket(i),representation:representation.value},img,label});}
    for(const {packet,img,label} of packets){if(serial!==sheetSerial||state.disposed)return;try{const res=await api.fetchApi("/valhalla/multi-angle-camera/v21542/output-preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(packet)});if(!res.ok)throw Error("Render failed");const blob=await res.blob();if(serial!==sheetSerial||state.disposed)return;const u=URL.createObjectURL(blob);sheetURLs.push(u);img.src=u;}catch(e){if(serial===sheetSerial)label.textContent+=" · "+e.message;}}
  }
  sheetButtonUX.addEventListener("click",()=>{if(!sheetPreview.hidden)closeContactSheet();else renderContactSheet(0);});sheetPrev.addEventListener("click",()=>renderContactSheet(sheetPage-1));sheetNext.addEventListener("click",()=>renderContactSheet(sheetPage+1));
  function updateContact(change){editAnatomy((o,p)=>{const rows=p.people.map((_,i)=>normalizeContact(o.ground_contacts?.[i]));const prior=rows[contactIndex]||normalizeContact();rows[contactIndex]=normalizeContact({...prior,...change});o.ground_contacts=rows;});}
  projectionMode.addEventListener("change",()=>editAnatomy(o=>{o.projection_mode=projectionMode.value;o.fov=o.fov??40;}));
  fovInput.addEventListener("change",()=>editAnatomy(o=>{o.fov=Math.max(20,Math.min(80,Number(fovInput.value)||40));}));
  contactPerson.addEventListener("change",()=>{contactIndex=Number(contactPerson.value);syncContact(activePose());});
  postureSelect.addEventListener("change",()=>updateContact({posture:postureSelect.value}));
  supportSelect.addEventListener("change",()=>updateContact({support:supportSelect.value}));
  function syncContact(p){if(!p)return;const o=p.valhalla_pose.anatomy_options||{};
    if(contactCount!==p.people.length){contactCount=p.people.length;contactPerson.replaceChildren();choices(contactPerson,p.people.map((_,i)=>[String(i),`Character ${i+1}`]));}
    contactIndex=Math.max(0,Math.min(p.people.length-1,contactIndex));contactPerson.value=String(contactIndex);
    const c=normalizeContact(o.ground_contacts?.[contactIndex]);postureSelect.value=c.posture;supportSelect.value=c.support;supportSelect.disabled=c.posture==='airborne';
    contactHint.textContent=`${c.contacts.length+(c.landmarks||[]).length} contacts · click a joint to edit`;
    const signature=JSON.stringify([c.contacts,c.landmarks]);if(legacyContactList.dataset.contacts!==signature){legacyContactList.dataset.contacts=signature;legacyContactList.replaceChildren();for(const part of c.contacts){const remove=element("button",null,part.replaceAll('_',' ')+" ×");remove.title="Remove saved legacy contact";remove.addEventListener("click",()=>{const row=normalizeContact(activePose()?.valhalla_pose?.anatomy_options?.ground_contacts?.[contactIndex]);updateContact({contacts:row.contacts.filter(v=>v!==part)});});legacyContactList.append(remove);}for(const landmark of c.landmarks||[]){const remove=element("button",null,(()=>{const [key,index]=landmark.split(":");return key==="custom"?"Custom "+index:pointName(key,Number(index));})()+" ×");remove.title="Remove declared landmark contact";remove.addEventListener("click",()=>{const row=normalizeContact(activePose()?.valhalla_pose?.anatomy_options?.ground_contacts?.[contactIndex]);updateContact({landmarks:(row.landmarks||[]).filter(v=>v!==landmark)});});legacyContactList.append(remove);}}

  }
  function previewPacket(index=0){return {pose_json:val(node,"pose_json",""),lora_profile:val(node,"lora_profile",""),azimuth:Number(val(node,"azimuth",0)),elevation:Number(val(node,"elevation",0)),pivot_x:Number(val(node,"pivot_x",.5)),pivot_y:Number(val(node,"pivot_y",.5)),framing:val(node,"framing",""),subject_description:val(node,"subject_description",""),batch_angles:val(node,"batch_angles","{}"),index};}
  reportButton.addEventListener("click",async()=>{if(!activePose()||reportButton.disabled)return;reportButton.disabled=true;reportStatus.textContent="Rendering batch diagnostics…";try{
    const response=await api.fetchApi("/valhalla/multi-angle-camera/v21542/batch-report",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(previewPacket())});const report=await response.json();if(!response.ok)throw Error(report.error||"Report failed");if(state.disposed)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=url;a.download="Valhalla_batch_diagnostics.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    reportStatus.textContent=`${report.frame_count} frames · diagnostics exported`;
  }catch(err){if(!state.disposed)reportStatus.textContent="Diagnostics: "+err.message;}finally{reportButton.disabled=false;}});

  const exactImage=element("img","vmac-output-preview");exactImage.alt="Exact batch pose conditioning image";exactImage.style.cssText="display:none;width:100%;height:0;min-height:0;flex:1 1 0;object-fit:contain;background:#000";desiredPane.insertBefore(exactImage,desiredCanvas);
  const batchFacing=()=>normalizeBatchFacing(storedPose()?.valhalla_pose?.batch_facing);
  function editAnatomy(fn){const p=activePose();if(!p)return;desiredPanel.cancelGesture();const next=JSON.parse(JSON.stringify(p)),o=next.valhalla_pose.anatomy_options??={};fn(o,next);setPose(JSON.stringify(next),true);desiredPanel.clearHistory();}
  function outputWidths(p){const prefs=settings();return p.people.map((_,i)=>Number(prefs.sketchProfiles?.[i]?.width??100));}
  function syncOutputAppearance(){const p=activePose();if(!p)return;const widths=outputWidths(p),shading=settings().depthShading!==false,o=p.valhalla_pose.anatomy_options||{};
    if(JSON.stringify(o.widths)===JSON.stringify(widths)&&o.shading===shading)return;
    const next=JSON.parse(JSON.stringify(p));next.valhalla_pose.anatomy_options={...o,widths,shading};setPose(JSON.stringify(next),true);
  }
  boneLock.title="Capture current XYZ bone lengths. Drag joints within constraints; unlock to change topology or proportions.";
  volumeLock.title="Freeze all anatomical ellipsoid radii and use a camera-invariant export frame. Enable Bone Lock as well to keep the masses connected. Unlock to change width or topology.";
  boneLock.addEventListener("click",()=>editAnatomy((o,p)=>{if(o.bones)delete o.bones;else o.bones=captureBones(p);}));
  volumeLock.addEventListener("click",()=>editAnatomy((o,p)=>{if(o.volume_reference){delete o.volume_reference;delete o.locked_widths;}else{o.volume_reference=volumeSnapshot(p);o.locked_widths=outputWidths(p);o.widths=o.locked_widths.slice();}}));
  validationToggle.title="Highlight asymmetry above 12% and collapsed bones; does not modify the pose";
  validationToggle.addEventListener("click",()=>{const prefs=settings();prefs.anatomyValidation=prefs.anatomyValidation===false;dirty(node);requestDraw();});
  function setFacingOption(change){const p=activePose(),f=batchFacing();if(!p||!f)return;const next=JSON.parse(JSON.stringify(p));next.valhalla_pose.batch_facing={...f,...change};setPose(JSON.stringify(next),true);}
  orbitMode.addEventListener("change",()=>setFacingOption({mode:orbitMode.value}));rollInput.addEventListener("change",()=>setFacingOption({roll:Math.max(-180,Math.min(180,Number(rollInput.value)||0))}));
  function releaseExact(){if(state.outputURL){URL.revokeObjectURL(state.outputURL);state.outputURL=null;}exactImage.removeAttribute("src");}
  state.releaseExact=releaseExact;
  function showExact(enabled){if(!enabled){exactImage.style.display="none";desiredCanvas.style.display="";}state.exactPreview=enabled;state.exactKey=null;state.exactSerial=(state.exactSerial||0)+1;releaseExact();desiredPanel.cancelGesture();desiredPanel.hideJointMenu?.();requestDraw();}
  outputPreviewButton.addEventListener("click",()=>selectUXTab(state.exactPreview?"pose":"output"));
  outputIndex.addEventListener("change",()=>{closeContactSheet();state.exactAngleKey=null;state.exactIndex=Number(outputIndex.value);requestDraw();});
  function drawExact(p,batch,prefs){
    if(sheetKey&&sheetKey!==JSON.stringify({...previewPacket(0),representation:representation.value}))closeContactSheet();
    const visible=Boolean(p&&state.exactPreview&&prefs.hiddenDesired!==true);
    exactImage.style.display=visible?"block":"none";desiredCanvas.style.display=visible?"none":"";
    outputPreviewButton.setAttribute("aria-pressed",String(Boolean(state.exactPreview)));outputPreviewButton.textContent=state.exactPreview?"Edit pose":"Output preview";
    outputIndex.hidden=!state.exactPreview;previewStatus.hidden=!state.exactPreview;frameDiag.hidden=!state.exactPreview;prevFrame.disabled=!state.exactPreview;nextFrame.disabled=!state.exactPreview;
    if(!visible){if(state.exactKey!==null){state.exactKey=null;state.exactSerial=(state.exactSerial||0)+1;releaseExact();}return false;}
    const items=batchFrameItems(batch),signature=JSON.stringify(items);
    if(state.exactChoices!==signature){state.exactChoices=signature;outputIndex.replaceChildren(...items.map((e,i)=>{const opt=element("option",null,batchFrameLabel(e,i));opt.value=String(i);return opt;}));}
    const matched=state.exactAngleKey?items.findIndex(e=>e&&angleKey(e)===state.exactAngleKey):-1;const index=matched>=0?matched:Math.max(0,Math.min(items.length-1,state.exactIndex||0));state.exactIndex=index;outputIndex.value=String(index);state.exactIndexActual=index;
    const packet={...previewPacket(index),representation:representation.value};prevFrame.disabled=index===0;nextFrame.disabled=index>=items.length-1;
    const key=JSON.stringify(packet);
    if(key!==state.exactKey){state.exactKey=key;const serial=state.exactSerial=(state.exactSerial||0)+1;releaseExact();previewStatus.textContent="Rendering exact batch image…";frameDiag.textContent="";
      api.fetchApi("/valhalla/multi-angle-camera/v21542/output-preview",{method:"POST",headers:{"Content-Type":"application/json"},body:key}).then(async r=>{if(!r.ok){const err=await r.json();throw Error(err.error||"Preview failed");}const meta=r.headers?.get?.("X-Valhalla-Diagnostics");return {blob:await r.blob(),meta};}).then(({blob,meta})=>{if(state.disposed||serial!==state.exactSerial)return;if(meta){try{const d=JSON.parse(meta);frameDiag.textContent=`${d.projection}${d.fov_deg?` ${d.fov_deg}°`:''} · world EL ${Number(d.effective_world_elevation).toFixed(1)}° · ${d.canvas?.join('×')} · ${d.warnings?.length||0} warnings`;frameDiag.title=JSON.stringify(d,null,2);}catch{frameDiag.textContent="";}}state.outputURL=URL.createObjectURL(blob);exactImage.src=state.outputURL;previewStatus.textContent=packet.representation==="combined"?"Actual batch_pose_image":"Inspection only · "+packet.representation;}).catch(err=>{if(serial===state.exactSerial&&!state.disposed)previewStatus.textContent="Preview: "+err.message;});
    }return true;
  }

  batchFacingButton.addEventListener("click",()=>{
    const pose=activePose();if(!pose||!state.absoluteDesiredView)return;
    const next=JSON.parse(JSON.stringify(pose));
    if(batchFacing())delete next.valhalla_pose.batch_facing;
    else next.valhalla_pose.batch_facing={...state.absoluteDesiredView,mode:node._vmacConfigured?"orbit":settings().generationDefaults?.orbit||"orbit",roll:node._vmacConfigured?0:settings().generationDefaults?.roll||0};
    state.facingPreview=null;
    setPose(JSON.stringify(next),true);renderBatch();
  });
  batchFacingPreview.addEventListener("click",()=>{
    if(!batchFacing())return;
    state.facingPreview=state.facingPreview?null:{azimuth:0,elevation:0};requestDraw();
  });lookPane.append(currentPanel.controls,currentPanel.connectionMenu,currentPanel.localOrbit);desiredPane.append(desiredPanel.controls,desiredPanel.connectionMenu,desiredPanel.localOrbit,desiredPanel.jointMenu);
  state.currentPosePanel=currentPanel;state.desiredPosePanel=desiredPanel;
  // Keep the correction outside the pose library and camera state. The same
  // physical reference retains its calibration through reloads, library
  // loads, batch inspection, mirrored views and Front Lock.
  let currentFacingView=null;
  facingButton.addEventListener("click",()=>{
    if(!activePose()||!referenceReady())return;
    currentPanel.cancelGesture();
    if(state.sheetMode){
      if(!currentFacingView)return;
      const group=sheetFacingGroup(currentFacingView);
      const old=node.properties[facingProperty()];
      const facing={frontBack:old?.frontBack===true,profiles:old?.profiles===true};
      facing[group]=!facing[group];
      node.properties[facingProperty()]=facing;
      node.graph?.incrementVersion?.();dirty(node);requestDraw();
    }else{
      // This is a true pose edit; use Current's single-action undo stack.
      currentPanel.commitPose(reverseSourceFacing(sourcePose()));
    }
  });
  function syncFacingButton(view){
    currentFacingView=view;
    if(view){
      const facing=node.properties[facingProperty()];
      const az=sheetPoseAzimuth(view,facing),active=facing?.[sheetFacingGroup(view)]===true;
      facingButton.setAttribute("aria-pressed",String(active));
      facingButton.textContent=state.maximized?"↔ Facing":"↔";
      facingButton.title="Current reference basis: "+sheetFacingLabel(az)+" · click to reverse this reference direction. Photo, camera, prompt and Desired stay unchanged.";
    }else{
      facingButton.setAttribute("aria-pressed","false");
      facingButton.textContent=state.maximized?"↔ Facing":"↔";
      facingButton.title="Turn the entire Current pose 180° about Y · photo and camera stay fixed · Undo restores the previous pose";
    }
  }
  const LOCK_FIELDS=["azimuth","elevation","framing","lora_profile","subject_description","pivot_x","pivot_y"];
  function frontLock(){
    const lock=node.properties?.vmac_front_lock;
    return activePose()&&lock&&Number.isFinite(lock.frontAz)&&Number.isFinite(lock.frontEl)&&LOCK_FIELDS.every(k=>Object.hasOwn(lock,k))?lock:null;
  }
  function lockSession(){return String(Date.now().toString(36))+"-"+Math.random().toString(36).slice(2);}
  function targetCamera(lock,pose=storedPose()){
    const current=pose?.valhalla_pose?.target_camera;
    // v2.3.0 saved a lock and matrix but not an active camera position.
    // Preserve the matrix; its new camera starts at the frozen generation angle.
    if(lock.session&&current?.session===lock.session)return {azimuth:current.azimuth,elevation:current.elevation};
    return {azimuth:Number(lock.azimuth),elevation:Number(lock.elevation)};
  }
  function keepDesiredCamera(pose){
    const facing=batchFacing();
    if(facing)pose.valhalla_pose.batch_facing=facing;else delete pose.valhalla_pose.batch_facing;
    const lock=frontLock();
    if(lock)return setTargetOrbit(pose,targetCamera(lock),lock.session);
    delete pose.valhalla_pose.target_camera;
    return pose;
  }
  function restoreLock(){
    const lock=frontLock();
    if(lock){
      if(typeof lock.session!=="string"||!lock.session||lock.session.length>80)lock.session=lockSession();
      for(const key of LOCK_FIELDS)set(node,key,lock[key]);
      const pose=storedPose(),base={azimuth:Number(lock.azimuth),elevation:Number(lock.elevation)};
      const fixed=migrateTargetOrbit(pose,base,lock.session);
      if(fixed!==pose){
        // Upgrade only legacy baked camera metadata. No visual jump.
        desiredPanel.mapHistory(p=>migrateTargetOrbit(p,base,lock.session));
        setPose(JSON.stringify(fixed),true);
      }
    }
    return lock;
  }
  function cancelCameraDrag(){
    const drag=state.drag;state.drag=null;state.draft=null;state.targetDraft=null;
    if(drag)try{drag.canvas.releasePointerCapture?.(drag.pointerId);}catch{}
  }
  function cancelTargetDrag(){
    if(state.drag?.mode==="target-rotate")cancelCameraDrag();
    else state.targetDraft=null;
  }
  frontLockButton.addEventListener("click",()=>{
    if(!activePose())return;
    if(state.draft)commit(state.draft.azimuth,state.draft.elevation);
    const drag=state.drag;state.drag=null;state.targetDraft=null;
    if(drag)try{drag.canvas.releasePointerCapture?.(drag.pointerId);}catch{}
    const lock=frontLock();
    if(lock){
      const pose=storedPose(),active=targetCamera(lock,pose),base={azimuth:Number(lock.azimuth),elevation:Number(lock.elevation)};
      const rebased=releaseTargetOrbit(pose,base,lock.session);
      // The active viewing camera becomes the generation camera on unlock.
      // Keep the Desired object fixed, including any explicit Local Orbit edits.
      delete node.properties.vmac_front_lock;
      set(node,"azimuth",active.azimuth);set(node,"elevation",active.elevation);
      desiredPanel.mapHistory(p=>p.valhalla_pose.target_camera?.session===lock.session?releaseTargetOrbit(p,base,lock.session):p);
      if(JSON.stringify(rebased)!==JSON.stringify(pose))setPose(JSON.stringify(rebased),true);
      state.retainedLook=null;alignInspectionToActive();
    }else{
      const data=Object.fromEntries(LOCK_FIELDS.map(key=>[key,val(node,key,key.startsWith("pivot_") ? .5 : key==="subject_description" ? "" : 0)]));
      data.frontAz=batchEntries().length?state.overviewAz:state.retainedLook?.azimuth??Number(data.azimuth);
      data.frontEl=batchEntries().length?state.overviewEl:state.retainedLook?.elevation??Number(data.elevation);
      data.session=lockSession();
      node.properties.vmac_front_lock=data;
    }
    node.graph?.incrementVersion?.();dirty(node);requestDraw();
  });
  function syncPose(){
    const pose=activePose(),enabled=Boolean(pose),locked=Boolean(frontLock());
    frontLockButton.setAttribute("aria-pressed",String(locked));
    frontLockButton.setAttribute("aria-label",locked?"Unlock front pose and prompt":"Lock front pose and prompt");
    frontLockButton.textContent=locked?"🔒":"🔓";
    frontLockButton.title=locked?"Front and prompt locked — click to reconnect camera":"Lock front camera and prompt; drag Orbit to move the independent Desired camera";
    frame.disabled=locked;descriptionInput.disabled=locked;maxProfile.disabled=locked;
    reset.textContent=locked?"Reset target":"Reset camera";
    reset.title=locked?"Reset the Desired viewing camera; keep the edited pose":"Reset the viewing camera";
    sketchWrap.hidden=!enabled;snapWrap.hidden=!enabled;
    sketchControls.sync(enabled?Math.max(pose.people.length,sourcePose()?.people.length||0):0);
    maximizer.dataset("mode",enabled?"3d":"2d");
    modeButton.setAttribute("aria-checked",String(enabled));
    modeButton.setAttribute("aria-pressed",String(enabled));
    modeButton.title=enabled?"Return to the reference image; keep both poses for later":"Show editable current and desired poses";
    syncPresentation();
    const facing=enabled?batchFacing():null;
    if(!facing)state.facingPreview=null;
    batchFacingBar.hidden=!enabled;anatomyBar.hidden=!enabled;
    orbitMode.disabled=rollInput.disabled=!facing;orbitMode.value=facing?.mode||"orbit";if(document.activeElement!==rollInput)rollInput.value=String(facing?.roll||0);
    const anatomy=pose?.valhalla_pose?.anatomy_options||{};gazeSelect.value=anatomy.batch_gaze||"legacy";gazeSelect.disabled=!enabled;syncGazeChoices();
    conditioningMode.value=anatomy.conditioning_mode||"colored_combined";conditioningMode.disabled=!enabled;
    if(document.activeElement!==skeletonOpacity)skeletonOpacity.value=String(anatomy.skeleton_opacity??100);
    skeletonOpacity.disabled=!enabled||conditioningMode.value==="volume_only";skeletonOpacityReadout.textContent=skeletonOpacity.value+"%";
    p2Bar.hidden=!enabled;contactPanel.hidden=!enabled||!contactOpen;projectionMode.value=anatomy.projection_mode||"orthographic";fovInput.disabled=projectionMode.value!=="perspective";if(document.activeElement!==fovInput)fovInput.value=String(anatomy.fov??40);syncContact(pose);
    if(pose&&!state.appearanceMigrated){state.appearanceMigrated=true;if(!pose.valhalla_pose.anatomy_options){const widths=outputWidths(pose);if(widths.some(v=>v!==100)||settings().depthShading===false)syncOutputAppearance();}else{const prefs=settings();if(anatomy.widths)prefs.sketchProfiles={...prefs.sketchProfiles,...Object.fromEntries(anatomy.widths.map((width,i)=>[i,{...prefs.sketchProfiles?.[i],width}]))};if(typeof anatomy.shading==="boolean")prefs.depthShading=anatomy.shading;sketchControls.sync(pose.people.length);}}
    boneLock.setAttribute("aria-pressed",String(Boolean(anatomy.bones)));boneLock.textContent=anatomy.bones?"🔒 Bone Lock ON":"Bone Lock OFF";
    volumeLock.setAttribute("aria-pressed",String(Boolean(anatomy.volume_reference)));volumeLock.textContent=anatomy.volume_reference?"🔒 Volume Lock ON":"Volume Lock OFF";
    const widthSlider=sketchWrap.querySelector?.('input[aria-label="Sketch outline width"]');if(widthSlider&&anatomy.volume_reference){widthSlider.disabled=true;widthSlider.title="Volume Lock: unlock to change body width";}else if(widthSlider)widthSlider.title="Change body cross-section width and depth only; joints and height stay fixed";
    const issues=enabled&&settings().anatomyValidation!==false?anatomyIssues(pose):[];
    validationToggle.setAttribute("aria-pressed",String(settings().anatomyValidation!==false));anatomyStatus.textContent=settings().anatomyValidation===false?"Validation OFF":issues.length?`${issues.length} anatomy warning(s)`+": "+issues[0].message:"Anatomy: no geometry warnings";
    anatomyStatus.title=issues.map(i=>i.message).join("\n");anatomyStatus.style.color=issues.length?"#ffc57d":"";
    desiredWarning.hidden=!enabled;desiredWarning.textContent=issues.length?`⚠ ${issues.length}`:"Anatomy ✓";desiredWarning.title=issues.map(i=>i.message).join("\n")||"No geometry warnings";
    warningButton.textContent=settings().anatomyValidation===false?"Validation off":issues.length?`⚠ ${issues.length} warnings`:"Anatomy ✓";warningDetails.textContent=issues.map(i=>i.message).join("\n")||"No geometry warnings. This is not a full biomechanical solver.";
    uxSummary.textContent=`${enabled?"Character "+(contactIndex+1)+" · ":""}${Math.max(1,batchEntries().length)} view(s) × ${Math.max(1,batchPoseEntries().length)} pose(s) · Facing ${facing?"locked":"free"} · Bones ${anatomy.bones?"locked":"free"} · Volume ${anatomy.volume_reference?"locked":"free"}`;
    fovLabel.hidden=projectionMode.value!=="perspective";desiredTools.hidden=!enabled;syncUX();
    if(!enabled&&state.exactPreview)showExact(false);
    batchFacingButton.disabled=!state.absoluteDesiredView;
    batchFacingButton.hidden=!enabled;
    batchFacingButton.setAttribute("aria-pressed",String(Boolean(facing)));
    batchFacingButton.textContent=facing?"🔒 Facing Lock ON":"🔓 Facing Lock OFF";
    const label=facing?desiredDisplayAngles(facing.azimuth,facing.elevation):null;
    batchFacingButton.title=label?`Batch facing locked: AZ ${Math.round(label.azimuth)%360}° / EL ${Math.round(label.elevation)}° · click to unlock`:"Lock the current Desired viewing direction as batch AZ 0 / EL 0";
    batchFacingPreview.hidden=false;
    batchFacingPreview.disabled=!facing;
    batchFacingStatus.textContent=label?`Reference AZ ${Math.round(label.azimuth)%360}° / EL ${Math.round(label.elevation)}° = batch 0° / 0°`:(enabled?"Lock the current Desired view as batch 0° / 0°":"");
    batchFacingPreview.setAttribute("aria-pressed",String(Boolean(facing&&state.facingPreview)));
    batchFacingPreview.textContent=state.facingPreview?"Normal view":"Batch view";
    currentPanel.setVisible(enabled);desiredPanel.setVisible(enabled);frontLockButton.hidden=!enabled;facingButton.hidden=!enabled;desiredPane.hidden=!enabled;syncPanelVisibility(enabled);
    preview.setAttribute("aria-label",enabled?"Front reference — current pose editor":"Interactive perspective preview from selected camera");
    if(enabled){currentPanel.sync();desiredPanel.sync();}
  }
  function setPose(raw,enabled){
    closeContactSheet();
    if(enabled&&raw&&settings().batchGaze){const p=JSON.parse(raw);const o=p.valhalla_pose.anatomy_options??={};if(!o.batch_gaze)o.batch_gaze=settings().batchGaze;raw=JSON.stringify(p);}
    set(node,"pose_json",raw);set(node,"pose_enabled",enabled);set(node,"pose_auto",raw===node.properties.vmac_auto_desired);state.poseRaw=undefined;
    syncPose();node.graph?.incrementVersion?.();dirty(node);requestDraw();
  }
  function switchMode(){
    const enabled=Boolean(activePose()),from=enabled?"3d":"2d",to=enabled?"2d":"3d";
    const modes=node.properties.vmac_mode_sizes??={};
    if(state.viewsMounted&&!state.maximized)modes[from]=validNodeSize(node.size)??[...DEFAULT_NODE_SIZE];
    const priorSize=validNodeSize(node.size)??[...DEFAULT_NODE_SIZE];
    currentPanel.cancel();desiredPanel.cancel();cancelCameraDrag();
    if(!enabled){
      if(!node.properties.vmac_source_pose)commitSourcePose(sourcePose());
      const existing=storedPose(),pose=existing||desiredFromReference(sourcePose(),state.image),raw=JSON.stringify(pose);
      let initial=raw;
      if(!existing){const defaults=settings().generationDefaults;if(defaults&&!node._vmacConfigured){const o=pose.valhalla_pose.anatomy_options??={};o.projection_mode=defaults.projection||"orthographic";o.fov=defaults.fov??40;o.batch_gaze=defaults.gaze||"legacy";initial=JSON.stringify(pose);}node.properties.vmac_auto_desired=initial;}
      state.uxTab="pose";setPose(initial,true);
    }else{
      const lock=frontLock();
      if(lock){
        const p=releaseTargetOrbit(storedPose(),{azimuth:Number(lock.azimuth),elevation:Number(lock.elevation)},lock.session);
        set(node,"pose_json",JSON.stringify(p));state.poseRaw=undefined;
      }
      delete node.properties.vmac_front_lock;set(node,"pose_enabled",false);syncProfile();syncPose();refreshSource();node.graph?.incrementVersion?.();dirty(node);requestDraw();}
    requestDraw();
  }
  state.switchMode=switchMode;modeButton.addEventListener("click",switchMode);
  state.receiveDetection=message=>{
    if(message?.pose_detection_error?.[0]){
      state.detectionError=String(message.pose_detection_error[0]);state.detectionPending=false;
      currentPanel.setOverlay(false);requestDraw();return;
    }
    const raw=message?.pose_detection?.[0];
    if(!raw){if(message?.pose_detection_disconnected){state.detectionError=null;state.detectionPending=false;}return;}
    try{
      const packet=typeof raw==="string"?JSON.parse(raw):raw;
      const recovering=state.detectionError||state.detectionPending;
      const transition=receivePoseDetection(node.properties,val(node,"pose_json",""),packet);
      state.detectionError=null;state.detectionPending=false;
      if(recovering)currentPanel.setOverlay(true);
      if(!transition.changed)return;
      state.preservedDesired=transition.preservedDesired;
      currentPanel.cancel();currentPanel.setOverlay(true);state.sourcePoseRaw=undefined;state.sourcePose=null;
      currentPanel.clearHistory();
      if(transition.desiredRaw!==null){
        desiredPanel.cancel();
        if(transition.autoEnable&&!activePose()){
          const modes=node.properties.vmac_mode_sizes??={};
          modes["2d"]=validNodeSize(node.size)??[...DEFAULT_NODE_SIZE];
          setPose(transition.desiredRaw,true);
          if(state.viewsMounted&&!state.maximized){state.resizeEditor?.();}
        }else setPose(transition.desiredRaw,val(node,"pose_enabled",false)===true);
        desiredPanel.clearHistory();
      }
      node.graph?.incrementVersion?.();dirty(node);requestDraw();
    }catch(error){state.detectionError=error.message;currentPanel.setOverlay(false);requestDraw();}
  };
  const getProfile=()=>all.find(p=>p.name===val(node,"lora_profile",all[0].name))||all[0];
  const description=()=>String(val(node,"subject_description","")||"");
  const resolve=(p,a,e,f)=>resolveProfile(p,a,e,f,description());
  function syncDescription(){
    const p=getProfile(),show=state.maximized&&state.displayMode==="camera";descriptionRow.hidden=!show||!p.requires_subject_description;
    if(document.activeElement!==descriptionInput)descriptionInput.value=description();
    profileNote.hidden=true;maxProfile.title=(p.base_model?p.base_model+" — ":"")+(p.profile_note||"");
    profileNote.textContent=p.profile_note||"";
    profileNote.title=(p.base_model?p.base_model+" — ":"")+(p.profile_note||"");
  }
  function batchData(){
    try{const d=JSON.parse(val(node,"batch_angles","{}")||"{}");return d&&typeof d==="object"&&!Array.isArray(d)?d:{};}catch{return {};}
  }
  const HEIGHT_KEY="_valhalla_camera_height";
  function cameraHeight(){const h=batchData()[HEIGHT_KEY];return typeof h==="number"&&Number.isFinite(h)?clamp(h,-.35,.35):0;}
  function writeHeight(h){const data=batchData();if(h)data[HEIGHT_KEY]=clamp(h,-.35,.35);else delete data[HEIGHT_KEY];set(node,"batch_angles",JSON.stringify(data));state.exactKey=null;closeContactSheet();node.graph?.incrementVersion?.();dirty(node);requestDraw();}
  function batchEntries(p=getProfile()){
    const data=batchData(),list=data[p.id];if(!Array.isArray(list))return [];
    return list.filter(x=>x&&supportsPose(p,x.azimuth,x.elevation,x.framing));
  }
  const angleKey=x=>x.azimuth+"|"+x.elevation+"|"+x.framing;
  const BATCH_POSE_KEY="_valhalla_batch_poses";
  function batchPoseEntries(){const rows=batchData()[BATCH_POSE_KEY];return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==="string"):[];}
  function writeBatchPoses(rows){const seen=new Set(),data=batchData();data[BATCH_POSE_KEY]=rows.filter(r=>r&&typeof r.id==="string"&&!seen.has(r.id)&&seen.add(r.id)).map(r=>({id:r.id,name:String(r.name||r.id)}));if(!data[BATCH_POSE_KEY].length)delete data[BATCH_POSE_KEY];closeContactSheet();state.exactAngleKey=null;state.exactIndex=0;state.exactKey=null;set(node,"batch_angles",JSON.stringify(data));node.graph?.incrementVersion?.();dirty(node);renderBatch();requestDraw();}
  function batchFrameItems(angles=batchEntries()){const poses=batchPoseEntries(),views=angles.length?angles:[null];if(!poses.length)return views;return poses.flatMap((p,pi)=>views.map((e,ci)=>({...e,poseName:p.name||p.id,poseId:p.id,poseIndex:pi,cameraIndex:ci,defaultView:!e})));}
  function batchFrameLabel(e,i){return `${i+1} · ${e?.poseName?e.poseName+" · ":""}${e&&!e.defaultView?`AZ ${e.azimuth}° / EL ${e.elevation}°${e.framing?" · "+e.framing:""}`:"current camera"}`;}
  function syncBatchStats(angles=batchEntries().length){const rows=batchPoseEntries(),enabled=Boolean(activePose()),{cameras,poses,total}=effectiveBatchCounts(angles,rows.length),blocked=rows.length&&!enabled,over=rows.length&&total>512;const values=[String(cameras),String(poses),String(total)];const labels=[angles?"Camera angles":"Camera angles · current",rows.length?"Poses":enabled?"Poses · current Desired":"Poses · 2D reference",blocked||over?"Total images · blocked":"Total images"];values.forEach((v,i)=>{if(statValues[i].textContent!==v)statValues[i].textContent=v;if(statLabels[i].textContent!==labels[i])statLabels[i].textContent=labels[i];});launcherStats.dataset.warning=String(Boolean(blocked||over||total>64));launcherStats.title=blocked?"Enable 3D or clear Batch poses":over?"Maximum 512 frames in a pose batch":`${angles} selected camera angles · ${rows.length} selected library poses. Zero selections use the current generation camera or current Desired (or reference in 2D). One image per plan item; downstream settings may generate more.`;}
  function syncBatchPoseList(){const rows=batchPoseEntries(),enabled=Boolean(activePose());pickPoses.disabled=!enabled;clearPoses.disabled=!rows.length;const signature=JSON.stringify(rows);if(batchPoseList.dataset.rows!==signature){batchPoseList.dataset.rows=signature;batchPoseList.replaceChildren();rows.forEach((r,i)=>{const chip=element("div","vmac-batch-pose-item"),name=element("span",null,`${i+1}. ${r.name||r.id}`);name.title=r.name||r.id;chip.append(name);for(const [label,action,disabled] of [["↑",()=>{const a=batchPoseEntries();[a[i-1],a[i]]=[a[i],a[i-1]];writeBatchPoses(a);},i===0],["↓",()=>{const a=batchPoseEntries();[a[i+1],a[i]]=[a[i],a[i+1]];writeBatchPoses(a);},i===rows.length-1],["×",()=>writeBatchPoses(batchPoseEntries().filter(x=>x.id!==r.id)),false]]){const b=element("button",null,label);b.type="button";b.disabled=disabled;b.title=label==="↑"?"Move earlier":label==="↓"?"Move later":"Remove pose";b.setAttribute("aria-label",b.title+": "+(r.name||r.id));b.addEventListener("click",action);chip.append(b);}batchPoseList.append(chip);});}const n=Math.max(1,batchEntries().length)*Math.max(1,rows.length);const hint=!enabled?(rows.length?"Enable 3D to run these poses, or clear them.":"Enable 3D to select library poses."):rows.length?`${rows.length} poses × ${Math.max(1,batchEntries().length)} camera angles = ${n} images. Pose order first; camera order second. ${n>512?"Reduce to 512 or fewer frames.":n>64?"Large batch: check RAM and VRAM.":"Shared camera and output settings; saved geometry stays unchanged."}`:"No library poses selected: use current Desired. Choose saved poses or presets to build a batch.";if(batchPoseHint.textContent!==hint)batchPoseHint.textContent=hint;}

  function writeBatch(p,entries){
    closeContactSheet();
    const data=batchData(),seen=new Set();
    data[p.id]=entries.filter(x=>{if(!supportsPose(p,x.azimuth,x.elevation,x.framing))return false;const k=angleKey(x);if(seen.has(k))return false;seen.add(k);return true;});
    // With no explicit batch, return to the committed generation camera.
    // Inspection-only angles never silently become generation settings.
    if(batchEntries(p).length&&!data[p.id].length){
      state.facingPreview=null;state.retainedLook=null;
      state.overviewAz=Number(val(node,"azimuth",0));state.overviewEl=Number(val(node,"elevation",0));
    }else if(data[p.id].length)state.retainedLook=null;
    set(node,"batch_angles",JSON.stringify(data));dirty(node);renderBatch();requestDraw();
  }
  function activateBatchAngle(p,entry){
    state.exactAngleKey=angleKey(entry);state.exactIndex=Math.max(0,batchEntries(p).findIndex(e=>angleKey(e)===state.exactAngleKey));
    if(activePose()&&batchFacing()){
      state.facingPreview={azimuth:entry.azimuth,elevation:entry.elevation};
      requestDraw();return;
    }
    if(frontLock())return;
    if(!supportsPose(p,entry.azimuth,entry.elevation,entry.framing))return;
    // Explicitly selected cells are exact LoRA poses, even with free-drag
    // snapping disabled. The inspection camera also jumps to this view.
    state.draft=null;state.retainedLook=null;
    set(node,"azimuth",entry.azimuth);set(node,"elevation",entry.elevation);
    set(node,"framing",entry.framing);
    state.overviewAz=entry.azimuth;state.overviewEl=entry.elevation;
    dirty(node);requestDraw();
  }
  function toggleAngle(p,entry){
    const entries=batchEntries(p),key=angleKey(entry),at=entries.findIndex(x=>angleKey(x)===key);
    if(at>=0){
      // Removing a pose (even the current or final pose) never moves either
      // viewer or changes the active prompt, framing, zoom or pivot.
      entries.splice(at,1);
    }else{
      entries.push(entry);
      activateBatchAngle(p,entry);
    }
    writeBatch(p,entries);
  }
  function paintBatchSelection(entries){
    const selected=new Set(entries.map(angleKey));
    for(const row of state.batchGrid)for(const cell of row){
      const marked=cell.legal&&selected.has(angleKey(cell.entry));
      cell.button.setAttribute("aria-pressed",String(marked));
      cell.button.textContent=cell.legal?(marked?"✓":"·"):"—";
    }
  }
  function endBatchCapture(d){
    // Clear the state first: releasing capture can itself dispatch
    // lostpointercapture. It must not undo a committed gesture.
    state.batchDrag=null;
    if(matrix.hasPointerCapture?.(d.pointerId))matrix.releasePointerCapture?.(d.pointerId);
  }
  function cancelBatchDrag(repaint=true){
    const d=state.batchDrag;if(!d)return;
    endBatchCapture(d);
    if(repaint){
      paintBatchSelection(batchEntries());
      const count=batchEntries().length;
      batchCount.textContent=count?count+" generations":"1 generation (current)";
    }
  }
  state.cancelBatchDrag=cancelBatchDrag;
  function previewRange(d){
    d.result=batchRangeSelection(d.profile,d.original,d.framing,d.start,d.end,d.selecting);
    paintBatchSelection(d.result.entries);
    // Preview only: neither the serialized batch nor the view/prompt changes.
    batchCount.textContent=d.result.entries.length+" selected (preview)";
  }
  function startBatchDrag(e,p,entry,row,col){
    if(e.button!==0||e.isPrimary===false||state.batchDrag||state.drag)return;
    if(!supportsPose(p,entry.azimuth,entry.elevation,entry.framing))return;
    e.preventDefault();e.stopPropagation();
    e.currentTarget?.focus?.({preventScroll:true});
    const original=batchEntries(p),start={row,col};
    const selecting=!original.some(x=>angleKey(x)===angleKey(entry));
    const d={pointerId:e.pointerId,profile:p,framing:entry.framing,original,start,end:start,selecting,result:null};
    state.batchDrag=d;
    matrix.setPointerCapture?.(e.pointerId);
    // A click is a one-cell range; capture keeps the rectangle active across
    // cell boundaries, table gaps, and release outside the matrix.
    previewRange(d);
  }
  function batchCellAt(x,y){
    const grid=state.batchGrid;
    if(!grid.length||!grid[0].length||!Number.isFinite(x)||!Number.isFinite(y))return null;
    // Read CSS-pixel rectangles, rather than offsetX/Y or event.target.
    // ComfyUI scales DOM widgets and capture retargets events to the table.
    const nearest=(items,coordinate,axis)=>{
      let index=0,best=Infinity;
      items.forEach((item,i)=>{
        const r=item.button.getBoundingClientRect();
        const center=axis==="x"?r.left+r.width/2:r.top+r.height/2;
        const distance=Math.abs(coordinate-center);
        if(distance<best){best=distance;index=i;}
      });
      return index;
    };
    return {row:nearest(grid.map(row=>row[0]),y,"y"),col:nearest(grid[0],x,"x")};
  }
  function moveBatchDrag(e){
    const d=state.batchDrag;if(!d||d.pointerId!==e.pointerId)return;
    e.preventDefault();e.stopPropagation();
    const end=batchCellAt(e.clientX,e.clientY);
    if(end&&(end.row!==d.end.row||end.col!==d.end.col)){d.end=end;previewRange(d);}
  }
  function finishBatchDrag(e){
    const d=state.batchDrag;if(!d||d.pointerId!==e.pointerId)return;
    moveBatchDrag(e);
    endBatchCapture(d);
    const result=d.result;
    // Exactly one serialized write and at most one camera jump per gesture.
    // A removal range never modifies the active pose or inspection view.
    if(result.lastAdded)activateBatchAngle(d.profile,result.lastAdded);
    writeBatch(d.profile,result.entries);
  }
  matrix.addEventListener("pointermove",moveBatchDrag);
  matrix.addEventListener("pointerup",finishBatchDrag);
  for(const event of ["pointercancel","lostpointercapture"]){
    matrix.addEventListener(event,e=>{
      if(e.pointerId===state.batchDrag?.pointerId)cancelBatchDrag();
    });
  }
  // A keyboard activation still toggles one cell. Escape cancels a pending
  // range if focus is in the editor, without serializing a partial selection.
  function bindEditorEvents(surface){
    surface.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&state.batchDrag){e.preventDefault();e.stopPropagation();cancelBatchDrag();}
      // Do not hand editor keyboard events to the graph underneath the modal.
      if(surface!==root)e.stopPropagation();
    });
    surface.addEventListener("pointerdown",e=>e.stopPropagation());
    surface.addEventListener("mousedown",e=>e.stopPropagation());
    surface.addEventListener("wheel",e=>e.stopPropagation(),{passive:true});
  }
  bindEditorEvents(root);
  function renderBatch(){
    cancelBatchDrag(false);
    const p=getProfile(),entries=batchEntries(p),count=entries.length;
    batchToggle.textContent="Batch angles · "+count;
    batchToggle.setAttribute("aria-pressed",String(state.maximized&&state.batchOpen));
    batchCount.textContent=count?count+" camera angles":"1 current camera angle";
    syncBatchStats(count);syncBatchPoseList();
    if(!state.batchOpen||!state.maximized)return;
    const active=state.batchFrameByProfile[p.id]||val(node,"framing",p.default_framing);
    const key=Object.hasOwn(p.framing,active)?active:p.default_framing;
    state.batchFrameByProfile[p.id]=key;
    if(batchFrame.dataset.profile!==p.id){
      batchFrame.replaceChildren(...Object.entries(p.framing).map(([k,f])=>{const o=element("option",null,f.label);o.value=k;return o;}));batchFrame.dataset.profile=p.id;
    }
    batchFrame.value=key;
    const selected=new Set(entries.map(angleKey)),angles=Object.keys(p.azimuth).map(Number).sort((a,b)=>a-b);
    const elevations=Object.keys(p.elevation).map(Number).sort((a,b)=>a-b),head=element("tr");
    head.append(element("th",null,batchFacing()?"REL EL / AZ":"EL / AZ"));
    for(const a of angles)head.append(element("th",null,a+"°"));
    const rows=[head],grid=[];
    for(const [r,e] of elevations.entries()){
      const row=element("tr"),cells=[];row.append(element("th",null,e+"°"));
      for(const [c,a] of angles.entries()){
        const td=element("td"),entry={azimuth:a,elevation:e,framing:key};
        const legal=supportsPose(p,a,e,key),marked=legal&&selected.has(angleKey(entry)),b=element("button",null,legal?(marked?"✓":"·"):"—");b.type="button";b.disabled=!legal;
        b.setAttribute("aria-pressed",String(marked));b.setAttribute("aria-label",a+"° azimuth, "+e+"° elevation, "+p.framing[key].label);
        b.title=legal?resolve(p,a,e,key).prompt:"Not documented for this LoRA / framing";
        if(legal){
          b.addEventListener("pointerdown",event=>startBatchDrag(event,p,entry,r,c));
          // Pointer gestures commit on pointerup. Do not toggle a second
          // time if the browser also dispatches a compatibility click.
          b.addEventListener("click",event=>{if(!event.detail&&!state.batchDrag)toggleAngle(p,entry);});
        }
        cells.push({entry,legal,button:b});td.append(b);row.append(td);
      }
      grid.push(cells);rows.push(row);
    }
    state.batchGrid=grid;
    matrix.replaceChildren(...rows);
  }
  function syncProfile(forceSnap=false){
    restoreLock();
    const p=getProfile(),res=resolve(p,val(node,"azimuth",0),val(node,"elevation",0),val(node,"framing",p.default_framing));
    // Important: only show legal framing options for this profile.
    const fw=widget(node,"framing");
    if(fw){fw.options??={};fw.options.values=Object.keys(p.framing);fw.value=res.framing;}
    const ew=widget(node,"elevation");if(ew){ew.options??={};const keys=activePose()?[-90,90]:Object.keys(p.elevation).map(Number);ew.options.min=Math.min(...keys);ew.options.max=Math.max(...keys);}
    if(activePose())return p;
    if(forceSnap||val(node,"snap_to_lora",true)){set(node,"azimuth",res.azimuth);set(node,"elevation",res.elevation);}
    else {set(node,"elevation",clamp(Number(val(node,"elevation",0)),Math.min(...Object.keys(p.elevation).map(Number)),Math.max(...Object.keys(p.elevation).map(Number))));}
    return p;
  }
  function syncSteps(){
    const p=getProfile(),r=suggestedSteps(p,repairStepsWidget(node));
    // Don't interrupt an in-progress numeric edit while the viewport redraws.
    if(document.activeElement!==stepsInput)stepsInput.value=String(r.value);
    stepsInput.title="Profile default: "+r.default+(p.suggested_steps_note?" — "+p.suggested_steps_note:"");
    stepsReset.disabled=!r.overridden;stepsReset.textContent=r.overridden?"Reset":"Auto";
  }
  function draw(){
    state.raf=0;if(state.disposed)return;
    const frozen=restoreLock();
    const p=getProfile();syncPoseFormatButton();if(state.maximized)maxProfile.value=p.name;const draft=(!frozen&&state.draft)||{azimuth:Number(val(node,"azimuth",0)),elevation:Number(val(node,"elevation",0))};
    const activeCamera=frozen?targetCamera(frozen,state.targetDraft||storedPose()):draft;
    const resolved=resolve(p,draft.azimuth,draft.elevation,val(node,"framing",p.default_framing));
    const curFrame=resolved.framing;
    if(frame.dataset.profile!==p.id){frame.replaceChildren(...Object.entries(p.framing).map(([k,f])=>{const o=element("option",null,f.label);o.value=k;return o;}));frame.dataset.profile=p.id;}
    frame.value=curFrame;az.textContent="AZ "+resolved.azimuth+"°"+(Math.round(draft.azimuth)!==resolved.azimuth?" (snap)":"");el.textContent="EL "+resolved.elevation+"°"+(Math.round(draft.elevation)!==resolved.elevation?" (snap)":"");
    syncSteps();syncDescription();
    const batch=batchEntries(p),batchMode=batch.length>0;syncBatchStats(batch.length);syncBatchPoseList();
    const prefs=settings(),locked=batchMode&&prefs.orbitLocked===true;
    orbitLockLabel.hidden=!batchMode;orbitLock.checked=prefs.orbitLocked===true;
    orbitPane.dataset.orbitLocked=String(locked);
    orbitLabel.textContent=batchMode?(locked?"ORBIT BATCH VIEW • locked / wheel zoom":"ORBIT BATCH VIEW • linked rotation / wheel zoom"):"ORBIT • drag camera / wheel zoom";
    lookLabel.textContent=batchMode?(locked?"CAMERA LOOK • independent rotation / wheel zoom":"CAMERA LOOK • linked rotation / wheel zoom"):state.retainedLook?"CAMERA LOOK • retained inspection / drag camera":"CAMERA LOOK • drag camera / wheel zoom";
    viewHint.textContent=batchMode
      ?(locked?"Orbit rotation locked at home. Drag Camera Look to inspect independently; wheel zooms each viewport independently.":"Drag either view to rotate both together. Batch cameras and prompt stay fixed; wheel zooms each viewport independently.")
      :state.retainedLook
        ?"Last inspection view retained. Drag to choose a new camera angle or Reset camera to restore the default."
        :"Wheel zooms each viewport independently. Drag camera in either view; Alt-drag inspects. Framing only changes the prompt.";
    const pose=activePose();
    syncPose();
    if(pose){az.textContent="AZ "+Math.round(activeCamera.azimuth)+"°";el.textContent="EL "+Math.round(activeCamera.elevation)+"°";az.title=el.title=(frozen?"Active target camera · Front prompt locked at ":"Prompt resolves to ")+"AZ "+resolved.azimuth+"° / EL "+resolved.elevation+"°";}
    else{az.title=el.title="LoRA-supported prompt angle";}
    const pivotX=Number(val(node,"pivot_x",.5)),pivotY=Number(val(node,"pivot_y",.5)),heightOffset=cameraHeight();
    if(document.activeElement!==heightInput)heightInput.value=String(Math.round(heightOffset*100));
    if(document.activeElement!==aimInput)aimInput.value=String(Math.round((1-pivotY)*100));
    heightValue.textContent=heightInput.value+"%";aimValue.textContent=aimInput.value+"%";
    sheetButton.hidden=!state.sheetMode;sheetButton.disabled=!mappingSource();
    if(mappingSource()&&state.sheetRaw!==mappingRaw())updateSheetFront();
    if(syncReferenceViews()){
      // First mount must be laid out before canvas dimensions are read.
      requestDraw();return;
    }
    if(!state.viewsMounted){
      viewHint.textContent=referenceConnected(node)?"Waiting for a reference image.":"Connect an IMAGE or character sheet.";
      state.info=null;return;
    }
    // Only batch inspection changes the center crop. Match the actual
    // schematic viewer, including its fixed home angle while orbit-locked.
    // Front Lock locks Current/target generation, not overview inspection.
    const orbitSheetAz=batchMode?(!frozen&&locked?ORBIT_HOME.azimuth:state.overviewAz):0;
    const sheetOrbit=sheetView(orbitSheetAz);
    if(sheetOrbit){
      sheetButton.textContent=state.viewsInput?"Views · "+Object.keys(state.sheetConfig.assignments).length+"/6":"Masks · "+Object.keys(state.sheetConfig.masks).length+"/6";
      const detection=state.sheetFacingDetection;
      sheetButton.title=state.viewsInput?"Assign individual images to camera viewpoints":state.sheetConfig.facing_mode==="manual"?"Manually configured side direction · edit masks":detection?"Auto detected: original profile nose "+detection.nose+" · edit masks":"Auto direction uncertain · check the actual profile nose in Masks";
    }
    const lookAz=frozen?.frontAz??(batchMode?state.overviewAz:state.retainedLook?.azimuth??draft.azimuth);
    const sheetLook=sheetView(lookAz);
    if(sheetOrbit){
      orbitLabel.textContent+=batchMode?" · "+sheetOrbit.label+(locked&&!frozen?" (locked)":" · sheet view"):" · Front reference (fixed)";
      if(!pose)lookLabel.textContent+=" · "+sheetLook.label;
    }
    if(!pose){
      orbitHead.title.textContent=batchMode?"ORBIT BATCH · "+batch.length+(sheetOrbit?" · "+sheetOrbit.label.toUpperCase():""):sheetOrbit?"ORBIT · FRONT":"ORBIT VIEW";
      const lookEl=batchMode?state.overviewEl:state.retainedLook?.elevation??draft.elevation;
      const side=Math.abs(lookEl)>=89.99?(lookEl<0?"BOTTOM · EDGE":"TOP · EDGE"):Math.abs(Math.cos(lookAz*Math.PI/180))<1e-6?"SIDE · EDGE":Math.cos(lookAz*Math.PI/180)<0?"BACK · MIRRORED":"FRONT";
      lookHead.title.textContent=sheetLook?"SHEET · "+sheetLook.label.toUpperCase():side;
    }
    if(pose){
      orbitHead.title.textContent=(frozen?"ORBIT VIEW · FRONT LOCKED":batchMode?"ORBIT BATCH · "+batch.length:"ORBIT VIEW")+(batchMode&&sheetOrbit?" · "+sheetOrbit.label.toUpperCase():"");
      // Current and Desired use the actual inspection camera (or the
      // independent Orbit when Front is locked). Only the Desired title
      // describes the apparent inverse rotation.
      const currentAz=frozen?.frontAz??(batchMode?state.overviewAz:state.retainedLook?.azimuth??draft.azimuth);
      const currentEl=frozen?.frontEl??(batchMode?state.overviewEl:state.retainedLook?.elevation??draft.elevation);
      const worldAz=frozen?activeCamera.azimuth:currentAz,worldEl=frozen?activeCamera.elevation:currentEl;
      state.absoluteDesiredView={azimuth:worldAz,elevation:worldEl};
      batchFacingButton.disabled=false;
      if(!batchFacing()){
        const live=desiredDisplayAngles(worldAz,worldEl);
        batchFacingStatus.textContent=`Desired AZ ${Math.round(live.azimuth)%360}° / EL ${Math.round(live.elevation)}° · lock as batch 0° / 0°`;
      }
      const facing=batchFacing(),relative=facing&&state.facingPreview;
      const viewBasis=relative?relativeCameraBasis(facing,relative.azimuth,relative.elevation):null;
      const {azimuth:desiredAz,elevation:desiredEl}=desiredDisplayAngles(worldAz,worldEl);
      desiredHead.title.textContent="DESIRED · AZ "+(Math.round(desiredAz)%360)+"° / EL "+Math.round(desiredEl)+"°";
      if(facing){
        const base=desiredDisplayAngles(facing.azimuth,facing.elevation);
        desiredHead.title.textContent=(relative?`BATCH · AZ ${Math.round(relative.azimuth)%360}° / EL ${Math.round(relative.elevation)}°`:desiredHead.title.textContent)+` · BASE ${Math.round(base.azimuth)%360}° / ${Math.round(base.elevation)}°`;
      }
      lookHead.title.textContent="FRONT · CURRENT POSE · AZ "+Math.round(currentAz)+"° / EL "+Math.round(currentEl)+"°";
      lookHead.title.title=detectionStatus();
      if(frozen)lookHead.title.textContent="FRONT · LOCKED · AZ "+Math.round(currentAz)+"° / EL "+Math.round(currentEl)+"°";
      lookLabel.title=detectionStatus()+" · "+currentPanel.getStatus();
      desiredLabel.title=desiredPanel.getStatus();
      lookLabel.textContent=batchMode?"CURRENT • batch inspection / edit pose":"CURRENT • drag empty space: camera / drag joint: edit";
      desiredLabel.textContent=batchMode&&!frozen?"DESIRED • batch inspection / edit pose":"DESIRED • camera view / drag joint: edit";
      if(frozen){
        orbitLabel.textContent="ORBIT • drag camera · Shift-drag roll · LOCK = Front"+(sheetOrbit?batchMode?" · "+sheetOrbit.label:" · fixed reference":"");
        lookLabel.textContent="CURRENT • camera + prompt locked";
        orbitLockLabel.hidden=true;
        orbitPane.dataset.orbitLocked="false";
      }
      viewHint.textContent="Ctrl+click: toggle points · Ctrl+right-click: select branch to ends · drag highlighted selection · drag the gold focus dot to move the aim; use Camera height offset for physical height · Esc clears · Shift-click: region · empty drag: camera · right-drag: connect · wheel: zoom · Ctrl+Z undo · ⋯ options";
      if(batchMode&&!frozen)viewHint.textContent="Batch inspection: drag empty space in any pane to rotate the linked views; saved batch angles and prompt stay fixed. "+viewHint.textContent;
      if(frozen)viewHint.textContent="Front and prompt locked · translucent LOCK camera marks Front · drag Orbit or empty Desired to orbit the target · Shift-drag Orbit rolls target · Alt-drag inspects · Ctrl+click / Ctrl+right-click select pose points";
      else if(!batchMode&&(draft.azimuth!==resolved.azimuth||draft.elevation!==resolved.elevation))viewHint.textContent="Free camera: AZ "+Math.round(draft.azimuth)+"° / EL "+Math.round(draft.elevation)+"° · LoRA prompt: AZ "+resolved.azimuth+"° / EL "+resolved.elevation+"° · Lock Front to move the target camera independently. Ctrl+click / Ctrl+right-click select pose points.";
      if(sheetLook){
        lookHead.title.textContent=(frozen?"LOCKED · ":"CURRENT · ")+sheetLook.label+" · AZ "+Math.round(currentAz)+"° / EL "+Math.round(currentEl)+"°";
        lookLabel.textContent+=" · "+sheetLook.label;
      }
      syncFacingButton(sheetLook);
      if(prefs.hiddenFront!==true)currentPanel.draw({image:sheetLook?.image??state.image,sheetReference:Boolean(sheetLook),sheetAz:sheetLook?sheetPoseAzimuth(sheetLook,node.properties[facingProperty()]):null,az:currentAz,el:currentEl,pivotX,pivotY,mirror:prefs.mirror,backOpacity:prefs.backOpacity,sketch:prefs.sketch,sketchProfiles:prefs.sketchProfiles,grid:prefs.grid,axes:prefs.axes,labels:prefs.labels});
      const exact=drawExact(pose,batch,prefs);
      if(exact){desiredHead.title.textContent="OUTPUT PREVIEW · BATCH "+((state.exactIndexActual||0)+1);desiredLabel.textContent=representation.value==="combined"?"Actual conditioning image · click Edit pose to resume":"Inspection only · selected output unchanged";}
      const lockedWidths=pose.valhalla_pose.anatomy_options?.locked_widths;
      const desiredSketchProfiles=pose.valhalla_pose.anatomy_options?.volume_reference&&lockedWidths?{...prefs.sketchProfiles,...Object.fromEntries(lockedWidths.map((width,i)=>[i,{...prefs.sketchProfiles?.[i],width}]))}:prefs.sketchProfiles;
      if(!exact&&prefs.hiddenDesired!==true)desiredPanel.draw({anatomyValidation:prefs.anatomyValidation!==false,az:relative?relative.azimuth:worldAz,el:relative?relative.elevation:worldEl,viewBasis,fixedWorldGuides:true,pivotX,pivotY,cameraHeight:heightOffset,poseOverride:state.targetDraft,depthShading:prefs.depthShading!==false,mirror:prefs.mirror,backOpacity:prefs.backOpacity,sketch:prefs.sketch,sketchProfiles:desiredSketchProfiles,grid:prefs.grid,axes:prefs.axes,labels:prefs.labels});
    }
    uxStatus.title=viewHint.textContent;for(const {header} of panes)header.title.title=header.title.textContent+(pose&&header===lookHead?" · "+detectionStatus():"");
    state.info=renderCameraViews(overview,preview,{image:state.image,sheetView:sheetOrbit,sheetLook,inlineSource:Boolean(pose),headerLabels:true,hideOverview:prefs.hiddenOrbit===true,hidePreview:prefs.hiddenFront===true,profile:p,batch,batchFacing:pose?batchFacing():null,retainedLook:state.retainedLook,frontLocked:Boolean(frozen),lockedCamera:frozen?{azimuth:frozen.frontAz,elevation:frozen.frontEl}:null,azimuth:activeCamera.azimuth,elevation:activeCamera.elevation,pivotX,pivotY,cameraHeight:heightOffset,settings:settings(),overviewAz:state.overviewAz,overviewEl:state.overviewEl,orbitZoom:settings().orbitZoom,lookZoom:settings().lookZoom});
  }
  function requestDraw(){if(!state.raf&&!state.disposed)state.raf=requestAnimationFrame(draw);}
  orbitLock.addEventListener("change",()=>{
    settings().orbitLocked=orbitLock.checked;
    dirty(node);requestDraw();
  });
  function commit(a,e){
    if(frontLock()){state.draft=null;requestDraw();return;}
    const p=getProfile(),res=resolve(p,a,e,val(node,"framing",p.default_framing));
    const es=activePose()?[-90,90]:Object.keys(p.elevation).map(Number);
    const snap=!activePose()&&val(node,"snap_to_lora",true);
    set(node,"azimuth",snap?res.azimuth:Math.round(wrap(a))%360);
    set(node,"elevation",snap?res.elevation:Math.round(clamp(e,Math.min(...es),Math.max(...es))));
    state.draft=null;state.retainedLook=null;dirty(node);requestDraw();
  }
  function changeFrame(key){if(frontLock())return;const p=getProfile();if(p.framing[key]){set(node,"framing",key);if(p.pose_prompts&&val(node,"snap_to_lora",true))commit(val(node,"azimuth",0),val(node,"elevation",0));else{dirty(node);requestDraw();}}}
  function setImage(url,label,kind,load){
    if(!url){disposeSheetEditor();state.batchViewImages=null;state.batchViewCacheSource=null;state.sheetRaw=undefined;state.sheetImage=null;state.sheetFacingImage=null;state.sheetFacingDetection=null;state.sheetCache.clear();state.image=null;state.imageURL=null;state.sourceKind=null;state.loadingSource=false;state.token++;status.textContent="Connect IMAGE, character_sheet or character_views";syncReferenceViews();requestDraw();return;}
    if(state.imageURL===url&&(state.image||state.sheetImage||state.loadingSource))return;
    disposeSheetEditor();state.batchViewImages=null;state.batchViewCacheSource=null;state.sheetRaw=undefined;state.sheetImage=null;state.sheetFacingImage=null;state.sheetFacingDetection=null;state.sheetCache.clear();
    const token=++state.token;state.imageURL=url;state.sourceKind=kind;state.image=null;state.loadingSource=true;
    status.textContent="Loading source…";syncReferenceViews();requestDraw();
    const loaded=image=>{if(token!==state.token||state.disposed)return;state.loadingSource=false;if(state.sheetMode){state.sheetImage=image;updateSheetFront();}else state.image=image;if(!node.properties.vmac_source_pose)state.sourcePose=null;status.textContent=(state.sheetMode?"Character sheet · ":"")+label+" · "+image.naturalWidth+" × "+image.naturalHeight;syncReferenceViews();state.scheduleLayoutRefresh?.();requestDraw();};
    const failed=()=>{if(token!==state.token||state.disposed)return;state.loadingSource=false;state.imageURL=null;state.sourceKind=null;status.textContent="Preview unavailable — run this node";syncReferenceViews();requestDraw();};
    if(load)Promise.resolve().then(load).then(loaded,failed);
    else{const im=new Image();im.onload=()=>loaded(im);im.onerror=failed;im.src=url;}
  }
  function setBatchPreviews(metas){
    if(!state.viewsInput||![4,6].includes(metas?.length))return;
    const urls=metas.map(imageURL);
    if(urls.some(url=>!url))return;
    const key="views:"+JSON.stringify(urls);
    if(state.imageURL===key&&(state.batchViewImages||state.loadingSource))return;
    disposeSheetEditor();state.sheetImage=null;state.sheetRaw=undefined;state.batchViewImages=null;
    state.batchViewCacheSource=null;state.sheetCache.clear();state.image=null;state.sheetEditing=false;
    const token=++state.token;state.imageURL=key;state.sourceKind="executed";state.loadingSource=true;
    status.textContent="Loading character views…";syncReferenceViews();requestDraw();
    Promise.all(urls.map(url=>new Promise((resolve,reject)=>{
      const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=url;
    }))).then(images=>{
      if(token!==state.token||state.disposed||!state.viewsInput)return;
      state.loadingSource=false;state.batchViewImages=images;
      updateSheetFront();status.textContent="Character views · "+images.length+" images · "+images[0].naturalWidth+" × "+images[0].naturalHeight;
      syncReferenceViews();state.scheduleLayoutRefresh?.();requestDraw();
    }).catch(()=>{
      if(token!==state.token||state.disposed)return;
      state.loadingSource=false;state.imageURL=null;state.sourceKind=null;
      status.textContent="Character views unavailable — run this node again";syncReferenceViews();requestDraw();
    });
  }
  function refreshSource(){
    updateSheetMode();
    const source=inputSource(node),upstream=sourceNode(node);
    checkSheetSource(source,upstream);
    if(detectorLinked()&&node.properties.vmac_detected_signature&&state.lastExecSource&&source?.url!==state.lastExecSource){
      state.detectionPending=true;currentPanel.setOverlay(false);
    }
    if(upstream!==state.lastUpstreamNode&&state.lastUpstreamNode!=null){state.lastExecSource=null;setImage(null);}
    state.lastUpstreamNode=upstream;state.lastUpstream=source?.url;
    if(source){if(state.sourceKind!=="executed"||state.lastExecSource!==source.url)setImage(source.url,source.label,"upstream",source.load);}
    else if(!upstream||upstream._valhallaLocal&&(!val(upstream,"image","")||String(val(upstream,"image","")).startsWith("(select")))setImage(null);
    else if(!state.image&&!mappingSource()){status.textContent="Run node once to receive the actual IMAGE";requestDraw();}
    else status.textContent="Last executed IMAGE · run again to refresh";
  }
  state.refreshSource=refreshSource;state.setImage=setImage;state.setBatchPreviews=setBatchPreviews;state.requestDraw=requestDraw;
  function alignInspectionToActive(){
    state.retainedLook=null;
    if(batchEntries().length){state.overviewAz=Number(val(node,"azimuth",0));state.overviewEl=Number(val(node,"elevation",0));}
  }
  state.sync=()=>{state.activeStepsProfile=getProfile().id;syncProfile();alignInspectionToActive();syncSteps();syncDescription();syncPose();for(const [k,i] of Object.entries(optionInputs))i.checked=settings()[k];snapInput.checked=settings().poseSnap!==false;snapInput.disabled=!settings().grid;opacity.value=String(Math.round(settings().backOpacity*100));syncSensitivity();renderBatch();requestDraw();};
  function position(e,cv){const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*(cv.clientWidth||r.width)/Math.max(1,r.width),(e.clientY-r.top)*(cv.clientHeight||r.height)/Math.max(1,r.height)];}
  function onPointerDown(e){
    if((e.button!==0&&e.button!==1)||state.drag)return false;e.preventDefault();e.stopPropagation();
    const cv=e.currentTarget,p=position(e,cv);
    const batchMode=batchEntries().length>0;
    const pivotHit=cv===overview&&state.info?.pivotScreen&&Math.hypot(p[0]-state.info.pivotScreen[0],p[1]-state.info.pivotScreen[1])<12;
    if(pivotHit&&!e.altKey&&e.button===0){
      const top=state.info.pivotTop,bottom=state.info.pivotBottom,axis=top&&bottom?[bottom[0]-top[0],bottom[1]-top[1]]:null;
      if(!axis||Math.hypot(...axis)<8)return false;
      state.drag={mode:"pivot",canvas:cv,pointerId:e.pointerId,x:e.clientX,y:e.clientY,pointerStart:p,startPivotY:Number(val(node,"pivot_y",.5)),axis};
      cv.setPointerCapture?.(e.pointerId);
      return true;
    }
    if(cv===desiredCanvas&&batchFacing()&&state.facingPreview){
      state.drag={mode:"facing-inspect",canvas:cv,pointerId:e.pointerId,x:e.clientX,y:e.clientY,from:{...state.facingPreview},sensitivity:settings().orbitSensitivity};
      cv.setPointerCapture?.(e.pointerId);return true;
    }
    const frozen=frontLock(),targetOnly=Boolean(frozen&&(cv===overview||cv===desiredCanvas)&&e.button===0&&!e.altKey);
    if(frozen&&cv===preview)return false;
    if(!frozen&&batchMode&&cv===overview&&settings().orbitLocked===true)return false;
    let mode=targetOnly?"target-rotate":frozen?"inspect":batchMode?"batch-inspect":e.altKey||e.button===1?"inspect":"orbit";
    let targetAxis=null;
    const sensitivityValue=settings().orbitSensitivity;
    if(cv===overview&&(mode==="orbit"||targetOnly&&!e.shiftKey)){
      const keys=sensitivityValue===100?["az","el"]:["camera","az","el"].sort((a,b)=>{
        const dist=k=>{const q=state.info?.handles?.[k];return q?Math.hypot(p[0]-q[0],p[1]-q[1]):Infinity;};
        return dist(a)-dist(b);
      });
      for(const key of keys){const q=state.info?.handles?.[key];if(q&&Math.hypot(p[0]-q[0],p[1]-q[1])<13){if(key!=="camera"){if(targetOnly)targetAxis=key;else mode=key;}break;}}
    }
    const retained=cv!==overview&&mode==="orbit"?state.retainedLook:null;
    state.drag={mode,canvas:cv,pointerId:e.pointerId,x:e.clientX,y:e.clientY,azimuth:retained?.azimuth??Number(val(node,"azimuth",0)),elevation:retained?.elevation??Number(val(node,"elevation",0)),oaz:state.overviewAz,oel:state.overviewEl};
    if(targetOnly){
      const lock=restoreLock(),d=state.drag;
      d.original=storedPose();d.roll=Boolean(e.shiftKey);d.axis=targetAxis;
      d.from=targetCamera(lock,d.original);d.session=lock.session;
    }
    const d=state.drag;
    d.sensitivity=sensitivityValue;
    // The perspective camera marker is only present in the Orbit pane.
    // Store its projection at pointer-down, so redraws cannot change the
    // reference point or the near/far hemisphere during the gesture.
    if(cv===overview&&d.sensitivity<100&&state.info?.handles?.camera&&
       (["orbit","az","el"].includes(mode)||targetOnly&&!d.roll)){
      d.direct=beginOrbitDrag(state.info,targetOnly?d.from:{azimuth:d.azimuth,elevation:d.elevation},targetOnly?d.axis:mode==="az"||mode==="el"?mode:null);
      d.pointerStart=p;
    }
    cv.setPointerCapture?.(e.pointerId);
    return true;
  }
  function onPointerMove(e){
    if(!state.drag||state.drag.canvas!==e.currentTarget||state.drag.pointerId!==e.pointerId)return;e.preventDefault();e.stopPropagation();
    const d=state.drag,dx=e.clientX-d.x,dy=e.clientY-d.y,p=getProfile();
    const r=e.currentTarget.getBoundingClientRect(),scale=clamp((e.currentTarget.clientWidth||r.width)/Math.max(1,r.width),.3,4);
    const delta=d.direct?position(e,e.currentTarget).map((v,i)=>v-d.pointerStart[i]):[dx*scale,dy*scale];
    const factor=orbitDragFactor(d.sensitivity);
    if(d.mode==="pivot"){
      const p=position(e,e.currentTarget),a=d.axis,delta=p.map((v,i)=>v-d.pointerStart[i]),n=a[0]*a[0]+a[1]*a[1];
      set(node,"pivot_y",clamp(d.startPivotY+(delta[0]*a[0]+delta[1]*a[1])/n,0,1));
      state.exactKey=null;dirty(node);requestDraw();return;
    }
    if(d.mode==="facing-inspect"){
      state.facingPreview={azimuth:wrap(d.from.azimuth+dx*scale*.9*factor),elevation:clamp(d.from.elevation-dy*scale*.65*factor,-90,90)};
      requestDraw();return;
    }
    if(d.mode==="target-rotate"){
      if(d.roll){
        state.targetDraft=setTargetOrbit(rotateTarget(d.original,d.from.azimuth,d.from.elevation,0,0,dx*scale*.9),d.from,d.session);
      }
      else{
        d.to=orbitDragAngles({from:d.from,gesture:d.direct,dx:delta[0],dy:delta[1],sensitivity:d.sensitivity,axis:d.axis});
        state.targetDraft=setTargetOrbit(d.original,d.to,d.session);
      }
      requestDraw();return;
    }
    if(d.mode==="batch-inspect"){
      // Shared inspection orientation, or Camera Look alone if orbit is locked.
      // Never commit a generation pose.
      if(d.canvas===overview&&settings().orbitLocked===true)return;
      state.overviewAz=wrap(d.oaz+dx*scale*.9*factor);
      state.overviewEl=clamp(d.oel-dy*scale*.65*factor,-90,90);
      requestDraw();return;
    }
    if(d.mode==="inspect"){
      state.overviewAz=wrap(d.oaz-dx*scale*.7*factor);state.overviewEl=clamp(d.oel+dy*scale*.55*factor,activePose()?-90:-70,activePose()?90:85);requestDraw();return;
    }
    state.retainedLook=null;
    const es=activePose()?[-90,90]:Object.keys(p.elevation).map(Number);
    state.draft=orbitDragAngles({from:d,gesture:d.direct,dx:delta[0],dy:delta[1],sensitivity:d.sensitivity,axis:d.mode==="az"||d.mode==="el"?d.mode:null,lo:Math.min(...es),hi:Math.max(...es)});
    requestDraw();
  }
  function endPointer(e){
    if(!state.drag||state.drag.canvas!==e.currentTarget||state.drag.pointerId!==e.pointerId)return;
    e.stopPropagation();
    const drag=state.drag,d=state.draft,target=state.targetDraft;state.drag=null;state.targetDraft=null;
    if(drag.mode==="pivot"){
      if(e.type==="pointercancel"||e.type==="lostpointercapture")set(node,"pivot_y",drag.startPivotY);
      node.graph?.incrementVersion?.();dirty(node);requestDraw();return;
    }
    if(drag.mode==="target-rotate"){
      if(target&&e.type!=="pointercancel"&&e.type!=="lostpointercapture"){
        const finalPose=drag.roll?target:setTargetOrbit(drag.original,{azimuth:Math.round(wrap(drag.to.azimuth))%360,elevation:Math.round(drag.to.elevation)},drag.session);
        desiredPanel.commitPose(finalPose);
      }else requestDraw();
      return;
    }
    if(e.type==="pointercancel"||e.type==="lostpointercapture"){state.draft=null;requestDraw();return;}
    if(d)commit(d.azimuth,d.elevation);else requestDraw();
  }
  for(const cv of [overview,preview]){
    // In pose mode the inline editor decides whether a gesture is a joint
    // edit, pan, connection or a camera rotation. It delegates empty drags
    // to the very same controller, so never process them twice here.
    const direct=fn=>e=>{if(cv!==preview||!activePose())fn(e);};
    cv.addEventListener("pointerdown",direct(onPointerDown));cv.addEventListener("pointermove",direct(onPointerMove));cv.addEventListener("pointerup",direct(endPointer));cv.addEventListener("pointercancel",direct(endPointer));cv.addEventListener("lostpointercapture",direct(endPointer));
    cv.addEventListener("wheel",e=>{if(cv===preview&&activePose())return;e.preventDefault();e.stopPropagation();const key=cv===overview?"orbitZoom":"lookZoom";const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?160:1);const prefs=settings();prefs[key]=clamp(prefs[key]*Math.exp(-dy*.0018),.5,3.5);dirty(node);requestDraw();},{passive:false});
    cv.addEventListener("contextmenu",e=>e.preventDefault());
  }
  stepsInput.addEventListener("change",()=>{
    const value=normalizeStepsOverride(stepsInput.value);
    set(node,"steps_override",value);dirty(node);
    stepsInput.value=String(suggestedSteps(getProfile(),value).value);syncSteps();requestDraw();
  });
  stepsReset.addEventListener("click",()=>{set(node,"steps_override",0);stepsInput.value=String(suggestedSteps(getProfile(),0).value);syncSteps();dirty(node);requestDraw();});
  descriptionInput.addEventListener("input",()=>{if(frontLock())return;set(node,"subject_description",descriptionInput.value);dirty(node);renderBatch();requestDraw();});
  frame.addEventListener("change",()=>changeFrame(frame.value));
  batchToggle.addEventListener("click",()=>{if(!state.maximized&&!maximizer.open())return;selectUXTab(state.uxTab==="batch"?"camera":"batch");});
  batchFrame.addEventListener("change",()=>{state.batchFrameByProfile[getProfile().id]=batchFrame.value;renderBatch();});
  addCurrent.addEventListener("click",()=>{
    const p=getProfile(),relative=batchFacing()?(state.facingPreview||{azimuth:0,elevation:0}):null,r=resolve(p,relative?relative.azimuth:val(node,"azimuth",0),relative?relative.elevation:val(node,"elevation",0),val(node,"framing",p.default_framing));
    const entry={azimuth:r.azimuth,elevation:r.elevation,framing:r.framing},entries=batchEntries(p);
    if(entries.some(x=>angleKey(x)===angleKey(entry)))return;
    activateBatchAngle(p,entry);writeBatch(p,[...entries,entry]);
  });
  selectAll.addEventListener("click",()=>{
    const p=getProfile(),f=batchFrame.value,entries=batchEntries(p),selected=new Set(entries.map(angleKey));
    let lastAdded=null;
    for(const e of Object.keys(p.elevation).map(Number).sort((a,b)=>a-b))for(const a of Object.keys(p.azimuth).map(Number).sort((a,b)=>a-b)){
      const entry={azimuth:a,elevation:e,framing:f};
      if(supportsPose(p,a,e,f)&&!selected.has(angleKey(entry))){
        entries.push(entry);lastAdded=entry;
      }
    }
    if(lastAdded){activateBatchAngle(p,lastAdded);writeBatch(p,entries);}
  });
  function resetCamera(){
    if(batchFacing()){state.facingPreview={azimuth:0,elevation:0};requestDraw();return;}
    if(frontLock()){
      cancelTargetDrag();
      const p=normalizePose(storedPose());delete p.valhalla_pose.target_camera;desiredPanel.commitPose(p);return;
    }
    const p=getProfile(),d=p.default_pose||{azimuth:0,elevation:0,framing:p.default_framing};
    set(node,"framing",d.framing);set(node,"pivot_x",.5);set(node,"pivot_y",.5);writeHeight(0);
    commit(d.azimuth,d.elevation);
    if(batchEntries(p).length)alignInspectionToActive();
    else {state.overviewAz=ORBIT_HOME.azimuth;state.overviewEl=ORBIT_HOME.elevation;}
    renderBatch();requestDraw();
  }
  clearBatch.addEventListener("click",()=>{writeBatch(getProfile(),[]);});
  reset.addEventListener("click",resetCamera);
  // Repeat after attachment in case the host has rebuilt its widgets.
  hideInternalWidgets(node);
  if(typeof val(node,"batch_angles",null)!=="string")set(node,"batch_angles","{}");
  for(const key of INTERNAL_FIELDS){
    const w=widget(node,key);if(!w)continue;
    const previous=w.callback;w.callback=function(...args){
      const lock=frontLock();
      if(lock&&LOCK_FIELDS.includes(key)){set(node,key,lock[key]);requestDraw();return;}
      const result=previous?.apply(this,args);
      const id=getProfile().id;
      if(key==="lora_profile" && state.activeStepsProfile!==null && state.activeStepsProfile!==id){
        set(node,"steps_override",0);
      }
      state.activeStepsProfile=id;
      syncProfile(key==="lora_profile");if(key==="lora_profile")alignInspectionToActive();else if(key==="azimuth"||key==="elevation")state.retainedLook=null;syncSteps();syncDescription();renderBatch();dirty(node);requestDraw();return result;
    };
  }
  // Strictly separate startup from the active editor. Before a reference
  // is ready, the connection panel advertises a fixed 112px content height
  // (+ native margins). It must never measure a native allocation, even
  // when the empty outline is large or the host reports a stale height.
  let editor;
  const layoutActive=()=>false;
  state.layoutActive=layoutActive;
  const staticViewport=()=>({inner:76,outer:76+2*WIDGET_MARGIN,overhead:nativeOverhead(node),margin:WIDGET_MARGIN,y:null});
  const viewport=()=>layoutActive()?editorViewport(node,editor):staticViewport();
  const budget=()=>viewport().outer;
  const minHeight=()=>{
    const desired=state.sheetEditor?MIN_SHEET_EDITOR_HEIGHT:!state.viewsMounted?MIN_EMPTY_EDITOR_HEIGHT:activePose()?360:MIN_2D_EDITOR_HEIGHT;
    return Math.min(viewport().inner,desired);
  };
  const hostMinHeight=()=>minHeight()+2*viewport().margin;
  state.minHeight=minHeight;
  const syncWidth=()=>syncCameraWidgetWidth(layoutActive()?node:{size:geometry(node).size},editor);
  let lastLayout,lastOrigin;
  const syncLayout=()=>{
    const active=layoutActive();
    maximizer.dataset("layout","active");
    const v=viewport();
    // On hosts with an independent canvas/layout width/height getter, the
    // visual bounds follow the actually rendered outline. Keep the saved
    // geometry independent so a transient display cannot resize the graph.
    const liveHeight=Number.isFinite(node.height)&&node.height>0?node.height:geometry(node).size[1];
    const visual=active?editorViewport(node,editor,liveHeight):v;
    const signature=[active,v.inner,v.outer,hostMinHeight(),visual.inner].join(":");
    const widthChanged=syncWidth();
    if(signature===lastLayout)return widthChanged;
    lastLayout=signature;
    root.style?.setProperty?.("--vmac-editor-height",v.inner+"px");
    root.style?.setProperty?.("--comfy-widget-height",v.outer+"px");
    root.style?.setProperty?.("--comfy-widget-min-height",hostMinHeight()+"px");
    root.style?.setProperty?.("--vmac-display-height",visual.inner+"px");
    // On older hosts the widget y appears only on the next canvas paint.
    // Refresh native layout once when its origin changes, not for each
    // computedHeight or DOM-size fluctuation.
    const origin=v.y+":"+v.margin;
    if(active&&lastOrigin!==undefined&&lastOrigin!==origin&&!state.layoutRefreshing&&!userResizing(node)){
      lastOrigin=origin;state.scheduleLayoutRefresh?.();
    }else lastOrigin=origin;
    return true;
  };
  const resizeEditor=()=>{syncLayout();requestDraw();};
  state.resizeEditor=resizeEditor;
  // A bounded, coalesced native layout refresh. At the time of a socket
  // connection, widget registration or image load, the native host's
  // first allocation can still describe the previous (empty) view.
  // Never run setSize from the ResizeObserver or on every animation frame.
  state.scheduleLayoutRefresh=()=>{
    resizeEditor();dirty(node);
    if(state.maximized)return;
    // No native setSize/arrange merely because an empty node was mounted.
    // Cancel outstanding work if a reference was removed before its frame.
    if(!referenceConnected(node)){
      if(state.layoutRefreshRaf)cancelAnimationFrame(state.layoutRefreshRaf);
      if(state.postLayoutRaf)cancelAnimationFrame(state.postLayoutRaf);
      state.layoutRefreshRaf=state.postLayoutRaf=0;
      return;
    }
    if(state.layoutRefreshRaf||state.disposed)return;
    const refresh=()=>{
      state.layoutRefreshRaf=0;
      if(state.disposed||node._vmacRemoved||!referenceConnected(node)||state.maximized)return;
      reconcileGeometry(node);
      if(!userResizing(node)){
        state.layoutRefreshing=true;
        try{
          preserveGeometry(node,null,()=>{
            node.setSize?.([...geometry(node).size]);
            // Modern LiteGraph may skip a same-size assignment; arrange
            // explicitly when its native layout method is present.
            node.arrange?.();
          });
        }finally{state.layoutRefreshing=false;}
      }
      resizeEditor();dirty(node);
      // The DOM overlay is positioned after the native layout pass.
      // Keep this separate so a new connection during this frame still
      // schedules its own native layout refresh.
      if(state.postLayoutRaf)cancelAnimationFrame(state.postLayoutRaf);
      state.postLayoutRaf=requestAnimationFrame(()=>{
        state.postLayoutRaf=0;if(!state.disposed&&referenceConnected(node)){resizeEditor();dirty(node);}
      });
    };
    state.layoutRefreshRaf=requestAnimationFrame(refresh);
  };
  state.removeResizeGesture=trackResizeGesture(node);
  const compactRoot=element("div","vmac-compact-launcher"),launch=element("button",null,"Start Editor");launch.type="button";compactRoot.append(launch,launcherStats);launch.addEventListener("click",()=>maximizer.open());
  state.launch=launch;for(const event of ["pointerdown","mousedown","click"])launch.addEventListener(event,e=>e.stopPropagation());
  editor=node.addDOMWidget("camera_editor","vmac_camera",compactRoot,{
    serialize:false,hideOnZoom:false,getValue:()=>"",setValue:()=>{},
    getMinHeight:hostMinHeight,getHeight:budget,afterResize:resizeEditor,
    onDraw:()=>{
      if(INTERNAL_FIELDS.some(k=>{const w=widget(node,k);return w&&(w.hidden!==true||w.type!=="hidden"||w.computeSize!==hiddenWidgets.get(w)?.legacy||w.computeLayoutSize!==hiddenWidgets.get(w)?.modern);}))hideInternalWidgets(node);
      const repaired=reconcileGeometry(node);
      if(syncLayout()||repaired)requestDraw();
    }
  });
  state.editor=editor;
  syncLayout();
  if(editor){
    editor.serialize=false;
    editor.computeSize=()=>[geometry(node).size[0],budget()];
    editor.computeLayoutSize=()=>({minHeight:hostMinHeight(),minWidth:0});
  }
  state.resizeObserver=new ResizeObserver(()=>{if(!state.maximized){reconcileGeometry(node);syncLayout();}requestDraw();});
  state.resizeObserver.observe(compactRoot);
  // Prefer executed image output after a run; before the first run, poll
  // only existing source preview metadata (never make background GPU jobs).
  state.poll=setInterval(()=>{
    if(state.disposed)return;
    reconcileGeometry(node);syncLayout();
    if(state.viewsMounted&&((settings().hiddenFront!==true&&currentPanel.hasUnconnected())||(settings().hiddenDesired!==true&&desiredPanel.hasUnconnected())))requestDraw();
    if(updateSheetMode()){refreshSource();return;}
    const upstream=sourceNode(node),source=inputSource(node);
    checkSheetSource(source,upstream);
    const changed=upstream!==state.lastUpstreamNode;
    if(changed){setImage(null);state.lastUpstreamNode=upstream;state.lastUpstream=null;state.lastExecSource=null;}
    if(!upstream||upstream._valhallaLocal&&(!val(upstream,"image","")||String(val(upstream,"image","")).startsWith("(select"))){
      if(state.imageURL||state.viewsMounted)setImage(null);return;
    }
    if(source&&(source.url!==state.lastUpstream||(!state.loadingSource&&!state.imageURL))){
      state.lastUpstream=source.url;
      if(detectorLinked()&&node.properties.vmac_detected_signature&&state.lastExecSource&&state.lastExecSource!==source.url){
        state.detectionPending=true;currentPanel.setOverlay(false);
      }
      if(state.sourceKind!=="executed"||state.lastExecSource!==source.url)setImage(source.url,source.label,"upstream",source.load);
    }else if(changed&&!source){setImage(null);status.textContent="Run node once to receive the actual IMAGE";}
  },800);
  state.referenceLayoutKey=JSON.stringify(["image","character_sheet","character_views"].map(name=>node.inputs?.find(slot=>slot.name===name)?.link??null));
  state.sync();refreshSource();requestDraw();
  // Loading an existing connected workflow gets the same refresh as a new
  // socket connection; a brand-new empty node stays in static mode.
  if(referenceConnected(node))state.scheduleLayoutRefresh();
  else resizeEditor();
}
async function attach(node){
  if(node._vmac||node._vmacAttaching||node._vmacRemoved)return;
  node._vmacAttaching=true;
  try{
    const all=await profiles();
    try{const response=await api.fetchApi(SETTINGS_PATH,{cache:"no-store"});if(response.ok)globalViewDefaults=await response.json();}catch(e){console.warn("Valhalla editor settings unavailable",e);}

    if(!node._vmacRemoved){
      if(!node._vmacConfigured&&!node.properties?.vmac_view&&!val(node,"pose_json","")){const d=globalViewDefaults?.generationDefaults;if(d){if(all.profiles.some(p=>p.name===d.profile))set(node,"lora_profile",d.profile);if(Number.isInteger(d.steps))set(node,"steps_override",d.steps);}}
      // addDOMWidget and native layout may call setSize/onResize. Keep the
      // saved (or most recently manually resized) geometry until binding ends.
      preserveGeometry(node,null,()=>bindEditor(node,all));
      // Re-apply after native DOM/layout mount as well as synchronous attach.
      // This is bounded to startup; normal user resize remains unrestricted.
      if(node._vmac){preserveGeometry(node,[Math.max(MIN_NODE_WIDTH,Math.min(node.size?.[0]||MIN_NODE_WIDTH,720)),320],()=>{});settleGeometry(node);}
      if(node._vmacPendingPreview){const data=node._vmacPendingPreview;node._vmacPendingPreview=null;receive(node,data);}
    }
  }
  catch(e){console.error("[Valhalla Multi-Angle Camera]",e);}
  finally{node._vmacAttaching=false;}
}
function receive(node,message){
  const state=node._vmac;if(!state){node._vmacPendingPreview=message;return;}
  const meta=message?.camera_preview?.[0];
  if(message?.character_views_count?.[0]!=null){
    if(!viewsConnected(node))return;
    state.refreshSource();state.setBatchPreviews(message.character_view_previews);
  }else if(meta){
    if(viewsConnected(node))return;
    const sheet=Boolean(message?.character_sheet_view?.[0]||message?.character_sheet_pending?.[0]);
    // Do not paint a late result from a previously connected input mode.
    if(referenceConnected(node)&&sheet===sheetConnected(node)){state.refreshSource();state.lastExecSource=inputSource(node)?.url;if(!(sheet&&state.sheetImage&&state.lastExecSource&&state.sourceKind==="upstream"))state.setImage(imageURL(meta),"Executed IMAGE","executed");}
  }
  else if(message?.camera_preview_error?.[0])console.warn("[Valhalla camera] preview:",message.camera_preview_error[0]);
  state.receiveDetection?.(message);state.requestDraw();
}
function reportPortRepair(report){
  if(report.nodes)console.info("[Valhalla Multi-Angle Camera] Repaired saved output slots",report.nodes,report.links);
  for(const item of report.removed??[])console.warn("[Valhalla Multi-Angle Camera] Disconnected retired output",item.name,"on node",item.node,"link",item.id);
  for(const item of report.skipped)console.warn("[Valhalla Multi-Angle Camera] Node",item.id,item.reason+"; reconnect the affected ports manually.");
}
// An older extension registers under Valhalla.MultiAngleCamera and may be
// loaded first. Do not share that registration name or its node type.
const registrationKey=Symbol.for("darkvalley.Valhalla.MultiAngleCamera.NativeV3.v21542");
if(!globalThis[registrationKey]){
app.registerExtension({
  name:"Valhalla.MultiAngleCamera.NativeV3.v21542",
  beforeConfigureGraph(graphData){
    reportPortRepair(repairCameraWorkflowPorts(graphData));
    const migrated=migrateCameraWorkflowIdentity(graphData,FRONTEND_VERSION);
    if(migrated)console.info("[Valhalla Multi-Angle Camera] Migrated "+migrated+" legacy camera node(s) to "+NODE);
  },
  async beforeRegisterNodeDef(nodeType,nodeData){
    if(nodeData.name!==NODE)return;
    console.info("[Valhalla Multi-Angle Camera] frontend v"+FRONTEND_VERSION+" · compact default "+DEFAULT_NODE_SIZE.join(" × "));
    const proto=nodeType.prototype;
    // The factory may call computeSize *after* onNodeCreated. Set its type-level
    // default before any instances exist, and distinguish later minimum-size
    // queries from initial layout. The static default must not become a permanent
    // default-size lower bound for users resizing the camera.
    nodeType.size=[...DEFAULT_NODE_SIZE];
    proto.computeSize=function(out){
      const g=this._vmacGeometry;
      // Even if the native factory calls computeSize after attachment, a
      // new, untouched empty node must report its intended screenshot size.
      // During native addInput/expandToFitContent construction, geometry may
      // already exist but the node is not yet attached to a graph. No input
      // lookup is needed to return the initial size.
      if(!g?.ready||!this.graph)return writeSize(out,g?.size??DEFAULT_NODE_SIZE);
      const untouchedEmpty=g.fresh&&!referenceConnected(this)&&!userResizing(this);
      return writeSize(out,!untouchedEmpty?nativeMinimum(this):g.size);
    };
    const menu=proto.getExtraMenuOptions;
    proto.getExtraMenuOptions=function(canvas,options,...args){
      const result=menu?.call(this,canvas,options,...args);
      if(Array.isArray(options)){
        options.push({content:"Reset camera node size ("+(minimumNewNodeSize(this)).join(" × ")+")",callback:()=>resetGeometry(this)});
        options.push({content:"ⓘ Info — help and license",callback:()=>{this._vmacCloseNativeInfo=showCameraInfo();}});
        options.push({content:"Pose data: "+syncPoseDataFormat(this)+" (switch JSON / KPS)",disabled:Boolean(poseDataSlot(this)?.links?.length),callback:()=>{if(changePoseDataFormat(this))this._vmac?.requestDraw?.();}});
        if(this._vmac?.switchMode&&this._vmac.viewsMounted)options.push({content:val(this,"pose_enabled",false)?"Return to 2D reference":"Activate 3D pose editor",callback:()=>this._vmac?.switchMode?.()});
      }
      return result;
    };
    // Run before the native configure/array merge, not after onConfigure.
    const configure=proto.configure;
    if(typeof configure==="function")proto.configure=function(info,...args){
      const repair=prepareCameraNodeConfiguration(this,info);
      reportPortRepair(repair.report);
      let saved=repair.configuration;
      // Direct configure/undo may bypass the graph-load hook. Keep the
      // new instance's identity even when handed an old saved record.
      if(saved?.type===LEGACY_CAMERA_NODE_ID||saved?.type===PREVIOUS_CAMERA_NODE_ID){
        saved={...saved,properties:saved.properties?{...saved.properties}:saved.properties};
        migrateCameraWorkflowIdentity({nodes:[saved]},FRONTEND_VERSION);
      }
      if(Array.isArray(saved?.inputs)){
        for(const [name,type] of [["pose_input","POSE_KEYPOINT"],["character_sheet","IMAGE"],["character_views","IMAGE"]]){
          if(!saved.inputs.some(slot=>slot.name===name)&&this.inputs?.some(slot=>slot.name===name)){
            // Never copy native slots containing owner/widget references.
            saved={...saved,inputs:[...saved.inputs,{name,type,link:null}]};
          }
        }
      }
      const restored=validNodeSize(info?.size)?[Math.max(MIN_NODE_WIDTH,Math.min(info.size[0],720)),320]:null;
      if(restored){geometry(this).fresh=false;saved={...saved,size:restored};}
      return preserveGeometry(this,restored,()=>configure.call(this,saved,...args));
    };
    const created=proto.onNodeCreated;proto.onNodeCreated=function(...args){
      const r=preserveGeometry(this,minimumNewNodeSize(this),()=>{
        const result=created?.apply(this,args);hideInternalWidgets(this);removeLegacyMaskSocket(this);return result;
      });
      repairStepsWidget(this);repairPoseWidgets(this);syncPoseDataFormat(this);void attach(this);return r;
    };
    const added=proto.onAdded;proto.onAdded=function(...args){
      const g=geometry(this);
      const desired=g.ready?validNodeSize(this.size):null;
      const r=preserveGeometry(this,desired,()=>added?.apply(this,args));
      settleGeometry(this);return r;
    };
    const nativeSetSize=proto.setSize;
    if(typeof nativeSetSize==="function")proto.setSize=function(size,...args){
      const g=geometry(this);
      if(!g.depth&&g.fresh&&!userResizing(this))size=[...g.size];
      return nativeSetSize.call(this,size,...args);
    };
    const foreground=proto.onDrawForeground;proto.onDrawForeground=function(...args){
      if(!this._vmacRemoved&&geometry(this).fresh)reconcileGeometry(this);
      const r=foreground?.apply(this,args);
      if(!this._vmacRemoved)syncPoseDataFormat(this);
      return r;
    };
    const nativeMouseDown=proto.onMouseDown;
    proto.onMouseDown=function(event,pos,...args){
      return nativeMouseDown?.call(this,event,pos,...args);
    };
    const nativeMouseMove=proto.onMouseMove,nativeMouseLeave=proto.onMouseLeave;
    proto.onMouseMove=function(event,pos,...args){
      return nativeMouseMove?.call(this,event,pos,...args);
    };
    proto.onMouseLeave=function(...args){
      if(this._vmacNativeControlHover){this._vmacNativeControlHover=null;this.setDirtyCanvas?.(true,false);}
      return nativeMouseLeave?.apply(this,args);
    };
    const resized=proto.onResize;proto.onResize=function(...args){
      const r=resized?.apply(this,args);
      reconcileGeometry(this);
      this._vmac?.resizeEditor?.();return r;
    };
    const configured=proto.onConfigure;proto.onConfigure=function(...args){
      this._vmacConfigured=true;
      // Some frontends invoke onConfigure directly. The outer configure guard
      // is optional; nested guards restore only after native configuration.
      const restored=validNodeSize(args[0]?.size)?[Math.max(MIN_NODE_WIDTH,Math.min(args[0].size[0],720)),320]:null;
      if(restored){geometry(this).fresh=false;args[0]={...args[0],size:restored};}
      return preserveGeometry(this,restored,()=>{
        const r=configured?.apply(this,args);hideInternalWidgets(this);removeLegacyMaskSocket(this);repairStepsWidget(this,args[0]);repairPoseWidgets(this);syncPoseDataFormat(this,args[0]);
        if(Array.isArray(this.inputs)&&typeof this.addInput==="function"){
          for(const [name,type] of [["pose_input","POSE_KEYPOINT"],["character_sheet","IMAGE"],["character_views","IMAGE"]])if(!this.inputs.some(slot=>slot.name===name))this.addInput(name,type);
        }
        if(this._vmac){
          const s=this._vmac;s.poseRaw=undefined;s.sourcePose=null;s.sourcePoseRaw=undefined;
          s.closeSheet?.();s.sheetEditing=false;s.currentPosePanel?.reconcileHistory();s.desiredPosePanel?.reconcileHistory();
          s.sync();s.refreshSource();settleGeometry(this);
          if(referenceConnected(this))s.scheduleLayoutRefresh?.();
        }else void attach(this);
        return r;
      });
    };
    const serialized=proto.onSerialize;proto.onSerialize=function(info,...args){
      const r=serialized?.call(this,info,...args),g=geometry(this);
      // Native workflow size is the portable source of truth. Do not persist
      // a transient compact size while an editor is being added/configured.
      if(info&&typeof info==="object"){
        const format=syncPoseDataFormat(this);
        const saved=info.outputs?.find(s=>s.name==="pose_data");
        if(saved)saved.type=format==="KPS"?"POSE_KEYPOINT":"STRING";
        reconcileGeometry(this);
        info.size=validNodeSize(g.size)??[...DEFAULT_NODE_SIZE];
      }
      return r;
    };
    const executed=proto.onExecuted;proto.onExecuted=function(message,...args){const r=executed?.call(this,message,...args);receive(this,message);return r;};
    const changed=proto.onConnectionsChange;proto.onConnectionsChange=function(...args){
      const r=changed?.apply(this,args),s=this._vmac;
      if(s){
        const referenceKey=()=>JSON.stringify(["image","character_sheet","character_views"].map(name=>this.inputs?.find(slot=>slot.name===name)?.link??null));
        const key=referenceKey();
        s.requestDraw();
        const referenceChanged=s.referenceLayoutKey!==key;
        if(referenceChanged){s.referenceLayoutKey=key;s.scheduleLayoutRefresh?.();}
        // Let the host finish replacing its link table first. Coalesce
        // repeated notifications, and reflow once more after preview load.
        clearTimeout(s.connectionTimer);
        s.connectionTimer=setTimeout(()=>{
          if(!s.disposed&&this._vmac===s){
            const next=referenceKey(),lateChange=s.referenceLayoutKey!==next;
            s.referenceLayoutKey=next;s.refreshSource();
            if(referenceChanged||lateChange)s.scheduleLayoutRefresh?.();
          }
        },20);
      }
      return r;
    };
    const removed=proto.onRemoved;proto.onRemoved=function(...args){this._vmacRemoved=true;this._vmacCloseNativeInfo?.();const g=this._vmacGeometry;if(g){++g.layoutToken;if(g.layoutRaf)cancelAnimationFrame(g.layoutRaf);g.layoutRaf=0;}const s=this._vmac;if(s){s.disposed=true;s.closeContactSheet?.();s.releaseExact?.();s.removeResizeGesture?.();s.closeInfo?.();s.closePose?.();s.closeBatchPosePicker?.();s.currentPosePanel?.dispose?.();s.desiredPosePanel?.dispose?.();s.maximizer?.dispose();s.closeSheet?.();s.cancelBatchDrag?.(false);s.resizeObserver?.disconnect();clearInterval(s.poll);clearTimeout(s.connectionTimer);if(s.layoutRefreshRaf)cancelAnimationFrame(s.layoutRefreshRaf);if(s.postLayoutRaf)cancelAnimationFrame(s.postLayoutRaf);if(s.raf)cancelAnimationFrame(s.raf);this._vmac=null;}return removed?.apply(this,args);};
  }
});
globalThis[registrationKey]=true;
}

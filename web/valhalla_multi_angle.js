import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { clamp, wrap, resolveProfile, suggestedSteps, normalizeStepsOverride, supportsPose, batchRangeSelection, ORBIT_HOME, syncCameraWidgetWidth } from "./camera_core.js";
import { renderCameraViews } from "./camera_renderer.js";
import { showCameraInfo } from "./camera_info.js";
import { repairCameraWorkflowPorts, prepareCameraNodeConfiguration } from "./camera_workflow.js";

const NODE="ValhallaMultiAngleCamera";
const DEFAULT_VIEW={axes:false,grid:false,outline:false,labels:false,frustum:false,mirror:true,backOpacity:.65,orbitZoom:1,lookZoom:1,orbitLocked:false};
// Width and height are native LiteGraph graph units (not DOM/CSS pixels).
// Keep a snapshot across async catalog loading and DOM-widget registration,
// which can recalculate the node's geometry before the editor is available.
const DEFAULT_NODE_SIZE=Object.freeze([960,680]); // ~1.41:1, screenshot 2
const MIN_NODE_WIDTH=560;
const validNodeSize=size=>Number.isFinite(size?.[0])&&size[0]>0&&Number.isFinite(size?.[1])&&size[1]>0?[size[0],size[1]]:null;
const geometry=node=>node._vmacGeometry??={size:[...DEFAULT_NODE_SIZE],depth:0,ready:false,layoutRaf:0,layoutToken:0};
function nativeMinimum(node){
  const widgetHeight=node._vmac?.minHeight?.()??420;
  return [MIN_NODE_WIDTH,Math.max(520,widgetHeight+110)];
}
function writeSize(out,size){
  if(out&&typeof out==="object"){out[0]=size[0];out[1]=size[1];return out;}
  return [...size];
}
function preserveGeometry(node,desired,operation){
  const g=geometry(node);
  if(desired)g.size=[...desired];
  g.depth++;
  try{return operation();}
  finally{
    try{
      if(g.depth===1){
        const current=validNodeSize(node.size);
        if(!current||current[0]!==g.size[0]||current[1]!==g.size[1])
          node.setSize?.([...g.size]);
        node._vmac?.resizeEditor?.();
        dirty(node);
      }
    }finally{g.depth--;}
  }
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
  g.ready=false;
  preserveGeometry(node,DEFAULT_NODE_SIZE,()=>{});
  settleGeometry(node);
  node.graph?.incrementVersion?.();
}
const INTERNAL_FIELDS=["azimuth","elevation","framing","pivot_x","pivot_y","snap_to_lora","batch_angles","steps_override","subject_description"];
let profilePromise;
async function profiles(){
  if(!profilePromise){
    profilePromise=api.fetchApi("/valhalla/multi-angle-camera/profiles",{cache:"no-store"})
      .then(r=>{if(!r.ok)throw new Error("Cannot load LoRA profiles: "+r.status);return r.json();})
      .then(data=>{if(data.schema_version!==1||!data.profiles?.length)throw new Error("Invalid camera profiles");return data;})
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
const element=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const dirty=node=>{node.setDirtyCanvas?.(true,true);node.graph?.setDirtyCanvas?.(true,true);};
const viewURL=path=>api.apiURL?.(path)??path;
function imageURL(meta){
  if(!meta?.filename)return null;
  return viewURL("/view?"+new URLSearchParams({filename:meta.filename,subfolder:meta.subfolder||"",type:meta.type||"temp"}).toString());
}
function inputSource(node){
  const upstream=node.getInputNode?.(0);
  if(!upstream)return null;
  // Prefer the actual source preview already present in ComfyUI. For the
  // Valhalla local browser, reuse its selected preview without another render.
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
  if(document.getElementById("valhalla-mac-style"))return;
  const s=element("style");s.id="valhalla-mac-style";
  s.textContent=`
  .vmac { box-sizing:border-box; width:100%; max-width:100%; min-width:0; align-self:stretch; height:100%; max-height:100%; min-height:0; contain:size layout; --comfy-widget-height:100%; --comfy-widget-min-height:405px; display:flex; flex-direction:column; gap:7px; font:12px system-ui,sans-serif; color:#dce8f4; background:#192331; padding:8px; border:1px solid #3c4d62; border-radius:7px; overflow:hidden; }
  .vmac * { box-sizing:border-box; }
  .vmac .vmac-top,.vmac .vmac-tools,.vmac .vmac-opts,.vmac .vmac-readout { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
  .vmac .vmac-top { justify-content:space-between; }
  .vmac .vmac-toolbar { flex:0 0 auto; display:flex; align-items:center; flex-wrap:wrap; gap:6px 10px; }
  .vmac .vmac-tools,.vmac .vmac-readout { flex:0 0 auto; max-width:100%; }
  .vmac .vmac-toolbar button,.vmac .vmac-readout span,.vmac .vmac-steps { white-space:nowrap; }
  .vmac .vmac-catalog { flex:0 0 auto; font-size:10px; color:#9cb0c3; overflow-wrap:anywhere; }
  .vmac .vmac-catalog[data-warning=true] { color:#f4c57a; }
  .vmac .vmac-title { font-weight:700; letter-spacing:.045em; color:#a7c7e5; }
  .vmac button,.vmac select { color:#e2ecf8; background:#283a4f; border:1px solid #53677e; padding:5px 8px; border-radius:4px; font:inherit; cursor:pointer; }
  .vmac button:hover,.vmac button[aria-pressed=true] { background:#385c72; border-color:#72cde3; }
  .vmac .vmac-views { display:grid; flex:1 1 0; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); grid-template-rows:minmax(0,1fr); width:100%; min-width:0; gap:6px; min-height:160px; }
  .vmac .vmac-pane { min-width:0; min-height:0; position:relative; display:flex; flex-direction:column; background:#101723; border:1px solid #46556a; border-radius:5px; overflow:hidden; }
  .vmac .vmac-pane canvas { width:100%; height:0; min-height:0; flex:1 1 0; display:block; cursor:grab; touch-action:none; }
  .vmac .vmac-pane canvas:active { cursor:grabbing; }
  .vmac .vmac-pane[data-orbit-locked=true] canvas { cursor:default; }
  .vmac .vmac-orbit-lock { position:absolute; top:5px; right:5px; z-index:1; display:flex; align-items:center; gap:4px; padding:3px 5px; border:1px solid #46556a; border-radius:4px; background:#182333e8; color:#dce8f4; font-size:10px; white-space:nowrap; cursor:pointer; user-select:none; }
  .vmac .vmac-orbit-lock input { margin:0; accent-color:#52d1ec; cursor:pointer; }
  .vmac .vmac-pane-label { flex:0 0 22px; width:100%; height:22px; color:#bacbe0; padding:4px 6px; font-size:10px; background:#233044; overflow:hidden; white-space:nowrap; }
  .vmac .vmac-readout { font-weight:600; color:#e0edf7; font-variant-numeric:tabular-nums; }
  .vmac .vmac-readout span { padding:3px 6px; border:1px solid #4e6075; border-radius:4px; }
  .vmac .vmac-prompt { display:flex; align-items:center; gap:6px; background:#0c1520; padding:7px; border-radius:4px; }
  .vmac .vmac-text { flex:1; min-width:0; overflow-wrap:anywhere; color:#b6e5d2; font:12px ui-monospace,monospace; user-select:text; }
  .vmac .vmac-hint,.vmac .vmac-status { font-size:10px; color:#9cb0c3; line-height:1.35; }
  .vmac .vmac-opts { gap:4px 8px; font-size:10px; color:#c6d3e1; }
  .vmac .vmac-opts label { display:flex; gap:3px; align-items:center; white-space:nowrap; }
  .vmac .vmac-opts input[type=checkbox] { accent-color:#52d1ec; margin:0; }
  .vmac .vmac-steps { flex:0 0 auto; display:flex; align-items:center; gap:4px; font-size:11px; font-weight:600; color:#e0edf7; font-variant-numeric:tabular-nums; }
  .vmac .vmac-steps input { width:58px; background:#101723; border:1px solid #53677e; color:#dce8f4; padding:4px; border-radius:4px; font:inherit; }
  .vmac .vmac-steps button { padding:3px 6px; font-size:10px; }
  .vmac .vmac-opts input[type=range] { width:82px; accent-color:#82cfe3; margin:0; cursor:ew-resize; }
  .vmac .vmac-batch { flex:0 0 auto; padding:6px; background:#111b29; border:1px solid #45566d; border-radius:5px; }
  .vmac .vmac-batch[hidden] { display:none; }
  .vmac .vmac-batch-controls { display:flex; align-items:center; flex-wrap:wrap; gap:5px; margin-bottom:5px; }
  .vmac .vmac-batch-scroll { overflow:auto; max-height:155px; scrollbar-width:thin; }
  .vmac .vmac-matrix { user-select:none; -webkit-user-select:none; touch-action:none; border-collapse:separate; border-spacing:2px; width:100%; font-size:10px; color:#b4c8dd; text-align:center; }
  .vmac .vmac-matrix th { font-weight:500; padding:2px; white-space:nowrap; }
  .vmac .vmac-matrix button { touch-action:none; user-select:none; width:100%; min-width:22px; min-height:22px; padding:1px 3px; font:11px system-ui; background:#1e2d40; }
  .vmac .vmac-matrix button[aria-pressed=true] { color:#071b18; font-weight:700; background:#6ccfb3; border-color:#b1e5cc; }
  .vmac .vmac-batch-count { color:#b6e5d2; font-weight:600; font-size:11px; }
  .vmac .vmac-tools,.vmac .vmac-readout,.vmac .vmac-prompt,.vmac .vmac-opts,.vmac .vmac-hint,.vmac .vmac-top { flex:0 0 auto; }
  .vmac .vmac-batch-controls button { padding:3px 6px; }
  .vmac .vmac-matrix button:disabled { opacity:.24; cursor:not-allowed; }
  .vmac .vmac-profile-note { flex:0 0 auto; color:#a7bfd5; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .vmac .vmac-description { flex:0 0 auto; display:flex; align-items:center; gap:6px; font-size:11px; }
  .vmac .vmac-description input { min-width:0; flex:1; color:#dce8f4; background:#101723; border:1px solid #53677e; padding:5px; border-radius:4px; font:inherit; }
  .vmac [hidden] { display:none!important; }

  `;document.head.append(s);
}
function bindEditor(node,catalog){
  const all=catalog.profiles;
  if(node._vmac||!node.addDOMWidget)return;
  style();node.properties??={};
  const settings=()=>{node.properties.vmac_view={...DEFAULT_VIEW,...(node.properties.vmac_view||{})};return node.properties.vmac_view;};
  settings();
  const root=element("div","vmac");
  const header=element("div","vmac-top");header.append(element("span","vmac-title","MULTI-ANGLE CAMERA • 2D REFERENCE"));
  const status=element("span","vmac-status","Connect an IMAGE");header.append(status);root.append(header);
  const catalogStatus=element("div","vmac-catalog",
    "Profiles: "+catalog.filename+" · "+(catalog.profile_version==="legacy"?"legacy":"v"+catalog.profile_version)+" · "+all.length+" profiles");
  const warnings=catalog.warnings||[];
  catalogStatus.dataset.warning=String(warnings.length>0);
  catalogStatus.title=warnings.length?"Skipped invalid catalog(s):\n"+warnings.join("\n"):
    "Active catalog selected by the ComfyUI backend. Restart ComfyUI after editing profiles.";
  if(warnings.length)catalogStatus.textContent+=" · ⚠ invalid catalog skipped";
  root.append(catalogStatus);
  const views=element("div","vmac-views"),overview=element("canvas"),preview=element("canvas");
  overview.setAttribute("aria-label","Interactive camera orbit");preview.setAttribute("aria-label","Interactive perspective preview from selected camera");
  const orbitLabel=element("div","vmac-pane-label","ORBIT • drag camera / wheel zoom");
  const lookLabel=element("div","vmac-pane-label","CAMERA LOOK • drag camera / wheel zoom");
  const orbitPane=element("div","vmac-pane"),lookPane=element("div","vmac-pane");
  const orbitLockLabel=element("label","vmac-orbit-lock"),orbitLock=element("input");
  orbitLock.type="checkbox";orbitLock.setAttribute("aria-label","Lock orbit movement");
  orbitLockLabel.title="Reset the orbit to its home orientation and lock rotation. Camera Look and wheel zoom remain available.";
  orbitLockLabel.hidden=true;
  orbitLockLabel.append(orbitLock,document.createTextNode("Lock orbit"));
  orbitPane.append(overview,orbitLabel,orbitLockLabel);lookPane.append(preview,lookLabel);
  views.append(orbitPane,lookPane);
  root.append(views);
  const toolbar=element("div","vmac-toolbar");
  const tools=element("div","vmac-tools"),reset=element("button",null,"Reset camera");
  const batchToggle=element("button",null,"Batch angles · 0");
  const infoButton=element("button",null,"ⓘ Info");
  infoButton.title="Usage instructions, output ports and MIT License";
  infoButton.setAttribute("aria-label","Info — help and license");
  for(const b of [reset,batchToggle,infoButton])b.type="button";
  tools.append(reset,batchToggle,infoButton);toolbar.append(tools);
  const readout=element("div","vmac-readout"),az=element("span"),el=element("span"),frame=element("select");
  frame.title="LoRA-supported framing";frame.setAttribute("aria-label","Framing");
  const stepsLabel=element("label","vmac-steps"),stepsInput=element("input"),stepsReset=element("button",null,"Reset");
  stepsLabel.append(document.createTextNode("Suggested steps"));
  stepsInput.type="number";stepsInput.min="1";stepsInput.max="10000";stepsInput.step="1";stepsInput.setAttribute("aria-label","Suggested steps");
  stepsReset.type="button";stepsReset.title="Use the LoRA profile recommendation";stepsLabel.append(stepsInput,stepsReset);
  readout.append(az,el,frame);toolbar.append(readout,stepsLabel);root.append(toolbar);
  const promptBox=element("div","vmac-prompt"),promptText=element("span","vmac-text"),copy=element("button",null,"Copy");
  copy.type="button";promptBox.append(promptText,copy);root.append(promptBox);
  const descriptionRow=element("label","vmac-description"),descriptionInput=element("input");
  descriptionRow.append(document.createTextNode("Subject description"));descriptionInput.type="text";descriptionInput.placeholder="One sentence describing the source image";descriptionInput.setAttribute("aria-label","Subject description");descriptionRow.append(descriptionInput);descriptionRow.hidden=true;root.append(descriptionRow);
  const profileNote=element("div","vmac-profile-note");profileNote.hidden=true;root.append(profileNote);
  const opts=element("div","vmac-opts"),optionInputs={};
  for(const [key,label] of [["axes","XYZ"],["grid","Grid"],["outline","Outline"],["labels","Labels"],["frustum","Frustum"],["mirror","Mirror back"]]){
    const l=element("label"),i=element("input");i.type="checkbox";i.checked=settings()[key];optionInputs[key]=i;
    l.append(i,document.createTextNode(label));opts.append(l);i.addEventListener("change",()=>{settings()[key]=i.checked;dirty(node);requestDraw();});
  }
  const opacityLabel=element("label");opacityLabel.append(document.createTextNode("Back opacity"));const opacity=element("input");opacity.type="range";opacity.min="0";opacity.max="100";opacity.step="1";opacity.setAttribute("aria-label","Backside opacity");opacity.value=String(Math.round(settings().backOpacity*100));opacityLabel.append(opacity);opts.append(opacityLabel);
  opacity.addEventListener("input",()=>{settings().backOpacity=clamp(Number(opacity.value),0,100)/100;dirty(node);requestDraw();});
  root.append(opts);
  const batchPanel=element("div","vmac-batch");batchPanel.hidden=true;
  const batchControls=element("div","vmac-batch-controls"),batchFrame=element("select"),addCurrent=element("button",null,"Add current"),selectAll=element("button",null,"Select all shown"),clearBatch=element("button",null,"Clear batch"),batchCount=element("span","vmac-batch-count");
  batchFrame.setAttribute("aria-label","Batch framing filter");
  for(const b of [addCurrent,selectAll,clearBatch])b.type="button";
  batchControls.append(batchFrame,addCurrent,selectAll,clearBatch,batchCount);
  const batchScroll=element("div","vmac-batch-scroll"),matrix=element("table","vmac-matrix");
  batchScroll.append(matrix);batchPanel.append(batchControls,batchScroll,element("div","vmac-hint","Click or drag across a rectangle: start on an empty cell to select, or a checked cell to deselect. Release to apply. Other framings stay unchanged."));
  const viewHint=element("div","vmac-hint");
  root.append(batchPanel,viewHint);
  const state={root,overview,preview,image:null,imageURL:null,sourceKind:null,token:0,info:null,disposed:false,draft:null,drag:null,retainedLook:null,overviewAz:ORBIT_HOME.azimuth,overviewEl:ORBIT_HOME.elevation,raf:0,batchOpen:false,batchDrag:null,batchGrid:[],batchFrameByProfile:{},activeStepsProfile:null};
  node._vmac=state;
  infoButton.addEventListener("click",()=>{state.closeInfo=showCameraInfo(infoButton);});
  const getProfile=()=>all.find(p=>p.name===val(node,"lora_profile",all[0].name))||all[0];
  const description=()=>String(val(node,"subject_description","")||"");
  const resolve=(p,a,e,f)=>resolveProfile(p,a,e,f,description());
  function syncDescription(){
    const p=getProfile();descriptionRow.hidden=!p.requires_subject_description;
    if(document.activeElement!==descriptionInput)descriptionInput.value=description();
    profileNote.hidden=!p.profile_note;
    profileNote.textContent=p.profile_note||"";
    profileNote.title=(p.base_model?p.base_model+" — ":"")+(p.profile_note||"");
  }
  function batchData(){
    try{const d=JSON.parse(val(node,"batch_angles","{}")||"{}");return d&&typeof d==="object"&&!Array.isArray(d)?d:{};}catch{return {};}
  }
  function batchEntries(p=getProfile()){
    const data=batchData(),list=data[p.id];if(!Array.isArray(list))return [];
    return list.filter(x=>x&&supportsPose(p,x.azimuth,x.elevation,x.framing));
  }
  const angleKey=x=>x.azimuth+"|"+x.elevation+"|"+x.framing;
  function writeBatch(p,entries){
    const data=batchData(),seen=new Set();
    data[p.id]=entries.filter(x=>{if(!supportsPose(p,x.azimuth,x.elevation,x.framing))return false;const k=angleKey(x);if(seen.has(k))return false;seen.add(k);return true;});
    // If the last selection is removed by toggling a cell, preserve the
    // actual shared inspection orientation without changing the prompt.
    // Clear batch explicitly resets this view instead.
    if(batchEntries(p).length&&!data[p.id].length){
      const sameView=state.overviewAz===Number(val(node,"azimuth",0))&&state.overviewEl===Number(val(node,"elevation",0));
      state.retainedLook=sameView?null:{azimuth:state.overviewAz,elevation:state.overviewEl};
      // Preserve the displayed orbit orientation when removing the final
      // batch cell, even if the front view was being inspected independently.
      if(settings().orbitLocked===true){state.overviewAz=ORBIT_HOME.azimuth;state.overviewEl=ORBIT_HOME.elevation;}
    }else if(data[p.id].length)state.retainedLook=null;
    set(node,"batch_angles",JSON.stringify(data));dirty(node);renderBatch();requestDraw();
  }
  function activateBatchAngle(p,entry){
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
  root.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&state.batchDrag){e.preventDefault();e.stopPropagation();cancelBatchDrag();}
  });
  function renderBatch(){
    cancelBatchDrag(false);
    const p=getProfile(),entries=batchEntries(p),count=entries.length;
    batchToggle.textContent="Batch angles · "+count;
    batchToggle.setAttribute("aria-pressed",String(state.batchOpen));
    batchCount.textContent=count?count+" generations":"1 generation (current)";
    if(!state.batchOpen)return;
    const active=state.batchFrameByProfile[p.id]||val(node,"framing",p.default_framing);
    const key=Object.hasOwn(p.framing,active)?active:p.default_framing;
    state.batchFrameByProfile[p.id]=key;
    if(batchFrame.dataset.profile!==p.id){
      batchFrame.replaceChildren(...Object.entries(p.framing).map(([k,f])=>{const o=element("option",null,f.label);o.value=k;return o;}));batchFrame.dataset.profile=p.id;
    }
    batchFrame.value=key;
    const selected=new Set(entries.map(angleKey)),angles=Object.keys(p.azimuth).map(Number).sort((a,b)=>a-b);
    const elevations=Object.keys(p.elevation).map(Number).sort((a,b)=>a-b),head=element("tr");
    head.append(element("th",null,"EL / AZ"));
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
    const p=getProfile(),res=resolve(p,val(node,"azimuth",0),val(node,"elevation",0),val(node,"framing",p.default_framing));
    // Important: only show legal framing options for this profile.
    const fw=widget(node,"framing");
    if(fw){fw.options??={};fw.options.values=Object.keys(p.framing);fw.value=res.framing;}
    const ew=widget(node,"elevation");if(ew){ew.options??={};const keys=Object.keys(p.elevation).map(Number);ew.options.min=Math.min(...keys);ew.options.max=Math.max(...keys);}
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
    const p=getProfile();const draft=state.draft||{azimuth:Number(val(node,"azimuth",0)),elevation:Number(val(node,"elevation",0))};
    const resolved=resolve(p,draft.azimuth,draft.elevation,val(node,"framing",p.default_framing));
    const curFrame=resolved.framing;
    if(frame.dataset.profile!==p.id){frame.replaceChildren(...Object.entries(p.framing).map(([k,f])=>{const o=element("option",null,f.label);o.value=k;return o;}));frame.dataset.profile=p.id;}
    frame.value=curFrame;az.textContent="AZ "+resolved.azimuth+"°"+(Math.round(draft.azimuth)!==resolved.azimuth?" (snap)":"");el.textContent="EL "+resolved.elevation+"°"+(Math.round(draft.elevation)!==resolved.elevation?" (snap)":"");
    promptText.textContent=resolved.prompt;syncSteps();syncDescription();
    const batch=batchEntries(p),batchMode=batch.length>0;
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
    state.info=renderCameraViews(overview,preview,{image:state.image,profile:p,batch,retainedLook:state.retainedLook,azimuth:draft.azimuth,elevation:draft.elevation,pivotX:Number(val(node,"pivot_x",.5)),pivotY:Number(val(node,"pivot_y",.5)),settings:settings(),overviewAz:state.overviewAz,overviewEl:state.overviewEl,orbitZoom:settings().orbitZoom,lookZoom:settings().lookZoom});
  }
  function requestDraw(){if(!state.raf&&!state.disposed)state.raf=requestAnimationFrame(draw);}
  orbitLock.addEventListener("change",()=>{
    settings().orbitLocked=orbitLock.checked;
    dirty(node);requestDraw();
  });
  function commit(a,e){
    const p=getProfile(),res=resolve(p,a,e,val(node,"framing",p.default_framing));
    const es=Object.keys(p.elevation).map(Number);
    const snap=val(node,"snap_to_lora",true);
    set(node,"azimuth",snap?res.azimuth:Math.round(wrap(a))%360);
    set(node,"elevation",snap?res.elevation:Math.round(clamp(e,Math.min(...es),Math.max(...es))));
    state.draft=null;state.retainedLook=null;dirty(node);requestDraw();
  }
  function changeFrame(key){const p=getProfile();if(p.framing[key]){set(node,"framing",key);if(p.pose_prompts&&val(node,"snap_to_lora",true))commit(val(node,"azimuth",0),val(node,"elevation",0));else{dirty(node);requestDraw();}}}
  function setImage(url,label,kind){
    if(!url){state.image=null;state.imageURL=null;state.sourceKind=null;state.token++;status.textContent="Connect IMAGE, then execute node once";requestDraw();return;}
    if(state.imageURL===url&&state.image)return;
    const token=++state.token,im=new Image();state.imageURL=url;state.sourceKind=kind;state.image=null;
    status.textContent="Loading source…";requestDraw();
    im.onload=()=>{if(token!==state.token||state.disposed)return;state.image=im;status.textContent=label+" · "+im.naturalWidth+" × "+im.naturalHeight;requestDraw();};
    im.onerror=()=>{if(token!==state.token||state.disposed)return;state.imageURL=null;state.sourceKind=null;status.textContent="Preview unavailable — run this node";requestDraw();};
    im.src=url;
  }
  function refreshSource(){
    const source=inputSource(node),upstream=node.getInputNode?.(0);
    state.lastUpstreamNode=upstream;state.lastUpstream=source?.url;
    if(source)setImage(source.url,source.label,"upstream");
    else if(!upstream||upstream._valhallaLocal&&(!val(upstream,"image","")||String(val(upstream,"image","")).startsWith("(select")))setImage(null);
    else if(!state.image)status.textContent="Run node once to receive the actual IMAGE";
    else status.textContent="Last executed IMAGE · run again to refresh";
  }
  state.refreshSource=refreshSource;state.setImage=setImage;state.requestDraw=requestDraw;
  function alignInspectionToActive(){
    state.retainedLook=null;
    if(batchEntries().length){state.overviewAz=Number(val(node,"azimuth",0));state.overviewEl=Number(val(node,"elevation",0));}
  }
  state.sync=()=>{state.activeStepsProfile=getProfile().id;syncProfile();alignInspectionToActive();syncSteps();syncDescription();for(const [k,i] of Object.entries(optionInputs))i.checked=settings()[k];opacity.value=String(Math.round(settings().backOpacity*100));renderBatch();requestDraw();};
  function position(e,cv){const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*cv.clientWidth/Math.max(1,r.width),(e.clientY-r.top)*cv.clientHeight/Math.max(1,r.height)];}
  function onPointerDown(e){
    if((e.button!==0&&e.button!==1)||state.drag)return;e.preventDefault();e.stopPropagation();
    const cv=e.currentTarget,p=position(e,cv);
    const batchMode=batchEntries().length>0;
    if(batchMode&&cv===overview&&settings().orbitLocked===true)return;
    let mode=batchMode?"batch-inspect":e.altKey||e.button===1?"inspect":"orbit";
    if(cv===overview&&mode==="orbit"){
      for(const key of ["az","el"]){const q=state.info?.handles?.[key];if(q&&Math.hypot(p[0]-q[0],p[1]-q[1])<13){mode=key;break;}}
    }
    const retained=cv===preview&&mode==="orbit"?state.retainedLook:null;
    state.drag={mode,canvas:cv,pointerId:e.pointerId,x:e.clientX,y:e.clientY,azimuth:retained?.azimuth??Number(val(node,"azimuth",0)),elevation:retained?.elevation??Number(val(node,"elevation",0)),oaz:state.overviewAz,oel:state.overviewEl};
    cv.setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e){
    if(!state.drag||state.drag.canvas!==e.currentTarget||state.drag.pointerId!==e.pointerId)return;e.preventDefault();e.stopPropagation();
    const d=state.drag,dx=e.clientX-d.x,dy=e.clientY-d.y,p=getProfile();
    const r=e.currentTarget.getBoundingClientRect(),scale=clamp((e.currentTarget.clientWidth||r.width)/Math.max(1,r.width),.3,4);
    if(d.mode==="batch-inspect"){
      // Shared inspection orientation, or Camera Look alone if orbit is locked.
      // Never commit a generation pose.
      if(d.canvas===overview&&settings().orbitLocked===true)return;
      state.overviewAz=wrap(d.oaz+dx*scale*.9);
      state.overviewEl=clamp(d.oel-dy*scale*.65,-90,90);
      requestDraw();return;
    }
    if(d.mode==="inspect"){
      state.overviewAz=wrap(d.oaz-dx*scale*.7);state.overviewEl=clamp(d.oel+dy*scale*.55,-70,85);requestDraw();return;
    }
    state.retainedLook=null;
    const es=Object.keys(p.elevation).map(Number);
    state.draft={azimuth:wrap(d.azimuth+(d.mode==="el"?0:dx*scale*.9)),elevation:clamp(d.elevation+(d.mode==="az"?0:-dy*scale*.65),Math.min(...es),Math.max(...es))};
    requestDraw();
  }
  function endPointer(e){
    if(!state.drag||state.drag.canvas!==e.currentTarget||state.drag.pointerId!==e.pointerId)return;
    e.stopPropagation();const d=state.draft;state.drag=null;if(d)commit(d.azimuth,d.elevation);else requestDraw();
  }
  for(const cv of [overview,preview]){
    cv.addEventListener("pointerdown",onPointerDown);cv.addEventListener("pointermove",onPointerMove);cv.addEventListener("pointerup",endPointer);cv.addEventListener("pointercancel",endPointer);cv.addEventListener("lostpointercapture",endPointer);
    cv.addEventListener("wheel",e=>{e.preventDefault();e.stopPropagation();const key=cv===overview?"orbitZoom":"lookZoom";const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?160:1);const prefs=settings();prefs[key]=clamp(prefs[key]*Math.exp(-dy*.0018),.5,3.5);dirty(node);requestDraw();},{passive:false});
    cv.addEventListener("contextmenu",e=>e.preventDefault());
  }
  root.addEventListener("pointerdown",e=>e.stopPropagation());root.addEventListener("mousedown",e=>e.stopPropagation());
  root.addEventListener("wheel",e=>e.stopPropagation(),{passive:true});
  stepsInput.addEventListener("change",()=>{
    const value=normalizeStepsOverride(stepsInput.value);
    set(node,"steps_override",value);dirty(node);
    stepsInput.value=String(suggestedSteps(getProfile(),value).value);syncSteps();requestDraw();
  });
  stepsReset.addEventListener("click",()=>{set(node,"steps_override",0);stepsInput.value=String(suggestedSteps(getProfile(),0).value);syncSteps();dirty(node);requestDraw();});
  descriptionInput.addEventListener("input",()=>{set(node,"subject_description",descriptionInput.value);dirty(node);renderBatch();requestDraw();});
  frame.addEventListener("change",()=>changeFrame(frame.value));
  batchToggle.addEventListener("click",()=>{
    state.batchOpen=!state.batchOpen;batchPanel.hidden=!state.batchOpen;
    if(state.batchOpen){state.batchFrameByProfile[getProfile().id]=val(node,"framing",getProfile().default_framing);if((node.size?.[1]||0)<750)node.setSize?.([node.size?.[0]||680,750]);}
    renderBatch();requestDraw();
  });
  batchFrame.addEventListener("change",()=>{state.batchFrameByProfile[getProfile().id]=batchFrame.value;renderBatch();});
  addCurrent.addEventListener("click",()=>{
    const p=getProfile(),r=resolve(p,val(node,"azimuth",0),val(node,"elevation",0),val(node,"framing",p.default_framing));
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
    const p=getProfile(),d=p.default_pose||{azimuth:0,elevation:0,framing:p.default_framing};
    set(node,"framing",d.framing);set(node,"pivot_x",.5);set(node,"pivot_y",.5);
    commit(d.azimuth,d.elevation);
    if(batchEntries(p).length)alignInspectionToActive();
    else {state.overviewAz=ORBIT_HOME.azimuth;state.overviewEl=ORBIT_HOME.elevation;}
    renderBatch();requestDraw();
  }
  clearBatch.addEventListener("click",()=>{writeBatch(getProfile(),[]);resetCamera();});
  reset.addEventListener("click",resetCamera);
  copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(promptText.textContent);copy.textContent="Copied";setTimeout(()=>{if(!state.disposed)copy.textContent="Copy";},1000);}catch{const range=document.createRange();range.selectNodeContents(promptText);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);copy.textContent="Select + Ctrl+C";}});
  // Hide native technical widgets without changing their types, values, or
  // serialization. ComfyUI 1.55+ uses hidden/visibility for both renderers.
  for(const key of INTERNAL_FIELDS){
    const w=widget(node,key);if(!w)continue;w.options??={};w.hidden=true;w.options.hidden=true;w.options.hideInPanel=true;
    w.computeSize=()=>[0,-4];
  }
  if(typeof val(node,"batch_angles",null)!=="string")set(node,"batch_angles","{}");
  for(const key of ["lora_profile",...INTERNAL_FIELDS]){
    const w=widget(node,key);if(!w)continue;
    const previous=w.callback;w.callback=function(...args){
      const result=previous?.apply(this,args);
      const id=getProfile().id;
      if(key==="lora_profile" && state.activeStepsProfile!==null && state.activeStepsProfile!==id){
        set(node,"steps_override",0);
      }
      state.activeStepsProfile=id;
      syncProfile(key==="lora_profile");if(key==="lora_profile")alignInspectionToActive();else if(key==="azimuth"||key==="elevation")state.retainedLook=null;syncSteps();syncDescription();renderBatch();dirty(node);requestDraw();return result;
    };
  }
  // Let the DOM-widget renderer allocate remaining node height. A fixed
  // computeSize override turns this widget into a fixed-height rectangle.
  // Use an intrinsic minimum independent of the current DOM measurement.
  // Measuring wrapped controls while the host still has a narrow provisional
  // width can feed a huge height back into LiteGraph, which is then persisted.
  // Narrow manual layouts get a small predictable allowance for wrapped rows.
  const minHeight=()=>{
    const p=getProfile(),g=geometry(node),width=(g.ready?validNodeSize(node.size):g.size)?.[0]??DEFAULT_NODE_SIZE[0];
    return (state.batchOpen?585:405)+(p.requires_subject_description?34:0)+(p.profile_note?15:0)+(width<700?36:0);
  };
  state.minHeight=minHeight;
  let editor;
  const syncWidth=()=>syncCameraWidgetWidth(geometry(node).ready?node:{size:geometry(node).size},editor);
  // Keep only the horizontal DOM widget bound to node geometry. The native
  // renderer still allocates height and subtracts its own margins. onDraw
  // also repairs any cached width restored after onResize/onConfigure.
  const resizeEditor=()=>{syncWidth();requestDraw();};
  state.resizeEditor=resizeEditor;
  editor=node.addDOMWidget("camera_editor","vmac_camera",root,{
    serialize:false,hideOnZoom:false,getValue:()=>"",setValue:()=>{},
    getMinHeight:minHeight,getHeight:()=>"100%",afterResize:resizeEditor,
    onDraw:()=>{if(syncWidth())requestDraw();}
  });
  syncWidth();
  // API serialization (options.serialize) and workflow persistence
  // (widget.serialize) are separate in modern ComfyUI. Exclude the editor
  // from both, so a saved empty placeholder cannot shift later INT values.
  if(editor)editor.serialize=false;
  // Do not override computeSize or computeLayoutSize: modern LiteGraph
  // treats the former as fixed height, while legacy DOM widgets resolve the
  // percentage supplied by getHeight. Both need native layout ownership.
  state.resizeObserver=new ResizeObserver(requestDraw);
  for(const target of [root,views,overview,preview])state.resizeObserver.observe(target);
  // Prefer executed image output after a run; before the first run, poll
  // only existing source preview metadata (never make background GPU jobs).
  state.poll=setInterval(()=>{
    if(state.disposed)return;
    const upstream=node.getInputNode?.(0),source=inputSource(node);
    const changed=upstream!==state.lastUpstreamNode;
    if(changed){state.lastUpstreamNode=upstream;state.lastUpstream=null;state.lastExecSource=null;}
    if(!upstream||upstream._valhallaLocal&&(!val(upstream,"image","")||String(val(upstream,"image","")).startsWith("(select"))){
      if(state.imageURL)setImage(null);return;
    }
    if(source&&source.url!==state.lastUpstream){
      state.lastUpstream=source.url;
      if(state.sourceKind!=="executed"||state.lastExecSource!==source.url)setImage(source.url,source.label,"upstream");
    }else if(changed&&!source){setImage(null);status.textContent="Run node once to receive the actual IMAGE";}
  },800);
  state.sync();refreshSource();requestDraw();
  resizeEditor();
}
async function attach(node){
  if(node._vmac||node._vmacAttaching||node._vmacRemoved)return;
  node._vmacAttaching=true;
  try{
    const all=await profiles();
    if(!node._vmacRemoved){
      // addDOMWidget and native layout may call setSize/onResize. Keep the
      // saved (or most recently manually resized) geometry until binding ends.
      preserveGeometry(node,null,()=>bindEditor(node,all));
      // Re-apply after native DOM/layout mount as well as synchronous attach.
      // This is bounded to startup; normal user resize remains unrestricted.
      if(node._vmac)settleGeometry(node);
      if(node._vmacPendingPreview){const data=node._vmacPendingPreview;node._vmacPendingPreview=null;receive(node,data);}
    }
  }
  catch(e){console.error("[Valhalla Multi-Angle Camera]",e);}
  finally{node._vmacAttaching=false;}
}
function receive(node,message){
  const state=node._vmac;if(!state){node._vmacPendingPreview=message;return;}
  const meta=message?.camera_preview?.[0];
  if(meta){state.lastExecSource=inputSource(node)?.url;state.setImage(imageURL(meta),"Executed IMAGE","executed");}
  else if(message?.camera_preview_error?.[0])console.warn("[Valhalla camera] preview:",message.camera_preview_error[0]);
  state.requestDraw();
}
function reportPortRepair(report){
  if(report.nodes)console.info("[Valhalla Multi-Angle Camera] Repaired saved output slots",report.nodes,report.links);
  for(const item of report.skipped)console.warn("[Valhalla Multi-Angle Camera] Node",item.id,item.reason+"; reconnect the affected ports manually.");
}
app.registerExtension({
  name:"Valhalla.MultiAngleCamera",
  beforeConfigureGraph(graphData){reportPortRepair(repairCameraWorkflowPorts(graphData));},
  async beforeRegisterNodeDef(nodeType,nodeData){
    if(nodeData.name!==NODE)return;
    const proto=nodeType.prototype;
    // The factory may call computeSize *after* onNodeCreated. Set its type-level
    // default before any instances exist, and distinguish later minimum-size
    // queries from initial layout. The static default must not become a permanent
    // 960x680 lower bound for users resizing the camera.
    nodeType.size=[...DEFAULT_NODE_SIZE];
    proto.computeSize=function(out){
      const g=this._vmacGeometry;
      return writeSize(out,g?.ready?nativeMinimum(this):(g?.size??DEFAULT_NODE_SIZE));
    };
    const menu=proto.getExtraMenuOptions;
    proto.getExtraMenuOptions=function(canvas,options,...args){
      const result=menu?.call(this,canvas,options,...args);
      if(Array.isArray(options))options.push({content:"Reset camera node size",callback:()=>resetGeometry(this)});
      return result;
    };
    // Run before the native configure/array merge, not after onConfigure.
    const configure=proto.configure;
    if(typeof configure==="function")proto.configure=function(info,...args){
      const repair=prepareCameraNodeConfiguration(this,info);
      reportPortRepair(repair.report);
      return preserveGeometry(this,validNodeSize(info?.size),()=>configure.call(this,repair.configuration,...args));
    };
    const created=proto.onNodeCreated;proto.onNodeCreated=function(...args){
      const r=preserveGeometry(this,DEFAULT_NODE_SIZE,()=>created?.apply(this,args));
      repairStepsWidget(this);void attach(this);return r;
    };
    const added=proto.onAdded;proto.onAdded=function(...args){
      const g=geometry(this);
      const desired=g.ready?validNodeSize(this.size):null;
      const r=preserveGeometry(this,desired,()=>added?.apply(this,args));
      settleGeometry(this);return r;
    };
    const resized=proto.onResize;proto.onResize=function(...args){
      const r=resized?.apply(this,args),g=geometry(this);
      // Initial automatic reflows are not user edits. A native live resize
      // gesture (legacy canvas), or any resize after settling, takes ownership.
      const actual=validNodeSize(this.size)??validNodeSize(args[0]);
      if(!g.depth&&actual&&(g.ready||app.canvas?.resizing_node===this))g.size=actual;
      this._vmac?.resizeEditor?.();return r;
    };
    const configured=proto.onConfigure;proto.onConfigure=function(...args){
      // Some frontends invoke onConfigure directly. The outer configure guard
      // is optional; nested guards restore only after native configuration.
      return preserveGeometry(this,validNodeSize(args[0]?.size),()=>{
        const r=configured?.apply(this,args);repairStepsWidget(this,args[0]);
        if(this._vmac){this._vmac.sync();this._vmac.refreshSource();settleGeometry(this);}else void attach(this);
        return r;
      });
    };
    const serialized=proto.onSerialize;proto.onSerialize=function(info,...args){
      const r=serialized?.call(this,info,...args),g=geometry(this);
      // Native workflow size is the portable source of truth. Do not persist
      // a transient compact size while an editor is being added/configured.
      if(info&&typeof info==="object"){
        const actual=g.depth||!g.ready?g.size:(validNodeSize(this.size)??g.size);
        info.size=[...actual];g.size=[...actual];
      }
      return r;
    };
    const executed=proto.onExecuted;proto.onExecuted=function(message,...args){const r=executed?.call(this,message,...args);receive(this,message);return r;};
    const changed=proto.onConnectionsChange;proto.onConnectionsChange=function(...args){const r=changed?.apply(this,args);if(this._vmac)setTimeout(()=>this._vmac?.refreshSource(),20);return r;};
    const removed=proto.onRemoved;proto.onRemoved=function(...args){this._vmacRemoved=true;const g=this._vmacGeometry;if(g){++g.layoutToken;if(g.layoutRaf)cancelAnimationFrame(g.layoutRaf);g.layoutRaf=0;}const s=this._vmac;if(s){s.disposed=true;s.closeInfo?.();s.cancelBatchDrag?.(false);s.resizeObserver?.disconnect();clearInterval(s.poll);if(s.raf)cancelAnimationFrame(s.raf);this._vmac=null;}return removed?.apply(this,args);};
  }
});

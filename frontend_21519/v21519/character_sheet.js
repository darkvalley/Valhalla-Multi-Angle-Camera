import {sampleProfileFacing} from "./sheet_facing.js";
// Pure selection and pixel geometry must match character_sheet.py.
export const REQUIRED_SHEET_VIEWS=["front","three_quarter","side","back"];
export const OPTIONAL_SHEET_VIEWS=["opposite_side","opposite_three_quarter"];
export const SHEET_VIEWS=[...REQUIRED_SHEET_VIEWS,...OPTIONAL_SHEET_VIEWS];
export const SHEET_LABELS={front:"Front",three_quarter:"3/4",side:"Side",back:"Back",opposite_side:"Side",opposite_three_quarter:"3/4"};
const COLORS={front:"#4be4bd",three_quarter:"#ffc15a",side:"#67b6ff",back:"#dc91ff",opposite_side:"#f58caa",opposite_three_quarter:"#b4e56a"};
const validMask=b=>Array.isArray(b)&&b.length===4&&b.every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&b[0]<b[2]&&b[1]<b[3];
function maskAngle(name,config){
  const d=config.side==="right"?1:-1;
  return ({front:0,back:180,three_quarter:45*d,side:90*d,opposite_side:-90*d,opposite_three_quarter:-45*d}[name]+360)%360;
}
function maskLabel(name,config){return SHEET_LABELS[name]+" · "+maskAngle(name,config)+"°";}
export function columnMasks(count=4){
  const views=count===6?SHEET_VIEWS:REQUIRED_SHEET_VIEWS;
  return Object.fromEntries(views.map((name,i)=>[name,[i/views.length,0,(i+1)/views.length,1]]));
}
export function normalizeMasks(raw=""){
  if(typeof raw==="string")try{raw=JSON.parse(raw);}catch{raw={};}
  raw=raw&&typeof raw==="object"?raw:{};
  const masks={};
  REQUIRED_SHEET_VIEWS.forEach((key,i)=>{
    const b=raw.masks?.[key];
    masks[key]=validMask(b)?[...b]:[i/4,0,(i+1)/4,1];
  });
  for(const key of OPTIONAL_SHEET_VIEWS)if(validMask(raw.masks?.[key]))masks[key]=[...raw.masks[key]];
  return {version:2,side:raw.side==="left"?"left":"right",facing_mode:raw.facing_mode==="manual"?"manual":"auto",mirror:raw.mirror!==false,masks};
}
export function selectSheetView(config,azimuth){
  const d=config.side==="right"?1:-1;
  const candidates=[["front",0,false],["back",180,false],["three_quarter",45*d,false],["side",90*d,false],["side",-90*d,true],["three_quarter",-45*d,true]];
  const distance=a=>Math.abs(((Number(azimuth)-a+180)%360+360)%360-180);
  let best=candidates[0];
  for(const candidate of candidates)if(distance(candidate[1])<distance(best[1]))best=candidate;
  let [view,angle,opposite]=best;
  // A real opposite view takes precedence over the mirrored fallback.
  if(opposite&&config.masks["opposite_"+view]){view="opposite_"+view;opposite=false;}
  return {view,angle:(angle+360)%360,mirrored:opposite&&config.mirror,opposite,mask:config.masks[view]};
}
// A real crop has a discrete captured angle, not the continuous orbit
// angle. An unmirrored opposite fallback still depicts its original side.
// Physical crop direction is independent from the requested camera. A
// character sheet is arbitrary pixel data: its labels do not prove which
// way the photographed person faces. Calibrate the actual Current overlay
// without changing image selection, generation or the authored skeleton.
export const sheetFacingGroup=view=>view.view==="front"||view.view==="back"?"frontBack":"profiles";
export function sheetPoseAzimuth(view,facing=null){
  const angle=view.opposite&&!view.mirrored?(360-view.angle)%360:view.angle;
  if(facing?.[sheetFacingGroup(view)]!==true)return angle;
  // A reversed profile changes 90 <-> 270 and 45 <-> 315, not 45 <-> 225.
  // Both real opposite crops and mirrored fallbacks stay complementary.
  return sheetFacingGroup(view)==="frontBack"?(angle+180)%360:(360-angle)%360;
}
export function sheetFacingLabel(angle){
  return angle===0?"Toward camera":angle===180?"Away from camera":angle<180?"Nose ←":"Nose →";
}
export function sheetLabel(view){return SHEET_LABELS[view.view]+(OPTIONAL_SHEET_VIEWS.includes(view.view)?" · "+view.angle+"°":"")+(view.mirrored?" · mirrored":view.opposite?" · opposite source":"");}
export function pixelBounds([x0,y0,x1,y1],width,height){
  const left=Math.min(width-1,Math.floor(x0*width+.5)),top=Math.min(height-1,Math.floor(y0*height+.5));
  return [left,top,Math.min(width,Math.max(left+1,Math.floor(x1*width+.5))),Math.min(height,Math.max(top+1,Math.floor(y1*height+.5)))];
}
export function detectSheetFacing(image,config){
  if(config.facing_mode==="manual"||!validMask(config.masks?.side)||!image?.naturalWidth||!image.naturalHeight)return null;
  return sampleProfileFacing(image,pixelBounds(config.masks.side,image.naturalWidth,image.naturalHeight));
}
export function cropSheetPreview(image,view){
  const [x0,y0,x1,y1]=pixelBounds(view.mask,image.naturalWidth,image.naturalHeight);
  const c=document.createElement("canvas");c.width=x1-x0;c.height=y1-y0;
  // The existing camera/pose renderers read naturalWidth/naturalHeight.
  c.naturalWidth=c.width;c.naturalHeight=c.height;
  const ctx=c.getContext("2d");
  if(view.mirrored){ctx.translate(c.width,0);ctx.scale(-1,1);}
  ctx.drawImage(image,x0,y0,c.width,c.height,0,0,c.width,c.height);
  return c;
}
export function openCharacterSheetEditor(image,raw,onApply){
  const config=normalizeMasks(raw);
  let active="front",drag=null;
  const element=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;return e;};
  const modal=element("div");
  modal.setAttribute("role","dialog");modal.setAttribute("aria-label","Character sheet mask editor");
  modal.style.cssText="position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:#000a;padding:16px;box-sizing:border-box;font:13px system-ui;color:#e0eaf8";
  const panel=element("section");
  panel.style.cssText="background:#192331;border:1px solid #53677e;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:12px;width:min(1100px,96vw);max-height:94vh;overflow:auto;box-shadow:0 12px 50px #000b";
  modal.append(panel);
  const row=()=>{const r=element("div");r.style.cssText="display:flex;align-items:center;gap:8px;flex-wrap:wrap";panel.append(r);return r;};
  const button=(label,action,parent)=>{const b=element("button",label);b.type="button";b.style.cssText="padding:6px 12px;border:1px solid #52677e;background:#28384b;color:inherit;border-radius:5px;cursor:pointer;font:inherit";b.addEventListener("click",action);parent.append(b);return b;};
  const top=row(),title=element("strong","Character sheet · 4/6 view masks");title.style.cssText="font-size:16px;flex:1";top.append(title);
  const close=()=>{document.removeEventListener("keydown",key);modal.remove();};
  const key=e=>{if(e.key==="Escape"){e.stopPropagation();close();}};
  button("✕",close,top);
  const help=element("div","Map the four required views, and optionally the two opposite views. Select a view and drag a rectangle around its figure. Missing optional views use the original fallback.");panel.append(help);
  const tabs=row(),buttons={};
  for(const name of SHEET_VIEWS)buttons[name]=button(maskLabel(name,config),()=>{if(drag)return;active=name;draw();},tabs);
  const actions=row();
  button("Reset 4 columns",()=>{if(drag)return;config.masks=columnMasks(4);active="front";draw();},actions);
  button("Reset 6 columns",()=>{if(drag)return;config.masks=columnMasks(6);active="front";draw();},actions);
  const remove=button("Remove optional mask",()=>{if(!drag&&OPTIONAL_SHEET_VIEWS.includes(active)){delete config.masks[active];draw();}},actions);
  const mappingStatus=element("span");mappingStatus.style.cssText="font-size:12px;color:#b9c9d9;flex:1";actions.append(mappingStatus);
  const holder=element("div");holder.style.cssText="display:flex;justify-content:center;min-height:0;overflow:auto;background:#111822;border-radius:4px";panel.append(holder);
  const c=element("canvas"),ratio=Math.min(1,1600/image.naturalWidth,1200/image.naturalHeight);
  c.width=Math.max(1,Math.round(image.naturalWidth*ratio));c.height=Math.max(1,Math.round(image.naturalHeight*ratio));
  c.style.cssText="display:block;width:min(100%, "+(c.width/c.height*60)+"vh, "+c.width+"px);height:auto;align-self:start;touch-action:none;cursor:crosshair";holder.append(c);
  const ctx=c.getContext("2d");
  function draw(){
    ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
    const count=Object.keys(config.masks).length;
    title.textContent="Character sheet · "+count+"/6 view masks";
    mappingStatus.textContent=count===6?"All six real views mapped":(6-count)+" optional view"+(count===5?"":"s")+" unmapped · fallback";
    remove.disabled=!OPTIONAL_SHEET_VIEWS.includes(active)||!config.masks[active]||Boolean(drag);
    apply.textContent="Save "+count+" masks";
    for(const name of SHEET_VIEWS){
      const b=buttons[name];b.style.borderColor=COLORS[name];b.style.background=name===active?COLORS[name]+"55":"#28384b";b.setAttribute("aria-pressed",String(name===active));
      const mapped=Boolean(config.masks[name]),optional=OPTIONAL_SHEET_VIEWS.includes(name);
      b.textContent=maskLabel(name,config)+(optional&&!mapped?" +":"");
      b.title=optional?(mapped?"Optional real view mapped":"Optional · drag a rectangle to add this view"):"Required reference view";
      b.style.borderStyle=mapped?"solid":"dashed";
      const box=drag&&name===active?drag.box:config.masks[name];
      if(!box)continue;
      const [x0,y0,x1,y1]=box,[x,y,w,h]=[x0*c.width,y0*c.height,(x1-x0)*c.width,(y1-y0)*c.height];
      ctx.fillStyle=COLORS[name]+"26";ctx.fillRect(x,y,w,h);ctx.strokeStyle=COLORS[name];ctx.lineWidth=name===active?3:2;ctx.strokeRect(x,y,w,h);
      const label=maskLabel(name,config),fs=Math.max(13,Math.round(c.width/80));ctx.font="bold "+fs+"px system-ui";
      const tw=ctx.measureText(label).width+14,lh=fs+10;ctx.fillStyle="#101723dd";ctx.fillRect(x+3,y+3,tw,lh);ctx.fillStyle=COLORS[name];ctx.fillText(label,x+10,y+fs+6);
    }
  }
  const pos=e=>{const r=c.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))];};
  function move(e){if(!drag||drag.id!==e.pointerId)return;const [x,y]=pos(e),[a,b]=drag.start;drag.box=[Math.min(a,x),Math.min(b,y),Math.max(a,x),Math.max(b,y)];draw();}
  c.addEventListener("pointerdown",e=>{if(e.button!==0||drag)return;e.preventDefault();const p=pos(e);drag={id:e.pointerId,start:p,box:[...p,...p]};c.setPointerCapture(e.pointerId);draw();});
  c.addEventListener("pointermove",move);
  c.addEventListener("pointerup",e=>{if(!drag||drag.id!==e.pointerId)return;move(e);const b=drag.box;if((b[2]-b[0])*c.width>=4&&(b[3]-b[1])*c.height>=4)config.masks[active]=b;drag=null;draw();});
  c.addEventListener("pointercancel",()=>{drag=null;draw();});
  const options=row(),direction=element("select");
  for(const [v,t] of [["auto","Auto · detect profile direction"],["right","Nose points LEFT ← (AZ 90°)"],["left","Nose points RIGHT → (AZ 270°)"]]){const o=element("option",t);o.value=v;direction.append(o);}
  direction.style.cssText="background:#101723;color:inherit;padding:5px;border:1px solid #53677e;border-radius:4px";direction.title="Auto checks silhouette nose and shoes; if uncertain, choose the actual direction of the original Side crop manually.";direction.value=config.facing_mode==="manual"?config.side:"auto";direction.addEventListener("change",()=>{config.facing_mode=direction.value==="auto"?"auto":"manual";if(config.facing_mode==="manual")config.side=direction.value;else config.side=detectSheetFacing(image,config)?.side??config.side;draw();});
  options.append(element("span","Required side / 3/4 orientation:"),direction);
  const label=element("label"),mirror=element("input");mirror.type="checkbox";mirror.checked=config.mirror;mirror.addEventListener("change",()=>{config.mirror=mirror.checked;});label.append(mirror,document.createTextNode(" Mirror unmapped opposite views"));options.append(label);
  const foot=row();foot.style.justifyContent="flex-end";button("Cancel",close,foot);const apply=button("Save 4 masks",()=>{const facing=detectSheetFacing(image,config);if(facing)config.side=facing.side;onApply(config);close();},foot);apply.style.background="#245c4e";
  // Keep Comfy canvas shortcuts/gestures out of the modal.
  for(const name of ["pointerdown","pointerup","pointermove","wheel","contextmenu","keydown","keyup"])modal.addEventListener(name,e=>e.stopPropagation());
  document.addEventListener("keydown",key);modal.addEventListener("keydown",key);
  document.body.append(modal);draw();apply.focus();return close;
}

// In-node mapping starts with ONLY explicitly saved boxes. Unlike legacy
// normalization, empty or partial data never fabricates the missing views.
export function explicitMasks(raw=""){
  if(typeof raw==="string")try{raw=JSON.parse(raw);}catch{raw={};}
  raw=raw&&typeof raw==="object"?raw:{};
  return {version:2,side:raw.side==="left"?"left":"right",facing_mode:raw.facing_mode==="manual"?"manual":"auto",mirror:raw.mirror!==false,
    masks:Object.fromEntries(SHEET_VIEWS.filter(k=>validMask(raw.masks?.[k])).map(k=>[k,[...raw.masks[k]]]))};
}
export function sheetMasksComplete(raw){
  const config=explicitMasks(raw);
  return REQUIRED_SHEET_VIEWS.every(k=>validMask(config.masks[k]));
}

// A local inline editor, not a document modal. Normalized coordinates are
// independent of zoom, CSS scale, source resolution and native graph size.
export function createInlineSheetEditor(image,raw,onApply,onCancel){
  const config=explicitMasks(raw);
  let active=REQUIRED_SHEET_VIEWS.find(k=>!config.masks[k])||"front",drag=null;
  const element=(tag,cls,label)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(label!==undefined)e.textContent=label;return e;};
  const root=element("section","vmac-sheet-editor");
  root.setAttribute("aria-label","Character sheet mask editor");
  const title=element("div","vmac-sheet-title"),progress=element("span","vmac-sheet-progress");
  title.append(element("strong",null,"CHARACTER SHEET · DRAW MASKS"),progress);
  root.append(title,element("div","vmac-hint","Choose a view, then drag a box around its figure. Front, 3/4, Side and Back are required."));
  const tabs=element("div","vmac-sheet-tabs"),buttons={};
  const button=(parent,label,fn)=>{const b=element("button",null,label);b.type="button";b.addEventListener("click",e=>{e.stopPropagation?.();if(!b.disabled)fn();});parent.append(b);return b;};
  for(const name of SHEET_VIEWS){
    buttons[name]=button(tabs,maskLabel(name,config),()=>{if(!drag){active=name;draw();}});
    buttons[name].setAttribute("aria-label",maskLabel(name,config));
  }
  root.append(tabs);
  const holder=element("div","vmac-sheet-stage"),canvas=element("canvas","vmac-sheet-canvas");
  canvas.setAttribute("aria-label","Draw character sheet masks");
  // Fixed backing resolution; absolutely positioned, so intrinsic image
  // dimensions cannot participate in the graph-node's layout measurement.
  const scale=Math.min(1,1800/image.naturalWidth,1500/image.naturalHeight);
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  canvas.style.aspectRatio=canvas.width+"/"+canvas.height;
  canvas.style.width="min(100cqw, "+(100*canvas.width/canvas.height)+"cqh)";canvas.style.height="auto";
  holder.append(canvas);root.append(holder);
  const options=element("div","vmac-sheet-options"),direction=element("select");
  direction.setAttribute("aria-label","Side orientation");
  for(const [v,t] of [["auto","Auto · detect profile direction"],["right","Nose points LEFT ← (90°)"],["left","Nose points RIGHT → (270°)"]]){const o=element("option",null,t);o.value=v;direction.append(o);}
  direction.title="Auto checks silhouette nose and shoes; if uncertain, choose the actual direction of the original Side crop manually.";direction.value=config.facing_mode==="manual"?config.side:"auto";direction.addEventListener("change",()=>{config.facing_mode=direction.value==="auto"?"auto":"manual";if(config.facing_mode==="manual")config.side=direction.value;else config.side=detectSheetFacing(image,config)?.side??config.side;draw();});
  const label=element("label"),mirror=element("input");mirror.type="checkbox";mirror.checked=config.mirror;
  mirror.addEventListener("change",()=>{config.mirror=mirror.checked;});
  label.append(mirror,document.createTextNode("Mirror missing opposite views"));options.append(direction,label);root.append(options);
  const actions=element("div","vmac-sheet-actions");
  const erase=button(actions,"Clear selected",()=>{delete config.masks[active];draw();});
  button(actions,"Clear all",()=>{config.masks={};active="front";draw();});
  if(onCancel)button(actions,"Cancel",onCancel);
  const apply=button(actions,"Open camera views",()=>{if(sheetMasksComplete(config)){const facing=detectSheetFacing(image,config);if(facing)config.side=facing.side;onApply(explicitMasks(config));}});
  apply.className="vmac-sheet-apply";root.append(actions);
  const ctx=canvas.getContext("2d");
  function draw(){
    const n=REQUIRED_SHEET_VIEWS.filter(k=>config.masks[k]).length,count=Object.keys(config.masks).length;
    progress.textContent=n+"/4 required · "+count+"/6 mapped";
    apply.disabled=n<4||Boolean(drag);erase.disabled=!config.masks[active]||Boolean(drag);
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const name of SHEET_VIEWS){
      const b=buttons[name],mapped=Boolean(config.masks[name]);
      b.style.borderColor=COLORS[name];b.style.borderStyle=mapped?"solid":"dashed";b.style.background=name===active?COLORS[name]+"55":"#28384b";
      b.textContent=(mapped?"✓ ":"")+maskLabel(name,config)+(OPTIONAL_SHEET_VIEWS.includes(name)&&!mapped?" +":"");
      b.setAttribute("aria-label",maskLabel(name,config));b.setAttribute("aria-pressed",String(name===active));
      const box=drag&&name===active?drag.box:config.masks[name];if(!box)continue;
      const [x0,y0,x1,y1]=box,[x,y,w,h]=[x0*canvas.width,y0*canvas.height,(x1-x0)*canvas.width,(y1-y0)*canvas.height];
      const fs=Math.max(16,Math.round(canvas.width/68));
      ctx.fillStyle=COLORS[name]+"26";ctx.fillRect(x,y,w,h);ctx.strokeStyle=COLORS[name];ctx.lineWidth=name===active?Math.max(3,canvas.width/300):Math.max(2,canvas.width/500);ctx.strokeRect(x,y,w,h);
      ctx.font="bold "+fs+"px system-ui";const t=maskLabel(name,config);ctx.fillStyle="#101723dd";ctx.fillRect(x,y,ctx.measureText(t).width+12,fs+9);ctx.fillStyle=COLORS[name];ctx.fillText(t,x+6,y+fs+3);
    }
  }
  const pos=e=>{const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-r.left)/Math.max(1,r.width))),Math.max(0,Math.min(1,(e.clientY-r.top)/Math.max(1,r.height)))];};
  function move(e){if(!drag||drag.id!==e.pointerId)return;const [x,y]=pos(e),[a,b]=drag.start;drag.box=[Math.min(a,x),Math.min(b,y),Math.max(a,x),Math.max(b,y)];draw();}
  canvas.addEventListener("pointerdown",e=>{if(e.button!==0||drag)return;e.preventDefault();e.stopPropagation();const p=pos(e);drag={id:e.pointerId,start:p,box:[...p,...p]};canvas.setPointerCapture?.(e.pointerId);draw();});
  canvas.addEventListener("pointermove",move);
  canvas.addEventListener("pointerup",e=>{if(!drag||drag.id!==e.pointerId)return;move(e);const b=drag.box;if((b[2]-b[0])*canvas.width>=4&&(b[3]-b[1])*canvas.height>=4){config.masks[active]=b;active=REQUIRED_SHEET_VIEWS.find(k=>!config.masks[k])||active;}drag=null;draw();});
  canvas.addEventListener("pointercancel",()=>{drag=null;draw();});
  for(const name of ["pointerdown","pointerup","pointermove","wheel","contextmenu","keydown","keyup","dblclick"])root.addEventListener(name,e=>e.stopPropagation());
  draw();
  return {root,canvas,config,apply,dispose(){drag=null;canvas.width=1;canvas.height=1;root.remove?.();}};
}

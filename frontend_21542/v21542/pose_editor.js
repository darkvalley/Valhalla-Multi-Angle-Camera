import {createSketchControls} from "./sketch_profiles.js";
// The composer uses exactly the inline editor's renderer, pointer handlers,
// anatomy, selection, library and gesture history, with independent camera
// navigation and an always visible world floor.
import {inlinePosePanel} from "./pose_inline.js";
import {normalizePose,presetPose,BODY} from "./pose_core.js";
import {groundPose,groundPerson,catalogPose} from "./pose_catalog.js";
const el=(tag,text)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;return a;};
const button=(text,action)=>{const b=el("button",text);b.type="button";b.addEventListener("click",action);return b;};
const clone=v=>JSON.parse(JSON.stringify(v));
let activeDialog=null;
function styles(){
  if(document.getElementById("vmac-pose-styles-v21542"))return;
  const s=el("style");s.id="vmac-pose-styles-v21542";s.textContent=`
    dialog.vmac-pose-editor{box-sizing:border-box;width:min(1280px,96vw);max-height:94dvh;overflow:auto;background:#182331;color:#e3edf6;border:1px solid #53677e;border-radius:12px;padding:18px;font:14px system-ui,sans-serif;box-shadow:0 20px 70px #000b}
    .vmac-pose-editor::backdrop{background:#07101bd9}
    .vmac-pose-editor *{box-sizing:border-box}
    .vmac-pose-editor h2{margin:0 0 4px;font-size:23px}
    .vmac-pose-editor p{margin:5px 0 12px;color:#b8cce1}
    .vmac-pose-editor button,.vmac-pose-editor input,.vmac-pose-editor select{background:#28394c;color:#e3edf6;border:1px solid #53677e;border-radius:5px;padding:7px 10px;font:inherit;min-width:0}
    .vmac-pose-editor button{cursor:pointer}.vmac-pose-editor button:hover{border-color:#86d3e2;background:#36556b}
    .vmac-pose-editor button:disabled{opacity:.4;cursor:default}
    .vmac-pose-editor button.vp-primary{background:#25786d;border-color:#65cbbb;font-weight:650}
    .vmac-pose-editor .vp-row,.vmac-pose-editor .vmac-pose-row{display:flex;flex-wrap:wrap;align-items:center;gap:7px;margin:6px 0}
    .vmac-pose-editor .vp-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(270px,335px);gap:12px}
    .vmac-pose-editor .vp-view{min-width:0;position:relative;background:#101723;border:1px solid #45566d;border-radius:6px;overflow:hidden}
    .vmac-pose-editor canvas{width:100%;height:min(64vh,680px);display:block;touch-action:none;cursor:grab}
    .vmac-pose-editor .vmac-sketch-options{display:flex;align-items:center;flex-wrap:wrap;gap:7px;min-width:0;padding:7px 0}
    .vmac-pose-editor .vmac-sketch-options label{display:flex;align-items:center;gap:6px;white-space:nowrap}
    .vmac-pose-editor .vmac-sketch-options input[type=color]{width:36px;height:29px;padding:2px;cursor:pointer}
    .vmac-pose-editor .vmac-sketch-options input[type=range]{width:112px;padding:0;accent-color:#82cfe3;cursor:ew-resize}
    .vmac-pose-editor .vmac-sketch-options select{padding:4px 7px;font-size:12px}
    .vmac-pose-editor .vmac-sketch-endpoint{color:#b8cce1}
    .vmac-pose-editor .vp-sidebar{display:flex;flex-direction:column;min-width:0;gap:8px;background:#1f2c3d;padding:10px;border-radius:6px}
    .vmac-pose-editor .vmac-pose-header{display:flex;gap:6px;flex-wrap:wrap}
    .vmac-pose-editor .vmac-pose-controls{display:flex;flex-direction:column;gap:4px;min-width:0}
    .vmac-pose-editor .vmac-pose-controls input,.vmac-pose-editor .vmac-pose-controls select{flex:1 1 125px;width:100%;max-width:100%}
    .vmac-pose-editor .vmac-pose-controls input[type=number]{flex:0 1 80px;width:80px}
    .vmac-pose-editor .vmac-pose-message{color:#b4c7d9;font-size:13px;overflow-wrap:anywhere}
    .vmac-pose-editor .vmac-connection-popup{position:absolute;z-index:5;display:flex;flex-direction:column;gap:4px;padding:6px;background:#203347;border:1px solid #7295b5;border-radius:6px;font-size:13px}
    .vmac-pose-editor .vmac-quick-popup { padding:7px; gap:4px; font-size:12px; box-sizing:border-box; overflow:auto; }
    .vmac-pose-editor .vmac-quick-popup select { display:block; box-sizing:border-box; width:100%; min-width:0; max-width:100%; font:12px system-ui; padding:4px 5px; background:#101723; color:#e2ecf8; border:1px solid #53677e; border-radius:4px; }
    .vmac-pose-editor .vmac-quick-label { display:block; color:#badce7; font:600 11px system-ui; white-space:normal; }
    .vmac-pose-editor .vmac-quick-alternates { display:flex; flex-direction:column; gap:6px; min-width:0; }
    .vmac-pose-editor .vmac-quick-row { display:flex; flex-direction:column; gap:3px; min-width:0; }
    .vmac-pose-editor .vmac-connection-head{display:flex;align-items:center;justify-content:space-between;gap:4px}

    .vmac-pose-editor .vmac-local-orbit{position:absolute;z-index:6;display:flex;align-items:center;touch-action:none}
    .vmac-pose-editor .vmac-local-orbit[hidden]{display:none!important}
    .vmac-pose-editor .vmac-orbit-toggle{font:600 11px system-ui!important;line-height:1.15;padding:5px 8px!important;color:#d7e5f0;background:#1a2939ee;border:1px solid #53677e;border-radius:5px;cursor:pointer;white-space:nowrap;box-shadow:0 2px 6px #0006}
    .vmac-pose-editor .vmac-orbit-toggle[aria-pressed="true"]{color:#fff3cb!important;background:#574923!important;border-color:#e5c46e!important;box-shadow:0 0 0 1px #e5c46e55}

    .vmac-pose-editor .vmac-detail-gallery{display:flex;flex-direction:column;gap:7px;background:#142331;border:1px solid #547f90;border-radius:7px;padding:9px;min-width:0}
    .vmac-pose-editor .vmac-detail-gallery strong{font-size:15px;color:#d9ecf4}
    .vmac-pose-editor .vmac-detail-scope{font-size:12px;color:#f1ca79}
    .vmac-pose-editor .vmac-detail-tabs{display:flex;gap:5px;flex-wrap:wrap}
    .vmac-pose-editor .vmac-detail-tabs button{font-size:12px;padding:5px 7px}
    .vmac-pose-editor .vmac-detail-tabs button[aria-pressed=true]{border-color:#65cbbb;background:#285e63}
    .vmac-pose-editor .vmac-detail-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;max-height:246px;overflow:auto;align-content:start}
    .vmac-pose-editor button.vmac-detail-card{padding:4px;display:flex;flex-direction:column;min-width:0;gap:4px;align-items:stretch;text-align:center;font-size:11px;line-height:1.2}
    .vmac-pose-editor canvas.vmac-detail-preview{width:100%;height:auto;aspect-ratio:116/78;cursor:pointer;min-height:0;border-radius:4px}
    .vmac-pose-editor .vmac-detail-gallery small{font-size:12px;color:#b4c7d9}
    .vmac-pose-editor .vmac-face-filters{display:flex;flex-direction:column;gap:4px;min-width:0}
    .vmac-pose-editor .vmac-face-filters input,.vmac-pose-editor .vmac-face-filters select{flex:0 0 auto;width:100%;min-width:0}
    .vmac-pose-editor .vmac-detail-card span{white-space:normal;overflow-wrap:anywhere;min-height:2.4em}
    .vmac-pose-editor .vmac-face-count{color:#abdacb}

    .vmac-pose-editor [hidden]{display:none!important}
    .vmac-pose-editor .vp-footer{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:8px;margin-top:12px}
    .vmac-pose-editor .vp-status{font-size:13px;color:#aad2d5;flex:1;min-width:180px}
    @media(max-width:750px){.vmac-pose-editor{padding:10px}.vmac-pose-editor .vp-layout{grid-template-columns:1fr}.vmac-pose-editor canvas{height:45vh}}
  `;document.head.append(s);
}
import {fitPoseToReference} from "./pose_orientation.js";
export function openPoseEditor({referenceImage=null,raw,onApply,trigger,snapEnabled=true,getPointScale=null,setPointScale=null,sketchPrefs=null}){
  if(activeDialog){activeDialog.focus();return ()=>activeDialog?.close();}
  styles();
  let pose,initialMessage="";
  try{pose=raw?normalizePose(raw):catalogPose("standing");}catch(e){pose=catalogPose("standing");initialMessage="Stored pose could not be read: "+e.message;}
  // Retain the supplied workflow pose, including lifted partners and its scale.
  let frame=0,closed=false,az=0,elev=12,cameraGesture=null;
  const dialog=el("dialog");dialog.className="vmac-pose-editor";dialog.setAttribute("aria-label","Valhalla pose composer");activeDialog=dialog;
  const top=el("div");top.className="vp-row";
  const title=el("h2","Pose Composer"),sub=el("p","Drag empty space to orbit, wheel to zoom, middle/Shift-drag to pan. Select a person to move all its points together along the ground. Click a joint to browse Detail poses; Ctrl+right-click selects a branch. Toggle Local orbit, then drag an XYZ ring or a selected joint to rotate; empty space still orbits the camera.");
  const cameraLabel=el("span");cameraLabel.className="vp-status";
  const angle=(a,e)=>{az=a;elev=e;requestDraw();};
  const snapToggle=el("input");snapToggle.type="checkbox";snapToggle.checked=Boolean(snapEnabled);snapToggle.setAttribute("aria-label","Snap pose to grid");
  const snapLabel=el("label","Snap to grid ");snapLabel.append(snapToggle);
  // Fixed world shortcuts: +Z is Front regardless of model orientation.
  top.append(button("Front",()=>angle(0,0)),button("Side",()=>angle(270,0)),button("Back",()=>angle(180,0)),button("Top",()=>angle(0,89)),button("Orbit",()=>angle(30,18)),snapLabel,cameraLabel);
  const layout=el("div");layout.className="vp-layout";const view=el("div");view.className="vp-view";const cv=el("canvas");cv.setAttribute("aria-label","Interactive pose composer viewport");view.append(cv);
  const sidebar=el("div");sidebar.className="vp-sidebar";layout.append(view,sidebar);
  const peopleRow=el("div");peopleRow.className="vp-row";
  const footer=el("div");footer.className="vp-footer";const status=el("span",initialMessage||"Grid always visible · Y = 0");status.className="vp-status";status.setAttribute("role","status");
  function requestDraw(){if(!frame&&!closed)frame=requestAnimationFrame(draw);}
  let localSketchPrefs={sketch:false,sketchCharacter:0};
  const getSketchPrefs=sketchPrefs?.getPrefs||(()=>localSketchPrefs);
  const sketchControls=createSketchControls({getPrefs:getSketchPrefs,patchPrefs:patch=>{
    if(sketchPrefs)sketchPrefs.patchPrefs(patch);else Object.assign(localSketchPrefs,patch);
    requestDraw();
  },commit:sketchPrefs?.commit});
  function draw(){frame=0;if(closed)return;cameraLabel.textContent="AZ "+Math.round(az)+"° · EL "+Math.round(elev)+"° · Ground Y=0";
    sketchControls.sync(pose.people.length);const prefs=getSketchPrefs();
    panel.draw({az,el:elev,fixedWorldGuides:true,grid:true,backOpacity:prefs.backOpacity,gridBackOpacity:prefs.backOpacity,axes:prefs.axes,labels:prefs.labels,fitProjection:true,depthShading:prefs.depthShading!==false,sketch:prefs.sketch,sketchProfiles:prefs.sketchProfiles});}
  const cameraDrag={
    canStart:()=>true,
    start(e){cameraGesture={id:e.pointerId,x:e.clientX,y:e.clientY,az,elev};cv.setPointerCapture?.(e.pointerId);return true;},
    move(e){if(cameraGesture?.id!==e.pointerId)return;const d=cameraGesture;az=((d.az+(e.clientX-d.x)*.9)%360+360)%360;elev=Math.max(-90,Math.min(90,d.elev-(e.clientY-d.y)*.65));requestDraw();},
    end(e){if(cameraGesture?.id!==e.pointerId)return;if(e.type==="pointercancel"){az=cameraGesture.az;elev=cameraGesture.elev;}cameraGesture=null;requestDraw();}
  };
  const panel=inlinePosePanel({getPointScale,setPointScale,canvas:cv,advanced:true,focusRoot:dialog,getPose:()=>pose,setPose:p=>{pose=p;requestDraw();},requestDraw,isEnabled:()=>!closed,isSnapEnabled:()=>snapToggle.checked,cameraDrag,fitReference:referenceImage?p=>fitPoseToReference(p,referenceImage):null,getReferenceImage:()=>referenceImage,prepareLoadedPose:p=>p});
  function addPerson(){
    if(pose.people.length>=16){status.textContent="Maximum 16 people";return;}
    const p=clone(pose),newPose=presetPose(),person=newPose.people[0],w=p.canvas_width,h=p.canvas_height;
    // Keep an inserted person proportionate to the current canvas; place
    // beside the selected person when space permits, then rigidly ground it.
    const raw=person[BODY],factor=Math.min(w/768,h/768)*.76,idx=panel.getSelectedPerson();
    const selectedX=(p.people[idx]?.[BODY]?.[3]||w/2),center=selectedX<w/2?w*.72:w*.28;
    for(let i=0;i<raw.length;i+=3){raw[i]=center+(raw[i]-384)*factor;raw[i+1]*=factor;}
    p.people.push(person);p.valhalla_pose.depths.push(newPose.valhalla_pose.depths[0].map(z=>z*factor));p.valhalla_pose.detail_depths?.push({});p.valhalla_pose.custom_graph?.push({points:[],links:[]});
    groundPerson(p,p.people.length-1);panel.commitPose(p);panel.selectPerson(p.people.length-1);status.textContent="Added person "+p.people.length;
  }
  function removePerson(){
    if(pose.people.length===1){status.textContent="Keep at least one person";return;}
    const p=clone(pose),i=panel.getSelectedPerson();p.people.splice(i,1);p.valhalla_pose.depths.splice(i,1);p.valhalla_pose.detail_depths?.splice(i,1);p.valhalla_pose.custom_graph?.splice(i,1);p.valhalla_pose.anatomy_options?.ground_contacts?.splice(i,1);
    panel.commitPose(p);panel.selectPerson(Math.min(i,p.people.length-1));status.textContent="Person removed · Undo restores it";
  }
  peopleRow.append(button("+ Person",addPerson),button("Remove person",removePerson),button("Ground person",()=>{const p=clone(pose);groundPerson(p,panel.getSelectedPerson());panel.commitPose(p);panel.selectPerson(panel.getSelectedPerson());status.textContent="Person grounded · Y=0";}));
  sidebar.append(panel.header,peopleRow,sketchControls.root,panel.controls);view.append(panel.connectionMenu,panel.localOrbit);
  const apply=button("Apply pose",()=>{try{onApply(JSON.stringify(normalizePose(pose)));dialog.close();}catch(e){status.textContent=e.message;}});apply.className="vp-primary";
  footer.append(status,button("Cancel",()=>dialog.close()),apply);
  dialog.append(title,sub,top,layout,footer);document.body.append(dialog);
  const observer=new ResizeObserver(requestDraw);observer.observe(cv);
  for(const k of ["pointerdown","mousedown","click","keydown","wheel","contextmenu"])dialog.addEventListener(k,e=>e.stopPropagation());
  dialog.addEventListener("close",()=>{closed=true;panel.dispose();observer.disconnect();if(frame)cancelAnimationFrame(frame);activeDialog=null;dialog.remove();trigger?.focus?.();},{once:true});
  dialog.showModal();panel.sync(true);requestDraw();
  return ()=>{if(dialog.open)dialog.close();};
}

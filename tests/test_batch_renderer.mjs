// Dependency-free renderer regression: record Canvas draw calls and projection data.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {renderCameraViews} from "../frontend_21511/v21511/camera_renderer.js";
import {camera,availablePoses,ORBIT_HOME} from "../frontend_21511/v21511/camera_core.js";

const profiles=JSON.parse(readFileSync(new URL("../web/camera_lora_profiles.json",import.meta.url))).profiles;
globalThis.window={devicePixelRatio:1};
function canvas(w,h){
  const events=[],stack=[];
  const ctx={
    globalAlpha:1,fillStyle:"",strokeStyle:"",
    save(){stack.push({globalAlpha:this.globalAlpha,fillStyle:this.fillStyle,strokeStyle:this.strokeStyle});},
    restore(){Object.assign(this,stack.pop());},
    fill(){events.push(["fill",this.fillStyle,this.globalAlpha]);},
    stroke(){events.push(["stroke",this.strokeStyle,this.globalAlpha]);},
    fillText(text){events.push(["text",text,this.globalAlpha]);},
    strokeText(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},
    arc(){},setLineDash(){},setTransform(){},fillRect(){events.length=0;},getTransform(){return {};},clearRect(){events.length=0;},clip(){},transform(...m){events.push(["transform",...m]);},drawImage(img){events.push(["image",img]);}
  };
  const cv={clientWidth:w,clientHeight:h,getBoundingClientRect:()=>({width:w,height:h}),getContext:()=>ctx,events,stack};ctx.canvas=cv;return cv;
}
const overview=canvas(620,440),preview=canvas(475,440);
const state={profile:profiles[0],image:null,azimuth:30,elevation:60,pivotX:.5,pivotY:.5,
  overviewAz:60,overviewEl:30,settings:{axes:false,grid:false,outline:false,labels:false,frustum:false,mirror:true,backOpacity:.65}};
const batch=[{azimuth:180,elevation:0,framing:"normal"},{azimuth:30,elevation:60,framing:"normal"},
  {azimuth:30,elevation:60,framing:"close_up"},{azimuth:90,elevation:30,framing:"normal"}];
const base=renderCameraViews(overview,preview,{...state,batch:[]});
assert.equal(base.batchMode,false);
assert(base.handles.az&&base.handles.el);assert.deepEqual(base.lookCamera,base.cam);
assert(overview.events.some(x=>x[0]==="fill"&&x[1]==="#2b6d85"&&x[2]===1));
const original=JSON.stringify(batch);
const projected=renderCameraViews(overview,preview,{...state,batch});
assert(projected.batchMode);
assert.deepEqual(projected.lookCamera.forward,projected.overviewCamera.forward);
assert(overview.events.some(x=>x[0]==="text"&&x[1].startsWith("ORBIT BATCH VIEW")));
assert.notDeepEqual(projected.lookCamera.forward,projected.cam.forward);
assert.deepEqual(projected.handles,{});
assert.equal(projected.batchCameras.length,3);
assert.equal(projected.batchCameras.reduce((n,x)=>n+x.count,0),batch.length);
assert.equal(projected.batchCameras.find(x=>x.azimuth===30).count,2);
assert(overview.events.some(x=>x[0]==="text"&&x[1]==="×2"));
assert.equal(overview.events.filter(x=>x[0]==="fill"&&x[1]==="#2b6d85"&&x[2]===.52).length,3);
assert(!overview.events.some(x=>x[1]==="#2b6d85"&&x[2]===1));
assert(!overview.events.some(x=>x[1]==="rgba(82,209,236,.44)")); // no single active orbit ring
assert(!overview.events.some(x=>x[0]==="fill"&&x[1]==="#dc81dd")); // no elevation selector
const rotated=renderCameraViews(overview,preview,{...state,batch,overviewAz:240,overviewEl:-35});
assert.deepEqual(rotated.cam,projected.cam);
assert.deepEqual(rotated.lookCamera.forward,rotated.overviewCamera.forward);
assert.notDeepEqual(rotated.lookCamera.forward,projected.lookCamera.forward);
assert(preview.events.some(x=>x[0]==="text"&&x[1]==="BACK • MIRRORED"));
for(const x of rotated.batchCameras){
 const before=projected.batchCameras.find(y=>x.azimuth===y.azimuth&&x.elevation===y.elevation);
 assert.deepEqual(x.position,before.position);
 assert.deepEqual(x.position,camera(x.azimuth,x.elevation,2.6).position);
 assert.notDeepEqual(x.screen,before.screen);
}
// Lock only the schematic overview. Front inspection and generation pose
// remain independent, and the projected batch cameras cannot drift.
const lockedSettings={...state.settings,orbitLocked:true};
const locked=renderCameraViews(overview,preview,{...state,batch,settings:lockedSettings});
assert.equal(locked.orbitLocked,true);
assert.deepEqual(locked.overviewCamera.forward,camera(ORBIT_HOME.azimuth,ORBIT_HOME.elevation,7.41).forward);
assert.deepEqual(locked.lookCamera,projected.lookCamera);
assert.deepEqual(locked.cam,projected.cam);
const independentlyRotated=renderCameraViews(overview,preview,{...state,batch,settings:lockedSettings,overviewAz:240,overviewEl:-35});
assert.deepEqual(independentlyRotated.overviewCamera,locked.overviewCamera);
assert.deepEqual(independentlyRotated.batchCameras,locked.batchCameras);
assert.deepEqual(independentlyRotated.lookCamera,rotated.lookCamera);
assert.deepEqual(independentlyRotated.cam,locked.cam);
const unlocked=renderCameraViews(overview,preview,{...state,batch,settings:{...lockedSettings,orbitLocked:false},overviewAz:240,overviewEl:-35});
assert.equal(unlocked.orbitLocked,false);
assert.deepEqual(unlocked.overviewCamera,rotated.overviewCamera);
assert.deepEqual(unlocked.lookCamera,rotated.lookCamera);
const outsideBatch=renderCameraViews(overview,preview,{...state,batch:[],settings:lockedSettings});
assert.equal(outsideBatch.orbitLocked,false);
assert.deepEqual(outsideBatch.overviewCamera,base.overviewCamera);
assert.equal(JSON.stringify(batch),original);
const cleared=renderCameraViews(overview,preview,{...state,batch:[],overviewAz:240,overviewEl:-35});
assert.equal(cleared.batchMode,false);assert(cleared.handles.az);
assert.deepEqual(cleared.cam,projected.cam);
assert.deepEqual(cleared.overviewCamera,rotated.overviewCamera);
assert.deepEqual(cleared.lookCamera,cleared.cam);
const retained=renderCameraViews(overview,preview,{...state,batch:[],overviewAz:240,overviewEl:-35,retainedLook:{azimuth:240,elevation:-35}});
assert.deepEqual(retained.lookCamera,rotated.lookCamera);
assert.deepEqual(retained.cam,projected.cam);
assert.equal(overview.stack.length,0);assert.equal(preview.stack.length,0);
// Check the largest pose catalog: every entry is still represented by
// a camera glyph/count and the projection remains finite at the top pole.
const largest=profiles[6],full=availablePoses(largest);
const all=renderCameraViews(overview,preview,{...state,profile:largest,batch:full,overviewAz:315,overviewEl:90});
assert.equal(all.batchCameras.reduce((n,x)=>n+x.count,0),full.length);
assert(all.batchCameras.every(x=>x.screen.every(Number.isFinite)));
console.log("PASS: translucent batch glyphs, hidden single-camera selectors, fixed 3D positions, repeated framing counts, linked inspection, fixed orbit lock, final deselection retention and clearing, full catalog");

// Front Lock adds one ghost marker and retains ordinary camera handles AND
// batch markers. The marker is fixed in world coordinates through movement.
const frontLocked={...state,batch,inlineSource:true,frontLocked:true,lockedCamera:{azimuth:45,elevation:-30}};
const f1=renderCameraViews(overview,preview,frontLocked);
assert(f1.handles.az&&f1.handles.el);
assert.equal(f1.batchCameras.length,3);
assert.deepEqual(f1.frontLockCamera.position,camera(45,-30,2.6).position);
assert(overview.events.some(e=>e[0]==="text"&&e[1]==="LOCK"));
assert.equal(overview.events.filter(e=>e[0]==="fill"&&e[1]==="#2b6d85"&&e[2]===.52).length,4);
assert(overview.events.some(e=>e[0]==="fill"&&e[1]==="#2b6d85"&&e[2]===1));
const f2=renderCameraViews(overview,preview,{...frontLocked,azimuth:185,elevation:-90});
assert.deepEqual(f1.frontLockCamera,f2.frontLockCamera);
assert.notDeepEqual(f1.cam.position,f2.cam.position);
assert.notDeepEqual(f1.handles.camera,f2.handles.camera);
assert.deepEqual(f1.batchCameras,f2.batchCameras);
assert.deepEqual(f1.plane,f2.plane);
const f3=renderCameraViews(overview,preview,{...frontLocked,azimuth:185,elevation:-90,overviewAz:140,overviewEl:55});
assert.deepEqual(f3.frontLockCamera.position,f2.frontLockCamera.position);
assert.notDeepEqual(f3.frontLockCamera.screen,f2.frontLockCamera.screen);
const overlap=renderCameraViews(overview,preview,{...frontLocked,batch:[],azimuth:45,elevation:-30});
assert.deepEqual(overlap.handles.camera,overlap.frontLockCamera.screen);
assert(overview.events.some(e=>e[0]==="text"&&e[1]==="LOCK"));
assert.equal(overview.stack.length,0);
console.log("PASS: fixed Front Lock ghost, live active camera and handles, bottom orbit, batch markers, inspection and overlapping marker");

// Verify the actual texture draws the selected crop (not merely the label)
// and preserves its own aspect ratio, while the world geometry is anchored
// to the canonical front image including a non-central pivot.
{
  const paintedLayers=[];
  globalThis.document={createElement(){const layer=canvas(620,440);paintedLayers.push(layer);return layer;}};
  const front={naturalWidth:360,naturalHeight:800},side={naturalWidth:135,naturalHeight:700},back={naturalWidth:480,naturalHeight:640};
  const s={...state,image:front,pivotX:.31,pivotY:.67,batch,hidePreview:true};
  const frontInfo=renderCameraViews(overview,preview,{...s,sheetView:{view:"front",label:"Front",image:front}});
  const canonical={plane:frontInfo.plane,target:frontInfo.target,cam:frontInfo.cam,batch:frontInfo.batchCameras};
  for(const [view,image] of [["side",side],["back",back]]){
    const info=renderCameraViews(overview,preview,{...s,sheetView:{view,label:view,image}});
    const layer=paintedLayers[0];
    const draws=layer.events.filter(e=>e[0]==="image");
    assert(draws.length>0&&draws.every(e=>e[1]===image),"the Orbit texture must draw the selected real crop");
    const matrix=layer.events.find(e=>e[0]==="transform");
    const [,a,b,c,d]=matrix;
    assert(Math.abs(Math.hypot(a,b)-Math.hypot(c,d))<1e-8,"sheet card must preserve crop aspect ratio");
    assert.deepEqual({plane:info.plane,target:info.target,cam:info.cam,batch:info.batchCameras},canonical);
    assert.equal(info.sheetOrbitView,view);
  }
  delete globalThis.document;
}
console.log("PASS: actual Orbit texture source and aspect ratio, canonical front scene plane and non-central pivot unchanged");

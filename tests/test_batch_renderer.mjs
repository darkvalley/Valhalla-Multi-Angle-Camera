// Dependency-free renderer regression: record Canvas draw calls and projection data.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {renderCameraViews} from "../web/camera_renderer.js";
import {camera,availablePoses,ORBIT_HOME} from "../web/camera_core.js";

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
    arc(){},setLineDash(){},setTransform(){},fillRect(){events.length=0;}
  };
  return {clientWidth:w,clientHeight:h,getBoundingClientRect:()=>({width:w,height:h}),getContext:()=>ctx,events,stack};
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

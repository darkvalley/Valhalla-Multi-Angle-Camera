import assert from "node:assert/strict";
import {normalizeMasks,selectSheetView,pixelBounds,sheetLabel,columnMasks} from "../frontend_21511/v21511/character_sheet.js";
const cfg=normalizeMasks();
const expected=[[0,"front",false],[22,"front",false],[23,"three_quarter",false],[45,"three_quarter",false],[67,"three_quarter",false],[68,"side",false],[90,"side",false],[135,"back",false],[136,"back",false],[180,"back",false],[225,"back",false],[226,"side",true],[270,"side",true],[315,"three_quarter",true],[359,"front",false],[-90,"side",true]];
for(const [angle,name,mirrored] of expected){
  const view=selectSheetView(cfg,angle);assert.equal(view.view,name);assert.equal(view.mirrored,mirrored);assert.deepEqual(view.mask,cfg.masks[name]);
}
assert.equal(sheetLabel(selectSheetView(cfg,270)),"Side · mirrored");
const left=normalizeMasks({side:"left",mirror:false});
assert.equal(selectSheetView(left,90).opposite,true);
assert.equal(selectSheetView(left,90).mirrored,false);
assert.equal(selectSheetView(left,270).opposite,false);
assert.equal(selectSheetView(normalizeMasks({side:"left"}),45).mirrored,true);
const custom=normalizeMasks({masks:{side:[.54,.1,.79,.9],back:[0,0,0,1]}});
assert.deepEqual(custom.masks.side,[.54,.1,.79,.9]);
assert.deepEqual(custom.masks.back,[.75,0,1,1]);
assert.deepEqual(normalizeMasks(JSON.stringify(custom)),custom);
assert.deepEqual(pixelBounds([0,0,.25,1],21,9),[0,0,5,9]);
assert.deepEqual(pixelBounds([.99,.99,1,1],21,9),[20,8,21,9]);
const legacy=normalizeMasks({version:1,side:"left",mirror:false,masks:{front:[.1,.1,.2,.9]}});
assert.equal(Object.keys(legacy.masks).length,4);
assert.deepEqual(legacy.masks.front,[.1,.1,.2,.9]);
assert.equal(legacy.side,"left");assert.equal(legacy.mirror,false);
const bad=normalizeMasks({masks:{opposite_side:[0,0,0,1],opposite_three_quarter:[0,0,2,1]}});
assert.equal(Object.keys(bad.masks).length,4);
const partial=normalizeMasks({masks:{opposite_side:[.65,.1,.8,.9]}});
assert.equal(selectSheetView(partial,270).view,"opposite_side");
assert.equal(selectSheetView(partial,315).mirrored,true);
assert.equal(Object.keys(partial.masks).length,5);
for(const side of ["left","right"])for(const mirror of [true,false]){
  const config=normalizeMasks({side,mirror,masks:columnMasks(6)});
  assert.equal(Object.keys(config.masks).length,6);
  assert.deepEqual(normalizeMasks(JSON.stringify(config)),config);
  const d=side==="right"?1:-1;
  for(const [a,name] of [[-90*d,"opposite_side"],[-45*d,"opposite_three_quarter"]]){
    const view=selectSheetView(config,a);
    assert.equal(view.view,name);assert.equal(view.mirrored,false);assert.equal(view.opposite,false);
    assert.deepEqual(view.mask,config.masks[name]);
  }
}
assert.equal(sheetLabel(selectSheetView(normalizeMasks({masks:columnMasks(6)}),270)),"Side · 270°");
console.log("PASS: character sheet mapping, legacy four masks, five and six real masks, both orientations and mirror modes, normalized workflow data and exact crop bounds");

// Headless DOM/canvas harness for the actual modal and pointer capture events.
import {openCharacterSheetEditor,cropSheetPreview} from "../frontend_21511/v21511/character_sheet.js";
class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.style={};this.attrs={};this.textContent="";}
  append(...els){this.children.push(...els);for(const el of els)el.parent=this;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,f){(this.handlers[k]??=[]).push(f);}
  emit(k,event={}){for(const fn of this.handlers[k]??[])fn({preventDefault(){},stopPropagation(){},...event});}
  focus(){}
  setPointerCapture(id){this.pointerId=id;}
  getBoundingClientRect(){return {left:20,top:40,width:600,height:400};}
  getContext(){return this.ctx??={calls:[],clearRect(){},drawImage(...p){this.calls.push(["drawImage",...p]);},fillRect(){},strokeRect(){},fillText(){},measureText(s){return {width:s.length*8};},translate(...p){this.calls.push(["translate",...p]);},scale(...p){this.calls.push(["scale",...p]);}};}
}
globalThis.document={body:new Element("body"),createElement:tag=>new Element(tag),createTextNode:text=>({textContent:text}),addEventListener(){},removeEventListener(){}};
const find=(e,test)=>test(e)?e:e.children?.map(x=>find(x,test)).find(Boolean);
const img={naturalWidth:1448,naturalHeight:1086};
let saved;
const close=openCharacterSheetEditor(img,"",value=>{saved=value;});
const modal=document.body.children[0],canvas=find(modal,e=>e.tagName==="canvas");
const rects=[[.03,.02,.26,.92],[.28,.02,.49,.92],[.53,.02,.72,.92],[.74,.02,.98,.92]];
const labels=["Front · 0°","3/4 · 45°","Side · 90°","Back · 180°"];
const evt=(p)=>({button:0,pointerId:1,clientX:20+p[0]*600,clientY:40+p[1]*400});
for(let i=0;i<4;i++){
  const [x0,y0,x1,y1]=rects[i];
  find(modal,e=>e.tagName==="button"&&e.textContent===labels[i]).emit("click");
  canvas.emit("pointerdown",evt([x0,y0]));canvas.emit("pointermove",evt([x1,y1]));canvas.emit("pointerup",evt([x1,y1]));
}
find(modal,e=>e.tagName==="button"&&e.textContent==="Save 4 masks").emit("click");
assert.equal(document.body.children.length,0);
for(let i=0;i<4;i++)assert(saved.masks[["front","three_quarter","side","back"][i]].every((v,j)=>Math.abs(v-rects[i][j])<1e-8));
const crop=cropSheetPreview(img,selectSheetView(saved,270));
assert(crop.ctx.calls.some(c=>c[0]==="scale"&&c[1]===-1));
const bounds=pixelBounds(saved.masks.side,img.naturalWidth,img.naturalHeight);
assert.equal(crop.naturalWidth,bounds[2]-bounds[0]);assert.equal(crop.naturalHeight,bounds[3]-bounds[1]);
const old=JSON.stringify(saved);
openCharacterSheetEditor(img,old,()=>{throw Error("Cancel should not save");});
find(document.body.children[0],e=>e.tagName==="button"&&e.textContent==="Reset 4 columns").emit("click");
find(document.body.children[0],e=>e.tagName==="button"&&e.textContent==="Cancel").emit("click");
assert.equal(JSON.stringify(saved),old);
close();
console.log("PASS: actual mask editor pointer handlers, four independent regions, save, cancel and mirrored preview crop");

// The two optional views must be independent, removable, and unflipped.
const edit=(raw)=>openCharacterSheetEditor(img,raw,value=>{saved=value;});
edit(old);
let root=document.body.children[0],cv=find(root,e=>e.tagName==="canvas");
let click=text=>find(root,e=>e.tagName==="button"&&e.textContent===text).emit("click");
click("Side · 270° +");
cv.emit("pointerdown",evt([.65,.05]));cv.emit("pointermove",evt([.8,.94]));cv.emit("pointerup",evt([.8,.94]));
click("Save 5 masks");
assert.equal(Object.keys(saved.masks).length,5);
assert.equal(selectSheetView(saved,270).mirrored,false);
assert.equal(selectSheetView(saved,315).mirrored,true);
edit(JSON.stringify(saved));root=document.body.children[0];cv=find(root,e=>e.tagName==="canvas");
click("3/4 · 315° +");
cv.emit("pointerdown",evt([.81,.05]));cv.emit("pointerup",evt([.99,.94]));
click("Save 6 masks");
assert.equal(Object.keys(saved.masks).length,6);
const real=cropSheetPreview(img,selectSheetView(saved,270));
assert(!real.ctx.calls.some(c=>c[0]==="scale"&&c[1]===-1));
const six=JSON.stringify(saved);
edit(six);root=document.body.children[0];
click("Side · 270°");click("Remove optional mask");click("Save 5 masks");
assert.equal(selectSheetView(saved,270).mirrored,true);
assert.equal(selectSheetView(saved,315).mirrored,false);
edit(JSON.stringify(saved));root=document.body.children[0];
click("Reset 6 columns");click("Save 6 masks");
assert.deepEqual(saved.masks,columnMasks(6));
edit(JSON.stringify(saved));root=document.body.children[0];
click("Reset 4 columns");click("Save 4 masks");
assert.deepEqual(saved.masks,columnMasks(4));
console.log("PASS: optional mask add, five/six save, remove, no flip, four/six column reset");

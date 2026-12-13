// Dependency-free DOM / lifecycle regression for the standalone help dialog.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {showCameraInfo} from "../frontend_21542/v21542/camera_info.js";

class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.listeners={};this.attributes={};this.open=false;}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  get isConnected(){return this===document.body||this===document.head||Boolean(this.parent?.isConnected);}
  setAttribute(k,v){this.attributes[k]=v;if(k==="open")this.open=true;}
  addEventListener(k,v){(this.listeners[k]??=[]).push(v);}
  emit(k,event={}){event.target??=this;event.preventDefault??=()=>{};event.stopPropagation??=()=>{};for(const f of this.listeners[k]||[])f(event);}
  showModal(){this.open=true;}
  close(){this.open=false;this.emit("close");}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;}}
  focus(){document.activeElement=this;}
}
const search=(n,p)=>p(n)?n:n.children.map(c=>search(c,p)).find(Boolean);
globalThis.document={
  body:new Element("body"),head:new Element("head"),
  createElement:tag=>new Element(tag),
  getElementById:id=>search(document.head,n=>n.id===id)
};
const trigger=document.createElement("button");document.body.append(trigger);trigger.focus();
const open=()=>{const dismiss=showCameraInfo(trigger);const dialog=search(document.body,n=>n.tagName==="dialog");assert(dialog?.open);return {dialog,dismiss};};
const first=open(),dialog=first.dialog,button=search(dialog,n=>n.tagName==="button"),html=dialog.children[0].innerHTML;
assert.equal(dialog.attributes["aria-label"],"Valhalla Multi-Angle Camera — help and license");
assert.equal(document.activeElement,button);
assert.equal(document.head.children.length,1);
assert.equal(showCameraInfo(trigger),first.dismiss);assert.equal(document.body.children.filter(n=>n.tagName==="dialog").length,1);
const metadata=JSON.parse(readFileSync(new URL("../package.json",import.meta.url)));
assert(html.includes("v"+metadata.version));assert(html.includes(metadata.author));assert(html.includes("Free to use — MIT License"));
for(const text of ["Getting started","Camera controls","Batch angles","Lock orbit","Clear batch","suggested_steps","batch_prompt","LoRA profiles"])assert(html.includes(text),text);
assert(!html.toLowerCase().includes("buymeacoffee"));
assert(!html.includes("Optional support"));
assert(!html.includes("<img"));
const requestURL="https://ko-fi.com/darkvalley/commissions?commissionAlias=c667d6fbec#buyShopCommissionModal";
assert(html.includes("Feature requests"));
assert(html.includes("Submit a request on Ko-fi"));
assert.equal(html.split('href="'+requestURL+'"').length-1,1);
assert(html.includes('href="'+requestURL+'" target="_blank" rel="noopener noreferrer"'));
assert(html.includes("This node remains free to use under the MIT License."));
const license=readFileSync(new URL("../LICENSE",import.meta.url),"utf8");
assert(license.includes("MIT License"));assert(license.includes("Copyright (c) 2026 "+metadata.author));
assert(license.includes("Permission is hereby granted"));
dialog.emit("click",{target:dialog.children[0]});assert(dialog.open);
button.emit("click");assert(!dialog.isConnected);assert.equal(document.activeElement,trigger);
let next=open();next.dialog.emit("cancel");assert(!next.dialog.isConnected);
next=open();next.dialog.emit("keydown",{key:"Escape"});assert(!next.dialog.isConnected);
next=open();next.dialog.emit("click");assert(!next.dialog.isConnected);
next=open();next.dismiss();assert(!next.dialog.isConnected);
assert.equal(document.head.children.length,1);
const create=document.createElement;
document.createElement=tag=>{const n=create(tag);if(tag==="dialog")n.showModal=undefined;return n;};
next=open();assert.equal(next.dialog.attributes["aria-modal"],"true");next.dismiss();assert(!next.dialog.isConnected);
console.log("PASS: Info dialog, help and MIT attribution, one modal, close button, Escape, backdrop, lifecycle, focus and fallback");

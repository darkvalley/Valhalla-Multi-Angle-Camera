import assert from "node:assert/strict";
import {localPreviewSource,cropPreview} from "../frontend_21519/v21519/source_preview.js";
const upstream={_valhallaLocal:{preview:{src:"original.jpg",complete:true,naturalWidth:640}},widgets:Object.entries({directory:"C:/refs",image:"Jasmin.png",crop_box:JSON.stringify({rect:[48,4,366,1034]}),rotation:0,max_dimension:2000}).map(([name,value])=>({name,value}))};
const read=(node,k,f)=>node.widgets.find(w=>w.name===k)?.value??f;
const api=url=>"/api"+url;
let source=localPreviewSource(upstream,read,api);
assert(source.url.startsWith("/api/valhalla_local_image/info?"));
const q=new URL(source.url,"http://localhost").searchParams;
assert.equal(q.get("crop_box"),read(upstream,"crop_box"));
assert.equal(q.get("directory"),"C:/refs");
assert.equal(q.get("max_dimension"),"2000");
const info={width:1448,height:1088,crop_x:48,crop_y:4,crop_width:366,crop_height:1034,canvas_width:366,canvas_height:1034};
let drawArgs;
globalThis.document={createElement:()=>({getContext:()=>({drawImage:(...a)=>drawArgs=a})})};
let requested,loadedImage;
globalThis.Image=class{
  constructor(){this.naturalWidth=640;this.naturalHeight=481;}
  set src(v){loadedImage=v;queueMicrotask(()=>this.onload());}
};
globalThis.fetch=async (url,options)=>{requested=url;assert.equal(options.cache,"no-store");return {ok:true,json:async()=>info};};
const cropped=await source.load();
assert.equal(requested,source.url);
assert(new URL(loadedImage,"http://localhost").searchParams.get("rotation")==="0");
assert.equal(cropped.naturalWidth,366);assert.equal(cropped.naturalHeight,1034);
assert(Math.abs(drawArgs[1]-48*640/1448)<1e-8);
assert(Math.abs(drawArgs[2]-4*481/1088)<1e-8);
assert(Math.abs(drawArgs[3]-366*640/1448)<1e-8);
assert(Math.abs(drawArgs[4]-1034*481/1088)<1e-8);
assert.deepEqual(drawArgs.slice(5),[0,0,366,1034]);
// Crop/rotation/max dimension changes invalidate the source without a queue.
const widget=k=>upstream.widgets.find(w=>w.name===k);
let old=source.url;widget("crop_box").value="";source=localPreviewSource(upstream,read,api);assert.notEqual(source.url,old);
old=source.url;widget("rotation").value=90;source=localPreviewSource(upstream,read,api);assert.notEqual(source.url,old);
Object.assign(info,{width:1088,height:1448,crop_x:4,crop_y:48,crop_width:1034,crop_height:366,canvas_width:1034,canvas_height:366});
const rotated=await source.load();assert.equal(rotated.naturalWidth,1034);assert.equal(rotated.naturalHeight,366);
assert.equal(new URL(loadedImage,"http://localhost").searchParams.get("rotation"),"90");
old=source.url;widget("max_dimension").value=512;assert.notEqual(localPreviewSource(upstream,read,api).url,old);
widget("image").value="(select image)";assert.equal(localPreviewSource(upstream,read,api),null);
const huge=cropPreview({naturalWidth:640,naturalHeight:640},{width:4096,height:4096,crop_x:0,crop_y:0,crop_width:4096,crop_height:4096,canvas_width:4096,canvas_height:4096});
assert.equal(huge.width,2048);assert.equal(huge.naturalWidth,2048);
console.log("PASS: Local Image Browser v1.7 API, actual crop coordinates, rotated preview, exact output aspect, cache invalidation from crop/rotation/dimensions");

// Legacy direct load path before the source's own preview widget exists.
const legacy={comfyClass:"ValhallaLocalImageBrowser",widgets:[{name:"directory",value:"C:/refs"},{name:"image",value:"sheet.png"}]};
const legacyPreview=localPreviewSource(legacy,read,api);
assert(legacyPreview.url.startsWith("/api/valhalla_local_image/preview?"));
assert.equal(new URL(legacyPreview.url,"http://localhost").searchParams.get("image"),"sheet.png");

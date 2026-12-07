import assert from "node:assert/strict";
import {profileFacingPixels,sampleProfileFacing} from "../frontend_21519/v21519/sheet_facing.js";
import {normalizeMasks,selectSheetView,sheetPoseAzimuth,detectSheetFacing,columnMasks} from "../frontend_21519/v21519/character_sheet.js";
import {profilePixels} from "./sheet_facing_fixture.mjs";
for(const [w,h] of [[48,144],[64,192],[83,192]])for(const nose of ["left","right"]){
 const pixels=profilePixels(w,h,{nose});
 const expected={side:nose==="right"?"left":"right",nose};
 assert.deepEqual(profileFacingPixels(pixels,w,h),expected);
}
for(const opt of [{feet:"left"},{background:"clutter"},{cropped:true}]){
 assert.equal(profileFacingPixels(profilePixels(64,192,opt),64,192),null);
}
assert.equal(profileFacingPixels(new Uint8Array(64*192*4),64,192),null);
assert.deepEqual(profileFacingPixels(profilePixels(64,192,{background:"transparent"}),64,192),{side:"left",nose:"right"});
let reads=0;
globalThis.document={createElement:()=>({getContext(){const c=this;return {drawImage(){},getImageData(){reads++;return {data:profilePixels(c.width,c.height)};}};}})};
const image={naturalWidth:1448,naturalHeight:1086};
let config=normalizeMasks({side:"right",masks:columnMasks()});
assert.equal(config.facing_mode,"auto");
const detected=detectSheetFacing(image,config);assert.deepEqual(detected,{side:"left",nose:"right"});
config.side=detected.side;
for(const [az,mirrored,physical] of [[0,false,0],[90,true,90],[270,false,270],[292,false,270]]){
 const crop=selectSheetView(config,az);assert.equal(crop.mirrored,mirrored);assert.equal(sheetPoseAzimuth(crop),physical);
}
const manual=normalizeMasks({...config,side:"right",facing_mode:"manual"});
assert.equal(detectSheetFacing(image,manual),null);assert.equal(reads,1);
assert.equal(selectSheetView(manual,90).mirrored,false);
console.log("PASS: conservative physical facing detection, both sides, three sizes, transparent paper, reject conflicting head/feet, clutter, truncated body; manual override and real crop assignment");

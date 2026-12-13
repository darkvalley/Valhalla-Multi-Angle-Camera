import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {suggestedSteps, normalizeStepsOverride, resolveProfile, supportsPose, availablePoses, nearestAngle, camera, projector, imagePlane, pointOnPlane} from "../frontend_21542/v21542/camera_core.js";
const profiles=JSON.parse(readFileSync(new URL("../web/camera_lora_profiles.json",import.meta.url))).profiles;
assert.equal(resolveProfile(profiles[0],90,60,"close_up").prompt,"<mva> right side view, high-angle shot close-up");
assert.equal(resolveProfile(profiles[1],135,-30,"wide_shot").prompt,"<qma> back-right quarter view low-angle shot wide shot");
assert.equal(resolveProfile(profiles[2],270,60,"close_up").prompt,"<sks> left side view high-angle shot close-up");
assert.equal(nearestAngle(359,profiles[0].azimuth,true),0);
assert.equal(nearestAngle(45,profiles[0].azimuth,true),30);
let count=0;
for(const p of profiles)for(const {azimuth:a,elevation:e,framing:f} of availablePoses(p)){
 const r=resolveProfile(p,Number(a),Number(e),f);
 assert.equal(r.azimuth,Number(a));assert.equal(r.elevation,Number(e));assert.equal(r.framing,f);count++;
}
assert.deepEqual(profiles.map(p=>availablePoses(p).length),[96,96,96,60,36,23,216,80,6]);
assert.equal(count,709);
const plane=imagePlane(400,500),point=pointOnPlane(plane,.8,.4);
const f=projector(camera(0,0,4),400,400),b=projector(camera(180,0,4),400,400),s=projector(camera(90,0,4),400,400);
assert(f(point)[0]>200&&b(point)[0]<200);
assert(Math.abs(s(point)[0]-200)<1e-8);
assert(projector(camera(0,90,4),400,400)(point).every(Number.isFinite));
console.log("PASS: 709 prompt combinations; wrap/tie-breaking; orientation at 0, 90, 180 and 90-degree elevation");

const cam0=camera(0,0,4),base=projector(cam0,400,300,42,1),zoomed=projector(cam0,400,300,42,2);
const pos=pointOnPlane(plane,.8,.25),q1=base(pos),q2=zoomed(pos);
assert(Math.abs((q2[0]-200)-2*(q1[0]-200))<1e-6);
assert(Math.abs((q2[1]-150)-2*(q1[1]-150))<1e-6);
const resized=projector(cam0,800,600,42,1)(pos);
assert(Math.abs(resized[0]-2*q1[0])<1e-6);
assert(Math.abs(resized[1]-2*q1[1])<1e-6);
console.log("PASS: view-only zoom and uniform viewport scaling");

assert.deepEqual(profiles.map(p=>suggestedSteps(p).value),[40,30,40,4,40,40,50,50,16]);
for(const p of profiles){
 assert.deepEqual(suggestedSteps(p,12),{default:p.suggested_steps,value:12,overridden:true});
 assert.deepEqual(suggestedSteps(p,0),{default:p.suggested_steps,value:p.suggested_steps,overridden:false});
 assert.equal(suggestedSteps(p,-1).value,p.suggested_steps);
}
assert.equal(suggestedSteps({}).value,40);
for(const value of [undefined,null,"","   ","abc","null",false,true,[],[12],{},Infinity,NaN,24.5,"24.5",-1,"-1",10001,"10001","0x20"]){
 assert.equal(normalizeStepsOverride(value),0);
 assert.deepEqual(suggestedSteps(profiles[0],value),{default:40,value:40,overridden:false});
}
for(const [value,expected] of [[0,0],["0",0],[24,24],["24",24],["24.0",24],[" 24 ",24],["1e2",100],[10000,10000]]){
 assert.equal(normalizeStepsOverride(value),expected);
 assert.equal(typeof normalizeStepsOverride(value),"number");
}
console.log("PASS: profile-dependent suggested steps; overrides, Auto, numeric text migration and invalid legacy values");

const sint=profiles.find(p=>p.id==="flux3klein_sint_angle");
assert(!supportsPose(sint,90,90,"normal"));
let r=resolveProfile(sint,90,90,"wide_shot","A red chair.");
assert.equal(r.azimuth,0);assert.equal(r.elevation,0);assert(r.prompt.endsWith("A red chair."));
const ml=profiles.find(p=>p.id==="qwen21_mlintern_rgba_orbit");
assert.equal(resolveProfile(ml,180,40,"normal").prompt,"<orbit> rotate the camera 180 degrees, elevated. The image has alpha channel and the background is transparent.");
assert(!supportsPose(ml,0,0,"normal"));
assert.equal(resolveProfile(profiles[6],180,75,"wide_shot").prompt,"<sks> back view overhead shot wide shot");
assert.equal(resolveProfile(profiles[7],45,-30,"close_up").prompt,"<mva> front-right quarter view, low-angle shot close-up");
console.log("PASS: sparse commands; exact ML-Intern/Sint/FLUX syntax; description and valid-pose snapping");

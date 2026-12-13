import assert from "node:assert/strict";
import {presetPose,projectPose,poseViewport} from "../frontend_21542/v21542/pose_core.js";
import {projectionGeometry,rotateTarget} from "../frontend_21542/v21542/pose_rotation.js";
import {applyRegionPreset} from "../frontend_21542/v21542/pose_presets.js";
import {sketchGeometry,drawPoseSketch} from "../frontend_21542/v21542/pose_sketch.js";
import {sketchProfile,migrateSketchSettings,updateSketchProfile,SKETCH_COLORS} from "../frontend_21542/v21542/sketch_profiles.js";
const p=presetPose("standing");applyRegionPreset(p,0,"right_hand","peace");
const make=(pose,az,el,style)=>{const projection=projectionGeometry(pose,az,el),g=poseViewport(350,400,{canvas_width:projection.width,canvas_height:projection.height});return sketchGeometry(pose,projection,g,style);};
const f=make(p,0,0),m=make(p,0,0,{0:{width:180}});
assert(f.shapes.length>25);assert.equal(f.shapes.length,m.shapes.length);assert.notDeepEqual(f.shapes,m.shapes);
for(const [a,e] of [[0,0],[90,0],[180,0],[270,30],[40,-90],[0,90]]){
  const geom=make(p,a,e);
  assert(geom.shapes.every(s=>s.length===48&&s.every(q=>q.every(Number.isFinite))));
  assert(geom.shapes.some(s=>Math.max(...s.map(q=>q[0]))-Math.min(...s.map(q=>q[0]))>5),"side/top maintains thickness");
}
const moved=structuredClone(p);applyRegionPreset(moved,0,"right_arm","raised");
assert.notDeepEqual(make(moved,0,0).shapes,f.shapes);
const turned=rotateTarget(p,0,0,60,30,90);assert.notDeepEqual(make(turned,0,0).shapes,f.shapes);
const before=JSON.stringify(p),events=[];
const ctx={save(){},restore(){},beginPath(){events.push("begin");},moveTo(){},lineTo(){},closePath(){events.push("closed");},stroke(){events.push("stroke");},fill(){events.push("fill");}};
const projection=projectionGeometry(p,0,0),g=poseViewport(350,400,{canvas_width:projection.width,canvas_height:projection.height});
const count=drawPoseSketch(ctx,{},p,projection,g);
assert.equal(count,f.shapes.length);assert.equal(events.filter(e=>e==="fill").length,1,"one union fill, no per-oval darkening");
assert.equal(events.filter(e=>e==="closed").length,count);
assert.equal(JSON.stringify(p),before,"sketch does not alter pose");
assert.deepEqual(projectPose(p,0,0),projectPose(JSON.parse(before),0,0));
// Every width adjustment is strictly display-only and affects only its own
// person's cross-sections, including genuine depth, not the skeletal anchors.
const duo=structuredClone(p);duo.people.push(structuredClone(p.people[0]));
duo.valhalla_pose.depths.push(p.valhalla_pose.depths[0].map(z=>z+150));
duo.valhalla_pose.detail_depths.push(structuredClone(p.valhalla_pose.detail_depths[0]));
if(p.valhalla_pose.custom_graph)duo.valhalla_pose.custom_graph.push(structuredClone(p.valhalla_pose.custom_graph[0]));
const defaultDuo=make(duo,0,0),styled={0:{color:"#f0a000",width:75},1:{color:"#35a4ed",width:170}},newDuo=make(duo,0,0,styled);
assert.deepEqual(defaultDuo.characters.map(x=>x.color),SKETCH_COLORS.slice(0,2));
assert.deepEqual(newDuo.characters.map(x=>x.color),["#f0a000","#35a4ed"]);
assert.deepEqual(newDuo.characters.map(x=>x.width),[75,170]);
const xSpan=path=>Math.max(...path.map(q=>q[0]))-Math.min(...path.map(q=>q[0]));
const ySpan=path=>Math.max(...path.map(q=>q[1]))-Math.min(...path.map(q=>q[1]));
assert(Math.abs(xSpan(newDuo.characters[0].shapes[0])/xSpan(defaultDuo.characters[0].shapes[0])-.75)<1e-8);
assert(Math.abs(xSpan(newDuo.characters[1].shapes[0])/xSpan(defaultDuo.characters[1].shapes[0])-1.7)<1e-8);
assert(Math.abs(ySpan(newDuo.characters[0].shapes[0])-ySpan(defaultDuo.characters[0].shapes[0]))<1e-8);
assert.deepEqual(newDuo.construction,defaultDuo.construction);
const changed=make(duo,0,0,{0:{width:200}});
assert.deepEqual(changed.characters[1].shapes,defaultDuo.characters[1].shapes);
assert.notDeepEqual(changed.characters[0].shapes,defaultDuo.characters[0].shapes);
for(const [a,e] of [[90,0],[180,0],[0,90],[270,-30]]){
  const geom=make(duo,a,e,styled);
  assert(geom.shapes.every(s=>s.length===48&&s.every(q=>q.every(Number.isFinite))));
}
const fills=[],multiCtx={...ctx,fill(){fills.push(this.fillStyle);}};
const saved=JSON.stringify(duo),payload=projectPose(duo,42,18);
for(const az of [0,180]){
  fills.length=0;const pr=projectionGeometry(duo,az,0),vp=poseViewport(350,400,{canvas_width:pr.width,canvas_height:pr.height});
  drawPoseSketch(multiCtx,{},duo,pr,vp,styled,{backOpacity:1});
  assert.deepEqual(fills,az===0?["#f0a000","#35a4ed"]:["#35a4ed","#f0a000"],"one union fill per person, depth order reverses with orbit");
}
// Production browser path: all people are drawn onto one offscreen layer
// and composited once, avoiding transparency artefacts at overlap boundaries.
const layerFills=[],composites=[],layerCtx={...ctx,setTransform(){},clearRect(){},fill(){layerFills.push(this.fillStyle);}};
const layerCanvas={width:0,height:0,getContext:()=>layerCtx},outputCanvas={width:700,height:800};
const browserCtx={...ctx,getTransform:()=>({}),setTransform(){},drawImage(layer){composites.push({layer,alpha:this.globalAlpha});}};
const oldDocument=globalThis.document;globalThis.document={createElement:()=>layerCanvas};
try{
  drawPoseSketch(browserCtx,outputCanvas,duo,projection,g,styled,{source:true,backOpacity:1});
  assert.deepEqual(layerFills,["#f0a000","#35a4ed"]);assert.equal(composites.length,1);
  assert.equal(composites[0].layer,layerCanvas);assert.equal(composites[0].alpha,.57);
  assert.equal(layerCanvas.width,700);assert.equal(layerCanvas.height,800);
  drawPoseSketch(browserCtx,outputCanvas,duo,projection,g,styled,{source:true,backOpacity:1,opacity:.3});
  assert.equal(composites[1].alpha,.57*.3);
}finally{globalThis.document=oldDocument;}
assert.equal(JSON.stringify(duo),saved);
assert.deepEqual(projectPose(duo,42,18),payload);
const migrated=migrateSketchSettings({sketch:true,sketchStyle:"male"});
assert.equal(migrated.sketchStyle,undefined);assert.equal(sketchProfile(migrated.sketchProfiles,0).width,115);
assert.equal(sketchProfile({0:{width:0,color:"red"}},0).width,75);
assert.equal(sketchProfile({0:{width:Infinity,color:"red"}},0).color,SKETCH_COLORS[0]);
const legacyProfiles={0:{color:"#f0a000",width:25},1:{color:"#35a4ed",width:300},2:{color:"#123456",width:125}};
const upgraded=migrateSketchSettings({sketchProfiles:legacyProfiles});
assert.deepEqual(upgraded.sketchProfiles,{0:{color:"#f0a000",width:75},1:{color:"#35a4ed",width:170},2:legacyProfiles[2]});
assert.equal(legacyProfiles[0].width,25);assert.equal(legacyProfiles[1].width,300);
assert.equal(sketchProfile({0:{width:300}},0).width,170);
const edited=updateSketchProfile(styled,1,{width:85});
assert.deepEqual(edited[0],styled[0]);assert.deepEqual(edited[1],{color:"#35a4ed",width:85});
assert.deepEqual(styled[1],{color:"#35a4ed",width:170});
console.log("PASS: individual colors, 75–170% width, per-character silhouette unions and camera depth order, 3D geometry, migration and unchanged pose/output");
// Depth shading paints far-to-near individual volumes without editing pose data.
const shaded=[];const shadeCtx={...ctx,fill(){shaded.push(this.fillStyle);}};
const oblique=projectionGeometry(p,65,25),viewport=poseViewport(350,400,{canvas_width:oblique.width,canvas_height:oblique.height});
const original=JSON.stringify(p);
const geom=sketchGeometry(p,oblique,viewport);
assert(geom.shapes.every(s=>Number.isFinite(s.depth)));
drawPoseSketch(shadeCtx,{},p,oblique,viewport,null,{depthShading:true});
assert.equal(shaded.length,geom.shapes.length);assert(new Set(shaded).size>1);
assert.equal(JSON.stringify(p),original);
const sortedDepth=geom.shapes.map(s=>s.depth).sort((a,b)=>a-b);
assert(sortedDepth.at(-1)>sortedDepth[0]);
console.log('PASS: camera-space depth shading and unchanged pose');

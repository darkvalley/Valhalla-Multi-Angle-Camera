import assert from "node:assert/strict";
import { CAMERA_OUTPUTS, repairCameraWorkflowPorts, prepareCameraNodeConfiguration } from "../web/camera_workflow.js";
const old=[
  ["prompt","STRING"],["image","IMAGE"],["azimuth","INT"],["elevation","INT"],
  ["camera_json","STRING"],["batch_prompt","STRING"],["suggested_steps","INT"]
];
const slots=(schema)=>schema.map(([name,type],slot_index)=>({name,type,slot_index,links:null}));
function fixture({modern=false,seven=true}={}){
  const outs=slots(seven?old:old.slice(0,6));
  // Sanitized reproduction of the reported Qwen -> sampler -> decoder chain.
  const links=[[7032,5,5,358,0,"STRING"],[7188,394,0,358,1,"IMAGE"],[7218,440,0,441,0,"LATENT"]];
  outs[5].links=[7032];
  if(seven){links.push([7235,5,6,440,0,"INT"]);outs[6].links=[7235];}
  const nodes=[
    {id:5,type:"ValhallaMultiAngleCamera",outputs:outs,widgets_values:["Qwen 2.1 — Akhaliq MVA",90,0,"normal",.5,.5,true,"{}",0]},
    {id:358,type:"TextEncodeQwenImage21",inputs:[{name:"prompt",link:7032,type:"STRING"},{name:"image",link:7188,type:"IMAGE"}]},
    {id:440,type:"KSampler",title:"TURBO LoRA · 8 steps · CFG1",inputs:[{name:"steps",link:seven?7235:null,type:"INT"}]},
    {id:441,type:"VAEDecode",inputs:[{name:"samples",link:7218,type:"LATENT"}]},
  ];
  return {version:modern?1:0.4,nodes,links:modern?links.map(([id,origin_id,origin_slot,target_id,target_slot,type])=>({id,origin_id,origin_slot,target_id,target_slot,type})):links};
}
for(const modern of [false,true])for(const seven of [false,true]){
  const graph=fixture({modern,seven}), before=structuredClone(graph), node=graph.nodes[0];
  const sourceIndex=l=>Array.isArray(l)?l[2]:l.origin_slot;
  const linkId=l=>Array.isArray(l)?l[0]:l.id;
  // ComfyUI validates linked RETURN_TYPES[origin_slot]. The old slot is invalid.
  assert.equal(CAMERA_OUTPUTS[sourceIndex(graph.links[0])],undefined);
  const report=repairCameraWorkflowPorts(graph);
  assert.deepEqual(report,{nodes:1,links:seven?2:1,skipped:[]});
  assert.deepEqual(node.outputs.map(s=>[s.name,s.type]),CAMERA_OUTPUTS);
  assert.deepEqual(node.outputs[2].links,[7032]);
  assert.deepEqual(node.outputs[3].links,seven?[7235]:null);
  assert.equal(sourceIndex(graph.links[0]),2);
  if(seven)assert.equal(sourceIndex(graph.links.find(l=>linkId(l)===7235)),3);
  assert.equal(CAMERA_OUTPUTS[sourceIndex(graph.links[0])][1],"STRING");
  assert.deepEqual(graph.nodes.slice(1),before.nodes.slice(1));
  assert.deepEqual(node.widgets_values,before.nodes[0].widgets_values);
  assert.deepEqual(graph.links.slice(1,3),before.links.slice(1,3));
  assert.deepEqual(node.outputs.map(x=>x.slot_index),seven?[0,1,2,3]:[0,1,2,undefined]);
  const repaired=structuredClone(graph);
  assert.deepEqual(repairCameraWorkflowPorts(graph),{nodes:0,links:0,skipped:[]});
  assert.deepEqual(graph,repaired);
}
// An already-four-port node with stale slot indices but known link ownership.
const stale=fixture();
repairCameraWorkflowPorts(stale);
stale.links[0][2]=5;
assert.equal(repairCameraWorkflowPorts(stale).links,1);
assert.equal(stale.links[0][2],2);
// All surviving names, multiple fan-out links and stringified IDs.
const full=fixture();
full.links.push([8000,"5",0,900,0,"STRING"],[8001,5,1,901,0,"IMAGE"],[8002,5,5,902,0,"STRING"]);
full.nodes[0].outputs[0].links=[8000];full.nodes[0].outputs[1].links=[8001];full.nodes[0].outputs[5].links.push(8002);
repairCameraWorkflowPorts(full);
assert.deepEqual(full.nodes[0].outputs.map(s=>s.links),[[8001],[8000],[7032,8002],[7235]]);
assert.deepEqual(full.links.slice(-3).map(x=>x[2]),[1,0,2]);
// Refuse to silently delete retired or conflicting links.
const retired=fixture();retired.links.push([8003,5,2,900,0,"INT"]);retired.nodes[0].outputs[2].links=[8003];
const original=structuredClone(retired);
assert.equal(repairCameraWorkflowPorts(retired).skipped.length,1);assert.deepEqual(retired,original);
const unknown=fixture();unknown.nodes[0].outputs[0].name="unknown";
const untouched=structuredClone(unknown);assert.equal(repairCameraWorkflowPorts(unknown).nodes,0);assert.deepEqual(unknown,untouched);
const wrong=fixture();wrong.links[0][5]="IMAGE";
const wrongClone=structuredClone(wrong);assert.equal(repairCameraWorkflowPorts(wrong).skipped.length,1);assert.deepEqual(wrong,wrongClone);
console.log("PASS: legacy six/seven-port workflow links, modern objects and legacy arrays, retained names, fan-out, current layout, idempotence, retired/unknown/conflicting ports");

// Exact seven-port mixed layout seen after a ComfyUI restart:
// image, prompt, batch_prompt, suggested_steps, camera_json, batch_prompt, suggested_steps.
function hybridFixture({modern=false,tailConnected=true,duplicateOwners=false}={}){
  const graph=fixture({modern});
  const node=graph.nodes[0];
  node.outputs=slots([...CAMERA_OUTPUTS,...old.slice(4)]);
  const move=(linkId,index)=>{
    const link=graph.links.find(l=>(Array.isArray(l)?l[0]:l.id)===linkId);
    if(Array.isArray(link))link[2]=index;else link.origin_slot=index;
    node.outputs[index].links=[linkId];
  };
  move(7032,tailConnected?5:2);
  move(7235,tailConnected?6:3);
  if(duplicateOwners&&tailConnected){node.outputs[2].links=[7032];node.outputs[3].links=[7235];}
  const append=(id,slot,target,type)=>{
    const link=[id,5,slot,target,0,type];
    graph.links.push(modern?{id,origin_id:5,origin_slot:slot,target_id:target,target_slot:0,type}:link);
    node.outputs[slot].links=[id];
  };
  append(8100,0,900,"IMAGE");append(8101,1,901,"STRING");
  return graph;
}
for(const modern of [false,true])for(const tailConnected of [false,true])for(const duplicateOwners of [false,true]){
  const graph=hybridFixture({modern,tailConnected,duplicateOwners});
  const oldGraph=structuredClone(graph);
  const report=repairCameraWorkflowPorts(graph);
  assert.equal(report.nodes,1);
  assert.equal(report.links,tailConnected?2:0);
  assert.deepEqual(report.skipped,[]);
  assert.deepEqual(graph.nodes[0].outputs.map(x=>[x.name,x.type]),CAMERA_OUTPUTS);
  assert.deepEqual(graph.nodes[0].outputs.map(x=>x.links),[[8100],[8101],[7032],[7235]]);
  assert.deepEqual(graph.nodes.slice(1),oldGraph.nodes.slice(1));
  assert.deepEqual(graph.nodes[0].widgets_values,oldGraph.nodes[0].widgets_values);
  for(const l of graph.links){
    const raw=Array.isArray(l)?l:[l.id,l.origin_id,l.origin_slot,l.target_id,l.target_slot,l.type];
    if(raw[1]===5)assert.equal(CAMERA_OUTPUTS[raw[2]][1],raw[5]);
  }
  // Simulate save and restart: the new output schema is idempotent.
  const saved=JSON.parse(JSON.stringify(graph));
  assert.deepEqual(repairCameraWorkflowPorts(saved),{nodes:0,links:0,skipped:[]});
  assert.deepEqual(saved,graph);
}
// Independent subgraph tables must not remap links belonging to other nodes.
const nested=hybridFixture({modern:true});
const parent={nodes:[],links:[],definitions:{subgraphs:[nested]}};
assert.equal(repairCameraWorkflowPorts(parent).nodes,1);
assert.equal(nested.nodes[0].outputs.length,4);
// Simulate direct native node configuration on a frontend that merges arrays.
// Object.assign leaves trailing elements unless the live array is trimmed first.
// Use real link-storage shapes from both the current Map and older object map.
for(const storage of ["Map","object"]) {
  const graph=hybridFixture({modern:true,duplicateOwners:true});
  const source=graph.nodes[0];
  const live={id:5,outputs:structuredClone(source.outputs),graph:{links:storage==="Map"
    ?new Map(graph.links.map(l=>[l.id,l]))
    :Object.fromEntries(graph.links.map(l=>[l.id,l]))}};
  const originalWidgets=structuredClone(source.widgets_values);
  const repaired=prepareCameraNodeConfiguration(live,source);
  assert.equal(repaired.report.nodes,1);
  assert.equal(repaired.report.links,2);
  assert.equal(live.outputs.length,4);
  Object.assign(live.outputs,structuredClone(repaired.configuration.outputs));
  assert.deepEqual(live.outputs.map(x=>[x.name,x.type]),CAMERA_OUTPUTS);
  assert.deepEqual(live.outputs.map(x=>x.links),[[8100],[8101],[7032],[7235]]);
  assert.deepEqual(source.widgets_values,originalWidgets);
  assert.equal(graph.links.find(l=>l.id===7032).origin_slot,2);
  assert.equal(graph.links.find(l=>l.id===7235).origin_slot,3);
  const saved=structuredClone(repaired.configuration);
  // Even if stale live slots already exist, fresh serialized four-port data wins.
  live.outputs.push(...slots(old.slice(4)));
  const next=prepareCameraNodeConfiguration(live,saved);
  Object.assign(live.outputs,next.configuration.outputs);
  assert.equal(live.outputs.length,4);
  assert.deepEqual(live.outputs.map(x=>[x.name,x.type]),CAMERA_OUTPUTS);
}
// Do not drop real links when native graph configuration has not hydrated them.
const pending=hybridFixture();
const incomplete={id:5,outputs:structuredClone(pending.nodes[0].outputs),graph:{links:new Map()}};
const notYet=prepareCameraNodeConfiguration(incomplete,pending.nodes[0]);
assert.equal(notYet.configuration,pending.nodes[0]);
assert.equal(incomplete.outputs.length,7);
console.log("PASS: screenshot mixed seven-port layout, duplicates with and without links, same-name duplicate ownership, save/restart, subgraphs, native restore array-merge and incomplete-link safety");

// Exercise the registered extension, not only the pure helper. Stub the host
// imports and emulate the observed native array-merge behaviour on configure.
const {mkdtemp,writeFile,cp,rm,mkdir}=await import("node:fs/promises");
const {tmpdir}=await import("node:os");
const {join}=await import("node:path");
const {pathToFileURL}=await import("node:url");
const tmp=await mkdtemp(join(tmpdir(),"vmac-node-restore-"));
try {
  await writeFile(join(tmp,"package.json"), '{"type":"module"}');
  await mkdir(join(tmp,"scripts"),{recursive:true});
  await writeFile(join(tmp,"scripts","app.js"),'export const app={registerExtension(ext){globalThis.__vmacRestoreTest=ext}};');
  await writeFile(join(tmp,"scripts","api.js"),'export const api={};');
  await mkdir(join(tmp,"extensions"),{recursive:true});
  await cp(new URL("../web/",import.meta.url),join(tmp,"extensions","camera"),{recursive:true});
  await import(pathToFileURL(join(tmp,"extensions","camera","valhalla_multi_angle.js")).href);
  const ext=globalThis.__vmacRestoreTest;
  class NativeNode {
    constructor(graph){
      this.id=5;this.outputs=structuredClone(graph.nodes[0].outputs);
      this.graph={links:new Map(graph.links.map(l=>[l.id,l]))};
    }
    configure(info){Object.assign(this.outputs,structuredClone(info.outputs));return "native result";}
  }
  await ext.beforeRegisterNodeDef(NativeNode,{name:"ValhallaMultiAngleCamera"});
  const raw=hybridFixture({modern:true});
  const actual=new NativeNode(raw);
  assert.equal(actual.configure(raw.nodes[0]),"native result");
  assert.deepEqual(actual.outputs.map(x=>[x.name,x.type]),CAMERA_OUTPUTS);
  assert.equal(raw.links.find(l=>l.id===7032).origin_slot,2);
  assert.equal(raw.links.find(l=>l.id===7235).origin_slot,3);
  const rawHook=hybridFixture();
  ext.beforeConfigureGraph(rawHook);
  assert.equal(rawHook.nodes[0].outputs.length,4);
  console.log("PASS: registered ComfyUI extension repairs both graph-load and direct native configure paths");
}finally{delete globalThis.__vmacRestoreTest;await rm(tmp,{recursive:true,force:true});}

import assert from "node:assert/strict";
import { CAMERA_NODE_ID, LEGACY_CAMERA_NODE_ID, migrateCameraWorkflowIdentity, CAMERA_OUTPUTS, PREVIOUS_OUTPUTS, PREVIOUS_CAMERA_NODE_ID, repairCameraWorkflowPorts, prepareCameraNodeConfiguration } from "../frontend_21519/v21519/camera_workflow.js";
const prePose=PREVIOUS_OUTPUTS.slice(0,4);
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
  // The legacy index now collides with a NEW socket, not the retained batch port.
  assert.notDeepEqual(CAMERA_OUTPUTS[sourceIndex(graph.links[0])],CAMERA_OUTPUTS[3]);
  const report=repairCameraWorkflowPorts(graph);
  assert.deepEqual(report,{nodes:1,links:seven?2:1,skipped:[]});
  assert.deepEqual(node.outputs.map(s=>[s.name,s.type]),CAMERA_OUTPUTS);
  assert.deepEqual(node.outputs[3].links,[7032]);
  assert.deepEqual(node.outputs[4].links,seven?[7235]:null);
  assert.equal(sourceIndex(graph.links[0]),3);
  if(seven)assert.equal(sourceIndex(graph.links.find(l=>linkId(l)===7235)),4);
  assert.equal(CAMERA_OUTPUTS[sourceIndex(graph.links[0])][1],"STRING");
  assert.deepEqual(graph.nodes.slice(1),before.nodes.slice(1));
  assert.deepEqual(node.widgets_values,before.nodes[0].widgets_values);
  assert.deepEqual(graph.links.slice(1,3),before.links.slice(1,3));
  assert.deepEqual(node.outputs.map(x=>x.slot_index),seven?[0,1,undefined,3,4,undefined,undefined,undefined,undefined,undefined]:[0,1,undefined,3,undefined,undefined,undefined,undefined,undefined,undefined]);
  const repaired=structuredClone(graph);
  assert.deepEqual(repairCameraWorkflowPorts(graph),{nodes:0,links:0,skipped:[]});
  assert.deepEqual(graph,repaired);
}
// An already-four-port node with stale slot indices but known link ownership.
const stale=fixture();
repairCameraWorkflowPorts(stale);
stale.links[0][2]=5;
assert.equal(repairCameraWorkflowPorts(stale).links,1);
assert.equal(stale.links[0][2],3);
// All surviving names, multiple fan-out links and stringified IDs.
const full=fixture();
full.links.push([8000,"5",0,900,0,"STRING"],[8001,5,1,901,0,"IMAGE"],[8002,5,5,902,0,"STRING"]);
full.nodes[0].outputs[0].links=[8000];full.nodes[0].outputs[1].links=[8001];full.nodes[0].outputs[5].links.push(8002);
repairCameraWorkflowPorts(full);
assert.deepEqual(full.nodes[0].outputs.map(s=>s.links),[[8001],[8000],null,[7032,8002],[7235],null,null,null,null,null]);
assert.deepEqual(full.links.slice(-3).map(x=>x[2]),[1,0,3]);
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
  node.outputs=slots([...prePose,...old.slice(4)]);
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
  assert.equal(report.links,2);
  assert.deepEqual(report.skipped,[]);
  assert.deepEqual(graph.nodes[0].outputs.map(x=>[x.name,x.type]),CAMERA_OUTPUTS);
  assert.deepEqual(graph.nodes[0].outputs.map(x=>x.links),[[8100],[8101],null,[7032],[7235],null,null,null,null,null]);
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
assert.equal(nested.nodes[0].outputs.length,10);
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
  assert.equal(live.outputs.length,7);
  Object.assign(live.outputs,structuredClone(repaired.configuration.outputs));
  assert.deepEqual(live.outputs.map(x=>[x.name,x.type]),CAMERA_OUTPUTS);
  assert.deepEqual(live.outputs.map(x=>x.links),[[8100],[8101],null,[7032],[7235],null,null,null,null,null]);
  assert.deepEqual(source.widgets_values,originalWidgets);
  assert.equal(graph.links.find(l=>l.id===7032).origin_slot,3);
  assert.equal(graph.links.find(l=>l.id===7235).origin_slot,4);
  const saved=structuredClone(repaired.configuration);
  // Even if stale live slots already exist, fresh serialized four-port data wins.
  live.outputs.push(...slots(old.slice(4)));
  const next=prepareCameraNodeConfiguration(live,saved);
  Object.assign(live.outputs,next.configuration.outputs);
  assert.equal(live.outputs.length,10);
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
  await cp(new URL("../frontend_21519/",import.meta.url),join(tmp,"extensions","camera"),{recursive:true});
  await import(pathToFileURL(join(tmp,"extensions","camera","v21519","valhalla_multi_angle.js")).href);
  const ext=globalThis.__vmacRestoreTest;
  class NativeNode {
    constructor(graph){
      this.id=5;this.outputs=structuredClone(graph.nodes[0].outputs);
      this.graph={links:new Map(graph.links.map(l=>[l.id,l]))};
    }
    configure(info){Object.assign(this.outputs,structuredClone(info.outputs));return "native result";}
  }
  await ext.beforeRegisterNodeDef(NativeNode,{name:"ValhallaCameraNativeV3"});
  const raw=hybridFixture({modern:true});
  const actual=new NativeNode(raw);
  assert.equal(actual.configure(raw.nodes[0]),"native result");
  assert.deepEqual(actual.outputs.map(x=>[x.name,x.type]),CAMERA_OUTPUTS);
  assert.equal(raw.links.find(l=>l.id===7032).origin_slot,3);
  assert.equal(raw.links.find(l=>l.id===7235).origin_slot,4);
  const rawHook=hybridFixture();
  ext.beforeConfigureGraph(rawHook);
  assert.equal(rawHook.nodes[0].outputs.length,10);
  assert.equal(rawHook.nodes[0].type,CAMERA_NODE_ID);
  // Current and old scripts may run in either order. The old hook only
  // sees the legacy ID, and the new UI must never patch the old class.
  class OldNode {}
  const originalProto=Object.getOwnPropertyNames(OldNode.prototype);
  await ext.beforeRegisterNodeDef(OldNode,{name:LEGACY_CAMERA_NODE_ID});
  assert.deepEqual(Object.getOwnPropertyNames(OldNode.prototype),originalProto);
  assert.equal(ext.name,"Valhalla.MultiAngleCamera.NativeV3.v21519");
  // Saved workflows retain all metadata, links and geometry in subgraphs.
  const legacy={id:77,type:LEGACY_CAMERA_NODE_ID,title:"Valhalla Multi-Angle Camera · v2.8.6",size:[560,490],pos:[30,50],
    properties:{"Node name for S&R":LEGACY_CAMERA_NODE_ID,vmac_source_pose:"pose",vmac_view:{hiddenOrbit:true}},
    widgets_values:["Qwen",45,0,"normal"],inputs:[{name:"image",link:12}],outputs:slots(CAMERA_OUTPUTS)};
  const custom={...structuredClone(legacy),id:78,title:"My custom camera"};
  const wf={nodes:[legacy,{type:"Unrelated",title:"Valhalla Multi-Angle Camera"}],links:[],definitions:{subgraphs:[{nodes:[custom],links:[]}]}};
  const before=structuredClone(wf);
  assert.equal(migrateCameraWorkflowIdentity(wf,"2.15.19"),2);
  assert.equal(legacy.type,CAMERA_NODE_ID);assert.equal(custom.type,CAMERA_NODE_ID);
  assert.equal(legacy.title,"Valhalla Multi-Angle Camera · v2.15.19");
  assert.equal(custom.title,"My custom camera");
  assert.equal(legacy.properties["Node name for S&R"],CAMERA_NODE_ID);
  assert.deepEqual(legacy.size,before.nodes[0].size);
  assert.deepEqual(legacy.pos,before.nodes[0].pos);
  assert.deepEqual(legacy.widgets_values,before.nodes[0].widgets_values);
  assert.deepEqual(legacy.inputs,before.nodes[0].inputs);
  assert.deepEqual(legacy.outputs,before.nodes[0].outputs);
  assert.deepEqual(wf.nodes[1],before.nodes[1]);
  assert.equal(migrateCameraWorkflowIdentity(wf,"2.15.19"),0);
  // Modern ComfyUI input slots are live class instances. Their enumerable
  // owner pointer leads to the ComfyNode and ComboWidget._node points back.
  // Native configure clones saved input data through JSON, so passing a live
  // slot via an object spread reproduces the workflow-reload exception.
  class ComboWidget {constructor(node){this._node=node;}}
  class ComfyNode {
    constructor(){
      this.id=33;
      this.widgets={0:new ComboWidget(this)};
      this.inputs=[
        {name:"image",type:"IMAGE",link:null,_node:this},
        {name:"pose_input",type:"POSE_KEYPOINT",link:null,_node:this},
      ];
      this.outputs=slots(CAMERA_OUTPUTS);
      this.graph={links:new Map()};
    }
    configure(info){
      this.received=JSON.parse(JSON.stringify(info));
      // Native configuration rehydrates slots with owner references.
      this.inputs=this.received.inputs.map(slot=>({...slot,_node:this}));
      this.outputs=this.received.outputs;
      return "native configure succeeded";
    }
  }
  await ext.beforeRegisterNodeDef(ComfyNode,{name:"ValhallaCameraNativeV3"});
  const oldInputs=[
    {name:"image",type:"IMAGE",link:700},
    {name:"lora_profile",type:"COMBO",widget:{name:"lora_profile"},link:701},
  ];
  const oldSaved={id:33,type:"ValhallaMultiAngleCamera",size:[680,660],inputs:oldInputs,
    outputs:slots(CAMERA_OUTPUTS),widgets_values:["Qwen",45,0,"normal",.5,.5,true,"{}",0],
    properties:{vmac_source_pose:"source pose",vmac_detected_signature:"sig"}};
  const untouched=JSON.stringify(oldSaved);
  const oldNode=new ComfyNode();
  // Sanity-check the actual failure mechanism against the previous spread.
  assert.throws(()=>JSON.stringify({...oldNode.inputs[1],link:null}),/circular structure to JSON/i);
  assert.equal(oldNode.configure(oldSaved),"native configure succeeded");
  assert.equal(JSON.stringify(oldSaved),untouched,"migration must not change saved workflow data");
  assert.equal(oldNode.received.type,CAMERA_NODE_ID);
  assert.deepEqual(oldNode.received.inputs.slice(0,2),oldInputs);
  assert.equal(oldNode.received.inputs.length,3);
  assert.equal(oldNode.received.inputs[2].name,"pose_input");
  assert.equal(oldNode.received.inputs[2].type,"POSE_KEYPOINT");
  assert.equal(oldNode.received.inputs[2].link,null);
  assert.equal(Object.keys(oldNode.received.inputs[2]).includes("_node"),false);
  assert.deepEqual(oldNode.received.widgets_values,oldSaved.widgets_values);
  assert.deepEqual(oldNode.received.properties,oldSaved.properties);
  // A saved v2 workflow with an existing connected detector must be restored
  // unchanged: no second socket and no change to the original link ID.
  const currentSaved={...oldNode.received,inputs:oldNode.received.inputs.map(s=>s.name==="pose_input"?{...s,link:702}:s)};
  const originalNew=JSON.stringify(currentSaved);
  const currentNode=new ComfyNode();
  assert.equal(currentNode.configure(currentSaved),"native configure succeeded");
  assert.equal(JSON.stringify(currentNode.received),originalNew);
  assert.equal(currentNode.received.inputs.filter(s=>s.name==="pose_input").length,1);
  assert.equal(currentNode.received.inputs.find(s=>s.name==="pose_input").link,702);
  // Repeated loads / duplicate operations cannot introduce a circular object.
  assert.equal(currentNode.configure(JSON.parse(JSON.stringify(currentNode.received))),"native configure succeeded");
  console.log("PASS: circular ComfyNode→ComboWidget→_node reload regression; prior inputs, links, saved widgets and pose data retained");
  console.log("PASS: registered ComfyUI extension repairs both graph-load and direct native configure paths");
}finally{delete globalThis.__vmacRestoreTest;await rm(tmp,{recursive:true,force:true});}

const previousFour={nodes:[{id:3,type:"ValhallaMultiAngleCamera",outputs:slots(prePose)}],links:[[55,3,2,9,0,"STRING"]]};
previousFour.nodes[0].outputs[2].links=[55];
assert.equal(repairCameraWorkflowPorts(previousFour).nodes,1);
assert.deepEqual(previousFour.nodes[0].outputs.map(s=>[s.name,s.type]),CAMERA_OUTPUTS);
assert.equal(previousFour.links[0][2],3);
previousFour.nodes[0].outputs[7].links=[56];previousFour.links.push([56,3,7,10,1,"IMAGE"]);
assert.equal(repairCameraWorkflowPorts(previousFour).nodes,0);
assert.deepEqual(previousFour.nodes[0].outputs[7].links,[56]);
console.log("PASS: v1.7 four-slot migration, new pose link preservation");

// v2.9.3 eight-slot migration: old slot indices differ although the count
// is identical. Retain the pose-data format selected by existing link type,
// and never rewrite an API type if two incompatible old data ports are used.
for(const modern of [false,true])for(const format of ["STRING","POSE_KEYPOINT",null,"both"]){
  const node={id:12,type:PREVIOUS_CAMERA_NODE_ID,title:"Valhalla Multi-Angle Camera · v2.9.3",outputs:slots(PREVIOUS_OUTPUTS),widgets_values:["Qwen",45,0,"normal"],properties:{vmac_source_pose:"saved"}};
  const from=[0,1,2,3,4,7,...(format==="STRING"?[5]:format==="POSE_KEYPOINT"?[6]:format==="both"?[5,6]:[])];
  const links=from.map((slot,i)=>{const id=950+i,type=node.outputs[slot].type;node.outputs[slot].links=[id];return modern?{id,origin_id:12,origin_slot:slot,target_id:400+i,target_slot:0,type}:[id,12,slot,400+i,0,type];});
  const wf={nodes:[node],links},before=structuredClone(wf);
  const report=repairCameraWorkflowPorts(wf);
  if(format==="both"){
    assert.equal(report.skipped.length,1);
    assert.equal(migrateCameraWorkflowIdentity(wf,"2.15.19"),0);
    assert.deepEqual(wf,before);
    continue;
  }
  assert.equal(report.nodes,1);
  assert.equal(migrateCameraWorkflowIdentity(wf,"2.15.19"),1);
  assert.equal(node.type,CAMERA_NODE_ID);
  assert.equal(node.outputs[6].type,format??"STRING");
  assert.equal(node.outputs[6].name,"pose_data");
  assert.equal(node.outputs[2].name,"batch_image");
  assert.equal(node.outputs[2].links,null);
  assert.deepEqual(links.map(l=>Array.isArray(l)?l[2]:l.origin_slot),[0,1,3,4,5,7,...(format?[6]:[])]);
  assert.deepEqual(node.widgets_values,before.nodes[0].widgets_values);
  assert.deepEqual(node.properties,before.nodes[0].properties);
  const once=structuredClone(wf);assert.equal(repairCameraWorkflowPorts(wf).nodes,0);assert.deepEqual(wf,once);
}
console.log("PASS: v2 eight-output migration, JSON/KPS type inference and link indices, dual-format compatibility preserved");
for(const modern of [false,true]){
  const outputs=slots(CAMERA_OUTPUTS.slice(0,8));
  outputs[6].type="POSE_KEYPOINT";
  const raw=[[9901,21,5,50,0,"IMAGE"],[9902,21,6,51,0,"POSE_KEYPOINT"],[9903,21,7,52,0,"IMAGE"]];
  raw.forEach(([id,,slot])=>outputs[slot].links=[id]);
  const node={id:21,type:CAMERA_NODE_ID,outputs,properties:{vmac_source_pose:"saved"}};
  const graph={nodes:[node],links:modern?raw.map(([id,origin_id,origin_slot,target_id,target_slot,type])=>({id,origin_id,origin_slot,target_id,target_slot,type})):raw};
  const old=structuredClone(graph.links);
  assert.deepEqual(repairCameraWorkflowPorts(graph),{nodes:1,links:0,skipped:[]});
  assert.equal(node.outputs.length,10);
  assert.equal(node.outputs[6].type,"POSE_KEYPOINT");
  assert.deepEqual(graph.links,old);
  assert.equal(node.outputs[8].name,"desired_pose_prompt");
  assert.equal(node.outputs[9].name,"batch_desired_pose_prompt");
  assert.deepEqual(repairCameraWorkflowPorts(graph),{nodes:0,links:0,skipped:[]});
}
console.log("PASS: v2.15.11 native eight-port workflow upgrades with all existing link indices retained");

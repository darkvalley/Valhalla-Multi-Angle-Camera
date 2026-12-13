import assert from "node:assert/strict";
import { CAMERA_NODE_ID, LEGACY_CAMERA_NODE_ID, migrateCameraWorkflowIdentity, CAMERA_OUTPUTS, PREVIOUS_OUTPUTS, PREVIOUS_CAMERA_NODE_ID, repairCameraWorkflowPorts, prepareCameraNodeConfiguration } from "../frontend_21542/v21542/camera_workflow.js";
const slots=schema=>schema.map(([name,type],slot_index)=>({name,type,slot_index,links:null}));
function hybridFixture({modern=false}={}){
 const outputs=slots([...PREVIOUS_OUTPUTS.slice(0,4),["camera_json","STRING"],["batch_prompt","STRING"],["suggested_steps","INT"]]);
 outputs[5].links=[7032];outputs[6].links=[7235];
 const links=[[7032,5,5,358,0,"STRING"],[7235,5,6,440,0,"INT"]];
 return {nodes:[{id:5,type:LEGACY_CAMERA_NODE_ID,outputs}],links:modern?links.map(([id,origin_id,origin_slot,target_id,target_slot,type])=>({id,origin_id,origin_slot,target_id,target_slot,type})):links};
}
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
  await cp(new URL("../frontend_21542/",import.meta.url),join(tmp,"extensions","camera"),{recursive:true});
  await import(pathToFileURL(join(tmp,"extensions","camera","v21542","valhalla_multi_angle.js")).href);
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
  assert.equal(raw.links.find(l=>l.id===7032).origin_slot,1);
  assert.equal(raw.links.find(l=>l.id===7235).origin_slot,2);
  const rawHook=hybridFixture();
  ext.beforeConfigureGraph(rawHook);
  assert.equal(rawHook.nodes[0].outputs.length,6);
  assert.equal(rawHook.nodes[0].type,CAMERA_NODE_ID);
  // Current and old scripts may run in either order. The old hook only
  // sees the legacy ID, and the new UI must never patch the old class.
  class OldNode {}
  const originalProto=Object.getOwnPropertyNames(OldNode.prototype);
  await ext.beforeRegisterNodeDef(OldNode,{name:LEGACY_CAMERA_NODE_ID});
  assert.deepEqual(Object.getOwnPropertyNames(OldNode.prototype),originalProto);
  assert.equal(ext.name,"Valhalla.MultiAngleCamera.NativeV3.v21542");
  // Saved workflows retain all metadata, links and geometry in subgraphs.
  const legacy={id:77,type:LEGACY_CAMERA_NODE_ID,title:"Valhalla Multi-Angle Camera · v2.8.6",size:[560,490],pos:[30,50],
    properties:{"Node name for S&R":LEGACY_CAMERA_NODE_ID,vmac_source_pose:"pose",vmac_view:{hiddenOrbit:true}},
    widgets_values:["Qwen",45,0,"normal"],inputs:[{name:"image",link:12}],outputs:slots(CAMERA_OUTPUTS)};
  const custom={...structuredClone(legacy),id:78,title:"My custom camera"};
  const wf={nodes:[legacy,{type:"Unrelated",title:"Valhalla Multi-Angle Camera"}],links:[],definitions:{subgraphs:[{nodes:[custom],links:[]}]}};
  const before=structuredClone(wf);
  assert.equal(migrateCameraWorkflowIdentity(wf,"2.15.21"),2);
  assert.equal(legacy.type,CAMERA_NODE_ID);assert.equal(custom.type,CAMERA_NODE_ID);
  assert.equal(legacy.title,"Valhalla Multi-Angle Camera · v2.15.21");
  assert.equal(custom.title,"My custom camera");
  assert.equal(legacy.properties["Node name for S&R"],CAMERA_NODE_ID);
  assert.deepEqual(legacy.size,before.nodes[0].size);
  assert.deepEqual(legacy.pos,before.nodes[0].pos);
  assert.deepEqual(legacy.widgets_values,before.nodes[0].widgets_values);
  assert.deepEqual(legacy.inputs,before.nodes[0].inputs);
  assert.deepEqual(legacy.outputs,before.nodes[0].outputs);
  assert.deepEqual(wf.nodes[1],before.nodes[1]);
  assert.equal(migrateCameraWorkflowIdentity(wf,"2.15.21"),0);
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

// An ambiguous JSON/KPS legacy workflow must retain its compatibility node.
const dual={nodes:[{id:1,type:PREVIOUS_CAMERA_NODE_ID,outputs:slots(PREVIOUS_OUTPUTS)}],links:[[1,1,5,2,0,"STRING"],[2,1,6,3,0,"POSE_KEYPOINT"]]};
const beforeDual=structuredClone(dual);assert.equal(repairCameraWorkflowPorts(dual).skipped.length,1);assert.deepEqual(dual,beforeDual);assert.equal(migrateCameraWorkflowIdentity(dual,"2.15.42"),0);
const pending=hybridFixture();const incomplete={id:5,outputs:structuredClone(pending.nodes[0].outputs),graph:{links:new Map()}};assert.equal(prepareCameraNodeConfiguration(incomplete,pending.nodes[0]).configuration,pending.nodes[0]);
console.log("PASS legacy dual-format and incomplete graph safety");

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CAMERA_OUTPUTS,repairCameraWorkflowPorts,prepareCameraNodeConfiguration} from '../frontend_21542/v21542/camera_workflow.js';
const schema=[['image','IMAGE'],['prompt','STRING'],['batch_image','IMAGE'],['batch_prompt','STRING'],['suggested_steps','INT'],['pose_image','IMAGE'],['pose_data','STRING'],['batch_pose_image','IMAGE'],['desired_pose_prompt','STRING'],['batch_desired_pose_prompt','STRING'],['batch_pose','STRING'],['volume_image','IMAGE'],['pose_volume_image','IMAGE'],['pose_volume_image','IMAGE'],['pose_mannequin_image','IMAGE']];
for(const modern of [false,true])for(const format of ['STRING','POSE_KEYPOINT']){
 const outputs=schema.map(([name,type],i)=>({name,type:name==='pose_data'?format:type,links:[100+i],slot_index:i}));
 const nodes=[{id:1,type:'ValhallaCameraNativeV3',outputs,properties:{vmac_view:{a:1}},widgets_values:[1,2]},...outputs.map((o,i)=>({id:2+i,inputs:[{link:100+i,type:o.type}]}))];
 const links=outputs.map((o,i)=>modern?{id:100+i,origin_id:1,origin_slot:i,target_id:2+i,target_slot:0,type:o.type}:[100+i,1,i,2+i,0,o.type]);
 const root={nodes,links}; const workflow={definitions:{subgraphs:[root]}}; const report=repairCameraWorkflowPorts(workflow);
 assert.equal(report.nodes,1);assert.equal(report.removed.length,9);assert.equal(report.skipped.length,0);
 const retained=[2,3,4,6,7,9];assert.deepEqual(nodes[0].outputs.map(s=>s.name),CAMERA_OUTPUTS.map(s=>s[0]));assert.equal(nodes[0].outputs[3].type,format);
 assert.deepEqual(root.links.map(l=>modern?l.id:l[0]),retained.map(i=>100+i));assert.deepEqual(root.links.map(l=>modern?l.origin_slot:l[2]),[0,1,2,3,4,5]);
 for(let i=0;i<schema.length;i++)assert.equal(nodes[i+1].inputs[0].link,retained.includes(i)?100+i:null);
 const once=structuredClone(workflow);assert.equal(repairCameraWorkflowPorts(workflow).nodes,0);assert.deepEqual(workflow,once);
}
// Direct configure/undo, including trailing duplicate old sockets.
const info={id:1,type:'ValhallaCameraNativeV3',outputs:schema.map(([name,type])=>({name,type,links:null}))};
const node={id:1,outputs:structuredClone(info.outputs),graph:{links:new Map()}};
const direct=prepareCameraNodeConfiguration(node,info);assert.equal(node.outputs.length,6);assert.deepEqual(direct.configuration.outputs.map(s=>s.name),CAMERA_OUTPUTS.map(s=>s[0]));
// Actual user workflow: 4 named output connections and original metadata.
if(process.argv[2]){
 const wf=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const before=structuredClone(wf);const r=repairCameraWorkflowPorts(wf);assert.equal(r.skipped.length,0);const n=wf.nodes.find(n=>n.id===444);assert.deepEqual(n.outputs.map(s=>s.name),CAMERA_OUTPUTS.map(s=>s[0]));
 for(const [id,index] of [[7228,0],[7227,4],[7229,4]]){const l=wf.links.find(l=>l[0]===id);assert.equal(l[2],index);assert.deepEqual(l.slice(3),before.links.find(x=>x[0]===id).slice(3));}
 assert.deepEqual(n.widgets_values,before.nodes.find(n=>n.id===444).widgets_values);assert.deepEqual(n.properties,before.nodes.find(n=>n.id===444).properties);console.log('PASS actual workflow',r);
}
console.log('PASS duplicate/retired ports, array and object links, subgraphs, JSON/KPS, direct configure, idempotency');

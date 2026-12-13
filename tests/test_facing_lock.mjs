import assert from 'node:assert/strict';
import {cameraBasis,relativeCameraBasis,desiredDisplayAngles,projectionGeometry,screenPoint,multiply} from '../frontend_21542/v21542/pose_rotation.js';
import {normalizePose,presetPose} from '../frontend_21542/v21542/pose_core.js';
import {CAMERA_OUTPUTS,repairCameraWorkflowPorts} from '../frontend_21542/v21542/camera_workflow.js';
const base={azimuth:35,elevation:50,mode:"fixed"};
assert.deepEqual(desiredDisplayAngles(35,50),{azimuth:325,elevation:-50});
const p=presetPose('standing');p.valhalla_pose.batch_facing=base;
const saved=normalizePose(JSON.stringify(p));assert.deepEqual(saved.valhalla_pose.batch_facing,base);
const original=projectionGeometry(saved,35,50),zero=projectionGeometry(saved,0,0,.5,.5,relativeCameraBasis(base,0,0));
assert.deepEqual(original,zero);
const side=projectionGeometry(saved,90,0,.5,.5,relativeCameraBasis(base,90,0));
assert.notDeepEqual(screenPoint(original,200,300,50),screenPoint(side,200,300,50));
const old=[['image','IMAGE'],['prompt','STRING'],['batch_image','IMAGE'],['batch_prompt','STRING'],['suggested_steps','INT'],['pose_image','IMAGE'],['pose_data','STRING'],['batch_pose_image','IMAGE'],['desired_pose_prompt','STRING'],['batch_desired_pose_prompt','STRING'],['batch_pose','STRING'],['volume_image','IMAGE'],['mannequin_image','IMAGE'],['pose_volume_image','IMAGE'],['pose_mannequin_image','IMAGE']];
const workflow={nodes:[{id:1,type:'ValhallaCameraNativeV3',outputs:old.map(([name,type],i)=>({name,type,links:i===13?[8]:i===7?[7]:null}))}],links:[[8,1,13,2,0,'IMAGE'],[7,1,7,3,0,'IMAGE']]};
const migration=repairCameraWorkflowPorts(workflow);assert.equal(migration.skipped.length,0);assert.equal(migration.removed.length,1);assert.equal(workflow.nodes[0].outputs.length,6);assert.deepEqual(workflow.links,[[7,1,4,3,0,'IMAGE']]);
assert.equal(repairCameraWorkflowPorts(workflow).nodes,0);
console.log('PASS: facing metadata, zero/side projection, 15-to-6 socket migration, retained link IDs');

for(const ref of [{azimuth:0,elevation:6,mode:"fixed"},base])for(const el of [0,30,60,90]){
  const front=relativeCameraBasis(ref,0,el);
  for(let az=0;az<360;az+=30){
    const m=relativeCameraBasis(ref,az,el);
    for(let i=3;i<6;i++)assert.ok(Math.abs(m[i]-front[i])<1e-12,`facing tilt reversed: ${az}/${el}`);
  }
}
assert.ok(Math.abs(relativeCameraBasis({azimuth:0,elevation:6,mode:"fixed"},180,30)[5]-Math.sin(36*Math.PI/180))<1e-12);
console.log('PASS: locked pitch direction at AZ 180 EL 0/30/60/90 and all azimuths');

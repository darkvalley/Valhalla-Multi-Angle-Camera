// Repair and extend retained, named camera outputs in saved workflows.
// No removed output is reinstated, and no unrelated node is modified.
export const CAMERA_NODE_ID = "ValhallaCameraNativeV3";
export const LEGACY_CAMERA_NODE_ID = "ValhallaMultiAngleCamera";
const CAMERA = CAMERA_NODE_ID;
export const PREVIOUS_CAMERA_NODE_ID = "ValhallaCameraNativeV2";
const isOldCamera=type=>type===LEGACY_CAMERA_NODE_ID||type===PREVIOUS_CAMERA_NODE_ID;
const isCameraType=type=>type===CAMERA_NODE_ID||isOldCamera(type);

// Upgrade the node identity only after known port migration has succeeded.
// Link IDs, widgets, masks, pose data, position and size stay intact.
// API prompts with the old class_type still work via the backend alias.
export function migrateCameraWorkflowIdentity(workflow,version){
  const seen=new Set();
  let changed=0;
  function visit(data){
    if(!data||typeof data!=="object"||seen.has(data))return;
    seen.add(data);
    for(const node of Array.isArray(data.nodes)?data.nodes:[]){
      if(!isOldCamera(node?.type)||!matchesCurrent(node.outputs))continue;
      node.type=CAMERA_NODE_ID;
      if(isOldCamera(node.properties?.["Node name for S&R"]))
        node.properties["Node name for S&R"]=CAMERA_NODE_ID;
      if(typeof node.title==="string"&&/^Valhalla Multi-Angle Camera(?:\s*[·-]\s*v?\d+\.\d+\.\d+)?$/.test(node.title))
        node.title="Valhalla Multi-Angle Camera · v"+version;
      changed++;
    }
    for(const sub of data.definitions?.subgraphs??[])visit(sub);
  }
  visit(workflow);return changed;
}
export const POSE_DATA_TYPES=Object.freeze(["STRING","POSE_KEYPOINT","STRING,POSE_KEYPOINT"]);
export const CAMERA_OUTPUTS=Object.freeze([
  ["batch_image","IMAGE"],["batch_prompt","STRING"],["suggested_steps","INT"],
  ["pose_data","STRING"],["batch_pose_image","IMAGE"],["batch_desired_pose_prompt","STRING"],
].map(Object.freeze));
export const PREVIOUS_OUTPUTS=Object.freeze([
  ["image","IMAGE"],["prompt","STRING"],["batch_prompt","STRING"],["suggested_steps","INT"],
  ["pose_image","IMAGE"],["pose_json","STRING"],["pose_kps","POSE_KEYPOINT"],["batch_pose_image","IMAGE"],
].map(Object.freeze));
const RETIRED_OUTPUTS=new Map([
  ["image","IMAGE"],["prompt","STRING"],["pose_image","IMAGE"],["desired_pose_prompt","STRING"],
  ["batch_pose","STRING"],["volume_image","IMAGE"],["pose_volume_image","IMAGE"],["pose_mannequin_image","IMAGE"],
  ["mannequin_image","IMAGE"],["azimuth","INT"],["elevation","INT"],["camera_json","STRING"],
]);
const poseIndex=CAMERA_OUTPUTS.findIndex(([name])=>name==="pose_data");
const poseType=slot=>slot?.name==="pose_kps"||slot?.type==="POSE_KEYPOINT"?"POSE_KEYPOINT":slot?.name==="pose_json"||slot?.type==="STRING"?"STRING":null;
const equalId=(a,b)=>a!=null&&b!=null&&String(a)===String(b);
const newSlot=(name,type)=>{
  if(name==="pose_json"&&type==="STRING"||name==="pose_kps"&&type==="POSE_KEYPOINT"||name==="pose_data"&&POSE_DATA_TYPES.includes(type))return poseIndex;
  return CAMERA_OUTPUTS.findIndex(([n,t])=>n===name&&t===type);
};
const matchesCurrent=slots=>Array.isArray(slots)&&slots.length===CAMERA_OUTPUTS.length&&CAMERA_OUTPUTS.every(([name,type],i)=>slots[i]?.name===name&&(name==="pose_data"?POSE_DATA_TYPES.includes(slots[i]?.type):slots[i]?.type===type));
const retired=slot=>RETIRED_OUTPUTS.get(slot?.name)===slot?.type;
// Saved hybrid layouts can contain duplicate outputs (including retired slots).
// Identify by name AND type, never by IMAGE or STRING alone.
const isKnown=slots=>Array.isArray(slots)&&slots.length>0&&slots.every(slot=>newSlot(slot?.name,slot?.type)>=0||retired(slot));
const linkInfo=raw=>Array.isArray(raw)?{raw,id:raw[0],origin:raw[1],slot:raw[2],target:raw[3],targetSlot:raw[4],type:raw[5],setSlot(i){raw[2]=i;}}:raw&&typeof raw==="object"?{raw,id:raw.id,origin:raw.origin_id,slot:raw.origin_slot,target:raw.target_id,targetSlot:raw.target_slot,type:raw.type,setSlot(i){raw.origin_slot=i;}}:null;
const emptyReport=()=>({nodes:0,links:0,removed:[],skipped:[]});
function plan(node,links){
  const slots=node.outputs, planned=[], removed=[],dataTypes=new Set();
  for(const link of links.filter(l=>equalId(l.origin,node.id))){
    const owners=slots.flatMap((s,i)=>s.links?.some(id=>equalId(id,link.id))?[i]:[]);
    if(new Set(owners.map(i=>slots[i].name+"|"+slots[i].type)).size>1)return {problem:"ambiguous link ownership"};
    const old=slots[owners[0]??link.slot];
    if(!old)return {problem:"unknown output slot"};
    if(retired(old)){removed.push({link,name:old.name});continue;}
    const index=newSlot(old.name,old.type);
    if(index<0)return {problem:"unknown output name or type"};
    const expected=index===poseIndex?(poseType(old)??(link.type==="POSE_KEYPOINT"?"POSE_KEYPOINT":"STRING")):CAMERA_OUTPUTS[index][1];
    if(link.type&&link.type!==expected&&link.type!=="*"&&!(index===poseIndex&&link.type==="STRING,POSE_KEYPOINT"))return {problem:"link type does not match retained output"};
    if(index===poseIndex)dataTypes.add(expected);
    planned.push({link,index});
  }
  if(dataTypes.size>1)return {problem:"both legacy JSON and KPS outputs connected"};
  const format=[...dataTypes][0]??poseType(slots.find(s=>s.name==="pose_data"))??"STRING";
  const outputs=CAMERA_OUTPUTS.map(([name,type],index)=>{
    const old=slots.find(s=>s.name===name)??(index===poseIndex?slots.find(s=>s.name===(format==="POSE_KEYPOINT"?"pose_kps":"pose_json")):undefined);
    const ids=planned.filter(p=>p.index===index).map(p=>p.link.id);
    const slot={...old,name,type:index===poseIndex?format:type,localized_name:old?.name===name?(old.localized_name??name):name,links:ids.length?ids:null};
    if(["batch_image","batch_prompt","batch_pose_image","batch_desired_pose_prompt"].includes(name))slot.shape=6;
    if(Object.hasOwn(slot,"slot_index"))slot.slot_index=index;
    return slot;
  });
  return {outputs,planned,removed,changed:!matchesCurrent(slots)||slots[poseIndex]?.type!==format||planned.some(p=>p.link.slot!==p.index)||removed.length>0};
}
function apply(node,p,report){
  if(!p.changed)return;
  node.outputs=p.outputs;
  for(const {link,index} of p.planned)if(link.slot!==index){link.setSlot(index);report.links++;}
  for(const {link,name} of p.removed)report.removed.push({node:node.id,id:link.id,name});
  report.nodes++;
}
export function repairCameraWorkflowPorts(workflow){
  const report=emptyReport(),seen=new Set();
  function visit(data){
    if(!data||typeof data!=="object"||seen.has(data))return;seen.add(data);
    if(Array.isArray(data.nodes)&&(Array.isArray(data.links)||data.links==null)){
      const links=(data.links??[]).map(linkInfo).filter(Boolean);
      const removed=[];
      for(const node of data.nodes){
        if(!isCameraType(node?.type)||!isKnown(node.outputs))continue;
        const p=plan(node,links);
        if(p.problem){report.skipped.push({id:node.id,reason:p.problem});continue;}
        apply(node,p,report);removed.push(...p.removed.map(x=>x.link));
      }
      if(removed.length){
        const ids=new Set(removed.map(l=>String(l.id)));
        data.links=data.links.filter(raw=>!ids.has(String(linkInfo(raw)?.id)));
        // Clear all endpoint references, including exposed subgraph outputs.
        for(const node of data.nodes){
          for(const input of node.inputs??[])if(input.link!=null&&ids.has(String(input.link)))input.link=null;
          for(const output of node.outputs??[])if(Array.isArray(output.links)&&output.links.some(id=>ids.has(String(id)))){
            output.links=output.links.filter(id=>!ids.has(String(id)));if(!output.links.length)output.links=null;
          }
        }
        for(const port of [...(data.inputs??[]),...(data.outputs??[])])if(Array.isArray(port.linkIds))port.linkIds=port.linkIds.filter(id=>!ids.has(String(id)));
        for(const reroute of data.reroutes??data.extra?.reroutes??[])if(Array.isArray(reroute.linkIds))reroute.linkIds=reroute.linkIds.filter(id=>!ids.has(String(id)));
      }
    }
    for(const sub of data.definitions?.subgraphs??[])visit(sub);
  }
  visit(workflow);return report;
}
export function prepareCameraNodeConfiguration(node,info){
  const report=emptyReport(),result={configuration:info,report};
  if(!isKnown(info?.outputs))return result;
  const graph=node.graph,table=graph?.links;
  const links=(table?(typeof table.values==="function"?Array.from(table.values()):Object.values(table)):[]).map(linkInfo).filter(Boolean);
  const savedIds=info.outputs.flatMap(s=>s.links??[]);
  if(savedIds.some(id=>!links.some(l=>equalId(l.id,id))))return result;
  const saved={...info,id:node.id??info.id,type:CAMERA};
  const p=plan(saved,links);
  if(p.problem){report.skipped.push({id:saved.id,reason:p.problem});return result;}
  if(p.removed.length&&typeof graph?.removeLink!=="function"){report.skipped.push({id:saved.id,reason:"live graph cannot disconnect retired output; reopen workflow"});return result;}
  for(const {link} of p.removed)graph.removeLink(link.id);
  apply(saved,p,report);
  if(Array.isArray(node.outputs)&&node.outputs.length>CAMERA_OUTPUTS.length){node.outputs.splice(CAMERA_OUTPUTS.length);if(!report.nodes)report.nodes=1;}
  if(saved.outputs!==info.outputs)result.configuration={...info,outputs:saved.outputs};
  return result;
}

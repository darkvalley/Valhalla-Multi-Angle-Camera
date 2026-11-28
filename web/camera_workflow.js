// Repair only the four retained, named camera outputs in saved workflows.
// No removed output is reinstated, and no unrelated node is modified.
const CAMERA = "ValhallaMultiAngleCamera";
export const CAMERA_OUTPUTS = Object.freeze([
  ["image", "IMAGE"], ["prompt", "STRING"],
  ["batch_prompt", "STRING"], ["suggested_steps", "INT"],
].map(Object.freeze));
const LEGACY = [
  ["prompt", "STRING"], ["image", "IMAGE"], ["azimuth", "INT"],
  ["elevation", "INT"], ["camera_json", "STRING"], ["batch_prompt", "STRING"],
  ["suggested_steps", "INT"],
];
const equalId = (a, b) => a != null && b != null && String(a) === String(b);
const matches = (slots, schema) =>
  slots.length === schema.length && schema.every(([name, type], i) =>
    slots[i]?.name === name && slots[i]?.type === type);
const linkInfo = (raw) => Array.isArray(raw)
  ? {raw, id:raw[0], origin:raw[1], slot:raw[2], type:raw[5],
     setSlot(i){raw[2] = i;}}
  : raw && typeof raw === "object"
    ? {raw, id:raw.id, origin:raw.origin_id, slot:raw.origin_slot, type:raw.type,
       setSlot(i){raw.origin_slot = i;}}
    : null;
const newSlot = (name, type) => CAMERA_OUTPUTS.findIndex(([n,t])=>n===name&&t===type);
const knownSlot=slot=>LEGACY.some(([name,type])=>slot?.name===name&&slot?.type===type);
const isHybrid=slots=>slots.length>CAMERA_OUTPUTS.length
  && matches(slots.slice(0,CAMERA_OUTPUTS.length),CAMERA_OUTPUTS)
  && slots.slice(CAMERA_OUTPUTS.length).every(knownSlot);
// Older saved layouts are recognized exactly. The mixed current-prefix/old-tail
// layout is what ComfyUI can produce when restoring a node across a port change.
const isKnown=slots=>matches(slots,CAMERA_OUTPUTS)||matches(slots,LEGACY)
  || matches(slots,LEGACY.slice(0,6))||isHybrid(slots);

// This is deliberately a workflow-only fix, applied before LiteGraph configures
// the node's saved port arrays. An API prompt has no saved output names and is
// not migrated by guessing. Both workflow 0.4 arrays and 1.0 link objects work.
export function repairCameraWorkflowPorts(workflow) {
  const report = {nodes:0, links:0, skipped:[]};
  if (!workflow || typeof workflow!=="object") return report;
  // Root workflows and exported subgraph definitions both carry independent
  // node/link tables. The live configure fallback below also covers a frontend
  // that restores a subgraph before invoking beforeConfigureGraph.
  const seen=new Set();
  function visit(data){
    if(!data||seen.has(data))return;
    seen.add(data);
    if(Array.isArray(data.nodes)&&(Array.isArray(data.links)||data.links==null))
      repair(data.nodes,(data.links??[]).map(linkInfo).filter(Boolean));
    for(const sub of data.definitions?.subgraphs??[])visit(sub);
  }
  function repair(nodes,links){
  for (const node of nodes) {
    if (node?.type !== CAMERA || !Array.isArray(node.outputs)) continue;
    const slots = node.outputs;
    const current = matches(slots, CAMERA_OUTPUTS);
    if (!isKnown(slots)) continue; // Unknown schema: never infer from a type alone.
    const outgoing = links.filter(link=>equalId(link.origin,node.id));
    const planned = [];
    let problem = null;
    for (const link of outgoing) {
      // Stable ID ownership is stronger evidence than a stale numeric index.
      const owners = slots.flatMap((slot,i)=>
        Array.isArray(slot.links)&&slot.links.some(id=>equalId(id,link.id))?[i]:[]);
      // A reload may associate the same ID with both identical batch/steps
      // sockets. That is unambiguous by *name and type*, not by array index.
      const ownerNames=new Set(owners.map(i=>slots[i].name+"|"+slots[i].type));
      if(ownerNames.size>1){problem="ambiguous link ownership";break;}
      const oldIndex = owners[0] ?? link.slot;
      const oldSlot = Number.isInteger(oldIndex) ? slots[oldIndex] : undefined;
      const index = oldSlot ? newSlot(oldSlot.name,oldSlot.type) : -1;
      if (index < 0) {problem="link to a retired or unknown camera output"; break;}
      if (link.type && link.type !== CAMERA_OUTPUTS[index][1] && link.type !== "*") {
        problem="link type does not match the retained output"; break;
      }
      planned.push({link,index});
    }
    // A removed output must be manually disconnected: do not silently delete
    // its link or guess the user's intended replacement.
    if (problem) {report.skipped.push({id:node.id,reason:problem});continue;}
    const needsRepair=!current||planned.some(({link,index})=>link.slot!==index);
    if (!needsRepair) continue;
    node.outputs = CAMERA_OUTPUTS.map(([name,type],index)=>{
      const previous=slots.find(s=>s.name===name&&s.type===type);
      const ids=planned.filter(p=>p.index===index).map(p=>p.link.id);
      const slot={...previous,name,type,localized_name:previous?.localized_name??name,links:ids.length?ids:null};
      if (Object.hasOwn(slot,"slot_index")) slot.slot_index=index;
      return slot;
    });
    for (const {link,index} of planned) {
      if(link.slot!==index){link.setSlot(index);report.links++;}
    }
    report.nodes++;
  }
  }
  visit(workflow);
  return report;
}

// Node-level path for direct configure, restore/undo and versions in which the
// graph hook is too late. Use actual link objects (Map or older object storage)
// so origin_slot updates go through the frontend's native setter. Never infer
// links if a graph is not hydrated yet; the root workflow hook handles those.
export function prepareCameraNodeConfiguration(node, info) {
  const result={configuration:info, report:{nodes:0,links:0,skipped:[]}};
  if(!Array.isArray(info?.outputs)||!isKnown(info.outputs))return result;
  const graphLinks=node.graph?.links;
  const links=graphLinks
    ? (typeof graphLinks.values==="function"?Array.from(graphLinks.values()):Object.values(graphLinks))
    : [];
  const savedIds=info.outputs.flatMap(s=>Array.isArray(s.links)?s.links:[]);
  const available=links.map(linkInfo).filter(Boolean);
  // Do not rewrite the output list based on incomplete live link data.
  if(savedIds.some(id=>!available.some(l=>equalId(l.id,id))))return result;
  const saved={...info,id:node.id??info.id,type:CAMERA};
  const report=repairCameraWorkflowPorts({nodes:[saved],links});
  result.report=report;
  if(report.skipped.length)return result;
  if(!matches(saved.outputs,CAMERA_OUTPUTS))return result;
  // LiteGraph can merge a restored output array into its existing array,
  // retaining trailing slots. Trim it *before* native configure, after links
  // have been safely remapped. Do not call removeOutput (disconnects links
  // and shifts origin slots again). Normal four-slot nodes are untouched.
  if(Array.isArray(node.outputs)&&node.outputs.length>CAMERA_OUTPUTS.length){
    node.outputs.splice(CAMERA_OUTPUTS.length);
    if(!report.nodes)report.nodes=1;
  }
  if(saved.outputs!==info.outputs)result.configuration={...info,outputs:saved.outputs};
  return result;
}

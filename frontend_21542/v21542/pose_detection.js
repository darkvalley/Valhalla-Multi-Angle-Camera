// Pure workflow-state transition for external detector results.
// The canonical detector snapshot is independent of editable Current/Desired.
import {normalizePose} from "./pose_core.js";

export function receivePoseDetection(properties,rawDesired,packet){
  if(!packet||typeof packet.signature!=="string"||!packet.signature||typeof packet.label!=="string")
    throw Error("Invalid pose detection message");
  const source=normalizePose(packet.source),desired=normalizePose(packet.desired);
  if(properties.vmac_detected_signature===packet.signature&&properties.vmac_detected_pose)
    return {changed:false,desiredRaw:null,autoEnable:false,preservedDesired:false};
  const sourceRaw=JSON.stringify(source),desiredRaw=JSON.stringify(desired);
  const old=typeof rawDesired==="string"?rawDesired:"";
  const untouched=!old.trim()||old===properties.vmac_auto_desired;
  properties.vmac_detected_signature=packet.signature;
  properties.vmac_detected_pose=sourceRaw;
  properties.vmac_detected_label=packet.label;
  properties.vmac_detected_frames=Number(packet.frames)||1;
  properties.vmac_source_pose=sourceRaw;
  if(untouched)properties.vmac_auto_desired=desiredRaw;
  return {changed:true,desiredRaw:untouched?desiredRaw:null,autoEnable:!old.trim(),preservedDesired:!untouched};
}

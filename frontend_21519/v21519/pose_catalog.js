// Original curated full-body skeletal presets. All are generated locally.
import {normalizeAdultPose} from "./adult_skeleton.js";
import {presetPose, BODY, GROUPS, normalizePose} from "./pose_core.js";
import {graphRow} from "./pose_graph.js";
import {EXTENDED_CATEGORIES,extendedRecords} from "./pose_extended_catalog.js";
import {groundEntirePose} from "./pose_selection.js";
import {groundY} from "./pose_ground.js";

export const CATEGORIES=["Standing","Movement","Sitting","Kneeling & crouching","Action & gestures","Lying & resting",...EXTENDED_CATEGORIES,"Multi-person","My poses"];
export function groundPerson(pose,pi){
  const person=pose.people[pi];if(!person)return pose;
  const points=[];
  for(const {key} of GROUPS){const a=person[key]||[];for(let i=0;i<a.length;i+=3)if(a[i+2]>0)points.push({x:a[i],y:a[i+1],set:(x,y)=>{a[i]=x;a[i+1]=y;}});}
  const custom=graphRow(pose,pi).points;
  for(const q of custom)points.push({x:q.x,y:q.y,set:(x,y)=>{q.x=x;q.y=y;}});
  if(!points.length)return pose;
  const max=Math.max(...points.map(p=>p.y)),min=Math.min(...points.map(p=>p.y)),floor=groundY(pose),
        left=Math.min(...points.map(p=>p.x)),right=Math.max(...points.map(p=>p.x)),span=max-min;
  // Normally grounding is a pure Y translation. If an imported person is
  // larger than the canvas, uniformly fit its 3D geometry, not just height.
  const scale=Math.min(1,span>floor?floor/span:1,right-left>pose.canvas_width-1?(pose.canvas_width-1)/(right-left):1),
        center=Math.max((right-left)*scale/2,Math.min(pose.canvas_width-1-(right-left)*scale/2,(left+right)/2));
  for(const p of points)p.set(center+(p.x-(left+right)/2)*scale,floor-(max-p.y)*scale);
  if(scale!==1){
    const meta=pose.valhalla_pose;meta.depths[pi]=meta.depths[pi].map(z=>z*scale);
    if(meta.detail_depths?.[pi])for(const key of Object.keys(meta.detail_depths[pi]))meta.detail_depths[pi][key]=meta.detail_depths[pi][key].map(z=>z*scale);
    for(const q of custom)q.z*=scale;
  }
  return pose;
}
export function groundPose(pose){
  if(pose.valhalla_pose.ground_mode==="scene"){groundEntirePose(pose);return pose;}
  pose.people.forEach((_,i)=>groundPerson(pose,i));return pose;
}
const records=[];
function add(id,name,category,base="standing",edits={},preview=[25,12]){
  records.push({id:"preset:"+id,key:id,name,category,builtin:true,preview,make(){
    const p=presetPose(base),raw=p.people[0][BODY],z=p.valhalla_pose.depths[0];
    for(const [j,[x,y,depth]] of Object.entries(edits)){raw[j*3]=Math.round(x*768);raw[j*3+1]=Math.round(y*768);if(depth!==undefined)z[j]=Math.round(depth*768);}
    p.valhalla_pose.name=name;return id==="standing"?groundPose(p):normalizeAdultPose(p);
  }});
}
add("standing","Standing · relaxed","Standing");
add("attention","Standing · attention","Standing","standing",{3:[.422,.40],4:[.435,.55],6:[.578,.40],7:[.565,.55],8:[.465,.52],11:[.535,.52],9:[.47,.72],12:[.53,.72],10:[.47,.91],13:[.53,.91]});
add("t-pose","T-pose","Standing","standing",{3:[.28,.267],4:[.13,.267],6:[.72,.267],7:[.87,.267]});
add("hands-on-hips","Hands on hips","Standing","standing",{3:[.30,.42],4:[.435,.51,.035],6:[.70,.42],7:[.565,.51,.035]});
add("contrapposto","Weight on one leg","Standing","standing",{0:[.47,.16],1:[.49,.245],8:[.43,.50],11:[.55,.55],9:[.43,.72],10:[.42,.91],12:[.61,.71],13:[.59,.88,.09]});
add("walking","Walking","Movement","standing",{3:[.35,.40,-.11],4:[.31,.51,-.17],6:[.65,.40,.1],7:[.68,.51,.18],9:[.42,.69,.19],10:[.42,.91,.30],12:[.57,.72,-.15],13:[.60,.91,-.25]});
add("running","Running","Movement","standing",{0:[.5,.20,.10],1:[.5,.30,.055],3:[.32,.42,-.11],4:[.38,.35,.08],6:[.66,.35,.16],7:[.67,.27,.25],8:[.445,.54],11:[.555,.54],9:[.42,.68,.29],10:[.42,.88,.13],12:[.59,.75,-.22],13:[.61,.70,-.43]});
add("lunge","Forward lunge","Movement","standing",{8:[.43,.55],11:[.56,.55],9:[.43,.70,.25],10:[.43,.89,.26],12:[.58,.71,-.19],13:[.61,.89,-.29]});
add("seated","Seated · chair","Sitting","seated");
add("seated-crossed","Seated · crossed legs","Sitting","seated",{9:[.48,.61,.20],10:[.61,.76,.19],12:[.57,.64,.17],13:[.55,.86,.17]});
add("floor-sit","Seated · floor","Sitting","seated",{0:[.5,.31],1:[.5,.39],2:[.42,.41],5:[.58,.41],3:[.32,.52],6:[.68,.52],4:[.28,.68,.13],7:[.72,.68,.13],8:[.44,.68],11:[.56,.68],9:[.35,.67,.22],12:[.65,.67,.22],10:[.53,.71,.32],13:[.47,.71,.13]});
add("kneeling","Kneeling · both knees","Kneeling & crouching","kneeling");
add("one-knee","Kneeling · one knee","Kneeling & crouching","kneeling",{9:[.43,.72,.24],10:[.43,.94,.24],12:[.57,.94,-.02],13:[.59,.94,-.25],4:[.43,.66,.17]});
add("squat","Squat","Kneeling & crouching","standing",{0:[.5,.36,.07],1:[.5,.44,.03],2:[.40,.46],5:[.60,.46],3:[.36,.55,.13],6:[.64,.55,.13],4:[.39,.60,.28],7:[.61,.60,.28],8:[.44,.72,-.10],11:[.56,.72,-.10],9:[.36,.69,.12],12:[.64,.69,.12],10:[.35,.91,.08],13:[.65,.91,.08]});
add("reach","Reaching forward","Action & gestures","standing",{3:[.37,.32,.14],4:[.36,.30,.35],6:[.63,.32,.14],7:[.64,.30,.35]});
add("wave","Waving","Action & gestures","standing",{3:[.29,.29],4:[.29,.12,.04]});
add("arms-up","Arms overhead","Action & gestures","standing",{3:[.35,.15],4:[.40,.035],6:[.65,.15],7:[.60,.035]});
add("point","Pointing sideways","Action & gestures","standing",{3:[.29,.28],4:[.10,.28]});
add("guard","Guard / boxing","Action & gestures","standing",{3:[.35,.42,.05],4:[.42,.23,.2],6:[.65,.42,.04],7:[.58,.25,.23],9:[.40,.72,.08],10:[.36,.91,.14],12:[.60,.72,-.12],13:[.64,.91,-.12]});
add("lying-back","Lying on back","Lying & resting","standing",{0:[.5,.80,-.34],1:[.5,.80,-.23],2:[.41,.84,-.20],5:[.59,.84,-.20],3:[.34,.88,-.08],6:[.66,.88,-.08],4:[.30,.90,.04],7:[.70,.90,.04],8:[.445,.90,.045],11:[.555,.90,.045],9:[.425,.92,.28],12:[.575,.92,.28],10:[.41,.92,.48],13:[.59,.92,.48],14:[.48,.78,-.35],15:[.52,.78,-.35],16:[.453,.83,-.35],17:[.547,.83,-.35]},[30,60]);
add("lying-bent","Lying · bent knees","Lying & resting","standing",{0:[.5,.80,-.34],1:[.5,.84,-.23],2:[.41,.86,-.20],5:[.59,.86,-.20],3:[.34,.89,-.08],6:[.66,.89,-.08],4:[.30,.91,.04],7:[.70,.91,.04],8:[.445,.91,.045],11:[.555,.91,.045],9:[.425,.69,.20],12:[.575,.72,.25],10:[.41,.92,.38],13:[.59,.92,.42],14:[.48,.78,-.35],15:[.52,.78,-.35],16:[.453,.83,-.35],17:[.547,.83,-.35]},[30,55]);
records.push({id:"preset:two-standing",key:"two-standing",name:"Two people · standing",category:"Multi-person",builtin:true,preview:[12,10],make(){
  const p=presetPose(),other=presetPose();
  for(const [a,offset] of [[p.people[0][BODY],-.22],[other.people[0][BODY],.22]])for(let i=0;i<a.length;i+=3)a[i]+=offset*768;
  p.people.push(other.people[0]);p.valhalla_pose.depths.push(other.valhalla_pose.depths[0]);p.valhalla_pose.name="Two people · standing";return groundPose(p);
}});
records.push(...extendedRecords(groundPose));
export const PRESET_CATALOG=Object.freeze(records);
export function catalogPose(key){return normalizePose((records.find(r=>r.key===key)||records[0]).make());}
export function poseWithRecord(record,pose=record.builtin?record.make():record.pose){
  const p=normalizePose(pose);
  p.valhalla_pose.name=record.name;
  p.valhalla_pose.library_ref={id:record.id,name:record.name,category:record.category};
  delete p.valhalla_pose.target_camera;
  return p;
}

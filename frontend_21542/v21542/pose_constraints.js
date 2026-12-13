// Canonical XYZ lengths, independent of camera or export fit.
const B='pose_keypoints_2d';
const extras={face_keypoints_2d:0,hand_left_keypoints_2d:7,hand_right_keypoints_2d:4,foot_left_keypoints_2d:13,foot_right_keypoints_2d:10};
const edges=[[0,1],[1,2],[2,3],[3,4],[1,5],[5,6],[6,7],[1,8],[8,9],[9,10],[1,11],[11,12],[12,13],[14,0],[14,16],[15,0],[15,17],[2,5],[8,11],[2,8],[5,11],[2,11],[5,8]];
const pairs=[['Upper arm',2,3,5,6],['Forearm',3,4,6,7],['Thigh',8,9,11,12],['Shin',9,10,12,13]];
const clone=x=>JSON.parse(JSON.stringify(x));
const point=(p,i,j)=>{const a=p.people[i]?.[B];return a?.[3*j+2]>0?[a[3*j],a[3*j+1],p.valhalla_pose.depths[i][j]]:null;};
const distance=(a,b)=>a&&b?Math.hypot(...a.map((v,i)=>v-b[i])):null;
const length=(p,i,a,b)=>distance(point(p,i,a),point(p,i,b));
export const captureBones=p=>p.people.map((_,i)=>edges.map(([a,b])=>length(p,i,a,b)));
export function volumeSnapshot(p){const meta=p.valhalla_pose;return clone({canvas_width:p.canvas_width,canvas_height:p.canvas_height,people:p.people,valhalla_pose:{version:1,depths:meta.depths,detail_depths:meta.detail_depths,custom_graph:meta.custom_graph}});}
export function topology(p){return JSON.stringify(p.people.map((person,i)=>[Object.keys(extras).concat(B).map(k=>(person[k]||[]).filter((_,j)=>j%3===2).map(c=>c>0)),(p.valhalla_pose.custom_graph?.[i]?.points||[]).map(q=>q.id),(p.valhalla_pose.custom_graph?.[i]?.links||[])]));}
export const CONTACT_POSTURES=['auto','seated','standing','kneeling','reclining','lying','crouching','airborne','inverted','other'];
export const CONTACT_SUPPORTS=['auto','ground','seat','other','none','unknown'];
export const CONTACT_PARTS=['pelvis','back','chest','head','right_foot','left_foot','right_knee','left_knee','right_hand','left_hand','right_elbow','left_elbow'];
export function validContactRef(ref){
  if(typeof ref!=='string')return false;
  const m=ref.match(/^(pose_keypoints_2d|hand_(?:left|right)_keypoints_2d|foot_(?:left|right)_keypoints_2d|face_keypoints_2d|custom):([0-9]{1,7})$/);if(!m)return false;
  return Number(m[2])<(m[1]===B?18:m[1].startsWith('hand_')?21:m[1].startsWith('foot_')?3:m[1].startsWith('face_')?70:1000001);
}
export function toggleContactLandmark(value,ref){
  const c=normalizeContact(value);if(!validContactRef(ref))return c;
  const points=new Set(c.landmarks||[]);if(points.has(ref))points.delete(ref);else points.add(ref);
  return normalizeContact({...c,posture:c.posture==='airborne'?'auto':c.posture,support:['ground','seat','other'].includes(c.support)?c.support:'ground',landmarks:[...points]});
}
export function normalizeContact(value){
  const v=value||{};const posture=CONTACT_POSTURES.includes(v.posture)?v.posture:'auto';
  const support=posture==='airborne'?'none':CONTACT_SUPPORTS.includes(v.support)?v.support:'auto';
  const contacts=['ground','seat','other'].includes(support)&&Array.isArray(v.contacts)?[...new Set(v.contacts.filter(x=>CONTACT_PARTS.includes(x)))]:[];
  const landmarks=['ground','seat','other'].includes(support)&&Array.isArray(v.landmarks)?[...new Set(v.landmarks.filter(validContactRef))].slice(0,256):[];
  return {posture,support,contacts,...(landmarks.length?{landmarks}:{})};
}
export function normalizeAnatomyOptions(value){
  if(!value||typeof value!=='object')return undefined;
  const o={};
  if(Array.isArray(value.widths))o.widths=value.widths.slice(0,16).map(v=>Number.isFinite(v)?Math.max(75,Math.min(170,v)):100);
  if(typeof value.shading==='boolean')o.shading=value.shading;
  if(['orthographic','perspective'].includes(value.projection_mode))o.projection_mode=value.projection_mode;
  if(Number.isFinite(value.fov))o.fov=Math.max(20,Math.min(80,value.fov));
  if(['legacy','camera','freeze'].includes(value.batch_gaze))o.batch_gaze=value.batch_gaze;
  if(['colored_combined','neutral_combined','volume_only','skeleton_only'].includes(value.conditioning_mode))o.conditioning_mode=value.conditioning_mode;
  if(Number.isFinite(value.skeleton_opacity))o.skeleton_opacity=Math.max(0,Math.min(100,value.skeleton_opacity));
  if(Array.isArray(value.ground_contacts))o.ground_contacts=value.ground_contacts.slice(0,16).map(normalizeContact);
  if(Array.isArray(value.bones)&&value.bones.length<=16&&value.bones.every(row=>Array.isArray(row)&&row.length===edges.length&&row.every(v=>v===null||Number.isFinite(v)&&v>=0&&v<=10000)))o.bones=clone(value.bones);
  const v=value.volume_reference;
  if(v&&Array.isArray(v.people)&&v.people.length<=16&&v.valhalla_pose&&JSON.stringify(v).length<500000){o.volume_reference=volumeSnapshot(v);o.locked_widths=(Array.isArray(value.locked_widths)?value.locked_widths:[]).slice(0,16).map(v=>Number.isFinite(v)?Math.max(75,Math.min(170,v)):100);}
  return Object.keys(o).length?o:undefined;
}
// Same conservative canonical XYZ warnings as anatomy_validation.py.
const diff=(a,b)=>a&&b?a.map((x,j)=>x-b[j]):null;
const norm=v=>v?Math.hypot(...v):0,unit=v=>norm(v)>1e-6?v.map(x=>x/norm(v)):null;
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);
const angle=(a,b)=>{const u=unit(a),v=unit(b);return u&&v?Math.acos(Math.max(-1,Math.min(1,dot(u,v))))*180/Math.PI:null;};
const mid=(a,b)=>a&&b?a.map((x,j)=>(x+b[j])/2):null;
function jointAngleIssues(p,i){
  const meta=p.valhalla_pose,depths=meta.depths[i],details=meta.detail_depths?.[i]||{};
  if(!depths.some(v=>Math.abs(v)>1e-4)&&!Object.values(details).some(row=>row.some(v=>Math.abs(v)>1e-4)))return [];
  const q=Array.from({length:18},(_,j)=>point(p,i,j)),issues=[];
  const warn=(part,joints,value,limit,kind)=>issues.push({pi:i,part,joints,angle_deg:value,limit_deg:limit,kind,message:`P${i+1} ${part}: ${value.toFixed(1)}° (check ${kind.replaceAll('_',' ')}, limit ${limit}°)`});
  for(const [name,a,b,c,minimum] of [['Right elbow',2,3,4,20],['Left elbow',5,6,7,20],['Right knee',8,9,10,15],['Left knee',11,12,13,15]]){const v=angle(diff(q[a],q[b]),diff(q[c],q[b]));if(v!==null&&v<minimum)warn(name,[a,b,c],v,minimum,'extreme_flexion');}
  const up=unit(diff(mid(q[2],q[5]),mid(q[8],q[11]))),head=mid(q[16],q[17])||q[0],neck=angle(diff(head,q[1]),up);
  if(neck!==null&&neck>85)warn('Neck alignment',[0,1,16,17],neck,85,'extreme_neck_bend');
  if(up){const lateral=(a,b)=>{const v=diff(a,b);return v&&v.map((x,j)=>x-dot(v,up)*up[j]);};const v=angle(lateral(q[5],q[2]),lateral(q[11],q[8]));if(v!==null&&v>105)warn('Shoulder/pelvis twist',[2,5,8,11],v,105,'extreme_torso_twist');}
  for(const [side,e,w] of [['right',3,4],['left',6,7]]){const key=`hand_${side}_keypoints_2d`,a=p.people[i][key]||[];if(a[2]>0&&a[29]>0){const pt=j=>[a[3*j],a[3*j+1],depths[w]+(details[key]?.[j]||0)],v=angle(diff(q[w],q[e]),diff(pt(9),pt(0)));if(v!==null&&v>105)warn(side[0].toUpperCase()+side.slice(1)+' wrist',[e,w],v,105,'extreme_wrist_bend');}}
  return issues;
}
export function anatomyIssues(p){
  const issues=[];
  p.people.forEach((_,i)=>{
    for(const [name,a,b,c,d] of pairs){const r=length(p,i,a,b),l=length(p,i,c,d);if(r!=null&&l!=null&&Math.max(r,l)>1e-6&&Math.abs(r-l)/Math.max(r,l)>.12)issues.push({pi:i,joints:[a,b,c,d],message:`P${i+1} ${name}: R ${r.toFixed(1)} / L ${l.toFixed(1)} (${(100*Math.abs(r-l)/Math.max(r,l)).toFixed(0)}% asymmetry)`});}
    for(const [a,b] of edges.slice(0,13)){const n=length(p,i,a,b);if(n!==null&&n<1)issues.push({pi:i,joints:[a,b],message:`P${i+1} collapsed bone ${a}–${b}`});}
    issues.push(...jointAngleIssues(p,i));
  });return issues;
}
export function lockViolation(before,next){
  const o=before?.valhalla_pose?.anatomy_options;if(!o)return '';
  if((o.bones||o.volume_reference)&&topology(before)!==topology(next))return 'Unlock anatomy before changing pose topology';
  if(o.bones){const cur=captureBones(next);if(cur.length!==o.bones.length)return 'Unlock bone lengths before changing the cast';
    for(let i=0;i<cur.length;i++)for(let j=0;j<edges.length;j++){const a=o.bones[i][j],b=cur[i][j];if(a!==null&&(b===null||Math.abs(a-b)>Math.max(.05,a*.001)))return 'Bone Length Lock: edit would change a locked length. Rotate a limb or unlock.';}}
  return '';
}
// Position-based constraint solve for single body-joint drags. Preserve
// all captured lengths, carry attached details with anchors, never alter
// a committed pose if the constrained candidate is invalid.
export function constrainDrag(original,next,pi,joint){
  const lengths=original.valhalla_pose.anatomy_options?.bones?.[pi];if(!lengths)return true;
  const pts=Array.from({length:18},(_,j)=>point(next,pi,j));
  const old=Array.from({length:18},(_,j)=>point(original,pi,j));
  const anchor=pts[joint]?.slice();if(!anchor)return false;
  // Pin torso root unless directly dragged; pin requested point softly to
  // reach nearest feasible pose rather than stretching an unreachable limb.
  const root=joint===1?null:1;
  for(let iter=0;iter<240;iter++){
    if(iter<160)pts[joint]=pts[joint].map((v,k)=>v+.18*(anchor[k]-v));
    for(let k=0;k<edges.length;k++){
      const [a,b]=edges[k],l=lengths[k];if(l===null||!pts[a]||!pts[b])continue;
      let delta=pts[b].map((v,i)=>v-pts[a][i]);let n=Math.hypot(...delta);
      if(n<1e-8){delta=old[b].map((v,i)=>v-old[a][i]);n=Math.hypot(...delta);if(n<1e-8)continue;}
      const wa=a===root?0:1,wb=b===root?0:1,f=(n-l)/n/(wa+wb);
      for(let i=0;i<3;i++){pts[a][i]+=wa*f*delta[i];pts[b][i]-=wb*f*delta[i];}
    }
  }
  const person=next.people[pi],raw=person[B];
  for(let j=0;j<18;j++)if(pts[j]){
    const [x,y,z]=pts[j];if(x<0||x>next.canvas_width-1||y<0||y>next.canvas_height-1||Math.abs(z)>Math.max(next.canvas_width,next.canvas_height))return false;
    const dx=x-raw[j*3],dy=y-raw[j*3+1];
    for(const [key,a] of Object.entries(extras))if(a===j){const arr=person[key]||[];for(let k=0;k<arr.length;k+=3)if(arr[k+2]>0){arr[k]+=dx;arr[k+1]+=dy;if(arr[k]<0||arr[k]>=next.canvas_width||arr[k+1]<0||arr[k+1]>=next.canvas_height)return false;}}
    raw[j*3]=x;raw[j*3+1]=y;next.valhalla_pose.depths[pi][j]=z;
  }
  return !lockViolation(original,next);
}

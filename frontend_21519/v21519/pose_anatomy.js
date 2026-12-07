// Canonical assignments are inferred from graph topology, not from guessing
// at screen coordinates (which may be side/back views). A suggestion never
// overwrites a detected landmark and is only committed after user selection.
import {BODY,EDGES,GROUPS,EXTRAS,FACE_CONTOURS,posePoint,pointName,groupCount,movePoint,setPointDepth,pointDepth,addDetailGuide} from "./pose_core.js";
import {CUSTOM,ref,graphRow,mutableGraph} from "./pose_graph.js";
export const splitRef=r=>{const [key,index]=r.split(":");return {key,j:Number(index)};};
const labelFor=k=>GROUPS.find(g=>g.key===k)?.label||"Body";
const handKey=k=>k.startsWith("hand_");
const footKey=k=>k.startsWith("foot_");
const fingers=[1,5,9,13,17];
const faceKey="face_keypoints_2d";
const detailForBody=j=>({0:faceKey,14:faceKey,15:faceKey,16:faceKey,17:faceKey,4:"hand_right_keypoints_2d",7:"hand_left_keypoints_2d",10:"foot_right_keypoints_2d",13:"foot_left_keypoints_2d"})[j];
const anchorFor=k=>EXTRAS.find(([key])=>key===k)?.[1];
const present=(person,k,j)=>posePoint(person,j,k)[2]>0;
export function anatomyLabel(key,j){
  if(handKey(key)){
    if(j===0)return "Wrist";
    const finger=["Thumb","Index","Middle","Ring","Little"][Math.floor((j-1)/4)];
    const stage=(j-1)%4;
    return finger+" "+(stage===3?"tip":j<5?["base","knuckle","joint"][stage]:["base (knuckle)","middle joint","end joint"][stage]);
  }
  return pointName(key,j);
}
export function nearestAnchors(pose,pi,r){
  const first=splitRef(r);
  if(first.key!==CUSTOM)return [r];
  const row=graphRow(pose,pi),adj=new Map();
  for(const [a,b] of row.links){if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);adj.get(a).push(b);adj.get(b).push(a);}
  const seen=new Set([r]);let layer=[r];
  while(layer.length){
    const anchors=[],next=[];
    for(const a of layer)for(const b of adj.get(a)||[]){
      if(seen.has(b))continue;seen.add(b);
      const q=splitRef(b);
      if(q.key===CUSTOM)next.push(b);
      else if(present(pose.people[pi],q.key,q.j))anchors.push(b);
    }
    if(anchors.length)return anchors;layer=next;
  }
  return [];
}
// Direct canonical neighbours, not all points in an anatomical group.
// The body wrist and the hand's OpenPose root (point 0) represent the
// same joint; offer the five finger bases from either representation.
// Facial contours are independent chains/rings. Each has a deliberate
// entry landmark at a nearby COCO body anchor or a neighbouring contour.
// They are editing relationships, not additional exported OpenPose bones.
const faceEntries={
  0:[30,33,51],       // nose tip, nose base, upper lip centre
  14:[36,39,21,68],   // right eye corners, inner brow, optional pupil
  15:[42,45,22,69],   // left eye corners, inner brow, optional pupil
  16:[0],            // right ear -> right end of jaw
  17:[16],           // left ear -> left end of jaw
};
const faceBridges=[[30,33],[51,62],[57,66]];
function missingForAnchor(pose,pi,r){
  const person=pose.people[pi],{key,j}=splitRef(r),out=[];
  const add=(k,n,priority=1)=>{
    if(!Number.isInteger(n)||n<0||n>=groupCount(person,k))return;
    if(!present(person,k,n)&&!out.some(q=>q.key===k&&q.j===n))
      out.push({key:k,j:n,value:ref(k,n),label:labelFor(k)+" · "+anatomyLabel(k,n),priority});
  };
  const bodyNeighbours=joint=>{
    for(const [a,b] of EDGES){if(a===joint)add(BODY,b,0);else if(b===joint)add(BODY,a,0);}
  };
  const faceNeighbours=point=>{
    for(const [a,b,closed] of FACE_CONTOURS){
      if(point<a||point>b)continue;
      if(point>a)add(faceKey,point-1,0);else if(closed)add(faceKey,b,0);
      if(point<b)add(faceKey,point+1,0);else if(closed)add(faceKey,a,0);
    }
    for(const [a,b] of faceBridges){if(a===point)add(faceKey,b);else if(b===point)add(faceKey,a);}
    for(const [body,entries] of Object.entries(faceEntries))if(entries.includes(point))add(BODY,Number(body),2);
  };
  if(key===BODY){
    bodyNeighbours(j);
    const detail=detailForBody(j);
    if(handKey(detail||""))for(const base of fingers)add(detail,base);
    else if(footKey(detail||""))for(const n of [0,1,2])add(detail,n);
    else if(detail===faceKey)for(const n of faceEntries[j]||[])add(faceKey,n);
  }else if(handKey(key)){
    if(j===0){
      // A root can be clicked even when it overlaps the body wrist.
      if(present(person,BODY,anchorFor(key)))bodyNeighbours(anchorFor(key));
      for(const base of fingers)add(key,base);
    }else if(j>=1&&j<=20){
      const base=1+4*Math.floor((j-1)/4),tip=base+3;
      if(j<tip)add(key,j+1,0);    // forward one joint, never skip
      if(j>base)add(key,j-1,1);   // allow filling a gap in an imported pose
      // Point 0 is supplied automatically by the associated body wrist.
    }
  }else if(key===faceKey)faceNeighbours(j);
  else if(footKey(key)&&j>=0&&j<3)add(BODY,anchorFor(key),0);
  return out.sort((a,b)=>a.priority-b.priority||a.j-b.j);
}
function directAnchors(pose,pi,id){
  const r=ref(CUSTOM,id),person=pose.people[pi],row=graphRow(pose,pi);
  if(!person||!row.points.some(q=>q.id===id))return [];
  return [...new Set(row.links.filter(e=>e.includes(r)).map(e=>e.find(q=>q!==r)))]
    .filter(r=>{const {key,j}=splitRef(r);return key!==CUSTOM&&present(person,key,j);});
}
export function assignmentOptions(pose,pi,id){
  // Free chains may inherit a region label, but not a specific canonical
  // slot: a child of an unassigned point has no known joint to extend.
  // Assign the nearest free point first, then its child can be classified.
  const anchors=directAnchors(pose,pi,id);
  if(!anchors.length)return [];
  // A new point connected to several recognized landmarks must be an
  // immediate missing neighbour of ALL of them. No cross-finger jumps,
  // unrelated face contours, left/right swaps, or invented intermediate bones.
  const sets=anchors.map(a=>missingForAnchor(pose,pi,a));
  return sets[0].filter(q=>sets.every(s=>s.some(o=>o.value===q.value)));
}
export function assignmentStatus(pose,pi,id){
  const anchors=directAnchors(pose,pi,id);
  if(!anchors.length)return nearestAnchors(pose,pi,ref(CUSTOM,id)).length
    ?"Assign the adjacent free point first, then click this point"
    :"Connect a free point to a recognized joint first";
  return "No missing adjacent landmark · kept as free point";
}
export function customContextLabel(pose,pi,id){
  const anchors=nearestAnchors(pose,pi,ref(CUSTOM,id));
  const keys=[...new Set(anchors.map(r=>{const {key,j}=splitRef(r);return key===BODY?detailForBody(j)||null:key;}).filter(Boolean))];
  return keys.length===1&&anchors.every(r=>{const {key,j}=splitRef(r);return (key===BODY?detailForBody(j):key)===keys[0];})?labelFor(keys[0])+" · unassigned "+(id+1):"Extra point "+(id+1);
}
export function contextualGuides(pose,pi,selection,viewGroup="all"){
  if(!pose?.people[pi])return [];
  const person=pose.people[pi],allowed=new Set();
  if(selection){
    const [personIndex,j,key]=selection;
    if(personIndex!==pi)return [];
    const anchors=key===CUSTOM?nearestAnchors(pose,pi,ref(key,j)):[ref(key,j)];
    const contexts=anchors.map(a=>{const {key,j}=splitRef(a);return key===BODY?detailForBody(j):key;});
    if(contexts.length&&contexts[0]&&contexts.every(k=>k===contexts[0]))allowed.add(contexts[0]);
  }else if(viewGroup!=="all"&&viewGroup!==BODY)allowed.add(viewGroup);
  else for(const [key] of EXTRAS)allowed.add(key);
  return EXTRAS.filter(([key,anchor])=>allowed.has(key)&&present(person,BODY,anchor)).map(([key])=>{
    const missing=Array.from({length:GROUPS.find(g=>g.key===key).count},(_,j)=>j).filter(j=>!present(person,key,j)).length;
    return {key,missing,label:labelFor(key)+" ("+missing+" missing)"};
  }).filter(q=>q.missing>0);
}
// Remove only now-redundant hand-path links. Keep explicit free bends and
// custom cross-connections until the corresponding anatomical path exists.
function pruneDetailLinks(pose,pi,key){
  const row=graphRow(pose,pi),person=pose.people[pi];
  if(!row.links.length||!handKey(key))return;
  const root=ref(BODY,anchorFor(key));
  const local=r=>r===root?0:splitRef(r).key===key?splitRef(r).j:null;
  row.links=row.links.filter(([a,b])=>{
    const i=local(a),j=local(b);
    if(i===null||j===null||i===j)return true;
    const lo=Math.min(i,j),hi=Math.max(i,j),base=1+4*Math.floor((hi-1)/4);
    if(lo!==0&&lo<base)return true;
    const chain=lo===0?[0,...Array.from({length:hi-base+1},(_,x)=>base+x)]:Array.from({length:hi-lo+1},(_,x)=>lo+x);
    // Keep an explicit segment if a free point splits this chain edge.
    for(let n=0;n<chain.length-1;n++){
      const A=ref(key,chain[n]),B=ref(key,chain[n+1]);
      if(row.points.some(q=>[A,B].every(r=>row.links.some(e=>e.includes(ref(CUSTOM,q.id))&&e.includes(r)))))return true;
    }
    return !chain.every(n=>present(person,key,n));
  });
}
export function applyAnatomicalGuide(pose,pi,key){
  // When the user already positioned fingertips or knuckles, fill the
  // gaps along THEIR finger path rather than inventing unrelated geometry.
  const person=pose.people[pi],prior=handKey(key)?Array.from({length:21},(_,j)=>{
    const p=posePoint(person,j,key);return p[2]?[p[0],p[1],pointDepth(pose,pi,key,j)]:null;
  }):null;
  if(prior&&!prior[0]){
    const anchor=anchorFor(key),p=posePoint(person,anchor);
    if(p[2])prior[0]=[p[0],p[1],pointDepth(pose,pi,BODY,anchor)];
  }
  const n=addDetailGuide(pose,pi,key);
  if(n&&prior){
    for(let f=0;f<5;f++){
      const chain=[0,1+f*4,2+f*4,3+f*4,4+f*4];
      for(let i=1;i<chain.length;i++){
        const j=chain[i];if(prior[j])continue;
        let lo=i-1,hi=i+1;
        while(lo>=0&&!prior[chain[lo]])lo--;
        while(hi<chain.length&&!prior[chain[hi]])hi++;
        if(lo<0||hi>=chain.length)continue;
        const a=prior[chain[lo]],b=prior[chain[hi]],t=(i-lo)/(hi-lo),q=a.map((v,k)=>v+(b[k]-v)*t);
        movePoint(pose,pi,key,j,q[0],q[1]);setPointDepth(pose,pi,key,j,q[2]);
      }
    }
  }
  if(n)pruneDetailLinks(pose,pi,key);
  return n;
}
export function assignLandmark(pose,pi,id,key,j){
  const allowed=assignmentOptions(pose,pi,id).find(q=>q.key===key&&q.j===j);
  if(!allowed)throw Error("This landmark is already present or is not an immediate anatomical neighbour of the connected joint");
  const row=mutableGraph(pose,pi),q=row.points.find(p=>p.id===id);
  if(!q)throw Error("Extra point no longer exists");
  // Hand root is the already supplied body wrist. Avoid requesting a
  // duplicate manually; the OpenPose 21-point array still gets its root.
  if(handKey(key)&&!present(pose.people[pi],key,0)){
    const anchor=anchorFor(key),p=posePoint(pose.people[pi],anchor);
    if(p[2]){movePoint(pose,pi,key,0,p[0],p[1]);setPointDepth(pose,pi,key,0,pointDepth(pose,pi,BODY,anchor));}
  }
  movePoint(pose,pi,key,j,q.x,q.y);
  setPointDepth(pose,pi,key,j,q.z);
  const old=ref(CUSTOM,id),replacement=ref(key,j);
  row.links=row.links.map(edge=>edge.map(r=>r===old?replacement:r)).filter(e=>e[0]!==e[1]);
  row.points=row.points.filter(p=>p.id!==id);
  pruneDetailLinks(pose,pi,key);
  return allowed;
}

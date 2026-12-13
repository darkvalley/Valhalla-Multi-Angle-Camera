import {snapCoordinate,snapDelta,constrainFreePoint} from "./pose_ground.js";
import {projectionGeometry,inverseDelta} from "./pose_rotation.js";
// Editable free landmarks, indexed by person and stable IDs. Endpoints are
// either fixed OpenPose group:index references or custom:id references.
export const CUSTOM="custom";
export const ref=(key,j)=>key+":"+j;
export const graphRow=(pose,pi)=>pose.valhalla_pose?.custom_graph?.[pi]||{points:[],links:[]};
export function mutableGraph(pose,pi){
  const rows=pose.valhalla_pose.custom_graph??=pose.people.map(()=>({points:[],links:[]}));
  return rows[pi]??={points:[],links:[]};
}
export function normalizeGraph(rows,people,w,h,groups){
  if(rows==null)return undefined;
  if(!Array.isArray(rows)||rows.length>people.length)throw Error("Invalid custom pose graph");
  return people.map((p,pi)=>{
    const row=rows[pi]??{points:[],links:[]};
    if(!Array.isArray(row.points)||!Array.isArray(row.links)||row.points.length>256||row.links.length>1024)throw Error("Invalid custom pose graph");
    const ids=new Set(),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
    const points=row.points.map(q=>{
      if(!q||!Number.isInteger(q.id)||q.id<0||q.id>1000000||ids.has(q.id)||![q.x,q.y,q.z].every(Number.isFinite))throw Error("Invalid custom landmark");
      ids.add(q.id);return {id:q.id,x:clamp(q.x,0,w-1),y:clamp(q.y,0,h-1),z:clamp(q.z,-Math.max(w,h),Math.max(w,h))};
    });
    const valid=s=>{
      if(typeof s!=="string")return false;
      const m=s.match(/^([a-z_0-9]+):(0|[1-9][0-9]*)$/);if(!m)return false;
      const [_,k,j]=m;
      return k===CUSTOM?ids.has(+j):groups.some(g=>g.key===k)&&p[k]?.[+j*3+2]>0;
    };
    const seen=new Set(),links=[];
    for(const edge of row.links){
      if(!Array.isArray(edge)||edge.length!==2||!edge.every(valid)||edge[0]===edge[1])continue;
      const key=[...edge].sort().join("|");if(!seen.has(key)){seen.add(key);links.push([...edge]);}
    }
    return {points,links};
  });
}
export function addFreePoint(pose,pi,u,v,az=0,el=0,pivotX=.5,pivotY=.5,source=false,geometry=null,snap=false){
  const row=mutableGraph(pose,pi);if(row.points.length>=256)throw Error("Maximum 256 extra points per person");
  const id=Math.max(-1,...row.points.map(p=>p.id))+1;
  const g=geometry||projectionGeometry(pose,az,el,pivotX,pivotY),[dx,dy,dz]=inverseDelta(g,u-g.width/2,v-g.height/2);
  const q=source?{id,x:u,y:v,z:0}:{id,x:g.cx+dx,y:g.cy+dy,z:dz};
  if(snap)[q.x,q.y,q.z]=[q.x,q.y,q.z].map((v,i)=>snapCoordinate(pose,i,v));
  constrainFreePoint(pose,q);row.points.push(q);return id;
}
export function moveFreePoint(pose,pi,id,du,dv,az=0,el=0,source=false,geometry=null,snap=false){
  const q=mutableGraph(pose,pi).points.find(p=>p.id===id);if(!q)return;
  const delta=source?[du,dv,0]:inverseDelta(geometry||projectionGeometry(pose,az,el),du,dv,[q.x,q.y,q.z]);
  const [dx,dy,dz]=snap?snapDelta(pose,[q.x,q.y,q.z],delta):delta;
  q.x+=dx;q.y+=dy;q.z+=dz;constrainFreePoint(pose,q);
}
export function connectPoints(pose,pi,a,b){
  if(a===b)return false;const row=mutableGraph(pose,pi);
  if(row.links.some(([u,v])=>u===a&&v===b||u===b&&v===a))return false;
  if(row.links.length>=1024)throw Error("Maximum 1024 custom links per person");
  row.links.push([a,b]);return true;
}
export function removeGraphPoint(pose,pi,key,j){
  const row=pose.valhalla_pose.custom_graph?.[pi];if(!row)return;
  const r=ref(key,j);row.links=row.links.filter(edge=>!edge.includes(r));
  if(key===CUSTOM)row.points=row.points.filter(q=>q.id!==j);
}
// A custom point connected to both ends of a standard line replaces that
// line onscreen and in pose_image, creating a real editable bend.
export function isSplit(row,a,b){
  return row.points.some(q=>{
    const point=ref(CUSTOM,q.id);
    return [a,b].every(endpoint=>row.links.some(edge=>edge.includes(point)&&edge.includes(endpoint)));
  });
}
export function connected(row,id){return row.links.some(e=>e.includes(ref(CUSTOM,id)));}

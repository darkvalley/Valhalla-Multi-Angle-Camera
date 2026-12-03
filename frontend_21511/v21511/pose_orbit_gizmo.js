// Original projected rotation gizmo. The three coloured ellipses are actual
// circles in the selected pose's XYZ frame, not decorative screen overlays.
// The larger gold circle is rotation around the view direction.
import {screenPoint} from "./pose_rotation.js";
const TAU=Math.PI*2,DEG=180/Math.PI,N=72;
const axes=[
  {id:"X",color:"#ff876f",axis:[1,0,0],u:[0,1,0],v:[0,0,1]},
  {id:"Y",color:"#68d7a1",axis:[0,1,0],u:[0,0,1],v:[1,0,0]},
  {id:"Z",color:"#82a9ff",axis:[0,0,1],u:[1,0,0],v:[0,1,0]},
];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const length=a=>Math.hypot(...a),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const pointOn=(r,t)=>r.center.map((v,i)=>v+r.u[i]*Math.cos(t)+r.v[i]*Math.sin(t));
export function buildRotationGizmo(view,pivot,selectedHits=[]){
  if(!view?.projection||!pivot)return null;
  const {g,projection,w,h}=view,project=q=>{const [x,y]=screenPoint(projection,...q);return [g.x+x*g.sx,g.y+y*g.sy];};
  const center=project(pivot),maxExtent=Math.max(0,...selectedHits.map(q=>length(sub(q.point,center))));
  const radius=clamp(maxExtent*1.03+12,Math.min(32,Math.min(w,h)*.22),Math.max(14,Math.min(105,Math.min(w,h)*.32)));
  const vectors=[[1,0,0],[0,1,0],[0,0,1]].map(a=>sub(project(pivot.map((v,i)=>v+a[i])),center));
  const scale=Math.max(1e-8,...vectors.map(length)),worldRadius=radius/scale;
  const vector=a=>[0,1].map(i=>worldRadius*a.reduce((sum,n,j)=>sum+n*vectors[j][i],0));
  const rings=axes.map(a=>({...a,center,u:vector(a.u),v:vector(a.v)}));
  rings.push({id:"Roll",color:"#f2d077",axis:null,center,u:[radius*1.20,0],v:[0,radius*1.20]});
  for(const r of rings)r.points=Array.from({length:N+1},(_,i)=>pointOn(r,i*TAU/N));
  return {center,radius,rings};
}
export function hitRotationGizmo(gizmo,p,tolerance=5){
  if(!gizmo||!p)return null;
  let best=null;
  for(const ring of gizmo.rings)for(let i=0;i<N;i++){
    const a=ring.points[i],d=sub(ring.points[i+1],a),l2=dot(d,d);
    if(l2<1e-9)continue;
    const t=clamp(dot(sub(p,a),d)/l2,0,1),q=a.map((v,j)=>v+t*d[j]),distance=length(sub(p,q));
    if(distance<=tolerance&&(!best||distance<best.distance)){
      best={ring,distance,angle:(i+t)*TAU/N,tangent:d.map(v=>v*N/TAU),point:q};
    }
  }
  return best;
}
function ellipseAngle(r,p){
  const [x,y]=sub(p,r.center),det=r.u[0]*r.v[1]-r.u[1]*r.v[0];
  // For a nearly edge-on ring, screen angles are ambiguous. A tangent drag
  // is well conditioned and still works at exact front/side/top orientations.
  if(Math.abs(det)<.12*Math.max(1,length(r.u)*length(r.v)))return null;
  const u=(x*r.v[1]-y*r.v[0])/det,v=(r.u[0]*y-r.u[1]*x)/det;
  return Math.hypot(u,v)<.12?null:Math.atan2(v,u);
}
export function beginRotationRing(hit,p){
  const previous=ellipseAngle(hit.ring,p),t=hit.tangent;
  return {hit,start:[...p],previous,total:0,tangent:t.map(v=>v/Math.max(1e-9,length(t))),speed:Math.max(12,Math.min(45,length(t))),elliptic:previous!==null};
}
export function moveRotationRing(session,p){
  if(session.elliptic){
    const a=ellipseAngle(session.hit.ring,p);
    if(a!==null){
      session.total+=((a-session.previous+3*Math.PI)%TAU)-Math.PI;
      session.previous=a;
    }
  }else session.total=dot(sub(p,session.start),session.tangent)/session.speed;
  const angle=session.total*DEG;
  return session.hit.ring.axis?{axis:session.hit.ring.axis,angle}:{roll:angle};
}
export function drawRotationGizmo(ctx,gizmo,active=null){
  if(!gizmo)return;
  ctx.save();
  for(const r of gizmo.rings){
    const selected=active===r.id;ctx.globalAlpha=selected?1:.76;ctx.strokeStyle=r.color;ctx.lineWidth=selected?3:1.55;
    ctx.beginPath();r.points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();
    // Compact original axis tag, placed on the outermost projected segment.
    const target=r.id==="X"?[1,0]:r.id==="Y"?[0,-1]:r.id==="Z"?[0,1]:[-1,0];
    const label=r.points.reduce((best,p)=>dot(sub(p,r.center),target)>dot(sub(best,r.center),target)?p:best,r.points[0]);
    ctx.globalAlpha=1;ctx.font="600 10px system-ui, sans-serif";ctx.textAlign="left";ctx.textBaseline="middle";ctx.lineWidth=3;ctx.strokeStyle="#121a28";ctx.fillStyle=r.color;
    ctx.strokeText(r.id,label[0]+3,label[1]-3);ctx.fillText(r.id,label[0]+3,label[1]-3);
  }
  ctx.restore();
}

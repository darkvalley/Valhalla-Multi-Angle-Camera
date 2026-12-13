// Canonical OpenPose Y increases DOWN. World Y=0 is the bottom usable
// image row: height - 1. The floor is independent of viewport pan/zoom,
// camera elevation, and the set of visible landmarks.
import {gridOpacity} from "./pose_shading.js";
import {screenPoint,cameraDepth} from "./pose_rotation.js";
export const groundY=pose=>pose.canvas_height-1;
export const gridStep=pose=>Math.max(1,Math.round(pose.canvas_height/48));
const EPS=1e-8;
export function snapCoordinate(pose,i,value){
  const origin=i===0?pose.canvas_width/2:i===1?groundY(pose):0,step=gridStep(pose);
  return origin+Math.round((value-origin)/step)*step;
}
// Quantize only axes that actually changed. A pure horizontal/side drag
// must not suddenly change the untouched height or camera-depth coordinate.
export function snapDelta(pose,start,delta){
  return delta.map((d,i)=>Math.abs(d)<EPS?d:snapCoordinate(pose,i,start[i]+d)-start[i]);
}
export function constrainFreePoint(pose,q){
  q.x=Math.max(0,Math.min(pose.canvas_width-1,q.x));
  q.y=Math.max(0,Math.min(groundY(pose),q.y));
  const n=Math.max(pose.canvas_width,pose.canvas_height);
  q.z=Math.max(-n,Math.min(n,q.z));
}
export function drawPoseGround(ctx,pose,projection,g,{elevation=0,backOpacity=.65}={}){
  const opacity=gridOpacity(elevation,backOpacity);
  if(opacity===0)return;
  const cx=pose.canvas_width/2,y=groundY(pose),step=gridStep(pose);
  const extent=Math.ceil(Math.max(pose.canvas_width,pose.canvas_height)/2/step)*step;
  const screen=(x,z)=>{const [u,v]=screenPoint(projection,x,y,z);return [g.x+u*g.sx,g.y+v*g.sy];};
  const line=(a,b,color,width)=>{
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
  };
  if(projection.focal){
    const near=projection.distance-Math.max(1,projection.distance*.025);
    function clippedLine(a,b,color,width){
      let za=cameraDepth(projection,a[0],y,a[1]),zb=cameraDepth(projection,b[0],y,b[1]);
      if(za>=near&&zb>=near)return;
      if(za>near){const t=(near-zb)/(za-zb);a=b.map((v,i)=>v+(a[i]-v)*t);}
      else if(zb>near){const t=(near-za)/(zb-za);b=a.map((v,i)=>v+(b[i]-v)*t);}
      line(screen(...a),screen(...b),color,width);
    }
    ctx.save();ctx.globalAlpha=(ctx.globalAlpha??1)*opacity;
    const count=Math.round(extent/step);
    for(let i=-count;i<=count;i++){
      const n=i*step,major=i%4===0,color=i===0?"#79bdc7":major?"#7594a6b0":"#4d677b65",width=i===0?1.2:major?1.1:.6;
      clippedLine([cx+n,-extent],[cx+n,extent],color,width);clippedLine([cx-extent,n],[cx+extent,n],color,width);
    }
    if(cameraDepth(projection,cx,y,0)<near){const center=screen(cx,0);ctx.font="10px system-ui, sans-serif";ctx.textBaseline="bottom";ctx.fillStyle="#a5d9df";ctx.fillText?.("GROUND · Y=0",center[0]+5,center[1]-3);}
    ctx.restore();return;
  }
  const corners=[screen(cx-extent,-extent),screen(cx+extent,-extent),screen(cx+extent,extent),screen(cx-extent,extent)];
  const area=Math.abs(corners.reduce((s,p,i)=>{const q=corners[(i+1)%4];return s+p[0]*q[1]-p[1]*q[0];},0))/2;
  ctx.save();
  ctx.globalAlpha=(ctx.globalAlpha??1)*opacity;
  if(area>1){
    const count=Math.round(extent/step);
    // Keep fine grid visible without flooding the canvas at small zoom.
    const spacing=Math.max(Math.hypot((corners[1][0]-corners[0][0])/(count*2),(corners[1][1]-corners[0][1])/(count*2)),Math.hypot((corners[3][0]-corners[0][0])/(count*2),(corners[3][1]-corners[0][1])/(count*2)));
    for(let i=-count;i<=count;i++){
      const n=i*step,major=i%4===0;
      if(!major&&spacing<5)continue;
      const color=major?"#7594a6b0":"#4d677b65";
      line(screen(cx+n,-extent),screen(cx+n,extent),color,major?1.1:.6);
      line(screen(cx-extent,n),screen(cx+extent,n),color,major?1.1:.6);
    }
  }else{
    // At eye level the X/Z plane is edge-on; draw its entire visible line
    // rather than overpainting dozens of coincident lines.
    let a=corners[0],b=corners[1],length=0;
    for(const p of corners)for(const q of corners){const n=Math.hypot(p[0]-q[0],p[1]-q[1]);if(n>length){a=p;b=q;length=n;}}
    line(a,b,"#79bdc7",1.3);
  }
  line(screen(cx-extent,0),screen(cx+extent,0),"#79bdc7",1.2);
  line(screen(cx,-extent),screen(cx,extent),"#79bdc7",1.2);
  const center=screen(cx,0);
  ctx.font="10px system-ui, sans-serif";ctx.textBaseline="bottom";ctx.fillStyle="#a5d9df";
  ctx.strokeStyle="#101723";ctx.lineWidth=3;
  const lx=Math.max(5,center[0]+5),ly=center[1]-3;
  ctx.strokeText?.("GROUND · Y=0",lx,ly);ctx.fillText?.("GROUND · Y=0",lx,ly);
  ctx.restore();
}

import {add,sub,mul,dot,camera,projector,pointOnPlane,imagePlane,rad,ORBIT_HOME} from "./camera_core.js";

const COLORS={x:"#f16a73",y:"#56d69c",z:"#65a3ff",az:"#52d1ec",el:"#dc81dd",distance:"#f1c766"};
const line=(ctx,a,b,color,width=1,dash=[])=>{
  if(!a||!b)return;
  ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);
  ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();ctx.restore();
};
function polygon(ctx,points,fill,stroke,width=1,dash=[]){
  if(points.some(p=>!p))return;
  ctx.save();ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
  points.slice(1).forEach(p=>ctx.lineTo(p[0],p[1]));ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();}
  ctx.restore();
}
function circle(ctx,p,r,fill,stroke){
  if(!p)return;
  ctx.save();ctx.beginPath();ctx.arc(p[0],p[1],r,0,2*Math.PI);
  if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}ctx.restore();
}
function label(ctx,p,text,color="#c5d2e4",offset=[5,-6]){
  if(!p)return;
  ctx.save();ctx.font="600 11px system-ui, sans-serif";ctx.textBaseline="middle";ctx.lineWidth=3;
  ctx.strokeStyle="#101723";ctx.strokeText(text,p[0]+offset[0],p[1]+offset[1]);
  ctx.fillStyle=color;ctx.fillText(text,p[0]+offset[0],p[1]+offset[1]);ctx.restore();
}
function arrow(ctx,a,b,color){
  line(ctx,a,b,color,1.8);
  if(!a||!b)return;
  const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
  if(len<5){circle(ctx,b,3,color,"#0b1220");return;}
  const u=[dx/len,dy/len],v=[-u[1],u[0]];
  polygon(ctx,[b,[b[0]-u[0]*8+v[0]*4,b[1]-u[1]*8+v[1]*4],[b[0]-u[0]*8-v[0]*4,b[1]-u[1]*8-v[1]*4]],color);
}
function area(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
function texturedTriangle(ctx,img,src,dst){
  if(dst.some(p=>!p)||Math.abs(area(...dst))<.015)return;
  const [[x0,y0],[x1,y1],[x2,y2]]=src,[[X0,Y0],[X1,Y1],[X2,Y2]]=dst;
  const dx1=x1-x0,dy1=y1-y0,dx2=x2-x0,dy2=y2-y0;
  const den=dx1*dy2-dx2*dy1;if(Math.abs(den)<1e-8)return;
  const a=((X1-X0)*dy2-(X2-X0)*dy1)/den, c=(dx1*(X2-X0)-dx2*(X1-X0))/den;
  const b=((Y1-Y0)*dy2-(Y2-Y0)*dy1)/den, d=(dx1*(Y2-Y0)-dx2*(Y1-Y0))/den;
  const e=X0-a*x0-c*y0,f=Y0-b*x0-d*y0;
  // Small overlaps hide subpixel seams between projected triangles.
  const center=[(X0+X1+X2)/3,(Y0+Y1+Y2)/3];
  const expanded=dst.map(p=>{const dx=p[0]-center[0],dy=p[1]-center[1],n=Math.hypot(dx,dy)||1;return [p[0]+1.85*dx/n,p[1]+1.85*dy/n];});
  ctx.save();ctx.beginPath();ctx.moveTo(...expanded[0]);ctx.lineTo(...expanded[1]);ctx.lineTo(...expanded[2]);ctx.closePath();ctx.clip();
  ctx.transform(a,b,c,d,e,f);ctx.drawImage(img,0,0);ctx.restore();
}
const textureLayers=new WeakMap();
function drawTexture(ctx,img,plane,project,corners,mirror,alpha){
  if(!img?.naturalWidth||corners.some(p=>!p))return;
  // A planar perspective projection is approximated by a fine triangular mesh.
  // Paint on an opaque offscreen layer before blending once, to avoid dark seams.
  const affineError=Math.hypot(corners[0][0]+corners[2][0]-corners[1][0]-corners[3][0],corners[0][1]+corners[2][1]-corners[1][1]-corners[3][1]);
  const n=affineError<.08?1:8,w=img.naturalWidth,h=img.naturalHeight;
  let layer=textureLayers.get(ctx.canvas);
  if(!layer){layer=document.createElement("canvas");textureLayers.set(ctx.canvas,layer);}
  if(layer.width!==ctx.canvas.width||layer.height!==ctx.canvas.height){layer.width=ctx.canvas.width;layer.height=ctx.canvas.height;}
  const lc=layer.getContext("2d");lc.setTransform(1,0,0,1,0,0);lc.clearRect(0,0,layer.width,layer.height);
  lc.setTransform(ctx.getTransform());
  lc.save();lc.beginPath();lc.moveTo(corners[0][0],corners[0][1]);corners.slice(1).forEach(p=>lc.lineTo(p[0],p[1]));lc.closePath();lc.clip();
  lc.imageSmoothingEnabled=true;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/n,v=j/n,u1=(i+1)/n,v1=(j+1)/n;
    const src=(x,y)=>[(mirror?1-x:x)*w,y*h];
    const dest=(x,y)=>project(pointOnPlane(plane,x,y));
    const ps=[dest(u,v),dest(u1,v),dest(u1,v1),dest(u,v1)];
    const ss=[src(u,v),src(u1,v),src(u1,v1),src(u,v1)];
    texturedTriangle(lc,img,[ss[0],ss[1],ss[2]],[ps[0],ps[1],ps[2]]);
    texturedTriangle(lc,img,[ss[0],ss[2],ss[3]],[ps[0],ps[2],ps[3]]);
  }
  lc.restore();
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=alpha;ctx.drawImage(layer,0,0);ctx.restore();
}
function drawPlane(ctx,project,cam,img,plane,settings){
  const corners=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>project(pointOnPlane(plane,u,v)));
  if(corners.some(p=>!p))return;
  const back=cam.position[2]<-1e-6;
  const edge=Math.abs(cam.position[2])<1e-6||Math.abs(area(corners[0],corners[1],corners[2]))<1;
  if(edge){
    // Render a visible edge even if the ideal mathematical plane has zero width.
    line(ctx,corners[0],corners[3],"#e1c9a2",3);
    line(ctx,corners[1],corners[2],"#e1c9a2",3);
    line(ctx,corners[0],corners[1],"#e1c9a2",2);
    return;
  }
  if(back&&!settings.mirror){polygon(ctx,corners,"#223347","#8095b2",1,[5,4]);return;}
  polygon(ctx,corners,back?"rgba(101,139,178,.19)":"#344359");
  if(img?.naturalWidth){
    // Backward viewing automatically mirrors the texture because the projection
    // itself reverses X. Never flip the original input or the generated output.
    drawTexture(ctx,img,plane,project,corners,false,back?settings.backOpacity:1);
  }else{
    const c=project([0,0,0]);label(ctx,c,"Connect IMAGE","#e1eaf6",[-45,0]);
  }
  if(back)polygon(ctx,corners,"rgba(100,155,220,.13)");
  if(settings.outline)polygon(ctx,corners,null,back?"#91b9e4":"#e4c58e",1.5,back?[5,3]:[]);
}
function drawGrid(ctx,project,plane){
  const y=-plane.h/2-0.15,extent=3;
  for(let i=-6;i<=6;i++){
    const p=i*.5;
    line(ctx,project([p,y,-extent]),project([p,y,extent]),"#28384b",.7);
    line(ctx,project([-extent,y,p]),project([extent,y,p]),"#28384b",.7);
  }
}
function drawAxes(ctx,project,plane,showLabels){
  const entries=[["X",[plane.w/2+.48,0,0],COLORS.x],["Y",[0,plane.h/2+.48,0],COLORS.y],["Z",[0,0,1.5],COLORS.z]];
  for(const [name,end,color] of entries){
    const origin=project([0,0,0]),plus=project(end),minus=project(mul(end,-1));
    if(origin&&plus&&minus&&Math.hypot(plus[0]-minus[0],plus[1]-minus[1])<7){
      circle(ctx,origin,5,null,color);
      if(showLabels)label(ctx,origin,name+" ⊙",color,[10,12]);
    }else{
      line(ctx,minus,origin,color,1.5,[4,3]);arrow(ctx,origin,plus,color);
      if(showLabels){label(ctx,plus,"+"+name,color);label(ctx,minus,"−"+name,color,[-17,7]);}
    }
  }
  circle(ctx,project([0,0,0]),3,"#e8f0ff","#203044");
}
function path3(ctx,project,points,color,width=1,dash=[]){
  for(let i=1;i<points.length;i++)line(ctx,project(points[i-1]),project(points[i]),color,width,dash);
}
function drawOrbit(ctx,project,target,cam,profile,settings){
  const r=Math.hypot(...sub(cam.position,target));
  const azCircle=Array.from({length:73},(_,i)=>add(target,[r*Math.sin(rad(i*5)),0,r*Math.cos(rad(i*5))]));
  path3(ctx,project,azCircle,"rgba(82,209,236,.44)",1,[3,4]);
  const vec=sub(cam.position,target);
  const az=Math.atan2(vec[0],vec[2]);
  const es=Object.keys(profile.elevation).map(Number);
  const lo=Math.min(...es),hi=Math.max(...es);
  const eArc=Array.from({length:37},(_,i)=>{const e=rad(lo+(hi-lo)*i/36);return add(target,[r*Math.sin(az)*Math.cos(e),r*Math.sin(e),r*Math.cos(az)*Math.cos(e)]);});
  path3(ctx,project,eArc,"rgba(220,129,221,.55)",1,[3,3]);
  for(const a of Object.keys(profile.azimuth).map(Number)){
    const p=project(add(target,[r*Math.sin(rad(a)),0,r*Math.cos(rad(a))]));
    circle(ctx,p,2.6,"#52d1ec");
    if(settings.labels&&a%90===0)label(ctx,p,String(a)+"°","#8ae2f2",[3,8]);
  }
}
function drawCamera(ctx,project,cam,settings,{ghost=false,count=1}={}){
  if(ghost){ctx.save();ctx.globalAlpha=.52;}
  const p=project(cam.position),t=project(cam.target);if(!p||!t){if(ghost)ctx.restore();return {};}
  const len=.63,base=add(cam.position,mul(cam.forward,len));
  const corners=[[-.27,.20],[.27,.20],[.27,-.20],[-.27,-.20]].map(([r,u])=>project(add(base,add(mul(cam.right,r),mul(cam.up,u)))));
  if(settings.frustum){
    for(const c of corners)line(ctx,p,c,"#f1c766",1.15);
    polygon(ctx,corners,"rgba(241,199,102,.1)","#f1c766",1);
    line(ctx,p,t,"rgba(241,199,102,.50)",1,[4,5]);
  }
  const body=[[-.19,.13],[.19,.13],[.19,-.13],[-.19,-.13]].map(([r,u])=>project(add(cam.position,add(mul(cam.right,r),mul(cam.up,u)))));
  polygon(ctx,body,"#2b6d85","#7fe4f4",1.7,ghost?[3,2]:[]);
  circle(ctx,p,5,"#63d7ed","#102633");
  if(ghost){
    // Draw a translucent camera with direction, without any draggable
    // selector or azimuth/elevation handles. These remain fixed in 3D.
    if(!settings.frustum){
      const lens=project(add(cam.position,mul(cam.forward,.42)));
      line(ctx,p,lens,"#a4e8f6",1.5);
      circle(ctx,lens,2,"#a4e8f6");
    }
    ctx.restore();
    // Multiple framings at exactly the same camera position share one glyph.
    if(count>1)label(ctx,p,"×"+count,"#b6dce7",[7,-8]);
    return {camera:p};
  }
  const azHandle=project(add(cam.position,mul(cam.right,.38)));
  const elHandle=project(add(cam.position,mul(cam.up,.38)));
  for(const [handle,color,key] of [[azHandle,COLORS.az,"AZ"],[elHandle,COLORS.el,"EL"]]){
    line(ctx,p,handle,color,1.6);circle(ctx,handle,6,color,"#111826");
    if(settings.labels)label(ctx,handle,key,color,[6,-8]);
  }
  return {camera:p,az:azHandle,el:elHandle};
}
function setup(canvas){
  const rect=canvas.getBoundingClientRect();const w=Math.max(100,Math.round(canvas.clientWidth||rect.width||320)),h=Math.max(100,Math.round(canvas.clientHeight||rect.height||260));
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const ctx=canvas.getContext("2d");ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle="#101723";ctx.fillRect(0,0,w,h);return {ctx,w,h};
}
export function renderCameraViews(overview,preview,state){
  const img=state.image;
  const plane=imagePlane(img?.naturalWidth||512,img?.naturalHeight||512);
  const target=pointOnPlane(plane,state.pivotX,state.pivotY);
  // Editor view zoom is a projection-only parameter; prompt framing never
  // changes the scene, camera positions, or preview magnification.
  const cam=camera(state.azimuth,state.elevation,3.9,target);
  const orbitCam=camera(state.azimuth,state.elevation,2.6,target);
  const selected=Array.isArray(state.batch)?state.batch:[];
  const batchMode=selected.length>0;
  // Batch inspection has a shared orientation, separate from the saved
  // generation pose and from independent per-viewport wheel magnification.
  const inspectAz=state.overviewAz??(batchMode?state.azimuth:ORBIT_HOME.azimuth);
  const inspectEl=state.overviewEl??(batchMode?state.elevation:ORBIT_HOME.elevation);
  // A locked orbit stays at its schematic home orientation, regardless of
  // the shared inspection angles (which still control Camera Look).
  const orbitLocked=batchMode&&state.settings.orbitLocked===true;
  const orbitAz=orbitLocked?ORBIT_HOME.azimuth:inspectAz;
  const orbitEl=orbitLocked?ORBIT_HOME.elevation:inspectEl;
  const lookAz=batchMode?inspectAz:state.retainedLook?.azimuth??state.azimuth;
  const lookEl=batchMode?inspectEl:state.retainedLook?.elevation??state.elevation;
  const lookCam=(batchMode||state.retainedLook)?camera(lookAz,lookEl,3.9,target):cam;
  const grouped=new Map();
  for(const entry of selected){
    // Same AZ/EL, different prompt framing: one spatial position. The count
    // on that camera preserves the number of selected batch generations.
    const key=entry.azimuth+"|"+entry.elevation;
    const existing=grouped.get(key);
    if(existing)existing.count++;
    else grouped.set(key,{azimuth:entry.azimuth,elevation:entry.elevation,count:1,cam:camera(entry.azimuth,entry.elevation,2.6,target)});
  }
  const info={plane,target,cam,lookCamera:lookCam,batchMode,orbitLocked,batchCameras:[]};
  for(const [canvas,isOverview] of [[overview,true],[preview,false]]){
    const {ctx,w,h}=setup(canvas);
    // The two cameras share orientation in unlocked batch mode but keep their own
    // viewpoint distances, target framing and wheel zoom.
    const viewer=isOverview?camera(orbitAz,orbitEl,7.41,[0,0,0]):lookCam;
    const project=projector(viewer,w,h,isOverview?49:42,isOverview?(state.orbitZoom??1):(state.lookZoom??1));
    if(state.settings.grid&&isOverview)drawGrid(ctx,project,plane);
    if(isOverview&&!batchMode)drawOrbit(ctx,project,target,orbitCam,state.profile,state.settings);
    drawPlane(ctx,project,viewer,img,plane,state.settings);
    if(state.settings.axes)drawAxes(ctx,project,plane,state.settings.labels);
    const pivot=project(target);
    circle(ctx,pivot,4,"#f1c766","#0b1220");
    if(isOverview){
      info.overviewCamera=viewer;
      if(batchMode){
        // Far-to-near overlay: cameras on the rear side are intentionally
        // visible through the plane, so every selected angle can be inspected.
        const items=[...grouped.values()].map(item=>({...item,screen:project(item.cam.position)}));
        items.sort((a,b)=>(b.screen?.[2]??0)-(a.screen?.[2]??0));
        for(const item of items){
          drawCamera(ctx,project,item.cam,state.settings,{ghost:true,count:item.count});
          info.batchCameras.push({azimuth:item.azimuth,elevation:item.elevation,count:item.count,position:item.cam.position,screen:item.screen});
        }
        info.handles={};
      }else info.handles=drawCamera(ctx,project,orbitCam,state.settings);
      info.corners=[[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>project(pointOnPlane(plane,u,v)));
      info.project=project;
      label(ctx,[7,13],batchMode?"ORBIT BATCH VIEW • "+selected.length+" selected":"ORBIT VIEW","#a4b9cd",[0,0]);
    }else{
      const side=Math.abs(lookEl)>=89.99?"TOP • EDGE":Math.abs(lookCam.position[2])<1e-6?"SIDE • EDGE":lookCam.position[2]<0?"BACK • MIRRORED":"FRONT";
      label(ctx,[8,13],side,lookCam.position[2]<0?"#9cc8f3":"#f0d093",[0,0]);
    }
  }
  return info;
}

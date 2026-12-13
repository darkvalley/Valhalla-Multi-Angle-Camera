import {bodyDirections,anatomicalForward} from "./pose_orientation.js";
// Procedural vector mannequin. Every mass follows actual 3D keypoints;
// projected ellipsoids share one nonzero-fill silhouette (no bitmap assets).
import {BODY} from "./pose_core.js";
import {graphRow,ref,CUSTOM} from "./pose_graph.js";
import {screenPoint,transform} from "./pose_rotation.js";
import {sketchProfile} from "./sketch_profiles.js";
import {poseLighting} from "./pose_shading.js";
import {worldPoint,add,sub,mul,dot,cross,norm,unit} from "./pose_presets.js";
const mid=(a,b)=>a&&b?mul(add(a,b),.5):a||b;
const lerp=(a,b,t)=>add(a,mul(sub(b,a),t));
const basis=(axis,preferred=[1,0,0])=>{
  const y=unit(axis),alt=Math.abs(dot(y,preferred))>.94?[0,0,1]:preferred;
  const x=unit(sub(alt,mul(y,dot(alt,y))),[1,0,0]),z=unit(cross(x,y),[0,0,1]);
  return [x,y,z];
};
// Projection of a solid 3D ellipsoid is an ellipse. The support mapping
// Q*u/sqrt(u^T Q u) traces its exact outline at any camera elevation/rotation.
function projectedEllipse(center,axes,radii,project,projection){
  if(projection?.focal){
    // Exact perspective silhouette: in ellipsoid-local unit-sphere space,
    // tangent points lie on the circle v·x=1 (v is the camera position).
    const camera=transform([projection.basis[0],projection.basis[3],projection.basis[6],projection.basis[1],projection.basis[4],projection.basis[7],projection.basis[2],projection.basis[5],projection.basis[8]],[0,0,projection.distance/projection.scale]);
    const eye=add([projection.cx,projection.cy,0],camera),delta=sub(eye,center);
    const v=axes.map((a,i)=>dot(delta,a)/radii[i]),n=norm(v);
    if(n<=1+1e-8)return null;
    const normal=mul(v,1/n),seed=Math.abs(normal[0])<.9?[1,0,0]:[0,1,0];
    const u=unit(cross(normal,seed)),w=unit(cross(normal,u)),c=mul(normal,1/n),r=Math.sqrt(1-1/(n*n));
    return Array.from({length:64},(_,i)=>{const a=2*Math.PI*i/64,q=add(c,mul(add(mul(u,Math.cos(a)),mul(w,Math.sin(a))),r));return project(q.reduce((p,x,j)=>add(p,mul(axes[j],x*radii[j])),center));});
  }

  const c=project(center),vectors=axes.map((a,i)=>{const p=project(add(center,mul(a,radii[i])));return [p[0]-c[0],p[1]-c[1]];});
  let xx=0,xy=0,yy=0;for(const [x,y] of vectors){xx+=x*x;xy+=x*y;yy+=y*y;}
  if(xx+yy<.01)return null;
  return Array.from({length:48},(_,i)=>{
    const a=2*Math.PI*i/48,x=Math.cos(a),y=Math.sin(a),d=Math.sqrt(Math.max(1e-8,xx*x*x+2*xy*x*y+yy*y*y));
    return [c[0]+(xx*x+xy*y)/d,c[1]+(xy*x+yy*y)/d];
  });
}
export function sketchGeometry(pose,projection,g,profiles){
  const shapes=[],construction=[],characters=[];
  const project=p=>{const [x,y]=screenPoint(projection,...p);return [g.x+x*g.sx,g.y+y*g.sy];};
  if(projection.focal&&projection.masses){
    projection.masses.forEach((masses,pi)=>{
      const {color,width}=sketchProfile(profiles,pi),character={pi,color,width,shapes:[],construction:[],depth:0};
      for(const m of masses){const shape=projectedEllipse(m.center,m.axes,m.radii,project,projection);if(!shape)continue;shape.depth=transform(projection.basis,[m.center[0]-projection.cx,m.center[1]-projection.cy,m.center[2]])[2];character.shapes.push(shape);shapes.push(shape);}
      character.depth=character.shapes.reduce((sum,q)=>sum+q.depth,0)/Math.max(1,character.shapes.length);characters.push(character);
    });return {shapes,construction,characters};
  }
  for(let pi=0;pi<pose.people.length;pi++){
    const p=j=>worldPoint(pose,pi,BODY,j),row=graphRow(pose,pi);
    const {color,width}=sketchProfile(profiles,pi),scale=width/100;
    const character={pi,color,width,shapes:[],construction:[],depth:0};
    characters.push(character);
    const landmarks=Array.from({length:18},(_,j)=>p(j)).filter(Boolean);
    const center=landmarks.length?mul(landmarks.reduce(add,[0,0,0]),1/landmarks.length):[projection.cx,projection.cy,0];
    character.depth=transform(projection.basis,[center[0]-projection.cx,center[1]-projection.cy,center[2]])[2];
    const neck=p(1),sl=p(5),sr=p(2),hl=p(11),hr=p(8),shoulders=mid(sr,sl)||neck,hips=mid(hr,hl);
    const down=shoulders&&hips?unit(sub(hips,shoulders)):[0,1,0];
    const lateral=sr&&sl?unit(sub(sl,sr),[1,0,0]):[1,0,0];
    const axes=basis(down,lateral);
    const span=Math.max(pose.canvas_height*.055,sr&&sl?norm(sub(sl,sr)):pose.canvas_height*.18),
      hipWidth=hr&&hl?norm(sub(hl,hr)):span*.56,
      torsoLength=Math.max(span*.8,shoulders&&hips?norm(sub(hips,shoulders)):pose.canvas_height*.22);
    function mass(center,axes,radii,joint=false){
      if(!center||radii.some(r=>!Number.isFinite(r)||r<=0))return;
      const shape=projectedEllipse(center,axes,[radii[0]*scale,radii[1]*(joint?scale:1),radii[2]*scale],project);if(shape){shape.depth=transform(projection.basis,[center[0]-projection.cx,center[1]-projection.cy,center[2]])[2];shapes.push(shape);character.shapes.push(shape);}
    }
    function segment(a,b,r,depth=r,extend=.6){
      if(!a||!b)return;const distance=norm(sub(b,a));
      mass(mid(a,b),basis(sub(b,a),lateral),[r,Math.max(r,distance/2+r*extend),depth]);
    }
    function bone(j,k,r,depth=r){
      const a=p(j),b=p(k);if(!a||!b)return;
      const A=ref(BODY,j),B=ref(BODY,k);
      const bend=row.points.find(q=>[A,B].every(v=>row.links.some(e=>e.includes(v)&&e.includes(ref(CUSTOM,q.id)))));
      if(bend){const c=[bend.x,bend.y,bend.z];segment(a,c,r,depth);segment(c,b,r,depth);}
      else segment(a,b,r,depth);
    }
    // Torso is a joined rib cage, waist and pelvis. The shoulder and hip
    // anchors stay the source of truth; outline width only changes cross-sections.
    if(shoulders&&hips){
      const chest=lerp(shoulders,hips,.25),waist=lerp(shoulders,hips,.59),pelvis=lerp(shoulders,hips,.94);
      mass(chest,axes,[span*.46,torsoLength*.39,span*.24]);
      mass(waist,axes,[span*.29,torsoLength*.28,span*.19]);
      mass(pelvis,axes,[Math.max(hipWidth*.65,span*.45),torsoLength*.23,span*.27]);
      const guide=[project(shoulders),project(hips)];construction.push(guide);character.construction.push(guide);
    }
    const headPoints=[0,14,15,16,17].map(p).filter(Boolean);
    let head=headPoints.length?mul(headPoints.reduce(add,[0,0,0]),1/headPoints.length):null;
    if(head){
      const headUp=neck?unit(sub(head,neck),mul(down,-1)):mul(down,-1);
      const center=add(head,mul(headUp,span*.085));
      const headAxes=basis(headUp,lateral);
      mass(center,headAxes,[span*.245,span*.36,span*.27]);
      if(neck)segment(neck,add(center,mul(headUp,-span*.22)),span*.095,span*.11);
    }
    for(const [side,s,e,w,h,k,a] of [["right",2,3,4,8,9,10],["left",5,6,7,11,12,13]]){
      bone(s,e,span*.135,span*.12);bone(e,w,span*.10,span*.085);
      for(const [j,r] of [[s,.145],[e,.095],[w,.07],[k,.12],[a,.075]]){const q=p(j);if(q)mass(q,axes,[span*r,span*r,span*r],true);}
      bone(h,k,span*.205,span*.17);bone(k,a,span*.125,span*.115);
      const handKey="hand_"+side+"_keypoints_2d",hp=j=>worldPoint(pose,pi,handKey,j);
      const wrist=hp(0)||p(w),midPalm=hp(9)||hp(5);
      if(wrist){
        const direction=midPalm?unit(sub(midPalm,wrist)):p(e)?unit(sub(wrist,p(e))):down;
        const palm=midPalm||add(wrist,mul(direction,span*.14));
        segment(wrist,palm,span*.081,span*.048);
        for(let f=0;f<5;f++){
          let last=f===0?wrist:palm;
          for(let j=1+f*4;j<5+f*4;j++){const q=hp(j);if(q&&last)segment(last,q,span*(f===0?.025:.020),span*.018);if(q)last=q;}
        }
      }
      const footKey="foot_"+side+"_keypoints_2d",ankle=p(a),toe=mid(worldPoint(pose,pi,footKey,0),worldPoint(pose,pi,footKey,1));
      if(ankle){
        // The procedural foot must use the SAME pelvic/shank frame as Quick
        // Pose, not the shoulders (which can twist independently).
        const t=bodyDirections(pose,pi),shin=p(k)?unit(sub(ankle,p(k)),t.down):t.down;
        let front=unit(cross(shin,t.pelvicRight),anatomicalForward(pose,pi));
        if(dot(shin,[0,1,0])>.90)front=unit([front[0],0,front[2]],front);
        segment(ankle,toe||add(ankle,mul(front,span*.20)),span*.09,span*.07);
      }
    }
  }
  return {shapes,construction,characters};
}
function trace(ctx,shapes){
  ctx.beginPath();
  for(const path of shapes){ctx.moveTo(...path[0]);for(const point of path.slice(1))ctx.lineTo(...point);ctx.closePath();}
}
const layers=new WeakMap();
const tint=(hex,factor)=>"#"+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*factor).toString(16).padStart(2,"0")).join("");
export function drawPoseSketch(ctx,canvas,pose,projection,g,profiles,{backOpacity=.65,source=false,opacity=1,depthShading=false}={}){
  const {shapes,characters}=sketchGeometry(pose,projection,g,profiles);if(!shapes.length)return;
  const light=poseLighting(projection.basis[8],backOpacity);
  // One joined silhouette per person, not a single merged path for the
  // whole cast. Paint the farther person first; camera rotation changes
  // occlusion without changing the configured character colors.
  const sorted=characters.filter(c=>c.shapes.length).sort((a,b)=>a.depth-b.depth||a.pi-b.pi);
  function paint(c){
    c.save();c.lineJoin="round";c.lineCap="round";
    for(const person of sorted){
      const base=person.color;
      const fill=light.color(base),edge=light.color(base==="#d8d8cf"?"#5e676a":tint(base,.48)),
        guide=light.color(base==="#d8d8cf"?"#999c96":tint(base,.76));
      if(depthShading){
        const ordered=person.shapes.slice().sort((a,b)=>a.depth-b.depth);
        const lo=ordered[0].depth,hi=ordered.at(-1).depth;
        for(const shape of ordered){
          const t=hi-lo>1e-6?.32+.68*(shape.depth-lo)/(hi-lo):.92;
          trace(c,[shape]);c.fillStyle=tint(fill,t);c.fill();
          c.strokeStyle=edge;c.lineWidth=.65;c.stroke();
        }
        continue;
      }
      trace(c,person.shapes);c.strokeStyle=edge;c.lineWidth=2.2;c.stroke();
      // Nonzero fill covers internal overlaps within this person. Paint
      // characters independently so their borders and colors stay distinct.
      c.fillStyle=fill;c.fill();
      c.strokeStyle=guide;c.lineWidth=.85;
      for(const [a,b] of person.construction){c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();}
    }
    c.restore();
  }
  // Composite all silhouettes once at the original opacity. The actual
  // reference and keypoints are unaffected, including overlapping people.
  if(globalThis.document?.createElement&&typeof ctx.getTransform==="function"&&typeof ctx.drawImage==="function"){
    let layer=layers.get(canvas);
    if(!layer){layer=document.createElement("canvas");layers.set(canvas,layer);}
    if(layer.width!==canvas.width||layer.height!==canvas.height){layer.width=canvas.width;layer.height=canvas.height;}
    const c=layer.getContext("2d");c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,layer.width,layer.height);c.setTransform(ctx.getTransform());paint(c);
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=(source?.57:.87)*opacity;ctx.drawImage(layer,0,0);ctx.restore();
  }else{ctx.save();ctx.globalAlpha=(source?.57:.87)*opacity;paint(ctx);ctx.restore();}
  return shapes.length;
}

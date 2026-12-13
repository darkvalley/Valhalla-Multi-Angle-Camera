// Canonical mass construction matching anatomical_renderer.py. Independent
// of editor modules, to avoid circular imports in the camera math layer.
const B='pose_keypoints_2d';
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,n)=>a.map(v=>v*n);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a),unit=(a,f=[0,1,0])=>a&&norm(a)>1e-8?mul(a,1/norm(a)):f,mid=(a,b)=>a&&b?mul(add(a,b),.5):a||b;
const basis=(axis,preferred=[1,0,0])=>{const y=unit(axis);let alt=unit(preferred,[1,0,0]);if(Math.abs(dot(y,alt))>.94){const i=y.map(Math.abs).indexOf(Math.min(...y.map(Math.abs)));alt=[0,1,2].map(j=>Number(i===j));}const x=unit(sub(alt,mul(y,dot(alt,y))),[1,0,0]);return [x,y,unit(cross(x,y),[0,0,1])];};
const anchors={face_keypoints_2d:0,hand_left_keypoints_2d:7,hand_right_keypoints_2d:4,foot_left_keypoints_2d:13,foot_right_keypoints_2d:10};
export function canonicalMasses(pose,widths=[],locked=null){
  const meta=pose.valhalla_pose||{},height=pose.canvas_height;
  return pose.people.map((person,pi)=>{
    const depths=meta.depths?.[pi]||[],details=meta.detail_depths?.[pi]||{},graph=meta.custom_graph?.[pi]||{points:[],links:[]};
    const pt=(key,j)=>{const a=person[key]||[];if(!(a[3*j+2]>0))return null;const z=key===B?(depths[j]||0):(depths[anchors[key]]||0)+(details[key]?.[j]||0);return [a[3*j],a[3*j+1],z];};
    const p=j=>pt(B,j),neck=p(1),sr=p(2),sl=p(5),hr=p(8),hl=p(11),shoulders=mid(sr,sl)||neck,hips=mid(hr,hl);
    const down=unit(hips&&shoulders?sub(hips,shoulders):null),lateral=unit(sl&&sr?sub(sl,sr):null,[1,0,0]),axes=basis(down,lateral);
    const span=Math.max(height*.055,sl&&sr?norm(sub(sl,sr)):height*.18),hipwidth=hl&&hr?norm(sub(hl,hr)):span*.56,length=Math.max(span*.8,hips&&shoulders?norm(sub(hips,shoulders)):height*.22);
    const masses=[],factor=Math.max(75,Math.min(170,Number.isFinite(widths[pi])?widths[pi]:100))/100;
    function mass(center,axes,radii,joint=false){if(!center||Math.min(...radii)<=0)return;const r=locked?.[pi]?.[masses.length]?.radii||[radii[0]*factor,radii[1]*(joint?factor:1),radii[2]*factor];masses.push({center,axes,radii:r});}
    function segment(a,b,r,d){if(!a||!b)return;mass(mid(a,b),basis(sub(b,a),lateral),[r,Math.max(r,norm(sub(b,a))/2+r*.6),d]);}
    function bone(i,j,r,d){const a=p(i),b=p(j);if(!a||!b)return;const A=B+':'+i,C=B+':'+j,q=graph.points.find(q=>[A,C].every(k=>graph.links.some(e=>e.includes(k)&&e.includes('custom:'+q.id))));if(q){const v=[q.x,q.y,q.z];segment(a,v,r,d);segment(v,b,r,d);}else segment(a,b,r,d);}
    if(shoulders&&hips){const d=sub(hips,shoulders);mass(add(shoulders,mul(d,.25)),axes,[span*.46,length*.39,span*.24]);mass(add(shoulders,mul(d,.59)),axes,[span*.29,length*.28,span*.19]);mass(add(shoulders,mul(d,.94)),axes,[Math.max(hipwidth*.65,span*.45),length*.23,span*.27]);}
    const hp=[0,14,15,16,17].map(p).filter(Boolean);if(hp.length){const head=mul(hp.reduce(add,[0,0,0]),1/hp.length),up=unit(neck?sub(head,neck):null,mul(down,-1)),c=add(head,mul(up,span*.085));mass(c,basis(up,lateral),[span*.245,span*.36,span*.27]);segment(neck,sub(c,mul(up,span*.22)),span*.095,span*.11);}
    for(const [side,s,e,w,h,k,a] of [['right',2,3,4,8,9,10],['left',5,6,7,11,12,13]]){
      bone(s,e,span*.135,span*.12);bone(e,w,span*.10,span*.085);for(const [j,r] of [[s,.145],[e,.095],[w,.07],[k,.12],[a,.075]])mass(p(j),axes,[span*r,span*r,span*r],true);
      bone(h,k,span*.205,span*.17);bone(k,a,span*.125,span*.115);
      const hand=j=>pt('hand_'+side+'_keypoints_2d',j),wrist=hand(0)||p(w);let palm=hand(9)||hand(5);
      if(wrist){palm=palm||add(wrist,mul(unit(p(e)?sub(wrist,p(e)):null,down),span*.14));segment(wrist,palm,span*.081,span*.048);for(let f=0;f<5;f++){let last=f===0?wrist:palm;for(let j=1+f*4;j<5+f*4;j++){const q=hand(j);if(q){segment(last,q,span*(f===0?.025:.020),span*.018);last=q;}}}}
      const ankle=p(a),foot=j=>pt('foot_'+side+'_keypoints_2d',j),toe=mid(foot(0),foot(1)),heel=foot(2);
      if(ankle){const shin=unit(p(k)?sub(ankle,p(k)):null,down),right=unit(hr&&hl?sub(hr,hl):mul(lateral,-1),[-1,0,0]);let front=unit(cross(shin,right),[0,0,1]);if(shin[1]>.90)front=unit([front[0],0,front[2]],front);segment(heel||ankle,toe||add(ankle,mul(front,span*.20)),span*.09,span*.07);if(heel)segment(ankle,heel,span*.075,span*.07);}
    }
    return masses;
  });
}

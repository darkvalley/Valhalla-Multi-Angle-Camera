// Original editable partner-scene geometry based on user-supplied posture
// references. No reference artwork is embedded or shipped. All coordinates
// are in a shared 3-D frame: x lateral, y down, z anterior. Each person keeps
// independent, anatomically scaled 18+70+42+6 landmark groups.
import {ADULT,adultScene} from "./adult_skeleton.js";
import {BODY,GROUPS,normalizePose,pointDepth,setPointDepth} from "./pose_core.js";
import {applyAuthoredRegionPreset as applyRegionPreset,add,sub,mul,dot,cross,unit} from "./pose_presets.js";
const PAD=1024,S=ADULT.unit, HAND_R="hand_right_keypoints_2d",HAND_L="hand_left_keypoints_2d";
const magnitude=v=>Math.hypot(...v);
const avg=(a,b,t=.5)=>add(mul(a,1-t),mul(b,t));
const xyz=(p,pi,key,j)=>[...p.people[pi][key].slice(j*3,j*3+2),pointDepth(p,pi,key,j)];
const place=(p,pi,key,j,v)=>{p.people[pi][key][j*3]=v[0];p.people[pi][key][j*3+1]=v[1];setPointDepth(p,pi,key,j,v[2]);};
const normalizedPoint=v=>[PAD+S*v[0],PAD+S*v[1],S*v[2]];
function tempBody(bodies,name){
  return normalizePose({canvas_width:2048,canvas_height:2048,people:bodies.map(p=>({[BODY]:p.flatMap(([x,y])=>[PAD+x*S,PAD+y*S,1])})),valhalla_pose:{version:1,name,depths:bodies.map(p=>p.map(q=>q[2]*S))}});
}
function feetOf(temp,pi,c){
  const [r,l]=c.feet||["flat","flat"];
  applyRegionPreset(temp,pi,"right_foot",r);applyRegionPreset(temp,pi,"left_foot",l);
}
// Two-bone IK targets a palm on the other person's surface without moving
// either torso. The pole puts the elbow on the intended outward/inward side.
function solveArm(pose,person,side,target,pole){
  const [root,mid,end]=side==="r"?[2,3,4]:[5,6,7];
  const a=pose[root],oldMid=pose[mid],oldEnd=pose[end],
        l1=magnitude(sub(oldMid,a)),l2=magnitude(sub(oldEnd,oldMid)),palm=l2*.34;
  const toward=unit(sub(target,a)),desired=sub(target,mul(toward,palm)),
        delta=sub(desired,a),axis=unit(delta);
  const reach=Math.max(Math.abs(l1-l2)+.001,Math.min(l1+l2-.001,magnitude(delta)));
  const along=(l1*l1-l2*l2+reach*reach)/(2*reach);
  const fallback=unit(cross(axis,Math.abs(axis[0])<.9?[1,0,0]:[0,1,0]));
  const bend=unit(sub(pole,mul(axis,dot(pole,axis))),fallback);
  pose[mid]=add(add(a,mul(axis,along)),mul(bend,Math.sqrt(Math.max(0,l1*l1-along*along))));
  pose[end]=add(a,mul(axis,reach));
  return {person,side,target};
}
function rotateBetween(v,a,b){
  a=unit(a);b=unit(b);const n=cross(a,b),sn=magnitude(n),cs=Math.max(-1,Math.min(1,dot(a,b)));
  if(sn<1e-8){
    if(cs>0)return v;
    const axis=unit(cross(a,Math.abs(a[0])<.9?[1,0,0]:[0,1,0]));
    return sub(mul(axis,2*dot(v,axis)),v);
  }
  const axis=mul(n,1/sn);
  return add(add(mul(v,cs),mul(cross(axis,v),sn)),mul(axis,dot(axis,v)*(1-cs)));
}
// The generated hand is rotated rigidly around the wrist; its palm points
// toward the contact surface while keeping the selected hand gesture.
function aimHand(pose,{person,side,target}){
  const key=side==="r"?HAND_R:HAND_L;
  const root=xyz(pose,person,key,0),old=xyz(pose,person,key,9),dest=normalizedPoint(target);
  const a=sub(old,root),b=sub(dest,root);
  if(magnitude(b)<1e-6)return;
  for(let j=1;j<21;j++)place(pose,person,key,j,add(root,rotateBetween(sub(xyz(pose,person,key,j),root),a,b)));
}
function makeScene(name,definition,{skeleton,rotate},debug=false){
  const configs=definition.people;
  const bodies=configs.map(c=>{
    const f=1;
    const body=skeleton(c);
    // Head yaw is independent from torso yaw so shoulder glances and kisses
    // can be posed without twisting the whole person.
    if(c.headYaw)for(const j of [0,14,15,16,17])body[j]=add(body[1],rotate(sub(body[j],body[1]),[0,c.headYaw,0]));
    return body.map(q=>mul(rotate(q,c.rotate||[0,0,0]),f));
  });
  const temp=tempBody(bodies,name);
  const hipYs=[];
  for(const [pi,c] of configs.entries()){
    feetOf(temp,pi,c);
    const lower=[8,9,10,11,12,13].map(j=>bodies[pi][j][1]);
    for(const key of ["foot_right_keypoints_2d","foot_left_keypoints_2d"])for(let j=0;j<3;j++)lower.push((xyz(temp,pi,key,j)[1]-PAD)/S);
    const floorY=Math.max(...lower);
    const hipY=c.relativeY!==undefined?hipYs[0]+c.relativeY:-floorY-(c.lift||0);
    hipYs.push(hipY);
    const o=[c.position[0],hipY,c.position[1]];
    bodies[pi]=bodies[pi].map(q=>add(q,o));
  }
  const aimed=[];
  for(const {pi,side,to,offset=[0,0,0],pole} of definition.contacts){
    const other=1-pi,ref=bodies[other];
    // to may be one canonical joint or [joint,joint,blend].
    const anchor=Array.isArray(to)?avg(ref[to[0]],ref[to[1]],to[2]??.5):ref[to];
    // Offsets are in the target participant's local frame (body surface).
    const target=add(anchor,rotate(offset,configs[other].rotate||[0,0,0]));
    const direction=rotate(pole||[side==="r"?-.75:.75,.28,.35],configs[pi].rotate||[0,0,0]);
    aimed.push(solveArm(bodies[pi],pi,side,target,direction));
  }
  const p=tempBody(bodies,name);
  for(const [pi,c] of configs.entries()){
    feetOf(p,pi,c);
    const [r,l]=c.hands||["relaxed","relaxed"];
    for(const [region,id] of [["right_hand",r],["left_hand",l],["face",c.face||"romance"]])applyRegionPreset(p,pi,region,id);
  }
  for(const a of aimed)aimHand(p,a);
  // One fit and one floor translation for the scene, never independently
  // align its people after constructing a lifted or seated composition.
  const groups=p.people.map((person,pi)=>GROUPS.map(({key,count})=>[key,Array.from({length:count},(_,j)=>xyz(p,pi,key,j))]));
  const {pose:out,offset}=adultScene(groups.map(g=>Object.fromEntries(g)),name,{scene:true});
  if(debug)return {pose:out,contacts:aimed.map(a=>({person:a.person,side:a.side,target:add(normalizedPoint(a.target),offset),actual:xyz(out,a.person,a.side==="r"?HAND_R:HAND_L,9)}))};

  return out;
}

export function partnerRecords(rig){
  const {A,V,D,U,F,B,O,I,AR,LR,SIT,KNEEL,RAISE,HIP,REACH,FORWARD,BACK,CROUCH}=rig;
  const open=["open","open"],relaxed=["relaxed","relaxed"],grasp=["grasp","grasp"];
  const fold=A([.70,.03,.72],[-.83,.07,.45]);
  const floorLong=A([.16,.06,1],[.02,.08,1]);
  const floorKnee=A([.12,-.55,1],[0,.99,-.10]);
  const oneBentBack=A([.08,.96,-.16],[0,.20,-1]);
  const tuckedBack=A([.06,.58,-1],[0,.82,-.38]);
  const bentToe=A([.09,1,-.28],[0,.98,.15]);
  const couch=A([.19,.06,1],[.08,.75,.66]);
  const nearArm=A([.30,.62,.75],[-.04,.16,1]);
  const bentArm=A([.30,.77,.45],[-.12,-.65,.64]);
  const standing=(x,z,yaw,extra={})=>({...V(AR,AR,LR,LR),position:[x,z],rotate:[0,yaw,0],hands:open,...extra});
  const lapArm=A([.20,.85,.30],[.10,.18,.98]);
  const seated=(x,z,yaw,rl=fold,ll=fold,extra={})=>({...V(lapArm,lapArm,rl,ll),position:[x,z],rotate:[0,yaw,0],hands:relaxed,...extra});
  const arm=(pi,side,to,offset,pole)=>({pi,side,to,offset,pole});
  const hip=[8,11,.5],waist=[1,8,.70],waistL=[1,11,.70],upper=[1,8,.35],upperL=[1,11,.35];
  const sideR=[-.025,0,-.055],sideL=[.025,0,-.055];
  const records=[];
  const record=(id,name,people,contacts,description,tags=[],preview=[25,8])=>{
    const definition={people,contacts};
    records.push({id:"preset:original-partner-"+id,key:"original-partner-"+id,name,category:"Partner poses",builtin:true,description,tags:["partner","couple","romantic","full body","3d",...tags],preview,
      make:()=>makeScene(name,definition,rig),
      // Tests can inspect the authored contact targets without adding them
      // to the workflow/preset JSON or exposing proprietary reference art.
      checkContacts:()=>makeScene(name,definition,rig,true).contacts
    });
  };
  // Reference sheet 1/2: carried and seated compositions, with duplicates
  // consolidated. The two performers may be edited independently.
  record("cradle-carry","Partner · cradle carry",[
    standing(-.08,0,30,{rl:LR,ll:A([.15,1,-.20],D),up:[0,-1,-.08],hands:grasp}),
    seated(.085,.12,-68,A([.12,.08,1],[.03,1,-.10]),A([.14,.20,1],[.08,.93,.35]),{relativeY:-.095,size:.94,up:[0,-1,.27],feet:["pointed","pointed"],hands:open})
  ],[arm(0,"r",[8,9,.55],[-.035,.035,-.025],[-.85,.30,.55]),arm(0,"l",upperL,[.06,0,-.045],[.85,.15,.45]),arm(1,"r",2,[-.035,-.012,-.015],[-.9,.05,.4]),arm(1,"l",1,[.035,.035,-.025],[.9,.12,.4])],"Standing carrier holds the other partner across both arms, one arm under the bent legs and the other supporting the back. The carried partner reaches around the shoulders.",["carry","lift","cradle"],[12,12]);
  record("playful-lift","Partner · playful lifted hug",[
    standing(-.095,0,75,{up:[0,-1,.05],rl:LR,ll:FORWARD,hands:grasp}),
    standing(.09,.01,-105,{relativeY:-.105,size:.93,up:[0,-1,.32],rl:bentToe,ll:oneBentBack,feet:["pointed","pointed"],hands:open,head:[0,-1,.3]})
  ],[arm(0,"r",8,[-.035,-.045,.025]),arm(0,"l",11,[.035,-.025,-.03]),arm(1,"r",5,[.015,-.015,-.03]),arm(1,"l",2,[-.015,-.015,-.03])],"Raised partner wraps both arms around the carrier's shoulders; one leg bends playfully behind.",["carry","lift","hug"],[18,12]);
  record("lifted-kiss","Partner · lifted kiss",[
    standing(-.09,-.005,90,{up:[0,-1,.07],hands:grasp}),
    standing(.095,.005,-90,{relativeY:-.09,size:.91,up:[0,-1,.35],rl:tuckedBack,ll:oneBentBack,feet:["pointed","pointed"],head:[0,-.6,.8],hands:open})
  ],[arm(0,"r",8,[-.035,-.055,-.035]),arm(0,"l",11,[.035,-.075,.012]),arm(1,"r",5,[.015,-.01,-.025]),arm(1,"l",2,[-.015,-.01,-.025])],"Face-to-face raised embrace, with both feet off the floor and bent knees.",["carry","lift","kiss"],[20,10]);
  record("front-carry","Partner · close front carry",[
    standing(-.085,0,90,{up:[0,-1,-.13],hands:grasp,ll:A([.1,1,-.14],D)}),
    standing(.10,.01,-90,{relativeY:-.115,size:.94,up:[0,-1,.22],rl:A([.63,.18,1],[.1,1,-.28]),ll:A([.60,.22,1],[.05,1,-.32]),feet:["pointed","pointed"],hands:open})
  ],[arm(0,"r",[8,9,.25],[-.01,.03,-.015]),arm(0,"l",[11,12,.25],[.01,.03,-.015]),arm(1,"r",5,[.01,-.01,-.035]),arm(1,"l",2,[-.01,-.01,-.035])],"A standing partner supports the lifted partner at the upper thighs while the raised partner holds around the shoulders.",["carry","lift","embrace"],[28,10]);
  record("lap-kiss","Partner · cross-legged lap kiss",[
    seated(-.06,-.055,45,fold,fold,{up:[0,-1,.24],headYaw:20,hands:open}),
    seated(.098,.075,-67,A([.10,-.87,1],[.05,.70,.70]),A([.14,-.80,1],[.04,.74,.66]),{relativeY:-.065,size:.92,up:[-.25,-1,.05],head:[.08,-.63,.65],headYaw:-38,hands:open})
  ],[arm(0,"r",2,[-.025,.02,-.025]),arm(0,"l",[11,12,.38],[.025,-.03,.025]),arm(1,"r",upperL,[.035,0,.03]),arm(1,"l",1,[.035,.015,.025])],"One partner sits cross-legged while the other sits across the lap with bent knees, heads turned toward each other.",["seated","lap","kiss"],[32,20]);
  record("lap-cuddle","Partner · seated lap cuddle",[
    seated(-.07,-.06,22,fold,fold,{up:[0,-1,.14],hands:open}),
    seated(.025,.075,-32,A([.22,-.87,1],[.02,.72,.69]),A([.02,-.77,1],[.10,.75,.66]),{relativeY:-.095,size:.94,up:[0,-1,-.24],headYaw:25,hands:relaxed})
  ],[arm(0,"r",2,[-.025,.025,-.03]),arm(0,"l",[11,12,.42],[.02,-.040,.015]),arm(1,"r",upperL,[.03,.02,.025])],"A grounded cross-legged partner sits behind and supports a second partner with both knees bent in front.",["seated","lap","cuddle"],[30,22]);
  record("chair-back-hug","Partner · hug from behind a chair",[
    seated(-.04,.075,4,A([.07,.06,1],[.02,1,-.10]),A([.22,.05,1],[.13,1,-.03]),{up:[0,-1,.03],ra:bentArm,la:bentArm,hands:relaxed,head:[.07,-1,.03]}),
    seated(.04,-.125,4,KNEEL,KNEEL,{relativeY:-.09,size:.94,up:[0,-1,.43],head:[-.10,-1,.40],feet:["pointed","pointed"],hands:open})
  ],[arm(1,"r",2,[-.025,-.005,.055]),arm(1,"l",upperL,[.04,0,.06])],"A seated partner is embraced from behind by a kneeling partner leaning over the shoulder. Chair or bench is implied, not part of the skeleton.",["seated","kneeling","back hug","chair"],[26,15]);
  record("floor-squat-companion","Partner · seated beside a crouching partner",[
    seated(-.13,.025,3,A([.2,.06,1],[.10,.06,1]),fold,{size:.94,head:[.12,-1,.02],ra:bentArm,la:lapArm,hands:relaxed}),
    seated(.135,-.015,-10,CROUCH,CROUCH,{up:[0,-1,.18],ra:REACH,la:lapArm,hands:open})
  ],[arm(1,"r",5,[.03,0,-.06],[-.8,-.25,.25])],"One partner sits with folded legs while the other crouches alongside, an arm lightly across the shoulders.",["seated","crouching","shoulder"],[24,17]);
  record("floor-shoulder-rest","Partner · resting head on shoulder",[
    seated(-.105,0,15,floorKnee,floorLong,{up:[-.05,-1,0],ra:nearArm,la:lapArm,hands:relaxed}),
    seated(.115,-.026,4,fold,A([.53,.04,.84],[-.65,.04,-.55]),{size:.94,up:[-.40,-1,.01],head:[-.42,-1,-.04],ra:lapArm,la:lapArm,hands:relaxed})
  ],[arm(0,"l",2,[-.025,0,-.038])],"Seated partners with one raised knee and the other person's head gently resting near the shoulder.",["seated","floor","shoulder"],[24,14]);
  record("wall-lean","Partner · close wall lean",[
    standing(-.11,0,74,{up:[0,-1,.12],ra:RAISE,la:HIP,ll:FORWARD,hands:open}),
    standing(.11,.015,-90,{size:.94,up:[0,-1,.10],ra:bentArm,la:AR,hands:relaxed})
  ],[arm(1,"r",upperL,[.025,0,.055])],"One partner leans toward the other with an arm raised against an implied wall; the other reaches toward the chest.",["standing","wall","portrait"],[18,10]);
  // Reference sheet 3: upper-body close-ups completed with full-body legs.
  const facing=(a={},b={},gap=.235)=>[
    standing(-gap/2,-.005,90,{up:[0,-1,.14],...a}),
    standing(gap/2,.005,-90,{size:.96,up:[0,-1,.16],...b})
  ];
  record("kiss-neck","Partner · kiss, hand at neck",facing({head:[0,-1,.16],ll:BACK},{size:.985,head:[0,-1,.25],ra:bentArm,la:nearArm},.17),
    [arm(0,"l",waistL,[.04,0,-.025]),arm(1,"r",0,[-.045,.055,-.015],[-.8,.12,.3]),arm(1,"l",2,[-.015,.01,.03])],
    "Standing face-to-face kiss, one hand cradling the side of the neck and the other arm low at the waist.",["standing","kiss","neck"],[10,7]);
  record("back-hug-hands-up","Partner · back hug, hands raised",[
    standing(-.018,.086,3,{ra:A([.35,-.65,.3],[.08,-1,.16]),la:A([.30,-.3,.7],[.05,-1,.25]),head:[.06,-1,.08],hands:relaxed}),
    standing(.018,-.105,3,{size:.97,up:[0,-1,.19],head:[-.14,-1,.15],hands:open})
  ],[arm(1,"r",waist,[ -.025,0,.06],[-.95,.32,.50]),arm(1,"l",waistL,[.025,0,.06],[.95,.32,.5])],"One partner wraps both arms around the other from behind while the front partner lifts both forearms.",["standing","back hug"],[30,10]);
  record("seated-lean-kiss","Partner · seated leaning kiss",[
    seated(-.132,0,90,A([.56,.04,1],[.22,1,.04]),A([.22,.06,1],[.10,1,.04]),{up:[0,-1,.25],ra:AR,la:AR,hands:open}),
    seated(.132,.012,-90,A([.72,.05,1],[.08,1,.10]),A([.22,.06,1],[.05,1,.1]),{size:.985,up:[0,-1,.38],head:[0,-1,.24],ra:AR,la:AR,hands:relaxed})
  ],[arm(1,"r",8,[-.02,.01,.03]),arm(1,"l",waistL,[.035,0,.025])],"Seated partners lean toward a kiss, one bracing on the imagined bench and the other placing hands near the partner's waist.",["seated","kiss","bench"],[12,12]);
  record("chest-comfort","Partner · comforting chest embrace",facing({up:[0,-1,.05],head:[0,-1,.09]},{size:.89,up:[0,-1,.27],head:[0,-1,.52],headYaw:28},.195),
    [arm(0,"r",waist,[ -.035,0,-.04]),arm(0,"l",upperL,[.05,0,-.025]),arm(1,"r",upper,[ -.055,0,.035])],
    "The shorter partner leans into the other person's chest, with arms around the waist and upper back.",["standing","hug","comfort"],[21,10]);
  record("side-embrace","Partner · side embrace",[
    standing(-.105,0,6,{up:[.06,-1,0],head:[.24,-1,.03],headYaw:12,hands:open}),
    standing(.126,.012,-12,{size:.95,up:[-.08,-1,.02],head:[-.24,-1,.08],hands:relaxed})
  ],[arm(0,"l",2,[-.02,-.015,-.055]),arm(1,"r",waistL,[.04,0,.06])],"Side-by-side standing portrait, shoulders together, one arm over the shoulder and the other around the waist.",["standing","side hug","portrait"],[18,10]);
  record("forehead-touch","Partner · forehead to forehead",facing({up:[0,-1,.22],head:[0,-1,.18],ra:bentArm},{up:[0,-1,.22],head:[0,-1,.18],size:.98},.218),
    [arm(0,"r",0,[.045,.025,-.018],[-.85,-.12,.35]),arm(1,"l",waist,[ -.04,0,-.045])],
    "Foreheads meet as one partner gently holds the other's cheek or neck and the other rests a hand at the waist.",["standing","forehead","tender"],[7,10]);
  record("head-cradle","Partner · cradling the head",facing({up:[0,-1,.12],head:[0,-1,.16]},{size:.93,up:[0,-1,.22],head:[0,-1,.25],headYaw:-14},.229),
    [arm(0,"r",0,[-.048,-.032,-.045],[-.85,.0,.35]),arm(0,"l",5,[.03,0,-.045],[.75,.10,.55]),arm(1,"r",2,[-.04,0,-.04]),arm(1,"l",upperL,[.045,.02,-.04])],
    "A close embrace where one hand cradles the back of the head and the opposite arm wraps around the shoulders.",["standing","head","hug"],[24,12]);
  record("kiss-chin","Partner · kiss, hand at chin",facing({size:.965,head:[0,-1,.18],up:[0,-1,.17]},{size:1,head:[0,-1,.20],up:[0,-1,.16]},.175),
    [arm(0,"r",waist,[ -.04,.02,-.035]),arm(1,"r",0,[.012,.063,.01],[-.8,.16,.3]),arm(1,"l",waistL,[.045,-.025,.035])],
    "One partner lifts the other's chin for a close face-to-face kiss, with the opposite arm supporting the waist.",["standing","kiss","chin"],[13,10]);
  record("waist-embrace","Partner · both arms around waist",facing({up:[0,-1,.08],head:[0,-1,-.17]},{up:[0,-1,.08],head:[0,-1,-.08]},.185),
    [arm(0,"r",waist,[ -.035,0,-.04]),arm(0,"l",waistL,[.035,-.025,.025]),arm(1,"r",waist,[ -.035,-.02,-.025]),arm(1,"l",waistL,[.035,-.03,.025])],
    "A symmetrical standing embrace, both partners turned toward each other with arms low around the waist.",["standing","waist","hug"],[19,8]);
  record("reassuring-hug","Partner · close reassuring hug",facing({head:[.18,-1,.18],headYaw:30,ll:FORWARD},{size:.95,head:[-.2,-1,.12],headYaw:-30,up:[0,-1,.23]},.214),
    [arm(0,"r",upper,[ -.048,0,-.06]),arm(0,"l",waistL,[.04,-.015,-.04]),arm(1,"r",5,[.035,0,-.055]),arm(1,"l",upper,[ -.035,0,-.06])],
    "Full-body front hug with heads turned to opposite shoulders, one arm high and one arm around the waist.",["standing","comfort","hug"],[30,8]);
  record("kneeling-kiss","Partner · standing and kneeling kiss",[
    standing(-.10,0,90,{up:[0,-.90,.43],head:[0,-.68,.64],rl:A([.05,.45,.89],[.0,.95,-.30]),ll:A([.08,.54,-.84],[.02,.92,.35]),hands:open}),
    seated(.115,.025,-90,KNEEL,A([.09,.16,1],[.02,1,.03]),{size:.96,up:[0,-1,.17],head:[0,-1,-.22],feet:["pointed","flat"],hands:open})
  ],[arm(0,"r",5,[.045,.015,-.035]),arm(0,"l",2,[-.035,.015,-.035]),arm(1,"r",waist,[ -.035,0,-.03]),arm(1,"l",waistL,[.035,0,-.035])],
    "One partner bends forward toward a kneeling or low-seated partner, both arms wrapping around shoulders and waist.",["standing","kneeling","kiss"],[15,10]);
  return records;
}

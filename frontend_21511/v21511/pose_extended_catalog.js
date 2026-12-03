// Original Valhalla full-body pose library. Authored joint directions, not
// captured, traced or downloaded from reference sites. Right/left directions
// are side-relative: x = outward, y = down, z = anterior.
// Each joint is solved from fixed anatomical segment lengths in 3D.
import {ADULT,MASTER,adultScene} from "./adult_skeleton.js";
import {BODY,GROUPS,normalizePose,pointDepth,setPointDepth} from "./pose_core.js";
import {registerActivityPoses} from "./pose_activity_catalog.js";
import {partnerRecords} from "./pose_partner_catalog.js";
import {registerSpecialtyPoses} from "./pose_specialty_catalog.js";
import {applyAuthoredRegionPreset as applyRegionPreset,add,sub,mul,dot,cross,unit} from "./pose_presets.js";

export const EXTENDED_CATEGORIES=["Daily life","Fashion & portraits","Dance & ballet","Sports & athletics","Combat & action","Fitness & yoga","Acrobatics & balance","Sexy poses","Partner poses"];
const D=[0,1,0], U=[0,-1,0], F=[0,0,1], B=[0,0,-1], O=[1,0,0], I=[-1,0,0];
const A=(a,b)=>[a,b], AR=A([.20,1,0],[.12,1,0]), LR=A([.08,1,0],[0,1,0]);
const SIDE=A(O,O), RAISE=A([.25,-1,0],[.04,-1,0]), REACH=A([.12,.12,1],F);
const BENT=A([.23,1,.1],[0,-.8,1]), HIP=A([.7,1,0],[-1,.3,.05]);
const SIT=A([.13,.05,1],[0,1,.05]), KNEEL=A([.02,1,0],[0,.05,-1]);
const GUARD=A([.20,.85,.3],[-.2,-1,.6]), WIDE=A([.6,1,0],[.05,1,0]);
const FORWARD=A([.05,.82,.65],[0,1,.1]), BACK=A([.04,.85,-.65],[0,1,-.12]);
const CROUCH=A([.34,.3,1],[.1,1,-.8]), FLEX=A([.8,-.4,0],[0,-1,.12]);
const V=(ra,la,rl,ll,other={})=>({ra,la,rl,ll,...other});
function rotate(v,angles=[0,0,0]){
  let [x,y,z]=v;
  const [rx,ry,rz]=angles.map(a=>a*Math.PI/180);
  [y,z]=[y*Math.cos(rx)-z*Math.sin(rx),y*Math.sin(rx)+z*Math.cos(rx)];
  [x,z]=[x*Math.cos(ry)+z*Math.sin(ry),-x*Math.sin(ry)+z*Math.cos(ry)];
  [x,y]=[x*Math.cos(rz)-y*Math.sin(rz),x*Math.sin(rz)+y*Math.cos(rz)];
  return [x,y,z];
}
function skeleton(c={}){
  const p=Array(18),up=unit(c.up||U),hipSide=rotate([1,0,0],[0,c.hipYaw||0,0]);
  const seed=rotate([1,0,0],[0,c.twist||0,0]);
  const side=unit(sub(seed,mul(up,dot(seed,up))),[1,0,0]),front=unit(cross(up,side),F);
  const u=ADULT.unit, neck=mul(up,(ADULT.torso+ADULT.neck)/u);
  p[1]=neck; p[8]=mul(hipSide,-ADULT.hipSpan/(2*u));p[11]=mul(hipSide,ADULT.hipSpan/(2*u));
  const shoulder=add(neck,mul(up,-ADULT.neck/u));
  p[2]=add(shoulder,mul(side,-ADULT.shoulderSpan/(2*u)));p[5]=add(shoulder,mul(side,ADULT.shoulderSpan/(2*u)));
  const hu=unit(c.head||up),hs=unit(sub(side,mul(hu,dot(side,hu))),side),hf=unit(cross(hu,hs),front);
  for(const j of [0,14,15,16,17]){
    const d=MASTER[j].map((v,i)=>(v-MASTER[1][i])/u);
    p[j]=add(neck,add(add(mul(hs,d[0]),mul(hu,-d[1])),mul(hf,d[2])));
  }
  for(const [sign,root,mid,end,limb,len1,len2] of [
    [-1,2,3,4,c.ra||AR,ADULT.upperArm/u,ADULT.forearm/u],[1,5,6,7,c.la||AR,ADULT.upperArm/u,ADULT.forearm/u],
    [-1,8,9,10,c.rl||LR,ADULT.thigh/u,ADULT.shin/u],[1,11,12,13,c.ll||LR,ADULT.thigh/u,ADULT.shin/u]
  ]){
    const dir=([x,y,z])=>unit([sign*x,y,z]);
    p[mid]=add(p[root],mul(dir(limb[0]),len1));p[end]=add(p[mid],mul(dir(limb[1]),len2));
  }
  // Optional two-bone target solve for hand-to-foot/shoulder contacts.
  // The authored elbow supplies a bend pole; impossible endpoints are
  // limited to the anatomical reach rather than stretching limbs.
  for(const [sideName,target] of Object.entries(c.armTargets||{})){
    const [root,mid,end]=sideName==="right"?[2,3,4]:[5,6,7];
    const dest=add(p[target[0]],target[1]||[0,0,0]);
    const d=sub(dest,p[root]),axis=unit(d),L1=ADULT.upperArm/u,L2=ADULT.forearm/u;
    const dist=Math.max(Math.abs(L1-L2)+.002,Math.min(L1+L2-.002,Math.hypot(...d)));
    const along=(L1*L1-L2*L2+dist*dist)/(2*dist);
    const fromRoot=sub(p[mid],p[root]),pole=unit(sub(fromRoot,mul(axis,dot(fromRoot,axis))),unit(cross(axis,Math.abs(axis[0])<.9?[1,0,0]:[0,1,0])));
    p[mid]=add(add(p[root],mul(axis,along)),mul(pole,Math.sqrt(Math.max(0,L1*L1-along*along))));
    p[end]=add(p[root],mul(axis,dist));
  }
  return p;
}
function makePose(configs,name,groundPose){
  const s=ADULT.unit;
  const people=[];
  // Generate neutral detail regions inside a padded temporary canvas, then
  // transform ALL landmarks together (including relative detail depths).
  for(const c of configs){
    const p=skeleton(c);
    // Keep detail creation inside the padded workspace, even for inverted poses.
    const temp=normalizePose({canvas_width:1536,canvas_height:1536,people:[{[BODY]:p.flatMap(([x,y])=>[768+x*s,768+y*s,1])}],valhalla_pose:{version:1,name,depths:[p.map(q=>q[2]*s)]}});
    const [rh,lh]=c.hands||["relaxed","relaxed"],[rf,lf]=c.feet||["flat","flat"];
    for(const [region,id] of [["right_hand",rh],["left_hand",lh],["right_foot",rf],["left_foot",lf],["face",c.face||"neutral"]])applyRegionPreset(temp,0,region,id);
    // Optional authored foot aim for floor-contact poses. Keep the ankle
    // fixed; orient the three detail landmarks in the pre-rotation frame.
    for(const [side,j,dir] of [["right",10,c.footDirs?.[0]],["left",13,c.footDirs?.[1]]]){
      if(!dir)continue;
      const key="foot_"+side+"_keypoints_2d",at=p[j],f=unit(dir),
        lateral=unit(cross([0,-1,0],f),[1,0,0]),len=.11856;
      const toes=[add(add(at,mul(f,.73*len)),mul(lateral,-.17*len)),add(add(at,mul(f,.68*len)),mul(lateral,.24*len)),add(add(at,mul(f,-.27*len)),[0,-.025,0])];
      toes.forEach((q,i)=>{temp.people[0][key][i*3]=768+q[0]*s;temp.people[0][key][i*3+1]=768+q[1]*s;setPointDepth(temp,0,key,i,q[2]*s);});
    }
    for(const [side,j,dir] of [["right",4,c.handDirs?.[0]],["left",7,c.handDirs?.[1]]]){
      if(!dir)continue;
      const key="hand_"+side+"_keypoints_2d",raw=temp.people[0][key],root=[768+p[j][0]*s,768+p[j][1]*s,p[j][2]*s];
      const q=i=>[raw[i*3],raw[i*3+1],pointDepth(temp,0,key,i)];
      const a=unit(sub(q(9),root)),b=unit(dir),axis=cross(a,b),sn=Math.hypot(...axis),cs=Math.max(-1,Math.min(1,dot(a,b)));
      const n=sn>1e-8?mul(axis,1/sn):unit(cross(a,Math.abs(a[0])<.9?[1,0,0]:[0,1,0]));
      const moved=Array.from({length:21},(_,i)=>{const v=sub(q(i),root);return add(root,add(add(mul(v,cs),mul(cross(n,v),sn)),mul(n,dot(n,v)*(1-cs))));});
      moved.forEach((v,i)=>{raw[i*3]=v[0];raw[i*3+1]=v[1];setPointDepth(temp,0,key,i,v[2]);});
    }
    const groups=GROUPS.map(({key})=>[key,temp.people[0][key].reduce((arr,v,i,a)=>{
      if(i%3===0)arr.push(rotate([v-768,a[i+1]-768,pointDepth(temp,0,key,i/3)],c.rotate));return arr;
    },[])]);
    const pts=groups.flatMap(([,a])=>a),minX=Math.min(...pts.map(q=>q[0])),maxX=Math.max(...pts.map(q=>q[0])),minY=Math.min(...pts.map(q=>q[1])),maxY=Math.max(...pts.map(q=>q[1]));
    const ox=(c.offset?.[0]||0)*(configs.length>1?s/430:1)-(minX+maxX)/2;
    const oy=-maxY; // each ordinary participant starts on Y=0
    people.push(Object.fromEntries(groups.map(([key,a])=>[key,a.map(([x,y,z])=>[x+ox,y+oy,z])])));
  }
  const q=(pi,key,j)=>people[pi][key][j];
  const move=(pi,d)=>{for(const key of Object.keys(people[pi]))people[pi][key]=people[pi][key].map(v=>add(v,d));};
  const assembly=configs[1]?.assembly,linked=configs.some(c=>c.chainContact);
  if(configs[1]?.contact){
    const key="hand_right_keypoints_2d",delta=sub(q(0,key,9),q(1,key,9));
    move(1,delta);
  }
  if(assembly){
    const deltas=assembly.contacts.map(([a,i,b,j])=>sub(q(0,a,i),q(1,b,j)));
    const delta=mul(deltas.reduce(add,[0,0,0]),1/deltas.length);
    if(!assembly.lift)delta[1]=0;
    move(1,delta);
  }else if(linked){
    for(let pi=1;pi<configs.length;pi++){
      const [a,i,b,j]=configs[pi].chainContact,delta=sub(q(pi-1,a,i),q(pi,b,j));delta[1]=0;move(pi,delta);
    }
  }
  const {pose}=adultScene(people,name,{scene:Boolean(assembly||linked||configs[1]?.contact)});

  return pose;
}

const definitions=[];
let category="";
const section=c=>{category=c;};
function pose(id,name,config,description="",tags=[],preview=[32,12]){
  definitions.push({id:"preset:original-"+id,key:"original-"+id,name,category,builtin:true,description:description||name+" — editable full-body 3D pose.",tags:[...new Set([category.toLowerCase(),...tags,"full body","3d"])],preview,configs:Array.isArray(config)?config:[config]});
}
// Deliberately authored silhouettes and joint directions. Categories refer to
// generic human activities; all identifiers and descriptions are local.
section("Standing");
pose("a-pose","A-pose · relaxed",V(A([.54,1,0],[.6,1,0]),A([.54,1,0],[.6,1,0]),LR,LR));
pose("hands-behind","Standing · hands behind back",V(A([.24,1,-.5],[-.75,.65,-.4]),A([.24,1,-.5],[-.75,.65,-.4]),LR,LR,{hands:["grasp","grasp"]}));
pose("folded-arms","Standing · folded arms",V(A([.45,.8,.25],[-1,-.1,.2]),A([.45,.8,.25],[-1,-.28,.2]),LR,LR));
pose("one-hip","Standing · hip shift",V(HIP,AR,LR,A([.3,1,.15],[-.3,1,.2]),{up:[-.15,-1,0],hipYaw:-10}));
pose("wall-lean","Standing · relaxed wall lean",V(AR,HIP,LR,A([.25,1,.55],[-.2,1,-.2]),{up:[.2,-1,-.1]}));
pose("wide-stance","Standing · wide stance",V(AR,AR,WIDE,WIDE));
pose("pockets","Standing · hands near pockets",V(A([.2,1,.2],[-.35,.8,.25]),A([.2,1,.2],[-.35,.8,.25]),LR,LR));
section("Movement");
pose("walk-stride","Walk · long stride",V(A([.08,1,-.6],[0,1,-.25]),A([.06,1,.6],[0,.6,.7]),FORWARD,BACK),"Long walking stride with opposite arm swing.",["walk","locomotion"]);
pose("walk-passing","Walk · passing step",V(AR,BENT,LR,A([0,1,.1],[.05,.5,-1]),{feet:["flat","pointed"]}),"",["walk"]);
pose("walk-turn","Walk · turning",V(BENT,AR,FORWARD,A([.2,1,-.3],[.4,1,-.2]),{twist:30,hipYaw:12,head:[.3,-1,0]}),"",["walk","turn"]);
pose("jog","Jog · recovery step",V(BENT,A([.3,1,-.6],[0,-.6,.7]),A([0,.6,1],[0,.9,-.15]),A([0,1,-.5],[0,-.4,-1]),{up:[0,-1,.18]}),"",["run"]);
pose("sprint","Sprint · drive",V(A([.15,1,-.65],[0,-1,.6]),A([.12,-.05,1],[0,-1,.3]),A([0,-.23,1],[0,1,.2]),A([0,1,-.8],[0,-.35,-1]),{up:[0,-1,.6],hands:["fist","fist"],feet:["pointed","pointed"]}),"",["run","sprint"]);
pose("stair-up","Climbing a step",V(BENT,AR,A([0,-.12,1],[0,1,-.2]),LR,{up:[0,-1,.22]}),"",["stairs"]);
pose("stair-down","Descending a step",V(AR,A([.6,1,.4],[.2,1,0]),A([.05,1,.7],[0,1,.5]),A([0,.7,-.5],[0,1,.05]),{up:[0,-1,-.14]}));
pose("side-step","Side step",V(A([.8,.7,0],I),A([.7,.7,0],[.5,-.4,.4]),A([.85,1,0],[.45,1,0]),LR,{up:[-.15,-1,0]}));
pose("jump-tuck","Jump · tucked knees",V(A([.35,.6,1],[0,.8,.7]),A([.35,.6,1],[0,.8,.7]),A([.3,-.4,1],[0,1,-.6]),A([.3,-.4,1],[0,1,-.6]),{up:[0,-1,.15],feet:["pointed","pointed"]}),"Airborne silhouette grounded to Y=0 for editing.",["jump"]);
pose("jump-reach","Jump · upward reach",V(RAISE,RAISE,A([.07,1,-.13],[0,1,-.2]),A([.07,1,-.13],[0,1,-.2]),{feet:["pointed","pointed"],hands:["open","open"]}),"",["jump"]);
pose("skip","Skip · lifted knee",V(BENT,RAISE,A([0,-.16,1],[0,1,-.3]),A([0,1,-.3],[0,1,-.35]),{feet:["pointed","pointed"]}));
pose("trip","Stumble · regain balance",V(A([1,.3,.4],[.8,-.2,.4]),A([1,.1,-.1],O),FORWARD,A([0,1,-.7],[.1,-.4,-1]),{up:[.3,-1,.6],hands:["open","open"]}));
section("Sitting");
pose("chair-upright","Chair · upright",V(A([.2,1,.1],[0,.25,1]),A([.2,1,.1],[0,.25,1]),SIT,SIT));
pose("chair-lean","Chair · leaning forward",V(A([.1,1,.5],[0,.4,1]),A([.1,1,.5],[0,.4,1]),SIT,SIT,{up:[0,-1,.5],head:[0,-1,.1]}));
pose("chair-recline","Chair · reclining",V(AR,AR,A([.1,.12,1],[0,1,.3]),A([.1,.12,1],[0,1,.3]),{up:[0,-1,-.6]}));
pose("chair-cross","Chair · crossed knees",V(BENT,AR,A([-.47,.08,1],[.2,1,.2]),A([.3,.12,1],[0,1,0]),{twist:12}));
pose("chair-side","Chair · angled legs",V(AR,HIP,A([-.45,.05,1],[-.3,1,0]),A([.45,.05,1],[.3,1,0]),{twist:-22}));
pose("floor-cross","Floor · cross-legged",V(A([.22,1,.2],[0,.45,1]),A([.22,1,.2],[0,.45,1]),A([.8,.1,1],[-1,.1,.2]),A([.8,.1,1],[-1,.1,.15]),{feet:["outward","outward"]}));
pose("floor-one-knee","Floor · one knee up",V(A([.3,.85,.3],[0,-.25,1]),A([.5,1,-.3],[.25,1,-.2]),A([.2,-.55,1],[0,1,.1]),A([.64,.15,1],[-1,.1,.2]),{up:[0,-1,-.1]}));
pose("floor-long","Floor · legs stretched",V(A([.35,1,-.6],[.1,1,-.3]),A([.35,1,-.6],[.1,1,-.3]),A([.08,.12,1],[0,.02,1]),A([.08,.12,1],[0,.02,1]),{up:[0,-1,-.3],feet:["toes_up","toes_up"]}));
pose("floor-hug","Floor · hugging knees",V(A([.25,1,.45],[-.3,-.1,1]),A([.25,1,.45],[-.3,-.1,1]),A([.13,-.65,1],[0,1,.35]),A([.13,-.65,1],[0,1,.35]),{up:[0,-1,.3]}));
section("Kneeling & crouching");
pose("heel-sit","Kneeling · sitting on heels",V(A([.12,1,.2],[0,.7,.5]),A([.12,1,.2],[0,.7,.5]),A([.1,.53,1],[0,.04,-1]),A([.1,.53,1],[0,.04,-1]),{feet:["pointed","pointed"]}));
pose("proposal","One knee · proposal",V(BENT,AR,A([.05,0,1],[0,1,0]),KNEEL,{hands:["grasp","relaxed"]}));
pose("kneel-reach","Kneeling · reach up",V(RAISE,BENT,KNEEL,KNEEL,{up:[0,-1,-.1],hands:["open","relaxed"]}));
pose("kneel-down","Kneeling · reach down",V(A([.2,1,.5],[0,1,.3]),AR,KNEEL,A([0,.35,1],[0,.85,.1]),{up:[0,-1,.8]}));
pose("crouch-deep","Deep crouch",V(REACH,REACH,CROUCH,CROUCH,{up:[0,-1,.36]}));
pose("crouch-low","Low crouch · one hand down",V(A([.2,1,.1],[0,1,.2]),BENT,CROUCH,A([.4,.55,-.7],[.1,1,.1]),{up:[0,-1,.6],hands:["open","relaxed"]}));
pose("crawl","Crawling · hands and knees",V(A([.1,1,.2],[0,1,.1]),A([.1,1,.2],[0,1,.1]),KNEEL,KNEEL,{up:[0,-.06,1],head:[0,-.6,1],feet:["pointed","pointed"]}));
section("Action & gestures");
pose("salute","Salute",V(A([1,.25,0],[-1,-.8,.35]),AR,LR,LR,{hands:["open","relaxed"]}));
pose("stop","Stop · palm out",V(A([.4,.2,.9],[0,-1,.3]),AR,LR,LR,{hands:["open","relaxed"]}));
pose("shrug","Shrug · palms open",V(A([.43,1,0],[.5,-.7,.4]),A([.43,1,0],[.5,-.7,.4]),LR,LR,{hands:["open","open"],head:[.1,-1,0]}));
pose("clap","Clapping",V(A([.2,.5,1],[-.8,-.1,.6]),A([.2,.5,1],[-.8,-.1,.6]),LR,LR,{hands:["open","open"]}));
pose("victory","Victory · double V",V(FLEX,FLEX,LR,LR,{hands:["peace","peace"],face:"joy"}));
pose("thumbs-up","Thumbs up",V(BENT,AR,LR,LR,{hands:["thumb","relaxed"]}));
pose("point-up","Pointing upward",V(RAISE,AR,LR,LR,{hands:["point","relaxed"],head:[0,-1,-.3]}));
pose("point-forward","Pointing ahead",V(REACH,HIP,LR,LR,{hands:["point","relaxed"]}));
pose("face-cover","Covering face",V(A([.18,.75,.7],[-.6,-1,.3]),A([.18,.75,.7],[-.6,-1,.3]),LR,LR,{hands:["open","open"],head:[0,-1,.4]}));
pose("present","Presenting to the side",V(A([.8,.55,.3],[1,-.2,.2]),HIP,LR,LR,{hands:["open","relaxed"]}));
pose("catch","Catching an object",V(A([.24,.05,1],[.05,-.65,.8]),A([.24,.05,1],[.05,-.65,.8]),FORWARD,BACK,{hands:["grasp","grasp"],up:[0,-1,-.15]}));
section("Lying & resting");
pose("supine","Supine · arms by sides",V(AR,AR,LR,LR,{rotate:[90,0,0]}),"Back on ground.",["lying","rest"],[32,68]);
pose("supine-star","Supine · starfish",V(SIDE,SIDE,WIDE,WIDE,{rotate:[90,0,0]}),"",["lying"],[35,65]);
pose("supine-knees","Supine · knees raised",V(AR,AR,A([.1,1,1],[0,.5,-1]),A([.1,1,1],[0,.5,-1]),{rotate:[90,0,0]}),"",[],[35,55]);
pose("supine-arms-over","Supine · arms overhead",V(RAISE,RAISE,LR,LR,{rotate:[90,0,0]}),"",[],[25,60]);
pose("prone","Prone · resting face-down",V(A([.6,.4,1],[-.6,-.7,.1]),A([.6,.4,1],[-.6,-.7,.1]),LR,LR,{rotate:[-90,0,0]}),"",[],[35,55]);
pose("prone-kick","Prone · ankles lifted",V(A([.25,1,.25],[-.25,-.2,.9]),A([.25,1,.25],[-.25,-.2,.9]),A(D,[0,.1,-1]),A(D,[0,.1,-1]),{rotate:[-90,0,0],feet:["pointed","pointed"]}),"",[],[35,45]);
pose("side-sleep","Side · curled sleeping",V(A([.1,.6,.8],[0,-.75,.6]),A([.2,.5,.8],[-.2,-.8,.6]),A([.03,.5,1],[0,.2,-1]),A([.05,.4,1],[0,.1,-1]),{rotate:[0,0,90],head:[0,-1,.3]}),"",[],[25,35]);
pose("side-recline","Side · propped on elbow",V(A([.7,.8,0],[0,-1,.3]),AR,LR,A([.15,.85,0],[-.2,1,.2]),{up:[-.25,-1,0],rotate:[0,0,65]}),"",[],[25,25]);
section("Daily life");
pose("read-book","Reading a book",V(A([.16,1,.3],[0,-.45,1]),A([.16,1,.3],[0,-.45,1]),LR,LR,{head:[0,-1,.45],hands:["grasp","grasp"]}),"",["reading","book"]);
pose("phone-ear","Phone · at ear",V(A([.4,1,0],[-.45,-1,.4]),AR,LR,LR,{hands:["grasp","relaxed"]}));
pose("phone-text","Phone · texting",V(A([.12,1,.2],[-.2,-.4,1]),A([.12,1,.2],[-.2,-.4,1]),LR,LR,{head:[0,-1,.5],hands:["grasp","pinch"]}));
pose("drink","Drinking from a cup",V(A([.28,.95,.25],[-.2,-1,.5]),AR,LR,LR,{hands:["grasp","relaxed"],head:[0,-1,-.05]}));
pose("carry-box","Carrying a box",V(A([.35,.65,.6],[-.1,-.15,1]),A([.35,.65,.6],[-.1,-.15,1]),LR,LR,{hands:["grasp","grasp"]}));
pose("carry-bag","Carrying a shopping bag",V(A([.15,1,0],[.05,1,.02]),AR,FORWARD,BACK,{hands:["grasp","relaxed"]}));
pose("shelf","Reaching a high shelf",V(A([.15,-.6,1],[0,-1,.4]),AR,LR,LR,{feet:["tiptoe","tiptoe"],hands:["grasp","relaxed"],head:[0,-1,-.4]}));
pose("door","Opening a door",V(A([.3,.55,1],[.1,.1,1]),AR,FORWARD,BACK,{twist:-18,hands:["grasp","relaxed"]}));
pose("sweep","Sweeping",V(A([.1,1,.4],[-.1,.7,.7]),A([.1,1,.4],[-.4,-.3,1]),WIDE,WIDE,{up:[0,-1,.35],hands:["grasp","grasp"]}));
pose("shoe","Tying a shoe",V(A([.1,1,.3],[0,1,.25]),A([.1,1,.3],[0,1,.25]),A([0,.25,1],[0,1,0]),KNEEL,{up:[0,-1,1.3],head:[0,0,1],hands:["pinch","pinch"]}));
pose("write","Seated · writing",V(A([.14,1,.25],[0,.1,1]),A([.14,1,.25],[0,.45,1]),SIT,SIT,{up:[0,-1,.3],head:[0,-1,.7],hands:["pinch","open"]}));
pose("listen","Listening · hand to ear",V(A([.65,.5,.15],[-.8,-1,.2]),HIP,LR,LR,{hands:["open","relaxed"],head:[-.22,-1,0]}));
section("Fashion & portraits");
pose("runway","Runway · cross step",V(AR,AR,A([-.43,1,.65],[0,1,.05]),A([-.2,1,-.4],[.1,1,0]),{up:[.08,-1,0],hipYaw:20,twist:-13}));
pose("coat","Portrait · holding lapels",V(A([.4,1,.15],[-.65,-1,.3]),A([.4,1,.15],[-.65,-1,.3]),LR,LR,{hands:["grasp","grasp"]}));
pose("hand-chin","Portrait · hand at chin",V(A([.2,1,.2],[-.4,-1,.6]),HIP,LR,LR,{hands:["pinch","relaxed"],head:[.1,-1,.15]}));
pose("hair","Portrait · hand in hair",V(A([.9,-.25,0],[-.6,-1,-.2]),AR,WIDE,LR,{hands:["open","relaxed"],head:[-.15,-1,0]}));
pose("over-shoulder","Portrait · glance over shoulder",V(AR,HIP,LR,LR,{hipYaw:35,twist:-42,head:[-.25,-1,-.1],rotate:[0,45,0]}));
pose("editorial","Editorial · elongated reach",V(RAISE,A([.65,1,0],O),A([.03,1,0],D),A([.7,1,.1],D),{up:[.22,-1,0],feet:["tiptoe","pointed"]}));
pose("hand-waist","Portrait · asymmetric waist pose",V(HIP,A([.4,1,0],[.1,1,.1]),A([.06,1,.15],D),A([.43,1,-.2],[-.1,1,0]),{hipYaw:-15,twist:18}));
section("Dance & ballet");
pose("ballet-first","Ballet · first position",V(A([.6,1,.3],[-.6,.4,.6]),A([.6,1,.3],[-.6,.4,.6]),LR,LR,{feet:["outward","outward"],hands:["relaxed","relaxed"]}));
pose("ballet-second","Ballet · second position",V(A([1,-.05,.1],[1,.2,.2]),A([1,-.05,.1],[1,.2,.2]),WIDE,WIDE,{feet:["outward","outward"]}));
pose("ballet-fifth","Ballet · fifth position",V(A([.5,-1,.1],[-.45,-1,.15]),A([.5,-1,.1],[-.45,-1,.15]),A([-.18,1,.15],D),A([-.18,1,-.15],D),{feet:["outward","outward"]}));
pose("plie","Ballet · plié",V(A([1,0,.1],[1,.2,.2]),A([1,0,.1],[1,.2,.2]),A([.75,.85,.4],[-.6,1,-.15]),A([.75,.85,.4],[-.6,1,-.15]),{feet:["outward","outward"]}));
pose("arabesque","Ballet · arabesque",V(REACH,SIDE,LR,A(B,[0,0,-1]),{up:[0,-1,.22],feet:["tiptoe","pointed"]}));
pose("attitude","Ballet · attitude",V(RAISE,SIDE,LR,A([.3,-.15,-1],[.6,-1,-.25]),{feet:["tiptoe","pointed"]}));
pose("passe","Ballet · passé",V(A([.5,-1,0],[-.4,-1,.15]),A([.5,-1,0],[-.4,-1,.15]),LR,A([.7,-.38,.6],[-.5,1,-.1]),{feet:["tiptoe","pointed"]}));
pose("jete","Ballet · grand jeté",V(A([.30,-.45,1],F),A([.7,-.55,-.2],O),A(F,F),A(B,B),{feet:["pointed","pointed"]}),"Split-leap silhouette grounded for editing.",["leap"]);
pose("dance-lunge","Modern dance · side lunge",V(A([.2,-1,.1],[.1,-1,.05]),A([1,.35,.1],O),A([.9,.45,0],[-.35,1,0]),A([.8,1,0],[.6,.65,0]),{up:[-.35,-1,0]}));
pose("dance-sweep","Contemporary · sweeping arms",V(A([1,-.2,-.2],[1,-.35,0]),A([.1,.8,1],I),FORWARD,BACK,{up:[.18,-1,.3],twist:35}));
pose("dance-folk","Dance · lifted heel",V(HIP,RAISE,A([.23,1,0],D),A([.4,1,-.2],[0,.1,-1]),{feet:["flat","pointed"]}));
section("Sports & athletics");
pose("basket-shot","Basketball · jump shot",V(A([.1,-.45,1],[0,-1,.35]),A([.38,-.45,.8],[-.25,-1,.3]),LR,LR,{feet:["tiptoe","tiptoe"],hands:["open","open"]}),"",["basketball"]);
pose("basket-dribble","Basketball · low dribble",V(A([.3,.65,.6],[0,1,.5]),A([.65,.65,.15],[.4,.1,.2]),CROUCH,FORWARD,{up:[0,-1,.4],hands:["open","open"]}),"",["basketball"]);
pose("basket-defense","Basketball · defensive stance",V(A([.8,.1,.4],O),A([.8,.1,.4],O),CROUCH,CROUCH,{up:[0,-1,.3],hands:["open","open"]}),"",["basketball"]);
pose("football-kick","Football · instep kick",V(A([.8,.55,-.2],O),A([.8,.35,.1],O),LR,A([.05,-.2,1],[0,.1,1]),{up:[0,-1,-.24],feet:["flat","pointed"]}),"",["football","soccer"]);
pose("football-keeper","Football · goalkeeper ready",V(A([.6,.5,.7],[.3,-.5,1]),A([.6,.5,.7],[.3,-.5,1]),CROUCH,CROUCH,{up:[0,-1,.25],hands:["open","open"]}),"",["football","soccer"]);
pose("baseball-pitch","Baseball · pitching windup",V(A([.75,-.25,-.6],[.2,-1,.1]),A([.2,.5,1],[-.3,-.7,.6]),LR,A([.05,-.6,1],[0,1,-.3]),{twist:-27,hands:["grasp","grasp"]}),"",["baseball"]);
pose("baseball-bat","Baseball · batting stance",V(A([.4,.2,-.6],[-.2,-1,.3]),A([-.1,.1,.9],[-.85,-.5,-.3]),WIDE,WIDE,{twist:-40,hipYaw:-25,hands:["grasp","grasp"]}),"",["baseball"]);
pose("volley-block","Volleyball · block",V(RAISE,RAISE,A([.13,1,0],D),A([.13,1,0],D),{hands:["open","open"],feet:["tiptoe","tiptoe"]}),"",["volleyball"]);
pose("volley-dig","Volleyball · forearm pass",V(A([.09,.75,1],[-.3,.05,1]),A([.09,.75,1],[-.3,.05,1]),CROUCH,CROUCH,{up:[0,-1,.3],hands:["grasp","grasp"]}),"",["volleyball"]);
pose("tennis-forehand","Tennis · forehand",V(A([.7,.05,.6],[.45,-.1,.8]),A([.2,.45,.8],[-.2,-.2,1]),FORWARD,WIDE,{twist:35,hipYaw:20,hands:["grasp","open"]}),"",["tennis"]);
pose("tennis-backhand","Tennis · two-handed backhand",V(A([-.35,.15,.8],[-.9,.1,.4]),A([.6,.1,.8],[.8,.05,.5]),WIDE,FORWARD,{twist:35,hands:["grasp","grasp"]}),"",["tennis"]);
pose("swim-crawl","Swimming · front crawl",V(RAISE,A([.95,.1,-.4],[.05,-.8,.2]),A([0,1,-.2],[0,1,-.08]),A([0,1,.15],[0,1,.2]),{rotate:[-90,0,0],feet:["pointed","pointed"],hands:["open","open"]}),"",["swimming"],[35,60]);
pose("swim-back","Swimming · backstroke",V(RAISE,AR,A([0,1,-.15],D),A([0,1,.15],D),{rotate:[90,0,0],feet:["pointed","pointed"]}),"",["swimming"],[35,60]);
pose("swim-breast","Swimming · breaststroke pull",V(A([.9,-.1,.2],[-.35,-.65,.3]),A([.9,-.1,.2],[-.35,-.65,.3]),A([.3,.8,.1],[.55,.4,-.2]),A([.3,.8,.1],[.55,.4,-.2]),{rotate:[-90,0,0],feet:["outward","outward"]}),"",["swimming"],[35,60]);
pose("sprint-start","Track · crouched start",V(A([.07,1,.1],[0,1,.1]),A([.07,1,.1],[0,1,.1]),A([0,.15,1],[0,1,-.25]),A([0,.8,-.6],[0,.5,-1]),{up:[0,-.42,1],hands:["open","open"],feet:["tiptoe","tiptoe"]}),"",["track","running"]);
pose("hurdle","Track · hurdle clearance",V(A([.1,.7,1],[0,-.7,.7]),A([.6,.8,-.1],O),A(F,F),A([.8,.15,-.5],[0,.1,-1]),{up:[0,-1,.3],feet:["pointed","pointed"]}),"",["track","jump"]);
pose("javelin","Track · javelin throw",V(A([.6,-.15,-.8],[0,-.8,-.5]),REACH,FORWARD,BACK,{twist:-28,hands:["grasp","open"]}),"",["throw","track"]);
pose("discus","Track · discus windup",V(A([1,0,-.4],[1,.1,-.2]),A([.7,.15,.7],O),WIDE,WIDE,{twist:-60,hipYaw:-20,hands:["grasp","open"]}),"",["throw","track"]);
pose("rowing","Rowing · finish",V(A([.3,.85,-.4],[-.15,-.4,1]),A([.3,.85,-.4],[-.15,-.4,1]),A([.07,.2,1],[0,.1,1]),A([.07,.2,1],[0,.1,1]),{up:[0,-1,-.45],hands:["grasp","grasp"]}),"",["rowing"]);
pose("skating","Speed skating · glide",V(A([.2,1,-.5],[0,1,-.5]),A([.18,1,.6],[0,-.7,.6]),CROUCH,A([.85,1,-.45],[.8,.2,-.15]),{up:[0,-1,.8]}),"",["skating"]);
pose("climb-wall","Climbing · high foothold",V(RAISE,A([.9,-.2,.35],[.1,-1,.2]),A([.4,-.15,1],[0,1,.12]),A([.25,1,.15],D),{hands:["grasp","grasp"],feet:["tiptoe","tiptoe"]}),"",["climb"]);
section("Combat & action");
pose("boxing-guard","Boxing · staggered guard",V(GUARD,GUARD,FORWARD,BACK,{hands:["fist","fist"],up:[0,-1,.2]}));
pose("boxing-jab","Boxing · lead jab",V(REACH,GUARD,FORWARD,BACK,{hands:["fist","fist"],twist:-24,hipYaw:-10}));
pose("boxing-cross","Boxing · rear cross",V(GUARD,A([-.15,.05,1],F),FORWARD,BACK,{hands:["fist","fist"],twist:38,hipYaw:23}));
pose("boxing-hook","Boxing · hook punch",V(A([.9,.12,.6],[-1,-.1,.4]),GUARD,WIDE,FORWARD,{hands:["fist","fist"],twist:-35}));
pose("boxing-uppercut","Boxing · uppercut",V(A([.2,.8,.3],[0,-1,.65]),GUARD,CROUCH,BACK,{hands:["fist","fist"],up:[-.12,-1,.2]}));
pose("martial-block","Martial arts · high block",V(A([.65,-.8,.2],[-.85,.05,.3]),A([.1,1,-.3],[-.12,-.4,1]),FORWARD,BACK,{hands:["fist","fist"]}));
pose("martial-front-kick","Martial arts · front kick",V(GUARD,GUARD,LR,A([0,-.35,1],[0,-.05,1]),{up:[0,-1,-.25],feet:["flat","pointed"],hands:["fist","fist"]}));
pose("martial-side-kick","Martial arts · side kick",V(A([.7,.5,0],[0,-1,0]),GUARD,LR,A([1,-.05,0],O),{up:[-.45,-1,0],feet:["flat","pointed"],hands:["fist","fist"]}));
pose("martial-roundhouse","Martial arts · roundhouse",V(A([.8,.25,-.2],O),GUARD,LR,A([.8,-.25,.65],F),{twist:-38,hipYaw:-40,up:[-.3,-1,-.1],feet:["flat","pointed"]}));
pose("fencing-lunge","Fencing · forward lunge",V(REACH,A([.3,-.6,-.8],[0,-1,-.3]),A([.05,.4,1],[0,1,-.3]),A([0,1,-1],[0,1,-.5]),{hands:["grasp","open"],twist:-35}));
pose("defensive-duck","Defensive · duck and cover",V(A([.45,.7,.4],[-.25,-1,.2]),A([.45,.7,.4],[-.25,-1,.2]),CROUCH,CROUCH,{up:[0,-1,.6],hands:["fist","fist"],head:[0,-1,.6]}));
section("Fitness & yoga");
pose("squat-exercise","Fitness · squat",V(REACH,REACH,A([.35,.35,1],[0,1,-.48]),A([.35,.35,1],[0,1,-.48]),{up:[0,-1,.45]}));
pose("deadlift","Fitness · deadlift hinge",V(A([.1,1,0],D),A([.1,1,0],D),A([.14,1,.35],[0,1,-.23]),A([.14,1,.35],[0,1,-.23]),{up:[0,-.5,1],hands:["grasp","grasp"]}));
pose("biceps","Fitness · biceps curl",V(A([.1,1,.1],[0,-1,.3]),A([.1,1,.1],[0,-1,.3]),LR,LR,{hands:["grasp","grasp"]}));
pose("shoulder-press","Fitness · shoulder press",V(A([.65,-.8,0],[0,-1,0]),A([.65,-.8,0],[0,-1,0]),LR,LR,{hands:["grasp","grasp"]}));
pose("pushup","Fitness · push-up low",V(A([.28,.9,-.35],[0,1,.65]),A([.28,.9,-.35],[0,1,.65]),LR,LR,{rotate:[-90,0,0],feet:["tiptoe","tiptoe"],hands:["open","open"]}),"",[],[35,45]);
pose("plank","Fitness · high plank",V(A(F,F),A(F,F),LR,LR,{rotate:[-90,0,0],feet:["tiptoe","tiptoe"],hands:["open","open"]}),"",[],[35,35]);
pose("side-plank","Fitness · side plank",V(SIDE,SIDE,LR,LR,{rotate:[0,0,90],hands:["open","open"]}),"",[],[30,25]);
pose("bridge","Yoga · bridge",V(AR,AR,A([.1,.8,1],[0,1,-.45]),A([.1,.8,1],[0,1,-.45]),{rotate:[65,0,0]}),"",[],[35,45]);
pose("cobra","Yoga · cobra",V(A([.08,1,.6],[0,1,.4]),A([.08,1,.6],[0,1,.4]),A(B,B),A(B,B),{up:[0,-1,.25],feet:["pointed","pointed"],hands:["open","open"]}),"",[],[45,25]);
pose("down-dog","Yoga · downward dog",V(A([.1,1,1],[0,1,1]),A([.1,1,1],[0,1,1]),A([.08,1,-.7],[0,1,-.4]),A([.08,1,-.7],[0,1,-.4]),{up:[0,.9,1],hands:["open","open"]}),"",[],[45,30]);
pose("tree","Yoga · tree",V(A([.4,-1,0],[-.6,-.9,.1]),A([.4,-1,0],[-.6,-.9,.1]),LR,A([.9,-.2,.2],[-1,.55,.1]),{feet:["flat","pointed"]}));
pose("warrior-one","Yoga · warrior I",V(RAISE,RAISE,A([.05,.45,1],[0,1,-.15]),A([.05,1,-.9],[0,1,-.45]),{hands:["open","open"]}));
pose("warrior-two","Yoga · warrior II",V(SIDE,SIDE,A([1,.52,0],[-.3,1,0]),A([.82,1,0],[.45,1,0]),{head:[-.3,-1,0],hands:["open","open"]}));
pose("warrior-three","Yoga · warrior III",V(REACH,REACH,LR,A(B,B),{up:[0,-.08,1],feet:["flat","pointed"],hands:["open","open"]}));
pose("triangle","Yoga · triangle",V(A([.36,1,0],[.15,1,0]),RAISE,WIDE,WIDE,{up:[-.9,-.45,0],hands:["open","open"]}));
pose("boat","Yoga · boat pose",V(REACH,REACH,A([.08,-.85,1],[0,-.4,1]),A([.08,-.85,1],[0,-.4,1]),{up:[0,-1,-.5],feet:["pointed","pointed"]}));
section("Acrobatics & balance");
pose("handstand","Acrobatics · handstand",V(RAISE,RAISE,LR,LR,{rotate:[180,0,0],hands:["open","open"],feet:["pointed","pointed"]}));
pose("handstand-split","Acrobatics · split handstand",V(RAISE,RAISE,A([.85,.3,0],O),A([.85,.3,0],O),{rotate:[180,0,0],hands:["open","open"],feet:["pointed","pointed"]}));
pose("side-split","Acrobatics · side split",V(REACH,REACH,A(O,O),A(O,O),{feet:["pointed","pointed"]}));
pose("front-split","Acrobatics · front split",V(A([.45,1,0],D),A([.45,1,0],D),A(F,F),A(B,B),{feet:["pointed","pointed"]}),"",[],[45,25]);
pose("balance-toes","Balance · on toes",V(SIDE,SIDE,LR,LR,{feet:["tiptoe","tiptoe"]}));
pose("balance-knee","Balance · knee lift",V(SIDE,SIDE,LR,A([0,-.35,1],[0,1,-.1]),{feet:["flat","pointed"]}));
section("Multi-person");
// Each participant is an independent editable rig, with its own face,
// hands, feet and grounding. Offset and orientation define interaction.
const pair=(a,b,spacing=141,yaw=65)=>[{...a,offset:[-spacing,0],rotate:[0,yaw,0]},{...b,offset:[spacing,0],rotate:[0,-yaw,0]}];
pose("conversation","Two people · conversation",pair(V(BENT,AR,LR,LR,{hands:["open","relaxed"]}),V(AR,BENT,LR,LR,{hands:["relaxed","open"]})), "",["duo","talk"]);
pose("handshake","Two people · handshake",pair(V(A([.15,.7,1],[0,-.1,1]),AR,LR,LR,{hands:["grasp","relaxed"]}),V(A([.15,.7,1],[0,-.1,1]),AR,LR,LR,{hands:["grasp","relaxed"],contact:true}),110,85),"",["duo","greeting"]);
pose("high-five","Two people · high five",pair(V(A([.14,-.4,1],[0,-1,.45]),AR,LR,LR,{hands:["open","relaxed"]}),V(A([.14,-.4,1],[0,-1,.45]),AR,LR,LR,{hands:["open","relaxed"],contact:true}),95,75),"",["duo","greeting"]);
pose("duo-dance","Two people · dance hold",pair(V(SIDE,REACH,FORWARD,BACK,{hands:["grasp","grasp"]}),V(REACH,SIDE,BACK,FORWARD,{hands:["grasp","grasp"]}),100,85),"",["couple","dance"]);
pose("duo-seated","Two people · seated discussion",pair(V(BENT,AR,SIT,SIT),V(AR,BENT,SIT,SIT),145,60),"",["duo","sitting"]);
pose("duo-spar","Two people · sparring",pair(V(GUARD,GUARD,FORWARD,BACK,{hands:["fist","fist"]}),V(REACH,GUARD,FORWARD,BACK,{hands:["fist","fist"]}),128,85),"",["duo","boxing"]);
pose("duo-walking","Two people · walking together",[{...V(AR,BENT,FORWARD,BACK),offset:[-114,0]},{...V(BENT,AR,BACK,FORWARD),offset:[114,0]}],"",["duo","walking"]);
pose("duo-assist","Two people · helping someone up",pair(V(REACH,BENT,FORWARD,LR,{up:[0,-1,.55],hands:["grasp","relaxed"]}),V(RAISE,AR,A([.1,.15,1],[0,1,0]),KNEEL,{hands:["grasp","relaxed"]}),110,75),"",["duo","help"]);
pose("duo-hug","Two people · embracing",pair(V(A([.5,.3,1],[-.6,.12,1]),A([.5,.3,1],[-.6,.12,1]),LR,LR,{hands:["open","open"]}),V(A([.5,.3,1],[-.6,.12,1]),A([.5,.3,1],[-.6,.12,1]),LR,LR,{hands:["open","open"]}),75,90),"",["couple","hug"]);

registerSpecialtyPoses({section,pose,V,A,D,U,F,B,O,I,AR,LR,SIDE,RAISE,REACH,BENT,HIP,SIT,KNEEL,GUARD,WIDE,FORWARD,BACK,CROUCH,FLEX,pair});

const activityStart=definitions.length;
registerActivityPoses({section,pose,V,A,D,U,F,B,O,I,AR,LR,SIDE,RAISE,REACH,BENT,HIP,SIT,KNEEL,GUARD,WIDE,FORWARD,BACK,CROUCH,FLEX,pair});
const activityDefinitions=definitions.splice(activityStart);

export function extendedRecords(groundPose){
  return [...definitions.map(({configs,...record})=>({...record,make:()=>makePose(configs.map(c=>({...c})),record.name,groundPose)})),...partnerRecords({skeleton,rotate,A,V,D,U,F,B,O,I,AR,LR,SIT,KNEEL,RAISE,HIP,REACH,FORWARD,BACK,CROUCH}),...activityDefinitions.map(({configs,...record})=>({...record,make:()=>makePose(configs.map(c=>({...c})),record.name,groundPose)}))];
}

// Independently authored 3D artist references, using common yoga asanas,
// partner-acrobatics vocabulary and adult fashion/editorial posing concepts.
// No reference photographs, proprietary pose data or illustrations are included.
export function registerSpecialtyPoses({section,pose,V,A,D,U,F,B,O,I,AR,LR,SIDE,RAISE,REACH,BENT,HIP,SIT,KNEEL,GUARD,WIDE,FORWARD,BACK,CROUCH,FLEX,pair}){
  const prayer=A([.3,.82,.22],[-.65,-1,.38]);
  const overheadPrayer=A([.34,-1,0],[-.48,-1,.03]);
  const flatReach=A([.1,.13,1],[0,.03,1]);
  const floorLeg=A([.05,.05,1],[0,.06,1]);
  const foldedLeg=A([.72,.05,.70],[-.9,.05,.25]);
  const lowLunge=A([.07,-.15,1],[0,1,-.08]);
  const extendedBack=A([.07,.7,-1],[0,.55,-1]);
  const hipGrip=A([.70,1,.05],[-1,.35,.08]);
  const sideArch=A([.7,-.85,.13],[-.25,-1,.15]);
  const pointFoot=["flat","pointed"];
  const open=["open","open"],relaxed=["relaxed","relaxed"];
  const poseY=(id,name,c,description,tags=[],preview=[40,18])=>pose("yoga-"+id,"Yoga · "+name,c,description,["yoga",...tags],preview);
  section("Fitness & yoga");
  poseY("chair","Chair / Utkatasana",V(A([.15,-.9,.35],[0,-1,.2]),A([.15,-.9,.35],[0,-1,.2]),A([.08,.56,1],[0,1,-.65]),A([.08,.56,1],[0,1,-.65]),{up:[0,-1,.35],hands:open}),"Parallel bent knees with lifted arms and an inclined torso.",["standing","strength"]);
  poseY("crescent","High crescent lunge",V(overheadPrayer,overheadPrayer,lowLunge,extendedBack,{up:[0,-1,-.14],hands:open,feet:["flat","tiptoe"]}),"Long staggered lunge, rear heel lifted and hands overhead.",["standing","lunge"]);
  poseY("crescent-knee","Low crescent lunge",V(RAISE,RAISE,lowLunge,KNEEL,{up:[0,-1,-.34],head:[0,-1,-.25],hands:open,feet:["flat","pointed"]}),"Kneeling lunge with a lifted chest and overhead arms.",["kneeling","backbend"]);
  poseY("goddess","Goddess / Utkata Konasana",V(FLEX,FLEX,A([.9,.44,.28],[-.45,1,.08]),A([.9,.44,.28],[-.45,1,.08]),{hands:open,feet:["outward","outward"]}),"Wide open squat with bent elbows and outward-facing feet.",["standing","squat"]);
  poseY("forward-fold","Standing forward fold",V(A([.08,1,.12],D),A([.08,1,.12],D),LR,LR,{up:[0,.95,.6],head:[0,1,.12],hands:open,armTargets:{right:[10,[0,-.045,.015]],left:[13,[0,-.045,.015]]}}),"Hips folded and hands directed near the ankles.",["standing","forward bend"],[60,10]);
  poseY("half-moon","Half moon / Ardha Chandrasana",V(A([.12,1,0],D),A([.18,-1,0],U),LR,A([0,0,-1],B),{up:[-.15,-.08,1],twist:76,head:[.45,-1,.2],hands:open,feet:pointFoot}),"Single supporting leg, rear leg extended and arms split vertically.",["balance","standing"],[55,18]);
  poseY("eagle","Eagle / Garudasana",V(A([-.2,.28,1],[-.55,-1,.18]),A([-.45,.2,1],[-.65,-1,.22]),A([-.15,.6,1],[.28,1,-.2]),A([-.73,.53,1],[-.7,.45,-1]),{up:[0,-1,.12],hands:open,feet:pointFoot}),"Crossed limbs, wrapped arms and a single bent supporting leg.",["balance","standing"]);
  poseY("mountain","Mountain / Tadasana",V(A([.06,1,-.04],[.03,1,.01]),A([.06,1,-.04],[.03,1,.01]),A([-.12,1,0],D),A([-.12,1,0],D),{hands:open,face:"calmness"}),"Tall neutral alignment with palms open beside the body.",["standing","neutral"],[18,8]);
  poseY("side-angle","Extended side angle",V(A([.35,.8,.05],[.2,1,.05]),A([.55,-.85,.12],[-.2,-1,.03]),A([.85,.43,.15],[-.28,1,0]),A([.9,1,0],O),{up:[-.7,-.55,0],head:[-.35,-1,0],hands:open,feet:["outward","outward"]}),"Bent side lunge with diagonal torso and upper arm.",["standing","side bend"]);
  poseY("dancer","Dancer / Natarajasana",V(flatReach,A([.28,.2,-1],[0,-.2,-1]),LR,A([.06,.25,-1],[0,-1,-.25]),{up:[0,-1,.26],hands:["open","grasp"],feet:pointFoot,armTargets:{left:[13,[0,-.035,.035]]}}),"Upright single-leg balance with rear foot reached by the same-side hand.",["balance","backbend"],[55,12]);
  poseY("bound-angle","Bound angle / Butterfly",V(A([.12,.8,.6],[-.05,.1,1]),A([.12,.8,.6],[-.05,.1,1]),A([.88,.08,.56],[-1,.04,.08]),A([.88,.08,.56],[-1,.04,.08]),{hands:["grasp","grasp"],feet:["outward","outward"],armTargets:{right:[10,[0,-.035,-.01]],left:[13,[0,-.035,-.01]]}}),"Seated open knees with the soles drawn toward each other.",["seated","hip opening"],[30,25]);
  poseY("head-knee","Seated head-to-knee",V(flatReach,flatReach,floorLeg,foldedLeg,{up:[0,-.35,1],head:[0,.2,1],hands:open,feet:["toes_up","outward"],armTargets:{right:[10,[0,-.025,-.03]],left:[10,[.02,-.025,-.03]]}}),"One leg long, other tucked, torso reaching along the long leg.",["seated","forward bend"],[47,23]);
  poseY("staff","Staff / Dandasana",V(A([.25,1,0],[.12,1,0]),A([.25,1,0],[.12,1,0]),floorLeg,floorLeg,{hands:open,feet:["toes_up","toes_up"]}),"Seated upright, parallel extended legs and arms directed to the floor.",["seated","posture"],[43,17]);
  poseY("spinal-twist","Seated spinal twist",V(A([-.05,.8,.5],[-.7,-.4,.15]),A([.45,.65,-.45],[.1,1,-.35]),A([-.35,-.65,1],[.55,1,.05]),foldedLeg,{twist:-52,head:[-.3,-1,0],hands:open}),"One bent crossing knee with a rotated upper body and a rear support arm.",["seated","twisting"]);
  poseY("child","Child's pose / Balasana",V(flatReach,flatReach,A([.12,.44,1],[0,.05,-1]),A([.12,.44,1],[0,.05,-1]),{up:[0,.08,1],head:[0,.65,1],hands:open,feet:["pointed","pointed"]}),"Kneeling fold with hips back and both arms forward.",["kneeling","restorative"],[50,25]);
  poseY("sphinx","Sphinx",V(A([.1,1,.05],[0,0,1]),A([.1,1,.05],[0,0,1]),A(B,B),A(B,B),{up:[0,-.5,1],head:[0,-1,.17],hands:open,feet:["pointed","pointed"]}),"Prone extended legs with the upper body lifted over the forearms.",["prone","backbend"],[49,18]);
  poseY("locust","Locust / Salabhasana",V(A([.25,1,-.12],[.1,1,-.12]),A([.25,1,-.12],[.1,1,-.12]),A([.04,1,-.25],[0,1,-.2]),A([.04,1,-.25],[0,1,-.2]),{up:[0,-1,-.32],rotate:[-90,0,0],head:[0,-1,-.35],hands:open,feet:["pointed","pointed"]}),"Prone body line with legs and chest lifted and arms trailing.",["prone","backbend"],[52,20]);
  poseY("camel","Camel / Ustrasana",V(A([.15,1,-.65],[0,.4,-1]),A([.15,1,-.65],[0,.4,-1]),KNEEL,KNEEL,{up:[0,-.62,-1],head:[0,-.25,-1],hands:["grasp","grasp"],feet:["pointed","pointed"],armTargets:{right:[10,[0,-.04,0]],left:[13,[0,-.04,0]]}}),"Kneeling backbend with both hands reaching toward heels.",["kneeling","backbend"],[55,14]);
  poseY("dolphin","Dolphin",V(A([.08,1,.38],[.05,0,1]),A([.08,1,.38],[.05,0,1]),A([.04,1,-.70],[0,1,-.40]),A([.04,1,-.70],[0,1,-.40]),{up:[0,.9,1],head:[0,.8,.4],hands:open}),"Inverted pike with elbows low and forearms extended.",["forearm support","inversion"],[65,20]);
  poseY("cat","Cat stretch / Marjaryasana",V(A([.09,1,.06],[0,1,.04]),A([.09,1,.06],[0,1,.04]),A([.05,1,.04],[0,.02,-1]),A([.05,1,.04],[0,.02,-1]),{up:[0,-.18,1],head:[0,.78,.28],hands:open,feet:["pointed","pointed"]}),"Hands and knees with tucked head and lifted back silhouette.",["tabletop","mobility"],[50,20]);

  section("Acrobatics & balance");
  const ac=(id,name,c,description,tags=[],preview=[36,16])=>pose("acro-"+id,name,c,description,["acro","balance",...tags],preview);
  const inverse={rotate:[180,0,0],hands:open,feet:["pointed","pointed"]};
  ac("forearm-stand","Forearm stand",V(A([.15,-1,0],[0,0,-1]),A([.15,-1,0],[0,0,-1]),LR,LR,inverse),"Inverted body with bent forearms and extended legs.",["solo","inversion"],[48,18]);
  ac("stag","Stag handstand",V(RAISE,RAISE,A([.06,1,.14],[0,.2,-1]),A([.10,.7,-.7],[0,1,-.05]),inverse),"Handstand with one flexed leg and one backward sweep.",["solo","handstand"],[48,15]);
  ac("tuck","Tuck handstand",V(RAISE,RAISE,A([.12,.25,1],[0,-.8,-.4]),A([.12,.25,1],[0,-.8,-.4]),inverse),"Inverted hands-to-floor balance with both knees tucked.",["solo","handstand"],[55,18]);
  ac("one-hand","One-hand balance",V(RAISE,A([.95,-.1,.1],O),A([.8,.5,.1],[.45,1,0]),A([.12,1,-.12],D),{...inverse,up:[-.12,-1,0]}),"Asymmetric one-arm handstand silhouette with counterbalancing free arm.",["solo","handstand"]);
  ac("tripod","Tripod head balance",V(A([.7,-.2,.3],[0,-1,0]),A([.7,-.2,.3],[0,-1,0]),LR,A([.21,1,.1],D),inverse),"Head-low inversion with bent arms positioned as a stabilizing tripod.",["solo","inversion"],[43,10]);
  ac("shoulder-stand","Shoulder stand",V(A([.2,1,.05],[-.1,-.25,-1]),A([.2,1,.05],[-.1,-.25,-1]),LR,LR,{rotate:[165,0,0],feet:["pointed","pointed"],hands:open}),"Inverted elongated legs, bent elbows and hands near the back.",["solo","inversion"],[53,18]);
  ac("crow","Crow arm balance",V(A([.25,1,.2],[0,1,.15]),A([.25,1,.2],[0,1,.15]),A([.45,-.58,1],[0,.06,-1]),A([.45,-.58,1],[0,.06,-1]),{up:[0,-.38,1],head:[0,-.4,1],hands:open,feet:["pointed","pointed"]}),"Compact arm-supported tuck with knees lifted alongside the upper arms.",["solo","arm balance"],[51,23]);
  ac("elbow-lever","Elbow lever",V(A([.16,1,.05],[-.05,.15,1]),A([.16,1,.05],[-.05,.15,1]),A(B,B),A(B,B),{up:[0,-.08,1],head:[0,-.5,1],hands:open,feet:["pointed","pointed"]}),"Horizontal body lever over bent arms, pointed feet trailing.",["solo","arm balance"],[55,20]);
  ac("cartwheel","Cartwheel midpoint",V(RAISE,RAISE,A(O,O),A([.85,.25,0],O),{...inverse,rotate:[180,0,-27]}),"Split-leg inversion in a diagonal cartwheel phase.",["solo","dynamic"],[25,12]);

  const BK="pose_keypoints_2d",LH="hand_left_keypoints_2d",RH="hand_right_keypoints_2d",LF="foot_left_keypoints_2d",RF="foot_right_keypoints_2d";
  // Group placement anchors are explicit; no one is independently re-grounded
  // after assembly. Contact pairs use midpoints where two anchors are available.
  const scene=(a,b,contacts,lift=false)=>[a,{...b,assembly:{contacts,lift}}];
  const palms=[[RH,9,RH,9],[LH,9,LH,9]];
  const feetHip=[[RF,0,BK,8],[LF,0,BK,11]];
  const baseUp=V(A(F,F),A(F,F),A(F,F),A(F,F),{rotate:[90,0,0],hands:open,feet:["flat","flat"]});
  const baseArms=V(A(F,F),A(F,F),A([.1,1,0],D),A([.1,1,0],D),{rotate:[90,0,0],hands:open});
  ac("partner-bird","Acro duo · front bird",scene(baseUp,V(SIDE,SIDE,LR,LR,{rotate:[-90,0,0],hands:open,feet:["pointed","pointed"]}),feetHip,true),"Supine base supports a horizontal flyer at the pelvis.",["partner","lift","front bird"],[55,26]);
  ac("partner-throne","Acro duo · seated throne",scene(baseUp,V(A([.6,.6,0],O),A([.6,.6,0],O),SIT,SIT,{hands:open,feet:["pointed","pointed"]}),feetHip,true),"Seated flyer above the extended legs of a floor-based partner.",["partner","lift","throne"],[45,20]);
  ac("partner-flying-star","Acro duo · flying star",scene(baseUp,V(SIDE,SIDE,A([.64,.8,0],O),A([.64,.8,0],O),{rotate:[-90,0,0],hands:open,feet:["pointed","pointed"]}),feetHip,true),"Horizontal flyer with open arms and spread legs, supported at both hips.",["partner","lift","star"],[44,33]);
  ac("partner-back-fly","Acro duo · supported back float",scene(baseUp,V(A([.55,-.7,0],U),A([.55,-.7,0],U),A([.05,.9,.16],D),A([.05,.9,.16],D),{rotate:[90,0,0],hands:open,feet:["pointed","pointed"]}),feetHip,true),"Supine flyer with open overhead arms resting above a supine base.",["partner","lift","back float"],[50,26]);
  // One contact for each opposing pair of open hands, e.g. partner tree.
  const treeR=V(SIDE,overheadPrayer,LR,A([.85,-.22,.13],[-1,.65,.1]),{feet:pointFoot,hands:open});
  const treeL=V(overheadPrayer,SIDE,A([.85,-.22,.13],[-1,.65,.1]),LR,{feet:["pointed","flat"],hands:open});
  ac("partner-tree","Acro duo · linked trees",scene(treeL,treeR,[[LH,9,RH,9]],false),"Side-by-side mirror balance joined through the inside hands.",["partner","standing"],[24,12]);
  const boatA=V(flatReach,flatReach,A([.07,-.55,1],[0,-.25,1]),A([.07,-.55,1],[0,-.25,1]),{up:[0,-1,-.5],hands:open,feet:["pointed","pointed"],rotate:[0,90,0]});
  const boatB={...boatA,rotate:[0,-90,0]};
  ac("partner-boat","Acro duo · double boat",scene(boatA,boatB,[[RF,0,LF,0],[LF,0,RF,0]],false),"Facing seated balance with lifted feet meeting in the center.",["partner","seated","boat"],[30,20]);
  const squatHold=V(A([.1,.14,1],F),A([.1,.14,1],F),A([.16,.5,1],[0,1,-.33]),A([.16,.5,1],[0,1,-.33]),{up:[0,-1,-.5],hands:["grasp","grasp"],rotate:[0,90,0]});
  ac("partner-counterbalance","Acro duo · counterbalance squat",scene(squatHold,{...squatHold,rotate:[0,-90,0]},[[RH,9,LH,9],[LH,9,RH,9]],false),"Facing squats with opposing body weight and joined hands.",["partner","counterbalance"],[24,16]);
  const leanHalf=V(flatReach,flatReach,WIDE,WIDE,{up:[0,-.08,1],head:[0,-.55,1],hands:["grasp","grasp"],rotate:[0,90,0]});
  ac("partner-hinge","Acro duo · shared forward hinge",scene(leanHalf,{...leanHalf,rotate:[0,-90,0]},[[RH,9,LH,9],[LH,9,RH,9]],false),"Facing partners hinge forward in matching lines and meet hands.",["partner","standing","stretch"],[32,18]);
  const seatedHold=V(A([.1,.2,1],F),A([.1,.2,1],F),foldedLeg,foldedLeg,{hands:["grasp","grasp"],rotate:[0,90,0]});
  ac("partner-seated","Acro duo · seated linked stretch",scene(seatedHold,{...seatedHold,rotate:[0,-90,0]},[[RH,9,LH,9],[LH,9,RH,9]],false),"Two seated partners face each other with arms joined at chest height.",["partner","seated"],[32,24]);

  section("Fashion & portraits");
  const fashion=(id,name,c,description,tags=[],preview=[28,10])=>pose("fashion-"+id,name,c,description,["fashion","editorial",...tags],preview);
  const softHip=A([.58,.9,.08],[-.75,.4,.15]);
  const hairSweep=A([.8,-.35,.12],[-.55,-1,-.12]);
  const faceFrame=A([.55,.65,.3],[-.4,-1,.38]);
  const rearArm=A([.30,1,-.40],[.08,.7,-.32]);
  fashion("runway-stop","Runway · final stance",V(hipGrip,AR,A([-.21,1,.42],D),LR,{up:[.12,-1,0],hipYaw:-18,twist:22,head:[-.12,-1,0]}),"Cross-front step, weight shift and one hand at the waist.",["standing","runway"]);
  fashion("runway-turn","Runway · pivot turn",V(rearArm,A([.54,.9,.10],O),FORWARD,A([-.23,1,-.65],[0,1,-.1]),{hipYaw:35,twist:-31,head:[.2,-1,0],rotate:[0,26,0],feet:["flat","tiptoe"]}),"Turning walk silhouette with rear heel lifted and head counterturned.",["runway","movement"]);
  fashion("couture-sleeves","Couture · display sleeves",V(A(O,[.6,-.6,.15]),A([.9,.3,0],[.5,.1,.4]),WIDE,LR,{twist:14,head:[-.2,-1,.1],hands:open}),"Asymmetric open arms display garment silhouette and sleeve length.",["standing","couture"]);
  fashion("jacket-adjust","Tailored jacket · adjusting cuff",V(A([.3,.95,.12],[-.22,-.28,1]),A([.15,.85,.35],[-.8,-.05,.45]),LR,LR,{twist:12,head:[0,-1,.35],hands:["pinch","grasp"]}),"Hands meet near the cuff in a composed tailored portrait.",["standing","tailoring"]);
  fashion("collar-turn","Tailored · turned collar",V(faceFrame,rearArm,LR,FORWARD,{twist:-25,head:[.2,-1,.05],hands:["pinch","relaxed"],rotate:[0,-24,0]}),"Three-quarter stance with one hand raised toward the collar.",["standing","tailoring"]);
  fashion("coat-swing","Coat swing · walking",V(A([.58,.6,-.55],O),A([.24,1,.55],[.04,.3,1]),FORWARD,BACK,{twist:24,hipYaw:14,hands:["open","relaxed"]}),"Broad rear arm, forward stride and rotated shoulders for moving fabric.",["movement","street style"]);
  fashion("hands-pockets","Street style · asymmetric pockets",V(A([.35,1,.15],[-.5,.5,.2]),softHip,LR,A([.22,1,.18],[-.16,1,.25]),{up:[.1,-1,.1],head:[-.18,-1,-.1],hands:["grasp","relaxed"]}),"Relaxed weight shift with one hand close to a trouser pocket.",["standing","street style"]);
  fashion("bag-shoulder","Accessory · shoulder bag",V(A([.38,.8,-.12],[-.28,-1,.4]),rearArm,LR,FORWARD,{hipYaw:-13,head:[.18,-1,.1],hands:["grasp","relaxed"]}),"One hand raised at the shoulder for a bag strap.",["standing","accessories"]);
  fashion("hat-brim","Accessory · adjusting hat",V(A([.85,-.5,.25],[-.65,-1,.15]),softHip,A([-.1,1,.08],D),LR,{head:[0,-1,.24],hands:["pinch","relaxed"]}),"Elevated elbow and fingers near the hat brim.",["standing","accessories"]);
  fashion("glasses","Accessory · adjusting glasses",V(A([.35,.7,.45],[-.24,-1,.36]),AR,LR,LR,{twist:15,head:[-.12,-1,.05],hands:["pinch","relaxed"]}),"Gentle eyeglass adjustment in a three-quarter portrait stance.",["standing","accessories"]);
  fashion("profile","Portrait · strong profile",V(rearArm,rearArm,A([.03,1,.14],D),A([.02,1,-.22],D),{rotate:[0,87,0],head:[0,-1,-.22],up:[0,-1,-.1]}),"Long neck, shoulders back and a clear side profile.",["standing","profile"],[5,8]);
  fashion("frame-face","Beauty portrait · face frame",V(faceFrame,A([.88,-.25,.25],[-.62,-1,.15]),LR,LR,{head:[-.1,-1,.05],hands:open,face:"aesthetic_appreciation"}),"Asymmetric face-framing hands with soft head tilt.",["beauty","portrait"]);
  fashion("arms-sculpture","Editorial · angular arms",V(A([1,-.1,.1],[.1,-1,.1]),A([.85,.55,.2],[-1,-.12,.35]),A([.52,1,0],D),LR,{up:[-.25,-1,0],twist:16,hands:open}),"Strong triangular arm lines and an off-center standing silhouette.",["standing","editorial"]);
  fashion("wall-shoulder","Studio · shoulder against wall",V(A([.3,1,-.15],[-.08,1,.05]),softHip,LR,A([.36,1,.18],[-.22,1,-.12]),{up:[-.24,-1,-.05],rotate:[0,-18,0],head:[.12,-1,0]}),"Relaxed diagonal line, one shoulder leaning and one knee softened.",["standing","wall"]);
  fashion("chair-model","Chair · model seated tall",V(A([.22,1,.1],[0,.3,.85]),faceFrame,A([.1,.05,1],[0,1,.3]),A([-.27,.04,1],[.25,1,.05]),{head:[-.1,-1,.02],hands:relaxed}),"Tall seated posture, crossing knee and a face-framing hand.",["seated","chair"]);
  fashion("chair-back","Chair · turned backrest",V(A([.15,.32,1],[.12,-.2,.85]),A([.10,.4,1],[-.22,.02,1]),A([.45,.05,1],[.14,1,.05]),A([.45,.05,1],[.14,1,.05]),{up:[0,-1,.24],twist:21,head:[.15,-1,0],hands:relaxed}),"Forward-facing seated pose with forearms resting over an imagined backrest.",["seated","chair"]);
  fashion("stool","Stool · asymmetrical sit",V(A([.20,.95,.2],[0,.26,.9]),softHip,SIT,A([.24,.84,.35],[.02,1,.18]),{up:[-.08,-1,.04],feet:["flat","pointed"]}),"One knee bent on a stool, other leg long and grounded.",["seated","studio"]);
  fashion("floor-editorial","Floor · sculptural sit",V(A([.42,.85,-.35],[.1,1,-.4]),A([.26,.9,.2],[0,.25,1]),A([.5,.08,1],[.08,.05,1]),A([.05,-.65,1],[.02,1,-.08]),{up:[-.25,-1,-.2],feet:["pointed","flat"],hands:open}),"Side support arm, one extended leg and one bent knee.",["seated","floor"]);
  fashion("kneeling-couture","Couture · kneeling silhouette",V(A([.65,.85,.12],O),A([.32,-1,.15],[-.28,-1,.15]),KNEEL,A([.44,.2,1],[.1,1,.05]),{up:[-.14,-1,-.25],head:[0,-1,-.12],hands:open,feet:["pointed","flat"]}),"Asymmetrical kneel with raised arm and long diagonal garment line.",["kneeling","editorial"]);
  fashion("recline-editorial","Editorial · reclining profile",V(A([.72,.5,.1],[0,-1,.24]),A([.3,1,0],[.1,1,.1]),A([.07,1,.11],D),A([.28,.8,.4],[0,.95,-.12]),{rotate:[0,0,69],up:[-.1,-1,0],head:[.2,-1,.04],hands:relaxed,feet:["pointed","pointed"]}),"Side reclining pose with long diagonal legs and bent support arm.",["reclining","editorial"],[30,25]);

  // Adult glamour, pin-up and boudoir photography silhouettes. No explicit
  // sexual acts, nudity, third-party imagery or copied reference poses.
  section("Sexy poses");
  const glam=(id,name,c,description,tags=[],preview=[30,12])=>pose("glamour-"+id,name,{face:"romance",...c},description,["adult","glamour","boudoir","portrait",...tags],preview);
  const glamHip=A([.72,.85,.03],[-.95,.32,.13]);
  const neckHand=A([.55,.72,.15],[-.48,-1,.3]);
  const overhead=A([.7,-.6,.1],[-.48,-.9,.07]);
  const thighHand=A([.14,1,.15],[.02,1,.04]);
  const crossLeg=A([-.32,1,.43],[.06,1,.05]);
  const bentToe=A([.22,.92,.35],[-.05,.8,-.36]);
  const highKnee=A([.16,-.7,1],[.03,1,.08]);
  // Standing and wall-based silhouettes.
  glam("01","Glamour · S-curve stance",V(glamHip,thighHand,crossLeg,LR,{up:[.17,-1,0],hipYaw:-18,twist:22,head:[-.14,-1,.05]}),"Weight on one leg, cross-front knee and a soft waist curve.",["standing","full body"]);
  glam("02","Glamour · one heel lifted",V(neckHand,glamHip,LR,bentToe,{up:[-.12,-1,-.1],hipYaw:18,head:[.17,-1,-.05],feet:["flat","tiptoe"]}),"Neck-framing hand, long supporting leg and lifted rear heel.",["standing"]);
  glam("03","Glamour · high arm arch",V(sideArch,glamHip,LR,A([.48,1,.17],[.15,1,-.05]),{up:[-.25,-1,-.16],head:[-.1,-1,-.1],feet:pointFoot}),"One overhead arm and one at the waist, creating a long curved silhouette.",["standing"]);
  glam("04","Glamour · both hands in hair",V(overhead,overhead,crossLeg,LR,{head:[0,-1,-.3],up:[.06,-1,-.18],hipYaw:10,hands:open}),"Elbows raised and hands near the head, chin gently lifted.",["standing","beauty"]);
  glam("05","Glamour · soft shoulder glance",V(rearArm,thighHand,A([.04,1,.15],D),crossLeg,{hipYaw:27,twist:-38,head:[-.3,-1,0],rotate:[0,45,0]}),"Three-quarter rear pose with the head angled back over the shoulder.",["standing","over shoulder"],[20,10]);
  glam("06","Glamour · hands behind neck",V(A([.85,-.45,-.05],[-.65,-.8,-.5]),A([.85,-.45,-.05],[-.65,-.8,-.5]),LR,A([.3,1,.2],[-.08,1,.02]),{up:[0,-1,-.15],head:[.15,-1,.14],hands:relaxed}),"Open elbows, hands placed behind the neck and asymmetric hips.",["standing"]);
  glam("07","Glamour · elegant side profile",V(thighHand,neckHand,crossLeg,LR,{rotate:[0,82,0],up:[0,-1,-.12],head:[0,-1,-.22],feet:["tiptoe","flat"]}),"Tiptoe profile with one hand lightly raised toward the jaw.",["standing","profile"],[7,10]);
  glam("08","Glamour · crossed ankles",V(A([.25,1,.1],[-.18,.75,.22]),A([.25,1,.1],[-.18,.75,.22]),A([-.25,1,.18],[-.16,1,.04]),A([-.25,1,-.12],[-.16,1,.04]),{up:[.08,-1,0],head:[-.2,-1,.12],face:"smile"}),"Both arms soft and low, ankles crossed in a poised portrait line.",["standing","pin up"]);
  glam("09","Wall · one arm overhead",V(overhead,thighHand,LR,A([.05,.65,-.7],[.02,.55,1]),{up:[-.12,-1,-.24],head:[-.12,-1,.06],feet:["flat","pointed"]}),"Leaning shoulder line with one arm high and free knee bent backward.",["standing","wall"]);
  glam("10","Wall · forward lean",V(A([.35,.4,1],[.05,.45,1]),A([.35,.4,1],[.05,.45,1]),A([.04,1,.15],D),BACK,{up:[0,-1,.5],head:[-.12,-1,.18],hands:open,feet:["flat","tiptoe"]}),"Forward diagonal stance with open palms toward an imagined wall.",["standing","wall"],[57,10]);
  glam("11","Wall · hip lean and glance",V(A([.65,.8,0],[.15,.5,0]),neckHand,LR,crossLeg,{up:[-.28,-1,.02],head:[.2,-1,.12],hipYaw:-17}),"Side lean, crossed front leg and soft hand near the collarbone.",["standing","wall"]);
  glam("12","Wall · crossed wrists high",V(A([.28,-1,.20],[-.4,-1,.1]),A([.3,-1,.2],[-.5,-1,.1]),A([.12,1,0],D),bentToe,{up:[.08,-1,-.22],head:[0,-1,-.19],hands:relaxed,feet:["flat","tiptoe"]}),"Raised converging arms and a lightly bent free leg.",["standing","wall"]);
  // Chair and stool portraits.
  glam("13","Chair · crossed-leg portrait",V(neckHand,A([.18,1,.2],[0,.25,1]),A([-.45,.03,1],[.4,1,.15]),SIT,{up:[.12,-1,-.06],head:[-.2,-1,0],feet:["pointed","pointed"]}),"Crossed seated knees, one hand framing the neck.",["seated","chair"]);
  glam("14","Chair · side-saddle",V(A([.38,.9,-.35],[.2,1,-.2]),glamHip,A([-.45,.06,1],[-.48,.95,.1]),A([.5,.06,1],[.48,.95,.1]),{hipYaw:25,twist:-32,head:[.18,-1,.12],feet:["pointed","pointed"]}),"Turned hips and angled legs with a rear bracing arm.",["seated","chair"]);
  glam("15","Chair · lean over knee",V(A([.15,1,.2],[.02,-.35,1]),faceFrame,SIT,A([-.18,.05,1],[.02,1,.1]),{up:[0,-1,.47],head:[.17,-1,.08],hands:relaxed}),"Torso leans forward, elbow close to knee and one hand near the chin.",["seated","chair"]);
  glam("16","Chair · backward stretch",V(overhead,A([.35,.85,-.65],[.15,1,-.1]),SIT,A([.32,.82,.45],D),{up:[0,-1,-.55],head:[0,-1,-.28],feet:["flat","pointed"]}),"One arm high, reclining chest and an extended second leg.",["seated","chair"]);
  glam("17","Stool · pointed foot",V(softHip,A([.55,-.3,.15],[-.3,-.8,.2]),A([.12,.12,1],[.08,1,.05]),A([.18,1,.2],[.05,1,.3]),{up:[-.15,-1,-.1],head:[.13,-1,0],feet:["flat","pointed"]}),"High-seat portrait with one lowered toe and one raised arm.",["seated","stool"]);
  glam("18","Stool · turned shoulders",V(A([.14,1,.15],[-.3,.25,.8]),overhead,A([-.27,.17,1],[.13,1,.15]),A([.14,.65,.65],[.02,1,.2]),{hipYaw:-24,twist:37,head:[-.2,-1,.04],feet:["pointed","pointed"]}),"One knee bent and upper shoulders turned opposite the hips.",["seated","stool"]);
  // Floor, kneeling and reclining portraits.
  glam("19","Floor · one knee raised",V(A([.4,.9,-.45],[.12,1,-.25]),neckHand,highKnee,A([.53,.1,1],[-.6,.08,.15]),{up:[-.21,-1,-.17],head:[.22,-1,.05],hands:relaxed}),"Relaxed floor sit with a high knee and gentle face-framing hand.",["seated","floor"]);
  glam("20","Floor · mermaid sit",V(A([.42,.88,-.12],[.2,1,-.12]),overhead,A([.76,.04,.63],[-.35,.06,-1]),A([-.57,.05,.83],[-.88,.05,-.2]),{up:[-.24,-1,0],twist:18,feet:["pointed","pointed"],hands:relaxed}),"Both bent legs sweep toward one side with one arm overhead.",["seated","floor"],[36,23]);
  glam("21","Floor · long leg diagonal",V(A([.4,1,-.25],[.12,.7,-.32]),glamHip,A([.2,.04,1],[.05,.05,1]),highKnee,{up:[-.2,-1,-.32],hipYaw:12,feet:["pointed","flat"]}),"Long extended leg, bent opposite knee and a bracing arm.",["seated","floor"]);
  glam("22","Floor · arms behind for support",V(A([.35,1,-.5],[.15,1,-.4]),A([.35,1,-.5],[.15,1,-.4]),A([.2,.05,1],[0,.05,1]),A([.2,-.25,1],[0,1,.05]),{up:[0,-.8,-.6],head:[0,-1,-.12],hands:open,feet:["pointed","flat"]}),"Reclining seated portrait supported by both hands behind the body.",["seated","floor"]);
  glam("23","Kneeling · portrait on heels",V(A([.10,1,.36],[.05,.6,.65]),A([.10,1,.36],[.05,.6,.65]),A([.06,.47,1],[0,.12,-1]),A([.06,.47,1],[0,.12,-1]),{up:[0,-1,-.1],head:[.17,-1,.04],feet:["pointed","pointed"],face:"smile"}),"Seated on heels with low relaxed hands and lifted shoulders.",["kneeling"]);
  glam("24","Kneeling · raised-arm silhouette",V(overhead,glamHip,KNEEL,KNEEL,{up:[.16,-1,-.25],hipYaw:14,head:[-.17,-1,-.12],feet:["pointed","pointed"]}),"Tall kneeling portrait with over-head arm and curved waist.",["kneeling"]);
  glam("25","Kneeling · one knee forward",V(neckHand,A([.18,.98,.18],[.07,.4,.9]),lowLunge,KNEEL,{up:[0,-1,-.18],head:[-.18,-1,0],feet:["flat","pointed"]}),"Staggered kneeling position with a long upper body line.",["kneeling"]);
  glam("26","Kneeling · shoulder look",V(rearArm,A([.22,.95,.3],[.08,.25,1]),A([.12,.68,1],[0,.08,-1]),KNEEL,{up:[-.16,-1,-.06],hipYaw:35,twist:-39,head:[.13,-1,.08],rotate:[0,38,0],feet:["pointed","pointed"]}),"Asymmetric kneeling pose with a rotated shoulder and head.",["kneeling","over shoulder"]);
  glam("27","Recline · side on elbow",V(A([.72,.55,.05],[.11,-1,.14]),neckHand,A([.03,1,.15],D),A([.12,.45,.9],[.02,1,.1]),{rotate:[0,0,76],head:[.15,-1,.04],feet:["pointed","pointed"]}),"Side recline with head supported by one bent arm and a flexed upper leg.",["reclining","side"],[25,24]);
  glam("28","Recline · long silhouette",V(A([.35,-1,.05],[-.22,-1,.12]),A([.25,1,.06],[.12,1,.15]),A([.07,1,.12],D),A([.08,1,-.14],D),{rotate:[90,0,0],head:[-.1,-1,-.12],feet:["pointed","pointed"]}),"Supine diagonal with one extended overhead arm and lengthened legs.",["reclining","supine"],[38,40]);
  glam("29","Recline · relaxed raised knees",V(neckHand,A([.33,-.9,.1],[.15,-1,.15]),A([.15,.63,1],[.02,.75,-.8]),A([.12,.42,1],[.02,.5,-1]),{rotate:[90,0,0],head:[.12,-1,.05],feet:["pointed","pointed"]}),"On the back with softly bent knees and asymmetrical arms.",["reclining","supine"],[43,40]);
  glam("30","Recline · prone portrait",V(A([.58,.8,.2],[-.38,-.7,.35]),A([.35,.92,.18],[.1,-.65,.4]),LR,A([.05,1,.1],[.05,.15,-1]),{rotate:[-90,0,0],head:[0,-1,-.4],hands:relaxed,feet:["pointed","pointed"]}),"Face-down portrait with elbows supporting the chest and one lifted heel.",["reclining","prone"],[40,35]);
  glam("31","Pin-up · side kick",V(A([.72,-.3,.2],[-.45,-1,.1]),softHip,LR,A([.48,.8,-.2],[0,-.25,-1]),{up:[-.12,-1,.1],feet:["flat","pointed"],face:"wink"}),"Playful bent rear leg and raised hand, classic pin-up silhouette.",["standing","pin up"]);
  glam("32","Pin-up · knees tucked sideways",V(A([.7,.85,-.15],[.25,1,-.15]),A([.82,-.4,.05],[-.6,-1,.1]),A([.48,.15,1],[-.6,.05,-.85]),A([.48,.02,1],[-.6,.05,-.95]),{up:[-.35,-1,-.1],head:[.2,-1,.12],feet:["pointed","pointed"],face:"smile"}),"Seated side tuck with one support arm and the other hand raised.",["seated","pin up"]);
}

// Original head-posture templates, expressed in degrees in the torso frame.
// Positive yaw = toward character's left; positive pitch = chin down;
// positive roll = tilt toward character's left shoulder.
// The three primary motion axes follow cervical kinematics. These are
// artistic posing choices, not clinical or individual range-of-motion limits.
// See PMID 11853078 (3-D head/neck motion) and PMID 12177547 (daily tasks).
export const HEAD_POSTURE_CATEGORIES=["Neutral","Side tilt","Forward / backward","Head turn","Combined"];
const H=(category,id,label,yaw=0,pitch=0,roll=0)=>Object.freeze({id,label,category,yaw,pitch,roll});
const HEAD=Object.freeze([
  H("Neutral","upright","Upright / face forward"),
  H("Side tilt","tilt_left_subtle","Tilt left · subtle",0,0,10),
  H("Side tilt","tilt_right_subtle","Tilt right · subtle",0,0,-10),
  H("Side tilt","left","Tilt left",0,0,20),
  H("Side tilt","right","Tilt right",0,0,-20),
  H("Side tilt","tilt_left_deep","Tilt left · deep",0,0,35),
  H("Side tilt","tilt_right_deep","Tilt right · deep",0,0,-35),
  H("Forward / backward","chin_down_subtle","Chin down · subtle",0,10),
  H("Forward / backward","chin_up_subtle","Chin up · subtle",0,-10),
  H("Forward / backward","down","Chin down",0,22),
  H("Forward / backward","up","Chin up",0,-22),
  H("Forward / backward","tilt_forward","Tilted forward",0,40),
  H("Forward / backward","tilt_backward","Tilted backward",0,-40),
  H("Head turn","turn_left_subtle","Turn left · subtle",15),
  H("Head turn","turn_right_subtle","Turn right · subtle",-15),
  H("Head turn","turn_left","Turn left · three-quarter",35),
  H("Head turn","turn_right","Turn right · three-quarter",-35),
  H("Head turn","profile_left","Look over left shoulder · near profile",70),
  H("Head turn","profile_right","Look over right shoulder · near profile",-70),
  H("Combined","turn_left_up","Turn left + look up",35,-22),
  H("Combined","turn_right_up","Turn right + look up",-35,-22),
  H("Combined","turn_left_down","Turn left + look down",35,22),
  H("Combined","turn_right_down","Turn right + look down",-35,22),
  H("Combined","turn_tilt_left","Turn + tilt left",35,0,15),
  H("Combined","turn_tilt_right","Turn + tilt right",-35,0,-15),
  H("Combined","tilt_left_down","Tilt left + chin down",0,18,20),
  H("Combined","tilt_right_down","Tilt right + chin down",0,18,-20),
  H("Combined","tilt_left_back","Tilt left + head back",0,-30,18),
  H("Combined","tilt_right_back","Tilt right + head back",0,-30,-18)
]);
export const headOptions=()=>HEAD;
export const headConfig=id=>HEAD.find(p=>p.id===id);

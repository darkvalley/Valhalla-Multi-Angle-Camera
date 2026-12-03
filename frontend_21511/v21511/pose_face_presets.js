// Original, editable facial-expression sketches; not a classifier or a
// scientifically unique mapping from emotion to facial geometry.
// Coordinates are ratios of face radius, y grows downward, and R/L refer
// to the subject. Negative lip-curve values lift the mouth corners.
// Each template is specified explicitly rather than aliasing another pose.
const defaults={
  eyes:[.13,.13],eyeWidth:[.24,.24],eyeSlope:[0,0],
  brow:[0,0],browInner:[0,0],browArch:[.07,.07],
  lip:[.49,.15,.07,0,0],gaze:[0,0],
};
const face=(id,label,category,config={})=>({id,label,category,config:{...defaults,...config}});
export const FACE_CATEGORIES=["Basics","Positive & connection","Attention & wonder","Social & desire","Distress & aversion","Quiet & reflective"];
export const FACIAL_EXPRESSIONS=[
  face("neutral","Neutral","Basics"),
  face("smile","Smile","Basics",{eyes:[.095,.095],brow:[-.08,-.08],lip:[.61,.16,.08,-.20,0]}),
  face("frown","Frown","Basics",{eyes:[.10,.10],brow:[.08,.08],browInner:[-.04,-.04],lip:[.42,.12,.04,.16,0]}),
  face("closed","Eyes closed","Basics",{eyes:[.018,.018],lip:[.49,.12,.05,0,0]}),
  face("wink","Right wink","Basics",{eyes:[.018,.13],brow:[.015,-.04],lip:[.53,.14,.06,-.10,.045]}),

  // The user's 27 requested emotion categories, all distinct editable templates.
  face("admiration","Admiration","Positive & connection",{eyes:[.16,.16],brow:[-.12,-.12],browArch:[.10,.10],lip:[.50,.14,.06,-.14,0],gaze:[0,-.32]}),
  face("adoration","Adoration","Positive & connection",{eyes:[.095,.095],brow:[-.07,-.07],browInner:[-.06,-.06],lip:[.53,.11,.025,-.18,0],gaze:[.07,-.13]}),
  face("aesthetic_appreciation","Aesthetic appreciation","Attention & wonder",{eyes:[.115,.115],brow:[-.06,-.025],browArch:[.10,.06],lip:[.46,.11,.025,-.08,.025],gaze:[0,-.44]}),
  face("amusement","Amusement","Positive & connection",{eyes:[.055,.075],brow:[-.025,-.12],lip:[.63,.19,.115,-.24,.07],gaze:[.20,0]}),
  // Legacy IDs angry and surprise are preserved; labels match the requested list.
  face("angry","Anger","Distress & aversion",{eyes:[.075,.075],brow:[.12,.12],browInner:[.105,.105],browArch:[.02,.02],lip:[.49,.08,.025,.06,0]}),
  face("anxiety","Anxiety","Distress & aversion",{eyes:[.17,.155],brow:[-.035,-.025],browInner:[-.13,-.11],lip:[.47,.085,.028,.12,.035],gaze:[.45,-.20]}),
  face("awe","Awe","Attention & wonder",{eyes:[.19,.19],brow:[-.22,-.22],browArch:[.115,.115],lip:[.30,.27,.19,-.01,0],gaze:[0,-.55]}),
  face("awkwardness","Awkwardness","Social & desire",{eyes:[.105,.085],brow:[-.13,.035],browInner:[-.035,.045],lip:[.49,.085,.027,-.03,.095],gaze:[.57,.22]}),
  face("boredom","Boredom","Quiet & reflective",{eyes:[.043,.05],brow:[.045,.04],browArch:[.025,.025],lip:[.40,.10,.03,.095,.005],gaze:[.40,.42]}),
  face("calmness","Calmness","Quiet & reflective",{eyes:[.075,.075],brow:[0,0],browArch:[.055,.055],lip:[.47,.11,.025,-.065,0],gaze:[0,.12]}),
  face("confusion","Confusion","Distress & aversion",{eyes:[.13,.08],eyeSlope:[-.015,.025],brow:[-.17,.095],browInner:[-.05,.07],lip:[.43,.10,.04,.04,.085],gaze:[-.45,-.1]}),
  face("craving","Craving","Social & desire",{eyes:[.125,.125],brow:[-.08,-.06],browInner:[-.06,-.06],lip:[.33,.16,.09,-.02,.015],gaze:[.08,.38]}),
  face("disgust","Disgust","Distress & aversion",{eyes:[.057,.091],eyeSlope:[-.035,.025],brow:[.055,.10],browInner:[.06,.08],lip:[.46,.115,.045,.12,-.10],gaze:[-.35,0]}),
  face("empathic_pain","Empathic pain","Distress & aversion",{eyes:[.07,.08],brow:[-.04,-.04],browInner:[-.16,-.16],lip:[.40,.15,.055,.18,.025],gaze:[0,.32]}),
  face("entrancement","Entrancement","Attention & wonder",{eyes:[.098,.098],brow:[-.035,-.035],browArch:[.09,.09],lip:[.35,.15,.065,-.035,0],gaze:[0,-.30]}),
  face("excitement","Excitement","Positive & connection",{eyes:[.20,.19],brow:[-.18,-.16],lip:[.64,.25,.18,-.21,.025],gaze:[0,-.20]}),
  face("fear","Fear","Distress & aversion",{eyes:[.21,.21],eyeWidth:[.26,.26],brow:[-.17,-.17],browInner:[-.11,-.11],lip:[.53,.18,.12,.115,0],gaze:[0,-.16]}),
  face("horror","Horror","Distress & aversion",{eyes:[.25,.25],eyeWidth:[.255,.255],brow:[-.24,-.24],browInner:[-.15,-.15],lip:[.38,.36,.28,.09,0],gaze:[0,-.12]}),
  face("interest","Interest","Attention & wonder",{eyes:[.15,.135],brow:[-.14,-.07],browArch:[.11,.07],lip:[.43,.10,.035,-.055,.015],gaze:[.24,-.10]}),
  face("joy","Joy","Positive & connection",{eyes:[.05,.05],brow:[-.055,-.055],lip:[.66,.22,.145,-.27,0]}),
  face("nostalgia","Nostalgia","Quiet & reflective",{eyes:[.075,.095],brow:[-.065,-.035],browInner:[-.09,-.075],lip:[.43,.115,.025,-.09,.025],gaze:[-.25,-.53]}),
  face("relief","Relief","Positive & connection",{eyes:[.028,.028],brow:[-.025,-.025],lip:[.51,.16,.068,-.12,0],gaze:[0,.10]}),
  face("romance","Romance","Social & desire",{eyes:[.082,.082],brow:[-.06,-.06],browInner:[-.045,-.045],lip:[.40,.14,.045,-.10,0],gaze:[.12,-.05]}),
  face("sadness","Sadness","Distress & aversion",{eyes:[.085,.085],eyeSlope:[.012,-.012],brow:[-.025,-.025],browInner:[-.15,-.15],lip:[.43,.125,.035,.23,0],gaze:[0,.40]}),
  face("satisfaction","Satisfaction","Positive & connection",{eyes:[.060,.064],brow:[-.005,-.015],lip:[.53,.095,.012,-.135,.015],gaze:[0,0]}),
  face("sexual_desire","Sexual desire","Social & desire",{eyes:[.052,.07],brow:[-.035,-.065],browArch:[.085,.095],lip:[.39,.16,.065,-.06,.02],gaze:[.12,.20]}),
  face("surprise","Surprise","Attention & wonder",{eyes:[.21,.21],brow:[-.19,-.19],lip:[.33,.32,.23,0,0]}),
];
export const faceOptions=()=>FACIAL_EXPRESSIONS.map(({id,label,category})=>({id,label,category}));
export const faceConfig=id=>FACIAL_EXPRESSIONS.find(q=>q.id===id)?.config;

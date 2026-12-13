// Workflow-local appearance for numbered character slots. These preferences
// never enter pose JSON, keypoint data or the backend conditioning outputs.
export const SKETCH_MIN_WIDTH=75,SKETCH_MAX_WIDTH=170,SKETCH_DEFAULT_WIDTH=100;
export const SKETCH_COLORS=Object.freeze([
  "#d8d8cf","#78bbe8","#ef9ca9","#9bd5aa","#edc173","#bca3ed","#65d0d0","#eea17a",
  "#a1a7ec","#d4d481","#df8dd4","#92c5a5","#e5b4df","#9bb2c9","#eab9a0","#96d5ef"
]);
const maxPeople=SKETCH_COLORS.length;
const validSlot=i=>Number.isInteger(i)&&i>=0&&i<maxPeople;
const widthValue=v=>typeof v==="number"&&Number.isFinite(v)?Math.max(SKETCH_MIN_WIDTH,Math.min(SKETCH_MAX_WIDTH,Math.round(v/5)*5)):SKETCH_DEFAULT_WIDTH;
export function sketchProfile(profiles,index){
  const i=validSlot(index)?index:0,p=profiles?.[i];
  return {color:typeof p?.color==="string"&&/^#[a-f0-9]{6}$/i.test(p.color)?p.color.toLowerCase():SKETCH_COLORS[i],
    width:widthValue(p?.width)};
}
// Old workflows had a single binary silhouette style. Retain the former
// default exactly for slot 1, approximate the other legacy style with a
// slightly wider neutral mannequin, and stop saving the gender preference.
export function migrateSketchSettings(prefs){
  if(Object.hasOwn(prefs,"sketchStyle")){
    if(prefs.sketchStyle==="male"&&!prefs.sketchProfiles){
      prefs.sketchProfiles=Object.fromEntries(SKETCH_COLORS.map((color,i)=>[i,{color,width:115}]));
    }
    delete prefs.sketchStyle;
  }
  // Clamp old workflow widths once, retaining every character's color.
  const profiles=prefs.sketchProfiles;
  if(profiles&&typeof profiles==="object"){
    for(const [key,p] of Object.entries(profiles)){
      if(!validSlot(Number(key))||!p||typeof p!=="object")continue;
      const width=widthValue(p.width);
      if(width!==p.width)prefs.sketchProfiles={...prefs.sketchProfiles,[key]:{...p,width}};
    }
  }
  return prefs;
}
export function updateSketchProfile(profiles,index,change){
  if(!validSlot(index))return profiles||{};
  return {...(profiles||{}),[index]:sketchProfile({[index]:{...sketchProfile(profiles,index),...change}},index)};
}

// One set of accessible controls used in Full View and Pose Composer.
export function createSketchControls({getPrefs,patchPrefs,commit=()=>{}}){
  const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!==undefined)a.textContent=text;return a;};
  const root=el("div","vmac-sketch-options"),toggle=el("input"),toggleLabel=el("label",null,"Sketch"),person=el("select"),color=el("input"),slider=el("input"),widthLabel=el("label","vmac-sketch-width","Width");
  toggle.type="checkbox";toggle.setAttribute("aria-label","Sketch overlay");toggle.title="Show colored silhouettes under editable pose points";
  toggleLabel.append(toggle);
  const shade=el("input"),shadeLabel=el("label",null,"Depth shading");
  shade.type="checkbox";shade.setAttribute("aria-label","Depth shading");shade.title="Shade Desired Pose body volumes by camera-space depth";shadeLabel.append(shade);
  person.setAttribute("aria-label","Sketch character");person.title="Choose which numbered character to style";
  color.type="color";color.setAttribute("aria-label","Sketch color");color.title="Silhouette color for the selected character";
  slider.type="range";slider.min=String(SKETCH_MIN_WIDTH);slider.max=String(SKETCH_MAX_WIDTH);slider.step="5";slider.setAttribute("aria-label","Sketch outline width");slider.title="Change body cross-section width and depth only; joints and height stay fixed";
  widthLabel.append(el("span","vmac-sketch-endpoint","Min"),slider,el("span","vmac-sketch-endpoint","Max"));root.append(toggleLabel,shadeLabel,person,color,widthLabel);
  let count=0,current=0,lastCount=-1;
  function sync(n){
    count=Math.max(0,Math.min(maxPeople,Number.isInteger(n)?n:0));
    const prefs=getPrefs();
    current=count?Math.max(0,Math.min(count-1,Number.isInteger(prefs.sketchCharacter)?prefs.sketchCharacter:0)):0;
    if(count!==lastCount){
      person.replaceChildren();
      for(let i=0;i<count;i++){const o=el("option",null,"Character "+(i+1));o.value=String(i);person.append(o);}
      lastCount=count;
    }
    const p=sketchProfile(prefs.sketchProfiles,current);
    const enabled=Boolean(prefs.sketch);
    toggle.checked=enabled;toggle.disabled=count===0;shade.checked=prefs.depthShading!==false;shade.disabled=!enabled||count===0;
    person.value=String(current);person.disabled=!enabled||count===0;
    // Do not reset a native color chooser or slider while it is being dragged.
    if(color.value!==p.color)color.value=p.color;
    if(slider.value!==String(p.width))slider.value=String(p.width);
    slider.setAttribute("aria-valuetext",p.width===SKETCH_MIN_WIDTH?"Min":p.width===SKETCH_MAX_WIDTH?"Max":"Level "+(1+(p.width-SKETCH_MIN_WIDTH)/5)+" of "+(1+(SKETCH_MAX_WIDTH-SKETCH_MIN_WIDTH)/5));
    color.disabled=slider.disabled=!enabled||count===0;
  }
  toggle.addEventListener("change",()=>{patchPrefs({sketch:toggle.checked});commit();sync(count);});
  shade.addEventListener("change",()=>{patchPrefs({depthShading:shade.checked});commit();sync(count);});
  person.addEventListener("change",()=>{const i=Number(person.value);if(!validSlot(i)||i>=count)return;patchPrefs({sketchCharacter:i});commit();sync(count);});
  function edit(change){if(!count||!getPrefs().sketch)return;patchPrefs({sketchProfiles:updateSketchProfile(getPrefs().sketchProfiles,current,change)});sync(count);}
  color.addEventListener("input",()=>edit({color:color.value}));
  color.addEventListener("change",()=>{edit({color:color.value});commit();});
  slider.addEventListener("input",()=>edit({width:Number(slider.value)}));
  slider.addEventListener("change",()=>{edit({width:Number(slider.value)});commit();});
  return {root,sync};
}

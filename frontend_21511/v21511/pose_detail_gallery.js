import {HEAD_POSTURE_CATEGORIES,headConfig} from "./pose_head_presets.js";
import {FACE_CATEGORIES} from "./pose_face_presets.js";
import {BODY,EDGES,FACE_CONTOURS,COLORS,LIMB_COLORS,normalizePose,presetPose} from "./pose_core.js";
import {detailRegions,regionSpec,regionOptions,regionLabel,applyRegionPreset,regionRefs,worldPoint} from "./pose_presets.js";
import {projectionGeometry,screenPoint} from "./pose_rotation.js";
import {ref} from "./pose_graph.js";
import {anatomyLabel,splitRef} from "./pose_anatomy.js";

const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a;};
const button=(text,action)=>{const b=el("button",null,text);b.type="button";b.addEventListener("click",action);return b;};
const label=r=>r==="head"?"Head posture":r==="face"?"Facial expression":regionLabel(r);
const cache=new Map();
// Draw an original schematic thumbnail, never a bitmap or current-pose
// mutation. Every card uses the same canonical anatomy and viewing angle.
export function detailPreviewData(region,id){
  const key=region+"/"+id;if(cache.has(key))return cache.get(key);
  const p=normalizePose(presetPose("standing")),s=regionSpec(region);
  if(!s)return null;
  if(region==="head")applyRegionPreset(p,0,"face","neutral");
  applyRegionPreset(p,0,region,id);
  const head=s.type==="head"?headConfig(id):null;
  const headAz=head?(head.pitch?(head.yaw?20:65):0):16;
  const az=s.type==="hand"?(s.side==="right"?32:-32):s.type==="foot"?55:s.type==="leg"?68:s.type==="face"?0:s.type==="arm"&&["bent","reach"].includes(id)?58:head?headAz:16,elv=s.type==="foot"?20:s.type==="hand"?20:0;
  const g=projectionGeometry(p,az,elv),pts=new Map(),lines=[];
  for(const r of regionRefs(p,0,region)){const {key:k,j}=splitRef(r),q=worldPoint(p,0,k,j);if(q){const v=screenPoint(g,...q);pts.set(r,s.type==="hand"?[-v[0],-v[1]]:v);}}
  const link=(a,b,color,width=1.6)=>{if(pts.has(a)&&pts.has(b))lines.push([a,b,color,width]);};
  EDGES.forEach(([a,b],i)=>link(ref(BODY,a),ref(BODY,b),LIMB_COLORS[i],2));
  if(s.detail.startsWith("hand_"))for(let f=0;f<5;f++){
    let q=0;for(let j=1+f*4;j<=4+f*4;j++){link(ref(s.detail,q),ref(s.detail,j),COLORS[(f*3+2)%18],2);q=j;}
  }
  if(s.detail.startsWith("foot_")){
    for(let j=0;j<3;j++)link(ref(BODY,s.body.at(-1)),ref(s.detail,j),["#65dbd4","#83c7f7","#e8c378"][j],2);
    link(ref(s.detail,0),ref(s.detail,1),"#65dbd4");link(ref(s.detail,0),ref(s.detail,2),"#65dbd4");
  }
  if(s.detail==="face_keypoints_2d")for(const [a,b,closed] of FACE_CONTOURS){
    for(let j=a;j<b;j++)link(ref(s.detail,j),ref(s.detail,j+1),j>=48?"#edb1b8":j>=36?"#a8e7dd":"#bac9e0",1.3);
    if(closed)link(ref(s.detail,b),ref(s.detail,a),a>=48?"#edb1b8":"#a8e7dd",1.3);
  }
  const data={pts,lines};cache.set(key,data);return data;
}
function drawPreview(cv,region,id){
  cv.width=116;cv.height=78;const ctx=cv.getContext("2d");if(!ctx)return;
  ctx.fillStyle="#101723";ctx.fillRect(0,0,116,78);
  const {pts,lines}=detailPreviewData(region,id);if(!pts.size)return;
  const xs=[...pts.values()].map(p=>p[0]),ys=[...pts.values()].map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
  const scale=Math.min(100/Math.max(1,b-a),64/Math.max(1,d-c)),at=q=>[58+(q[0]-(a+b)/2)*scale,39+(q[1]-(c+d)/2)*scale];
  for(const [u,v,color,width] of lines){ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(...at(pts.get(u)));ctx.lineTo(...at(pts.get(v)));ctx.stroke();}
  for(const [r,q] of pts){
    const pupil=r==="face_keypoints_2d:68"||r==="face_keypoints_2d:69";
    ctx.beginPath();ctx.fillStyle=pupil?"#ffd078":r.startsWith(BODY+":")?"#e5bf74":"#9de2d1";
    ctx.arc(...at(q),pupil?1.8:r.startsWith(BODY+":")?2.3:region==="face"||region==="head"?1.1:1.9,0,Math.PI*2);ctx.fill();
  }
}
export function createDetailGallery({kind,onApply,facialOnly=false}){
  const root=el("section","vmac-detail-gallery"),title=el("strong",null,facialOnly?"Facial expressions":"Detail poses"),scopeLabel=el("div","vmac-detail-scope"),tabs=el("div","vmac-detail-tabs"),filters=el("div","vmac-face-filters"),search=el("input"),category=el("select"),count=el("small","vmac-face-count"),cards=el("div","vmac-detail-cards"),hint=el("small",null,"Click a joint to choose a local gesture or expression. Full poses stay in Pose library.");
  search.type="search";search.value="";
  const option=(value,text)=>{const o=el("option",null,text);o.value=value;return o;};

  filters.append(search,category,count);root.append(title,scopeLabel,tabs,filters,cards,hint);
  for(const control of [search,category])control.addEventListener("keydown",e=>e.stopPropagation());
  search.addEventListener("input",()=>renderCards());category.addEventListener("change",()=>renderCards());
  let signature=null,scope=null,regions=[],region=null,filterRegion=null;
  const remembered={face:{query:"",category:"all"},head:{query:"",category:"all"}};
  function syncFilters(){
    const next=region==="face"||region==="head"?region:null;
    if(next===filterRegion)return;
    if(filterRegion)remembered[filterRegion]={query:search.value,category:category.value};
    filterRegion=next;
    if(!next)return;
    const face=next==="face",noun=face?"expressions":"postures";
    search.placeholder="Search "+noun+"…";
    search.setAttribute("aria-label",kind+" search "+(face?"facial expressions":"head postures"));
    category.setAttribute("aria-label",kind+(face?" facial expression category":" head posture category"));
    category.replaceChildren(option("all","All "+noun),...(face?FACE_CATEGORIES:HEAD_POSTURE_CATEGORIES).map(c=>option(c,c)));
    search.value=remembered[next].query;category.value=remembered[next].category;
  }
  root.hidden=facialOnly;filters.hidden=true;
  function renderCards(){
    const options=region?regionOptions(region):[],isFace=region==="face",isHead=region==="head",categorized=isFace||isHead,noun=isHead?"postures":"expressions";
    const query=search.value.trim().toLowerCase(),chosen=category.value;
    const visible=options.filter(p=>!categorized||(chosen==="all"||p.category===chosen)&&(!query||(p.label+" "+p.category).toLowerCase().includes(query)));
    cards.replaceChildren(...visible.map(p=>{
      const b=button("",()=>{if(scope)onApply({...scope},region,p.id);});b.className="vmac-detail-card";
      b.setAttribute("aria-label","Apply "+label(region).toLowerCase()+": "+p.label);b.title="Apply "+p.label+" to "+label(region).toLowerCase()+" only";
      const cv=el("canvas","vmac-detail-preview");cv.setAttribute("aria-hidden","true");b.append(cv,el("span",null,p.label));drawPreview(cv,region,p.id);return b;
    }));
    cards.scrollTop=0;
    count.textContent=visible.length+" / "+options.length+" "+noun;
    hint.textContent=region?(visible.length?(isFace?"Editable expression sketches · gold points are the pupils. Undo restores one preset.":isHead?"Head postures are relative to the torso; facial expression is preserved. Undo restores one preset.":"Click a preview to apply only this region. Undo restores one preset."):"No "+noun+" match this filter."):"Click a joint to choose a local gesture or expression. Full poses stay in Pose library.";
    filters.hidden=!categorized;tabs.hidden=cards.hidden=!region;
  }
  function render(){
    tabs.replaceChildren(...regions.map(r=>{const b=button(label(r),()=>{region=r;render();});b.setAttribute("aria-label",kind+" detail category "+label(r));b.setAttribute("aria-pressed",String(r===region));return b;}));
    syncFilters();renderCards();
  }
  function update(pose,selection){
    scope=selection;
    regions=scope?detailRegions(pose,scope.pi,scope.key,scope.j):[];
    if(facialOnly)regions=regions.filter(r=>r==="face");
    root.hidden=facialOnly&&!regions.length;
    const sig=scope?scope.pi+"|"+scope.key+":"+scope.j+"|"+regions.join(","):"";
    if(sig===signature)return;
    signature=sig;
    // Keep filters and active category when moving between facial landmarks.
    region=regions.includes(region)?region:regions[0]||null;
    scopeLabel.textContent=scope?"Person "+(scope.pi+1)+" · "+(scope.key==="custom"?"Linked landmark":anatomyLabel(scope.key,scope.j)):"Select a landmark";
    render();
  }
  return {root,update};
}

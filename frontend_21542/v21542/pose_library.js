import {normalizePose,projectPose,BODY,GROUPS,EDGES,LIMB_COLORS,posePoint} from "./pose_core.js";
import {PRESET_CATALOG,CATEGORIES,poseWithRecord} from "./pose_catalog.js";
import {projectionGeometry} from "./pose_rotation.js";
import {poseHistoryShortcut,ownsPoseFocus} from "./pose_history.js";

const PATH="/valhalla/multi-angle-camera/v21542/pose-library";
const LEGACY="valhalla.multiAngle.poseLibrary.v1";
let fetchApi=(url,options)=>fetch(url,options), cache=[], presetCache=PRESET_CATALOG, favorites=new Set(), migrated=false, migration=null;
export function configurePoseLibrary(fetcher){fetchApi=fetcher;cache=[];presetCache=PRESET_CATALOG;favorites=new Set();migrated=false;migration=null;}
const el=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a;};
const btn=(text,action,cls)=>{const b=el("button",cls,text);b.type="button";b.addEventListener("click",action);return b;};
const opt=(v,text)=>{const o=el("option",null,text);o.value=v;return o;};
export const savedPoseRecords=()=>cache.slice();
async function request(payload){
  const res=await fetchApi(PATH,payload?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}:{cache:"no-store"});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||"Pose library request failed");
  return data;
}
async function migrateLegacy(){
  if(migrated)return;
  if(migration)return migration;
  migration=(async()=>{
    let old;
    try{old=JSON.parse(globalThis.localStorage?.getItem(LEGACY)||"{}");}catch{old={};}
    if(old&&typeof old==="object"&&!Array.isArray(old)){
      for(const [name,raw] of Object.entries(old)){
        let pose;try{pose=normalizePose(raw);}catch{continue;}
        await request({name:name.trim().slice(0,120)||"Untitled pose",category:"My poses",pose,legacy:true});
      }
    }
    migrated=true; // Leave old browser data intact as a backup.
  })();
  try{await migration;}finally{migration=null;}
}
export async function listPoseRecords(){
  await migrateLegacy();
  const data=await request();
  if(data.schema_version!==1||!Array.isArray(data.poses))throw Error("Invalid pose library response");
  const validate=r=>{
    if(!r||typeof r.id!=="string"||typeof r.name!=="string"||typeof r.category!=="string")throw Error("Invalid library record");
    return {...r,description:typeof r.description==="string"?r.description:"",tags:Array.isArray(r.tags)?r.tags.filter(t=>typeof t==="string"):[],pose:normalizePose(r.pose)};
  };
  const saved=data.poses.map(validate);
  const presets=Array.isArray(data.presets)&&data.presets.length?data.presets.map(r=>{
    const v=validate(r);return {...v,builtin:true,make:()=>normalizePose(v.pose)};
  }):PRESET_CATALOG;
  const known=new Set(presets.map(r=>r.id));
  cache=saved;presetCache=[...presets,...PRESET_CATALOG.filter(r=>!known.has(r.id))];favorites=new Set(data.favorites||[]);
  return cache.slice();
}
export async function savePoseRecord(pose,{name,category,parentId=null,description='',tags=[]}){
  await migrateLegacy();
  const p=normalizePose(pose);delete p.valhalla_pose.reference_frame;
  const rec=await request({name,category,parent_id:parentId,description,tags,pose:p});
  rec.pose=normalizePose(rec.pose);cache=[...cache.filter(r=>r.id!==rec.id),rec];return rec;
}
export async function updatePoseRecord(id,fields){
  await migrateLegacy();
  const rec=await request({...fields,action:"update",id});
  rec.pose=normalizePose(rec.pose);cache=cache.map(r=>r.id===id?rec:r);return rec;
}
export async function deletePoseRecord(id){
  await migrateLegacy();await request({action:"delete",id});
  cache=cache.filter(r=>r.id!==id);favorites.delete(id);
}
export async function setFavoritePose(id,favorite){
  await migrateLegacy();await request({action:"favorite",id,favorite});
  if(favorite)favorites.add(id);else favorites.delete(id);
}
export const isFavoritePose=id=>favorites.has(id);
const sameCategory=(a,b)=>a.toLowerCase()===b.toLowerCase();
export function filterPoseRecords(all,{category="All",source="all",query=""}={}){
  return all.filter(r=>(category==="All"||category==="Favorites"&&favorites.has(r.id)||category==="My poses"&&!r.builtin||!["All","Favorites","My poses"].includes(category)&&sameCategory(category,r.category))
    &&(source==="all"||((source==="preset")===Boolean(r.builtin)))
    &&(!query||[r.name,r.category,r.description,...(r.tags||[])].join(" ").toLowerCase().includes(query.toLowerCase())));
}
export function saveDefaults(pose){
  const p=normalizePose(pose),source=p.valhalla_pose.library_ref,current=p.valhalla_pose.name.trim()||"Untitled pose";
  const record=source&&[...cache,...presetCache].find(r=>r.id===source.id);
  return {name:source&&current===source.name?((record?.name||source.name).slice(0,108)+" – variant"):current,category:record?.category||source?.category||"My poses",description:record?.description||"",tags:record?.tags||[],parentId:source?.id||null,source};
}
export function downloadPose(pose){
  const p=normalizePose(pose);delete p.valhalla_pose.library_ref;delete p.valhalla_pose.target_camera;delete p.valhalla_pose.reference_frame;
  const filename=(p.valhalla_pose.name.replace(/[<>:"/\\|?*\x00-\x1f]/g,"_").replace(/[. ]+$/,"")||"pose")+".json";
  const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"}));
  const a=el("a");a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  return filename;
}
function styles(){
  if(document.getElementById?.("vmac-pose-library-styles-v21542"))return;
  const s=el("style");s.id="vmac-pose-library-styles-v21542";s.textContent=`
    dialog.vmac-library-dialog{box-sizing:border-box;width:min(1080px,95vw);max-height:90dvh;padding:20px;border:1px solid #61768c;border-radius:12px;background:#172231;color:#e3edf6;font:15px system-ui,sans-serif;box-shadow:0 20px 70px #000b;overflow:auto}
    .vmac-library-dialog::backdrop{background:#07101bd9}
    .vmac-library-dialog *{box-sizing:border-box}
    .vmac-library-dialog h2{margin:0;font-size:23px}
    .vmac-library-dialog p{color:#b4c7d9;margin:6px 0 12px}
    .vmac-library-dialog button,.vmac-library-dialog input,.vmac-library-dialog textarea,.vmac-library-dialog select{font:inherit;color:#e3edf6;background:#283a4f;border:1px solid #53677e;border-radius:6px;padding:8px 11px}
    .vmac-library-dialog button{cursor:pointer}.vmac-library-dialog button:hover,.vmac-library-dialog button[aria-pressed=true]{border-color:#65cbbb;background:#315d65}
    .vmac-library-dialog button:disabled{opacity:.5;cursor:default}
    .vmac-library-dialog .vpl-head,.vmac-library-dialog .vpl-toolbar,.vmac-library-dialog .vpl-footer{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
    .vmac-library-dialog .vpl-head h2,.vmac-library-dialog .vpl-toolbar input{flex:1;min-width:160px}
    .vmac-library-dialog .vpl-layout{display:grid;grid-template-columns:190px minmax(0,1fr);gap:14px}
    .vmac-library-dialog .vpl-categories{display:flex;flex-direction:column;gap:5px;max-height:56dvh;overflow:auto;padding-right:3px}
    .vmac-library-dialog .vpl-categories button{text-align:left;padding:9px;flex-shrink:0}
    .vmac-library-dialog .vpl-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;max-height:56dvh;overflow:auto;padding:2px;align-content:start}
    .vmac-library-dialog .vpl-card{display:flex;flex-direction:column;gap:5px;align-items:stretch;text-align:left;min-width:0;padding:7px;background:#202e40;border:1px solid #53677e;border-radius:7px}
    .vmac-library-dialog .vpl-card.vpl-saved{border-color:#d6ad53;box-shadow:inset 0 0 0 1px #d6ad5340}
    .vmac-library-dialog .vpl-load{display:flex;flex-direction:column;align-items:stretch;gap:5px;text-align:left;background:transparent;border:0;padding:0;min-width:0}
    .vmac-library-dialog .vpl-tools{display:flex;justify-content:flex-end;gap:5px;margin-top:auto}
    .vmac-library-dialog .vpl-tools button{padding:3px 8px;font-size:17px}
    .vmac-library-dialog .vpl-tools .vpl-star[aria-pressed=true]{color:#ffdc73;background:#493a24;border-color:#d6ad53}
    .vmac-library-dialog .vpl-tools .vpl-delete:hover,.vmac-library-dialog .vpl-danger{background:#713e3b;border-color:#dc8277}
    .vmac-library-dialog .vpl-metadata{overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .vmac-library-dialog [hidden]{display:none!important}
    .vmac-library-dialog .vpl-field textarea{resize:vertical;min-height:76px}
    .vmac-library-dialog .vpl-card canvas{width:100%;height:auto;aspect-ratio:4/3;background:#101723;border-radius:4px}
    .vmac-library-dialog .vpl-card strong{font-size:14px;overflow-wrap:anywhere}
    .vmac-library-dialog small{font-size:12px;color:#a8bed0}
    .vmac-library-dialog .vpl-status{color:#a8d7dc;font-size:13px;flex:1;min-width:160px}
    .vmac-library-dialog.vpl-save{width:min(580px,95vw)}
    .vmac-library-dialog .vpl-field{display:flex;flex-direction:column;gap:5px;margin:12px 0}
    .vmac-library-dialog .vpl-primary{background:#246b60;border-color:#65cbbb;font-weight:650}
    @media(max-width:650px){.vmac-library-dialog{padding:10px}.vmac-library-dialog .vpl-layout{grid-template-columns:1fr}.vmac-library-dialog .vpl-categories{flex-direction:row;flex-wrap:wrap}.vmac-library-dialog .vpl-cards{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}}
  `;document.head?.append(s);
}
function modal(title,trigger,save=false){
  styles();const d=el("dialog","vmac-library-dialog"+(save?" vpl-save":""));d.setAttribute("aria-label",title);
  const head=el("div","vpl-head");head.append(el("h2",null,title),btn("Close",()=>d.close()));d.append(head);
  const key=e=>{if(ownsPoseFocus(e,d))poseHistoryShortcut(e,{undo(){},redo(){}});};
  const stop=e=>e.stopPropagation();
  for(const k of ["pointerdown","mousedown","click","keydown","wheel","contextmenu"])d.addEventListener(k,stop);
  globalThis.window?.addEventListener?.("keydown",key,true);
  d.addEventListener("close",()=>{window?.removeEventListener?.("keydown",key,true);d.remove();trigger?.focus?.({preventScroll:true});},{once:true});
  document.body.append(d);return d;
}
function preview(canvas,record){
  const p=record.builtin?record.make():record.pose;
  const [az,elev]=record.preview||[22,10];
  const geometry=projectionGeometry({...p,valhalla_pose:{...p.valhalla_pose,fit_rotation:true}},az,elev),projected=projectPose(p,az,elev,.5,.5,geometry);
  canvas.width=180;canvas.height=135;
  const ctx=canvas.getContext("2d");if(!ctx)return;
  ctx.fillStyle="#101723";ctx.fillRect(0,0,180,135);
  const pts=projected.people.flatMap(person=>[...GROUPS.flatMap(({key})=>Array.from({length:(person[key]?.length||0)/3},(_,j)=>posePoint(person,j,key))),...(person.valhalla_custom?.points||[]).map(q=>q.point)].filter(q=>q[2]>0));
  if(!pts.length)return;
  const xs=pts.map(q=>q[0]),ys=pts.map(q=>q[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const s=Math.min(152/Math.max(1,maxX-minX),110/Math.max(1,maxY-minY)),cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  const at=q=>[90+(q[0]-cx)*s,67.5+(q[1]-cy)*s];
  for(const person of projected.people){
    EDGES.forEach(([a,b],i)=>{const x=posePoint(person,a),y=posePoint(person,b);if(!x[2]||!y[2])return;ctx.beginPath();ctx.strokeStyle=LIMB_COLORS[i];ctx.lineWidth=2.6;ctx.moveTo(...at(x));ctx.lineTo(...at(y));ctx.stroke();});
    for(const {key} of GROUPS){const a=person[key]||[];for(let i=0;i<a.length/3;i++){const p=posePoint(person,i,key);if(!p[2])continue;ctx.fillStyle=key===BODY?"#aac7dd":"#9de2d1";ctx.beginPath();ctx.arc(...at(p),key===BODY?2:1,0,Math.PI*2);ctx.fill();}}
    for(const q of person.valhalla_custom?.points||[]){if(!q.point[2])continue;ctx.fillStyle="#9de2d1";ctx.beginPath();ctx.arc(...at(q.point),1.5,0,Math.PI*2);ctx.fill();}
  }
}
export function openPoseLibrary({trigger,onLoad,onImport,title="Pose library",batchSelection=null,onBatchSelect=null}){
  const multi=typeof onBatchSelect==="function",draft=multi?(batchSelection||[]).map(r=>({...r})):[];
  const d=modal(title,trigger),intro=el("p",null,multi?"Click poses to select them in generation order. Click again to remove. Apply selection when ready.":"Choose a preset or a saved pose. Search, filter by category, then click a preview to load.");
  const toolbar=el("div","vpl-toolbar"),search=el("input");search.type="search";search.placeholder="Search poses…";search.setAttribute("aria-label","Search poses");
  const source=el("select");source.setAttribute("aria-label","Pose source");source.append(opt("all","All poses"),opt("preset","Presets"),opt("saved","Saved poses"));source.value=multi?"saved":"all";
  toolbar.append(search,source);if(onImport)toolbar.append(btn("Import pose JSON",()=>{d.close();onImport();}));
  const layout=el("div","vpl-layout"),categories=el("div","vpl-categories"),cards=el("div","vpl-cards"),footer=el("div","vpl-footer"),status=el("span","vpl-status","Loading saved poses…");
  status.setAttribute("role","status");layout.append(categories,cards);footer.append(status,btn("Refresh",refresh));d.append(intro,toolbar,layout,footer);
  const apply=multi?btn("Apply selection",()=>{try{onBatchSelect(draft.map(r=>({...r})));d.close();}catch(e){status.textContent=e.message;}},"vpl-primary"):null;
  if(multi)footer.append(apply,btn("Clear selection",()=>{draft.length=0;render();}));
  let childClose=null,busy=false;
  let category="All",saved=savedPoseRecords(),error="",loading=true,closed=false,page=0;
  const pageSize=48,prev=btn("Previous",()=>{page=Math.max(0,page-1);render();}),next=btn("Next",()=>{page++;render();});footer.append(prev,next);
  d.addEventListener("close",()=>{closed=true;childClose?.();});
  function render(){
    if(closed)return;
    const all=[...saved,...presetCache],catList=["All","Favorites",...CATEGORIES,...[...new Set(all.map(r=>r.category))].filter(c=>!["All","Favorites",...CATEGORIES].some(k=>sameCategory(c,k))).sort()];
    if(!catList.includes(category))category="All";
    categories.replaceChildren(...catList.map(c=>{const b=btn(c,()=>{category=c;page=0;render();});b.setAttribute("aria-pressed",String(c===category));return b;}));
    const query=search.value.trim();
    const filtered=filterPoseRecords(all,{category,source:source.value,query});
    page=Math.min(page,Math.max(0,Math.ceil(filtered.length/pageSize)-1));
    prev.disabled=page===0;next.disabled=(page+1)*pageSize>=filtered.length;
    cards.replaceChildren(...filtered.slice(page*pageSize,(page+1)*pageSize).map(r=>{
      const card=el("article","vpl-card"+(r.builtin?"":" vpl-saved"));
      const selected=draft.findIndex(v=>v.id===r.id);
      const b=btn("",()=>{try{if(multi){if(loading||error)return;const i=draft.findIndex(v=>v.id===r.id);if(i>=0)draft.splice(i,1);else draft.push({id:r.id,name:r.name});render();}else{onLoad(r);d.close();}}catch(e){status.textContent=e.message;}},"vpl-load");
      b.setAttribute("aria-label",multi?(selected>=0?"Remove ":"Select ")+r.name:"Load "+r.name);
      if(multi){b.setAttribute("aria-pressed",String(selected>=0));b.disabled=loading||Boolean(error);}
      const canvas=el("canvas"),n=el("strong",null,multi&&selected>=0?`${selected+1}. ✓ ${r.name}`:r.name),sub=el("small",null,r.category+" · "+(r.builtin?"Preset":r.parent_id?"Variant":"Saved"));
      b.append(canvas,n,sub);preview(canvas,r);
      if(r.description)b.append(el("small","vpl-metadata",r.description));
      if(r.tags?.length)b.append(el("small","vpl-metadata",r.tags.join(" · ")));
      const tools=el("div","vpl-tools"),icon=(symbol,label,act,cls)=>{const a=btn(symbol,act,cls);a.title=label;a.setAttribute("aria-label",label);return a;};
      const star=icon(favorites.has(r.id)?"★":"☆",(favorites.has(r.id)?"Remove favorite: ":"Favorite: ")+r.name,()=>mutate(()=>setFavoritePose(r.id,!favorites.has(r.id))),"vpl-star");
      star.setAttribute("aria-pressed",String(favorites.has(r.id)));star.disabled=loading||busy;tools.append(star);
      if(!r.builtin&&!multi){
        tools.append(icon("✎","Edit "+r.name,()=>{
          childClose?.();childClose=openEditPoseDialog({record:r,trigger:b,onSaved:()=>{saved=savedPoseRecords();render();},onLoad:()=>{onLoad(r);d.close();}});
        }),icon("🗑","Delete "+r.name,()=>{childClose?.();childClose=confirmDelete(r,b,()=>mutate(()=>deletePoseRecord(r.id),true));},"vpl-delete"));
      }
      for(const control of tools.children)control.disabled=loading||busy;
      card.append(b,tools);return card;
    }));
    if(multi){apply.disabled=loading||Boolean(error);apply.textContent=`Apply ${draft.length} pose${draft.length===1?"":"s"}`;}
    status.textContent=(multi?`${draft.length} selected · `:"")+(loading?"Loading saved poses… · ":"")+filtered.length+" poses"+(filtered.length>pageSize?" · Page "+(page+1)+" / "+Math.ceil(filtered.length/pageSize):"")+(error?" · "+error:"");
  }
  async function mutate(fn,rethrow=false){
    if(busy||loading){if(rethrow)throw Error("Another library operation is in progress");return;}
    busy=true;error="";
    try{await fn();saved=savedPoseRecords();}catch(e){error=e.message;if(rethrow)throw e;}finally{busy=false;render();}
  }
  async function refresh(){if(busy||loading&&refresh.running)return;refresh.running=true;loading=true;error="";render();try{saved=await listPoseRecords();if(multi){const byId=new Map([...saved,...presetCache].map(r=>[r.id,r]));for(const row of draft){const rec=byId.get(row.id);if(rec)row.name=rec.name;}}}catch(e){error="Saved poses unavailable: "+e.message;}finally{loading=false;refresh.running=false;render();}}
  search.addEventListener("input",()=>{page=0;render();});source.addEventListener("change",()=>{page=0;render();});
  d.showModal();render();void refresh();return ()=>{if(d.open)d.close();};
}
function metadataFields(record){
  const name=el("input"),category=el("select"),customCategory=el("input"),description=el("textarea"),tags=el("input");
  name.type=customCategory.type=tags.type="text";name.maxLength=120;customCategory.maxLength=80;description.maxLength=1000;tags.maxLength=820;description.rows=3;
  name.setAttribute("aria-label","Library pose name");category.setAttribute("aria-label","Library category");customCategory.setAttribute("aria-label","Custom category");
  description.setAttribute("aria-label","Pose description");tags.setAttribute("aria-label","Pose tags");
  tags.placeholder="e.g. relaxed, front, portrait";customCategory.placeholder="New category name";
  const customValue="__new_category__",known=[];
  for(const c of [...CATEGORIES,...cache.map(r=>r.category)])if(!["all","favorites",customValue].includes(c.toLowerCase())&&!known.some(k=>sameCategory(c,k)))known.push(c);
  category.append(...known.map(c=>opt(c,c==="My poses"?"Uncategorized (My poses)":c)),opt(customValue,"+ New category…"));
  const field=(label,input)=>{const f=el("label","vpl-field",label);f.append(input);return f;};
  const customField=field("New category",customCategory);
  const showCustom=()=>{customField.hidden=category.value!==customValue;if(!customField.hidden)customCategory.focus?.();};
  category.addEventListener("change",showCustom);
  const assign=r=>{
    name.value=r.name;
    const c=r.category||"My poses",existing=known.find(k=>sameCategory(k,c));
    category.value=existing||customValue;customCategory.value=existing?"":c;customField.hidden=Boolean(existing);
    description.value=r.description||"";tags.value=(r.tags||[]).join(", ");
  };
  assign(record);
  const values=()=>{
    const choice=category.value===customValue?customCategory.value.trim():category.value;
    if(!name.value.trim()||!choice)throw Error("Enter a name and category.");
    if(["all","favorites",customValue].includes(choice.toLowerCase()))throw Error("Choose a real category or My poses.");
    const cat=known.find(c=>sameCategory(c,choice))||choice;
    return {name:name.value.trim(),category:cat,description:description.value.trim(),tags:tags.value.split(",").map(t=>t.trim()).filter(Boolean)};
  };
  return {name,assign,values,fields:[field("Pose name",name),field("Category",category),customField,field("Description",description),field("Tags (comma separated)",tags)],field};
}
function confirmDelete(record,trigger,onDelete){
  const d=modal("Delete saved pose",trigger,true),status=el("span","vpl-status","This removes the pose from the library and Favorites. Existing workflows and variants are not deleted."),footer=el("div","vpl-footer");
  status.setAttribute("role","status");
  const remove=btn("Delete pose",async()=>{remove.disabled=true;try{await onDelete();d.close();}catch(e){status.textContent="Delete failed: "+e.message;remove.disabled=false;}},"vpl-danger");
  footer.append(btn("Cancel",()=>d.close()),remove);d.append(el("p",null,'Delete "'+record.name+'"?'),status,footer);d.showModal();return ()=>{if(d.open)d.close();};
}
function openEditPoseDialog({record,trigger,onSaved,onLoad}){
  const d=modal("Edit pose metadata",trigger,true),f=metadataFields(record),status=el("span","vpl-status","Metadata changes keep the pose geometry intact.");status.setAttribute("role","status");
  const load=btn("Load to edit pose",()=>{onLoad();d.close();});
  const save=btn("Save changes",async()=>{
    save.disabled=true;load.disabled=true;
    try{const r=await updatePoseRecord(record.id,f.values());onSaved(r);d.close();}
    catch(e){status.textContent="Save failed: "+e.message;save.disabled=false;load.disabled=false;}
  },"vpl-primary");
  const footer=el("div","vpl-footer");footer.append(status,load,save);
  d.append(el("p",null,"Choose the category, description and search tags. To change landmarks, load the pose and choose Save pose → Update original."),...f.fields,footer);d.showModal();f.name.focus?.();return ()=>{if(d.open)d.close();};
}
export function openSavePoseDialog({pose,trigger,onSaved}){
  const defaults=saveDefaults(pose),d=modal("Save pose to library",trigger,true),f=metadataFields(defaults),mode=el("select");
  let original=defaults.source&&cache.find(r=>r.id===defaults.source.id);
  mode.setAttribute("aria-label","Save mode");mode.append(opt("new","New pose"));if(defaults.source)mode.append(opt("variant","Variant of "+defaults.source.name));if(original)mode.append(opt("update","Update original: "+original.name));mode.value=defaults.source?"variant":"new";
  const status=el("span","vpl-status","A new record is created unless you explicitly choose Update original.");status.setAttribute("role","status");
  mode.addEventListener("change",()=>{
    if(mode.value==="update"){f.assign(original);status.textContent="Update original replaces that saved pose and its metadata.";}
    else{f.assign({...defaults,name:mode.value==="new"?pose.valhalla_pose.name:defaults.name});status.textContent="A new record is created. The original is unchanged.";}
  });
  const save=btn("Save pose",async()=>{
    save.disabled=true;status.textContent="Saving…";
    let r;try{const fields=f.values();r=mode.value==="update"&&original?await updatePoseRecord(original.id,{...fields,pose:normalizePose(pose)}):await savePoseRecord(pose,{...fields,parentId:mode.value==="variant"?defaults.parentId:null});}
    catch(e){status.textContent="Save failed: "+e.message;save.disabled=false;return;}
    if(d.open){try{onSaved(r,poseWithRecord(r));d.close();}catch(e){status.textContent="Saved "+r.name+"; editor update failed: "+e.message;}}
  },"vpl-primary");
  const footer=el("div","vpl-footer");footer.append(status,save);
  d.append(el("p",null,"Store this pose in the shared server library; nothing is downloaded."),f.field("Save as",mode),...f.fields,footer);
  d.showModal();f.name.focus?.();
  if(!original&&defaults.source&&!defaults.source.id.startsWith("preset:")){
    void listPoseRecords().then(()=>{
      if(!d.open)return;
      original=cache.find(r=>r.id===defaults.source.id);
      if(original)mode.append(opt("update","Update original: "+original.name));
    }).catch(()=>{}); // New/variant saving still reports API errors explicitly.
  }
  return ()=>{if(d.open)d.close();};
}

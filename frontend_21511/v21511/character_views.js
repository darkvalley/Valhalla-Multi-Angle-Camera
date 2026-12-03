// Explicit absolute camera assignments. Match character_views.py precisely.
export const VIEW_ANGLES=[0,180,45,90,270,315];
export const DISPLAY_ANGLES=[0,45,90,180,270,315];
const names={0:"front",45:"three_quarter",90:"side",180:"back",270:"opposite_side",315:"opposite_three_quarter"};
const labels={0:"Front · 0°",45:"3/4 · 45° · nose ←",90:"Side · 90° · nose ←",180:"Back · 180°",270:"Side · 270° · nose →",315:"3/4 · 315° · nose →"};
export function normalizeViewMap(raw,count){
 if(typeof raw==="string")try{raw=JSON.parse(raw);}catch{raw={};}
 raw=raw&&typeof raw==="object"?raw:{};
 const assignments={},used=new Set();
 if(raw.count===count&&[4,6].includes(count))for(const angle of VIEW_ANGLES){
  const n=raw.assignments?.[angle];
  if(Number.isInteger(n)&&n>=0&&n<count&&!used.has(n)){assignments[angle]=n;used.add(n);}
 }
 return {version:1,count,assignments,mirror:raw.mirror!==false};
}
export function viewMapComplete(raw,count){
 if(![4,6].includes(count))return false;
 const a=normalizeViewMap(raw,count).assignments,has=x=>Object.hasOwn(a,x);
 return Object.keys(a).length===count&&has(0)&&has(180)&&(has(45)||has(315))&&(has(90)||has(270))&&
   (count===6||(has(45)!==has(315)&&has(90)!==has(270)));
}
export function selectBatchView(config,azimuth){
 const distance=a=>Math.abs(((Number(azimuth)-a+180)%360+360)%360-180);
 let angle=VIEW_ANGLES[0];for(const a of VIEW_ANGLES)if(distance(a)<distance(angle))angle=a;
 const opposite=!Object.hasOwn(config.assignments,angle),actual=opposite?(360-angle)%360:angle;
 return {view:names[actual],angle,index:config.assignments[actual],opposite,mirrored:opposite&&config.mirror};
}
export function batchViewPreview(images,view){
 const image=images[view.index];
 if(!view.mirrored)return image;
 const c=document.createElement("canvas");c.width=image.naturalWidth;c.height=image.naturalHeight;c.naturalWidth=c.width;c.naturalHeight=c.height;
 const ctx=c.getContext("2d");ctx.translate(c.width,0);ctx.scale(-1,1);ctx.drawImage(image,0,0,c.width,c.height);return c;
}
export function createBatchViewEditor(images,raw,onApply,onCancel){
 const count=images.length,config=normalizeViewMap(raw,count);
 const el=(tag,cls,label)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(label!==undefined)e.textContent=label;return e;};
 const root=el("section","vmac-sheet-editor vmac-views-editor");
 root.setAttribute("aria-label","Character views assignment editor");
 const title=el("div","vmac-sheet-title"),progress=el("span","vmac-sheet-progress");
 title.append(el("strong",null,"CHARACTER VIEWS · ASSIGN IMAGES"),progress);
 root.append(title,el("div","vmac-hint","Assign every image to its actual camera viewpoint. Match the nose arrows. Four images: Front + Back + one Side + one 3/4. Six: all six real views."));
 const grid=el("div","vmac-view-card-grid"),selects=[];
 root.append(grid);
 const readIndex=i=>Object.keys(config.assignments).find(a=>config.assignments[a]===i)??"";
 for(let i=0;i<count;i++){
  const image=images[i],card=el("article","vmac-view-card"),header=el("strong",null,"Image "+(i+1)),canvas=el("canvas","vmac-view-thumb");
  const scale=Math.min(1,240/image.naturalWidth,256/image.naturalHeight);
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
  const select=el("select");select.setAttribute("aria-label","Assign image "+(i+1));
  for(const [v,t] of [["","Choose viewpoint…"],...DISPLAY_ANGLES.map(a=>[String(a),labels[a]])]){
   const o=el("option",null,t);o.value=v;select.append(o);
  }
  select.addEventListener("change",()=>{
   const value=select.value,old=readIndex(i);
   if(old!=="")delete config.assignments[old];
   if(value!==""&&DISPLAY_ANGLES.includes(Number(value)))config.assignments[value]=i;
   // Reassigning an occupied angle frees that image, without duplicating.
   sync();
  });
  selects.push({select,card});card.append(header,canvas,select);grid.append(card);
 }
 const options=el("div","vmac-sheet-options"),label=el("label"),mirror=el("input");
 mirror.type="checkbox";mirror.checked=config.mirror;mirror.addEventListener("change",()=>{config.mirror=mirror.checked;});
 label.append(mirror,document.createTextNode("Mirror missing opposite views"));options.append(label);root.append(options);
 const actions=el("div","vmac-sheet-actions");
 const button=(label,fn)=>{const b=el("button",null,label);b.type="button";b.addEventListener("click",e=>{e.stopPropagation?.();if(!b.disabled)fn();});actions.append(b);return b;};
 button("Clear assignments",()=>{config.assignments={};sync();});
 if(onCancel)button("Cancel",onCancel);
 const apply=button("Open camera views",()=>{if(viewMapComplete(config,count))onApply(normalizeViewMap(config,count));});
 apply.className="vmac-sheet-apply";root.append(actions);
 function sync(){
  selects.forEach(({select,card},i)=>{const key=readIndex(i);select.value=key;card.dataset.assigned=String(key!=="");});
  const n=Object.keys(config.assignments).length,complete=viewMapComplete(config,count);
  progress.textContent=n+"/"+count+" assigned"+(n===count&&!complete?" · check Front, Back, Side and 3/4":"");
  apply.disabled=!complete;mirror.disabled=count===6;
 }
 for(const name of ["pointerdown","pointerup","pointermove","wheel","contextmenu","keydown","keyup","dblclick"])root.addEventListener(name,e=>e.stopPropagation());
 sync();return {root,config,apply,dispose(){root.remove?.();}};
}

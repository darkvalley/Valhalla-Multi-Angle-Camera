// Home orientation for the schematic orbit viewport (not a generation pose).
export const ORBIT_HOME=Object.freeze({azimuth:35,elevation:22});
// Shared prompt rules and camera math. No browser/Comfy dependencies.
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const wrap = n => ((n % 360) + 360) % 360;
export const rad = n => n * Math.PI / 180;

// LiteGraph's DOM renderer uses an explicit widget.width before node.width.
// Some hosts restore/cache this width, so a percentage-width child can still
// be trapped inside an obsolete narrow host. Track the rendered node width,
// in graph coordinates (never CSS pixels or the canvas zoom factor).
export function syncCameraWidgetWidth(node, widget) {
  if (!widget) return false;
  const rendered = node?.width, saved = node?.size?.[0];
  const width = Number.isFinite(rendered) && rendered > 0 ? rendered : saved;
  if (!Number.isFinite(width) || width <= 0 || widget.width === width) return false;
  widget.width = width;
  return true;
}

export const add = (a,b) => a.map((v,i)=>v+b[i]);
export const sub = (a,b) => a.map((v,i)=>v-b[i]);
export const mul = (a,v) => a.map(x=>x*v);
export const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);

export function nearestAngle(value, values, circular=false) {
  const options = Object.keys(values).map(Number).sort((a,b)=>a-b);
  const v = circular ? wrap(Number(value)) : Number(value);
  const distance = a => circular ? Math.min(Math.abs(a-v),360-Math.abs(a-v)) : Math.abs(a-v);
  return options.reduce((best, a)=>distance(a)<distance(best)?a:best, options[0]);
}
export const poseKey=(a,e,f)=>a+"|"+e+"|"+f;
export function supportsPose(profile, a, e, f) {
  return Number.isInteger(a)&&Number.isInteger(e)&&typeof f==="string"&&
    Object.hasOwn(profile.azimuth,a)&&Object.hasOwn(profile.elevation,e)&&Object.hasOwn(profile.framing,f)&&
    (!profile.pose_prompts || Object.hasOwn(profile.pose_prompts,poseKey(a,e,f)));
}
// Apply an inclusive rectangular range on the sorted AZ / EL grid. This is
// pure: the editor can preview repeatedly from the pointer-down snapshot and
// commit the final range only at pointer-up. The direction of the drag sets
// the order of newly added entries (start row/column toward end row/column).
export function batchRangeSelection(profile, entries, framing, start, end, selecting){
  const az=Object.keys(profile.azimuth).map(Number).sort((a,b)=>a-b);
  const el=Object.keys(profile.elevation).map(Number).sort((a,b)=>a-b);
  const bounded=(p)=>{
    if(!Number.isFinite(p.row)||!Number.isFinite(p.col))throw new Error("Invalid batch grid index");
    return {row:clamp(Math.trunc(p.row),0,el.length-1),col:clamp(Math.trunc(p.col),0,az.length-1)};
  };
  start=bounded(start);end=bounded(end);
  const result=new Map(entries.map(x=>[poseKey(x.azimuth,x.elevation,x.framing),x]));
  let lastAdded=null;
  const dr=end.row>=start.row?1:-1,dc=end.col>=start.col?1:-1;
  for(let row=start.row;row!==end.row+dr;row+=dr){
    for(let col=start.col;col!==end.col+dc;col+=dc){
      const a=az[col],e=el[row],key=poseKey(a,e,framing);
      if(!supportsPose(profile,a,e,framing))continue;
      if(selecting){
        if(!result.has(key)){
          lastAdded={azimuth:a,elevation:e,framing};
          result.set(key,lastAdded);
        }
      }else result.delete(key);
    }
  }
  return {entries:[...result.values()],lastAdded};
}
export function availablePoses(profile){
  const out=[];
  for(const a of Object.keys(profile.azimuth).map(Number))for(const e of Object.keys(profile.elevation).map(Number))for(const f of Object.keys(profile.framing))
    if(supportsPose(profile,a,e,f))out.push({azimuth:a,elevation:e,framing:f});
  return out;
}
export function resolveProfile(profile, azimuth, elevation, framing, subjectDescription="") {
  let az = nearestAngle(azimuth,profile.azimuth,true);
  let el = nearestAngle(elevation,profile.elevation);
  const key = Object.hasOwn(profile.framing,framing) ? framing : profile.default_framing;
  const frame = profile.framing[key];
  if(profile.pose_prompts){
    const aReq=wrap(Number(azimuth)),eReq=Number(elevation);
    const candidates=availablePoses(profile).filter(x=>x.framing===key);
    const distance=x=>{const d=Math.abs(x.azimuth-aReq);return Math.min(d,360-d)**2+(x.elevation-eReq)**2;};
    candidates.sort((a,b)=>distance(a)-distance(b)||a.azimuth-b.azimuth||a.elevation-b.elevation);
    az=candidates[0].azimuth;el=candidates[0].elevation;
  }
  const fields = {trigger:profile.trigger,azimuth:profile.azimuth[az],elevation:profile.elevation[el],framing:frame.text};
  let prompt=profile.pose_prompts?profile.pose_prompts[poseKey(az,el,key)]:profile.prompt_template.replace(/\{(trigger|azimuth|elevation|framing)\}/g,(_,k)=>fields[k]).trim();
  if(profile.requires_subject_description&&String(subjectDescription??"").trim())prompt+=" "+String(subjectDescription).trim();
  return {azimuth:az,elevation:el,framing:key,frame,prompt};
}
export function camera(azimuth,elevation,distance,target=[0,0,0]) {
  const a=rad(azimuth),e=rad(elevation), s=Math.sin(a),c=Math.cos(a),se=Math.sin(e),ce=Math.cos(e);
  const outward=[s*ce,se,c*ce];
  return {position:add(target,mul(outward,distance)),target,
    right:[c,0,-s],up:[-s*se,ce,-c*se],forward:mul(outward,-1)};
}
export function projector(cam,w,h,fov=42,zoom=1) {
  const focal=Math.min(w,h)*zoom/(2*Math.tan(rad(fov/2)));
  return p=>{
    const d=sub(p,cam.position),z=dot(d,cam.forward);
    if(z<=0.04)return null;
    return [w/2+focal*dot(d,cam.right)/z,h/2-focal*dot(d,cam.up)/z,z];
  };
}
export function imagePlane(width,height) {
  const max=Math.max(1,width,height);
  return {w:2*width/max,h:2*height/max};
}
export function pointOnPlane(plane,u,v) {
  return [(u-.5)*plane.w,(.5-v)*plane.h,0];
}

// Zero is the portable workflow sentinel for using the active profile default.
// Older workflows may contain missing/null values, an empty DOM-widget
// placeholder, or a numeric string. Never pass those directly to an INT port.
export function normalizeStepsOverride(value){
  if(typeof value==="string"){
    const raw=value.trim();
    if(!raw||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(raw))return 0;
    value=Number(raw);
  }
  return typeof value==="number"&&Number.isInteger(value)&&value>0&&value<=10000?value:0;
}
export function suggestedSteps(profile, override=0) {
  const fallback=Number.isInteger(profile.suggested_steps)&&profile.suggested_steps>=1&&profile.suggested_steps<=10000?profile.suggested_steps:40;
  const value=normalizeStepsOverride(override);
  return {default:fallback,value:value||fallback,overridden:value>0};
}

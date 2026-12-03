// Display-only directional lighting for the editable OpenPose skeleton.
// Its canonical front is +Z. Positive landmark depth is nearer that front.
// Do not use these colors for exported OpenPose conditioning images.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function rearStrength(value=.65){return Number.isFinite(Number(value))?clamp(Number(value),0,1):.65;}
// Ground is unchanged from above and edge-on. The same Back opacity
// preference fades only the underside in each viewport's inspection camera.
export function gridOpacity(elevation,backOpacity){return Number(elevation)<0?rearStrength(backOpacity):1;}
function rgb(hex){
  if(typeof hex!=="string"||!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(hex))return null;
  const value=hex.slice(1),s=value.length===3?[...value].map(c=>c+c).join(""):value;
  return [0,2,4].map(i=>parseInt(s.slice(i,i+2),16));
}
const colorString=values=>"#"+values.map(n=>Math.round(clamp(n,0,255)).toString(16).padStart(2,"0")).join("");
export function poseLighting(facing,backOpacity=.65,depths=[]){
  const front=(1+clamp(Number.isFinite(facing)?facing:1,-1,1))/2,rear=rearStrength(backOpacity);
  const finiteDepths=depths.filter(Number.isFinite);
  const lo=finiteDepths.length?Math.min(...finiteDepths):0,hi=finiteDepths.length?Math.max(...finiteDepths):0;
  // At oblique angles use actual authored depth to reveal the near/front and
  // far/back regions. Straight front and back are uniform, regardless of depth.
  const contrast=Math.min(front,1-front)*1.5;
  function weight(z){
    const t=hi-lo>1e-6&&Number.isFinite(z)?clamp((z-lo)/(hi-lo),0,1):.5;
    return clamp(front+(t-.5)*contrast*2,0,1);
  }
  function color(hex,z){
    const strength=rear+(1-rear)*weight(z);
    if(strength>=1-1e-8)return hex;
    const base=rgb(hex);if(!base)return hex;
    // Leave even the dimmest points discernible, with a subdued hint of hue.
    const luminance=.2126*base[0]+.7152*base[1]+.0722*base[2];
    const muted=base.map(n=>n*.20+luminance*.17);
    return colorString(base.map((n,i)=>muted[i]+(n-muted[i])*strength));
  }
  function stroke(ctx,a,b,hex,z1,z2){
    const c1=color(hex,z1),c2=color(hex,z2);
    if(c1===c2)return c1;
    if(!a||!b||Math.hypot(a[0]-b[0],a[1]-b[1])<.001||typeof ctx.createLinearGradient!=="function")
      return color(hex,Number.isFinite(z1)&&Number.isFinite(z2)?(z1+z2)/2:undefined);
    const gradient=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);
    gradient.addColorStop(0,c1);gradient.addColorStop(1,c2);
    return gradient;
  }
  return {front,weight,color,stroke};
}

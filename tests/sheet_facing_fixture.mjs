export function profilePixels(w,h,{nose="right",feet=nose,background="plain",cropped=false}={}){
 const data=new Uint8ClampedArray(w*h*4);
 // Normalized silhouette with independent head/chin and ankle/shoe
 // contours; deliberately asymmetric and not derived from user pixels.
 const bounds=[
 [0,.38,.64],[.03,.30,.70],[.06,.28,.76],[.105,.28,.78],[.135,.29,.72],
 [.15,.31,.52],[.19,.28,.53],[.25,.25,.70],[.37,.28,.65],[.46,.25,.68],
 [.60,.31,.60],[.70,.34,.52],[.80,.34,.50],[.89,.36,.48],[.915,.36,.49],
 [.94,.35,.72],[.97,.34,.76],[1,.36,.71]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4, yy=(y/h-.03)/.94;
  const bg=background==="clutter"?[(x*73+y*31)%256,(x*21+y*95)%256,(x*9+y*17)%256]:[240,223,198];
  data.set([...bg,background==="transparent"?0:255],i);
  if(yy<0||yy>1||cropped&&yy>.90)continue;
  const j=bounds.findIndex(b=>b[0]>=yy);if(j<0)continue;
  const a=bounds[Math.max(0,j-1)],b=bounds[j],f=a===b?0:(yy-a[0])/(b[0]-a[0]);
  let l=a[1]+(b[1]-a[1])*f,r=a[2]+(b[2]-a[2])*f;
  if((yy<.2?nose:yy>.91?feet:"right")==="left")[l,r]=[1-r,1-l];
  if(yy>=.2&&yy<=.91&&nose==="left")[l,r]=[1-r,1-l];
  if(x/w>=l&&x/w<=r)data.set([80,70,55,255],i);
 }
 return data;
}

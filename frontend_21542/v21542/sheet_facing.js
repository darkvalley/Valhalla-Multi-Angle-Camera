// A deliberately conservative, dependency-free direction check for an
// upright full-body profile on a plain background. Require independent
// agreement of the nose/neck and shoe/ankle silhouettes. Ambiguous crops
// (clutter, cut-off figures, front views, recoiling heads, seated poses)
// retain the explicit mask direction; this is not a general pose detector.
const quantile=(values,q)=>{
  if(!values.length)return NaN;
  const a=[...values].sort((a,b)=>a-b),i=(a.length-1)*q,j=Math.floor(i);
  return a[j]+(a[Math.min(j+1,a.length-1)]-a[j])*(i-j);
};
const median=a=>quantile(a,.5);
export function profileFacingPixels(rgba,w,h){
  if(w<16||h<64||w/h<.10||w/h>.72||rgba.length!==w*h*4)return null;
  const border=[],edge=Math.max(1,Math.floor(w*.045));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(x<edge||x>=w-edge)border.push((y*w+x)*4);
  const transparent=border.filter(i=>rgba[i+3]<32).length>=border.length*.8;
  const bg=[0,1,2].map(c=>median(border.filter(i=>rgba[i+3]>127).map(i=>rgba[i+c])));
  if(!transparent&&!bg.every(Number.isFinite))return null;
  const difference=i=>Math.max(...bg.map((v,c)=>Math.abs(rgba[i+c]-v)));
  if(!transparent&&border.filter(i=>rgba[i+3]<32||difference(i)<=20).length<border.length*.72)return null;
  const foreground=new Uint8Array(w*h),visited=new Uint8Array(w*h);
  let count=0;
  for(let p=0;p<foreground.length;p++){
    const i=p*4;
    if(rgba[i+3]>=128&&(transparent||difference(i)>28)){foreground[p]=1;count++;}
  }
  let largest=[];
  for(let p=0;p<foreground.length;p++)if(foreground[p]&&!visited[p]){
    const q=[p];visited[p]=1;
    for(let i=0;i<q.length;i++){
      const n=q[i],x=n%w,y=Math.floor(n/w);
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const xx=x+dx,yy=y+dy,k=yy*w+xx;
        if(xx>=0&&xx<w&&yy>=0&&yy<h&&foreground[k]&&!visited[k]){visited[k]=1;q.push(k);}
      }
    }
    if(q.length>largest.length)largest=q;
  }
  if(largest.length<w*h*.10||largest.length>w*h*.80||largest.length<count*.75)return null;
  const lo=Array(h).fill(Infinity),hi=Array(h).fill(-Infinity);
  let y0=h,y1=-1,x0=w,x1=-1;
  for(const p of largest){
    const x=p%w,y=Math.floor(p/w);lo[y]=Math.min(lo[y],x);hi[y]=Math.max(hi[y],x);
    y0=Math.min(y0,y);y1=Math.max(y1,y);x0=Math.min(x0,x);x1=Math.max(x1,x);
  }
  const len=y1-y0+1;
  if(len<h*.70||len/(x1-x0+1)<2.20)return null;
  const rows=(a,b)=>Array.from({length:len},(_,i)=>y0+i).filter(y=>(y-y0)/(len-1)>=a&&(y-y0)/(len-1)<=b&&Number.isFinite(lo[y]));
  const band=(a,b)=>{const rr=rows(a,b);return rr.length>=3?{l:rr.map(y=>lo[y]),r:rr.map(y=>hi[y]),width:rr.map(y=>hi[y]-lo[y]+1)}:null;};
  const head=band(.055,.135),neck=band(.145,.195),ankle=band(.84,.905),shoe=band(.925,.985);
  if(!head||!neck||!ankle||!shoe)return null;
  const hr=quantile(head.r,.8)-median(neck.r),hl=median(neck.l)-quantile(head.l,.2);
  const fr=quantile(shoe.r,.85)-median(ankle.r),fl=median(ankle.l)-quantile(shoe.l,.15);
  const headDir=hr-hl,footDir=fr-fl,sign=Math.sign(footDir);
  if(!sign||Math.sign(headDir)!==sign||Math.abs(headDir)<Math.max(2,len*.017)||
    Math.max(hr,hl)<Math.max(1.5,len*.012)||Math.abs(footDir)<Math.max(3,len*.035)||
    Math.max(fr,fl)<Math.max(3,len*.035)||median(shoe.width)<median(ankle.width)*1.12)return null;
  // Values are camera-side identifiers, not the direction of the nose.
  return {side:sign>0?"left":"right",nose:sign>0?"right":"left"};
}
export function sampleProfileFacing(image,bounds){
  try{
    const [x0,y0,x1,y1]=bounds,sw=x1-x0,sh=y1-y0;
    const h=Math.min(sh,192),w=Math.round(sw*h/sh);
    if(w<16||h<64||w/h<.10||w/h>.72)return null;
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const ctx=c.getContext("2d",{willReadFrequently:true});
    ctx.imageSmoothingEnabled=false;ctx.drawImage(image,x0,y0,sw,sh,0,0,w,h);
    return profileFacingPixels(ctx.getImageData(0,0,w,h).data,w,h);
  }catch{return null;} // CORS, unavailable canvas or uninspectable preview
}

// Use the Local Image Browser's own read-only info/preview endpoints. Its
// visible thumbnail is deliberately the full image, even with a crop selected.
export function localPreviewSource(upstream,read,apiURL){
  if(!upstream||!upstream._valhallaLocal&&(upstream.comfyClass||upstream.type)!=="ValhallaLocalImageBrowser")return null;
  const image=String(read(upstream,"image","")||""),directory=String(read(upstream,"directory","")||"");
  if(!image||image.startsWith("(select")||!directory)return null;
  const cropWidget=upstream.widgets?.find(w=>w.name==="crop_box");
  const rotationWidget=upstream.widgets?.find(w=>w.name==="rotation");
  if(!cropWidget&&!rotationWidget){
    // Historical Local Image Browser also exposes this route. Direct preview
    // works even while the old node's own DOM widget is still initializing.
    return {url:apiURL("/valhalla_local_image/preview?"+new URLSearchParams({directory,image})),label:"Valhalla source preview"};
  }
  const rotation=Number(rotationWidget?.value)||0,max_dimension=Number(read(upstream,"max_dimension",2000))||2000;
  const params={directory,image,max_dimension:String(max_dimension),crop_box:String(cropWidget?.value||""),rotation:String(rotation)};
  const url=apiURL("/valhalla_local_image/info?"+new URLSearchParams(params));
  const previewURL=apiURL("/valhalla_local_image/preview?"+new URLSearchParams({directory,image,rotation:String(rotation)}));
  return {url,label:"Valhalla cropped preview",async load(){
    const response=await fetch(url,{cache:"no-store"});
    if(!response.ok)throw Error("Local image info unavailable");
    const info=await response.json();
    const keys=["width","height","crop_x","crop_y","crop_width","crop_height","canvas_width","canvas_height"];
    if(!keys.every(k=>Number.isSafeInteger(info[k]))||info.width<1||info.height<1||info.crop_x<0||info.crop_y<0||info.crop_width<1||info.crop_height<1||info.crop_x+info.crop_width>info.width||info.crop_y+info.crop_height>info.height||info.canvas_width<1||info.canvas_height<1)throw Error("Invalid crop geometry");
    const im=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error("Local preview unavailable"));img.src=previewURL;});
    return cropPreview(im,info);
  }};
}
export function cropPreview(image,info){
  // The backend thumbnail is rotated before fitting to 640px. Scale the
  // backend's source-pixel bounds into that thumbnail, preserving exact crop
  // aspect and output dimensions (cap only the display sampling resolution).
  const sx=image.naturalWidth/info.width,sy=image.naturalHeight/info.height;
  const scale=Math.min(1,2048/Math.max(info.canvas_width,info.canvas_height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(info.canvas_width*scale));
  canvas.height=Math.max(1,Math.round(info.canvas_height*scale));
  canvas.getContext("2d").drawImage(image,info.crop_x*sx,info.crop_y*sy,info.crop_width*sx,info.crop_height*sy,0,0,canvas.width,canvas.height);
  // CanvasImageSource is accepted by all our renderers; natural dimensions
  // follow the display resolution, preserving the cropped output aspect.
  canvas.naturalWidth=canvas.width;canvas.naturalHeight=canvas.height;
  return canvas;
}

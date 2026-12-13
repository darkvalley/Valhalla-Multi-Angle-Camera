// Small native graph-canvas controls. No extra widgets, sockets, saved fields
// or vertical allocation. Use live native socket positions after migration,
// just as the order controls for Batch Text do.
function slotPosition(node,index){
  const w=node.size?.[0]??560;
  try{
    const p=node.getConnectionPos?.(false,index);
    const x=p?.[0]-(node.pos?.[0]??0),y=p?.[1]-(node.pos?.[1]??0);
    if(Number.isFinite(x)&&Number.isFinite(y)&&x>w/2&&x<=w+28&&y>=0&&y<=(node.size?.[1]??1000))return [x,y];
  }catch{}
  return [w-10,10+index*20];
}
export function cameraNodeControlRects(node){
  if(node.flags?.collapsed||node._vmacRemoved||!Number.isFinite(node.size?.[0])||node.size[0]<170)return [];
  const w=node.size[0],outputs=node.outputs??[],first=slotPosition(node,0),slot=outputs.findIndex(q=>q.name==="pose_data");
  // Native first-output row: sit immediately to the left of its label,
  // clear of the socket itself and the title/selection/resize handles.
  const textWidth=q=>Math.max(28,String(q?.label||q?.localized_name||q?.name||"").length*7.2);
  const infoX=Math.max(35,Math.min(w-32,first[0]-textWidth(outputs[0])-29));
  const controls=[{id:"info",x:infoX-10,y:first[1]-10,w:20,h:20}];
  if(slot>=0){
    const p=slotPosition(node,slot),right=p[0]-textWidth(outputs[slot])-20;
    controls.push({id:"format",x:Math.max(8,right-46),y:p[1]-9,w:46,h:18,disabled:Boolean(outputs[slot].links?.length)});
  }
  return controls;
}
export function cameraNodeControlHit(node,pos){
  if(!pos||!Number.isFinite(pos[0])||!Number.isFinite(pos[1]))return null;
  return cameraNodeControlRects(node).find(r=>pos[0]>=r.x&&pos[0]<=r.x+r.w&&pos[1]>=r.y&&pos[1]<=r.y+r.h)||null;
}
export function drawCameraNodeControls(node,ctx,format){
  if(!ctx?.save||!ctx?.fillText)return;
  for(const r of cameraNodeControlRects(node)){
    const hover=node._vmacNativeControlHover===r.id&&!r.disabled;
    ctx.save();ctx.globalAlpha=1;
    ctx.fillStyle=hover?"#385c72":r.disabled?"#343940":"#28333f";
    ctx.strokeStyle=hover?"#82cfe3":r.disabled?"#657078":"#a7bacd";
    ctx.lineWidth=1.2;ctx.beginPath();
    if(r.id==="info")ctx.arc(r.x+r.w/2,r.y+r.h/2,9,0,Math.PI*2);
    else if(ctx.roundRect)ctx.roundRect(r.x,r.y,r.w,r.h,4);
    else ctx.rect(r.x,r.y,r.w,r.h);
    ctx.fill();ctx.stroke();
    ctx.fillStyle=r.disabled?"#a0a9b5":"#e4edf7";
    ctx.font=r.id==="info"?"bold 13px system-ui, sans-serif":"600 10px system-ui, sans-serif";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.fillText(r.id==="info"?"i":format,r.x+r.w/2,r.y+r.h/2+.5);ctx.restore();
  }
}

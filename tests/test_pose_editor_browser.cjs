// Optional Chromium integration harness. No ComfyUI backend or GPU required.
// Run with CHROMIUM_PATH=/path/to/chromium node tests/test_pose_editor_browser.cjs
const assert=require("node:assert/strict");
const { chromium }=require("playwright");
const fs=require("node:fs/promises");
const http=require("node:http");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const html=`<!doctype html><meta charset="utf-8"><style>body{background:#0d141e;color:#fff;margin:20px;font-family:system-ui}#node{width:640px;height:640px}</style>
<div id="node"></div><script type="module">
import "/extensions/camera/v21542/valhalla_multi_angle.js";
const names={lora_profile:"Qwen 2.1 — Akhaliq MVA",azimuth:0,elevation:0,framing:"normal",pivot_x:.5,pivot_y:.5,snap_to_lora:true,batch_angles:"{}",steps_override:0,subject_description:"",pose_enabled:false,pose_json:""};
class MockNode {
  constructor(){this.widgets=Object.entries(names).map(([name,value])=>({name,value,options:{}}));this.size=[640,640];this.properties={};this.graph={incrementVersion(){}};this.outputs=[];this.inputs=[{name:"image",link:null}];}
  get width(){return this.size[0];}
  setSize(size){this.size=size;const host=document.querySelector("#node");host.style.width=size[0]+"px";host.style.height=size[1]+"px";this.onResize?.(size);}
  addDOMWidget(name,type,root,options){document.querySelector("#node").append(root);const w={name,type,root,options};this.widgets.push(w);return w;}
  getInputNode(){return this.inputs[0].link!=null?window.referenceNode:null;}
  setDirtyCanvas(){}
}
await window.cameraExtension.beforeRegisterNodeDef(MockNode,{name:"ValhallaCameraNativeV3"});
window.node=new MockNode();node.onNodeCreated();node.onAdded();
window.getWidget=k=>node.widgets.find(w=>w.name===k);
window.referenceNode={comfyClass:"LoadImage",widgets:[{name:"image",value:"reference.svg"}]};
window.connectReference=()=>{node.inputs[0].link=1;node._vmac.refreshSource();};
</script>`;
const savedPoses=[];
const server=http.createServer(async(req,res)=>{
  try{
    let body;
    if(req.url==="/"){res.setHeader("Content-Type","text/html");return res.end(html);}
    if(req.url==="/scripts/app.js"){res.setHeader("Content-Type","text/javascript");return res.end("export const app={canvas:{},registerExtension(ext){window.cameraExtension=ext}};");}
    if(req.url==="/scripts/api.js"){res.setHeader("Content-Type","text/javascript");return res.end("export const api={fetchApi:(path,opts)=>fetch(path.endsWith('/profiles')?'/profiles':path,opts)};");}
    if(req.url==="/valhalla/multi-angle-camera/v21542/pose-library"){
      res.setHeader("Content-Type","application/json");
      if(req.method==="POST"){let raw="";for await(const chunk of req)raw+=chunk;const q=JSON.parse(raw),r={id:"saved-"+savedPoses.length,name:q.name,category:q.category,parent_id:q.parent_id,pose:q.pose};savedPoses.push(r);return res.end(JSON.stringify(r));}
      return res.end(JSON.stringify({schema_version:1,presets:JSON.parse(await fs.readFile(path.join(root,"pose_library_presets.json"),"utf8")),poses:savedPoses}));
    }
    if(req.url==="/profiles"){res.setHeader("Content-Type","application/json");body=JSON.parse(await fs.readFile(path.join(root,"web","camera_lora_profiles.json"),"utf8"));return res.end(JSON.stringify({...body,filename:"camera_lora_profiles.json",node_version:"2.15.42",node_type:"ValhallaCameraNativeV3"}));}
    if(req.url.startsWith("/view?")){res.setHeader("Content-Type","image/svg+xml");return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="grey"/></svg>');}
    if(req.url.startsWith("/extensions/camera/")){const file=path.basename(req.url);res.setHeader("Content-Type","text/javascript");return res.end(await fs.readFile(path.join(root,"frontend_21542","v21542",file)));}
    res.statusCode=404;res.end();
  }catch(e){res.statusCode=500;res.end(String(e));}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
    const page=await browser.newPage({viewport:{width:1440,height:990},acceptDownloads:true});
    const errors=[];page.on("pageerror",e=>errors.push(String(e)));
    await page.goto("http://127.0.0.1:"+server.address().port);
    const mode=page.getByRole("button",{name:"Switch 2D / 3D reference mode"});
    await page.waitForFunction(()=>window.node?._vmac?.displayMode==="empty");
    assert.equal(await page.locator(".vmac-views canvas").count(),0);
    assert.equal(await page.locator(".vmac-views").isVisible(),false);
    assert.deepEqual(await page.evaluate(()=>node.size),[560,490]);
    await page.evaluate(()=>connectReference());
    await page.waitForFunction(()=>node._vmac.viewsMounted);
    await mode.click();
    await page.getByLabel("Front reference — current pose editor").waitFor();
    await page.getByLabel("Desired pose — projected joint editor").waitFor();
    assert.equal(await page.evaluate(()=>node.size[0]),1080);
    const dimensions=()=>page.locator(".vmac-views canvas").evaluateAll(els=>els.map(c=>[c.clientWidth,c.clientHeight]));
    for(const size of [[1080,790],[950,670],[1260,820]]){
      await page.evaluate(size=>node.setSize(size),size);await page.waitForTimeout(100);
      const dims=await dimensions();
      assert(Math.max(...dims.map(d=>d[0]))-Math.min(...dims.map(d=>d[0]))<=1);
      assert(Math.max(...dims.map(d=>d[1]))-Math.min(...dims.map(d=>d[1]))<=1);
    }
    await page.evaluate(()=>node.setSize([1080,790]));
    const allOpen=await dimensions();
    // A real native top-layer modal fills the current browser/desktop
    // window without graph zoom or a native graph node size change.
    const maxNodeSize=await page.evaluate(()=>[...node.size]);
    const grid=page.getByLabel("Grid",{exact:true}),snap=page.getByLabel("Snap pose to grid",{exact:true});
    for(const selector of [".vmac-opts",".vmac-profile-note",".vmac-catalog",".vmac-full-pose-format",".vmac-full-info",".vmac-batch"]){assert.equal(await page.locator(selector).isVisible(),false,selector);}
    assert(!(await page.locator(".vmac-title").textContent()).includes("v2.15.21"));
    const maxPose=await page.evaluate(()=>getWidget("pose_json").value);
    await page.getByRole("button",{name:"Maximize editor",exact:true}).click();
    const maximized=page.getByRole("dialog",{name:"Maximized Valhalla camera editor"});
    await maximized.waitFor();
    // Facing Lock must be available outside the crowded Desired header.
    const facing=maximized.getByRole("button",{name:"Lock character facing for batch"});
    const facingPreview=maximized.getByRole("button",{name:"Batch view",exact:true});
    assert(await facing.isVisible());assert(await facing.isEnabled());
    assert(await maximized.getByText("v2.15.42",{exact:true}).isVisible());
    await facing.click();assert.equal(await facing.getAttribute("aria-pressed"),"true");
    assert(await page.evaluate(()=>!!JSON.parse(getWidget("pose_json").value).valhalla_pose.batch_facing));
    await facingPreview.click();await maximized.getByRole("button",{name:"Normal view",exact:true}).waitFor();
    await facing.click();assert.equal(await facing.getAttribute("aria-pressed"),"false");
    assert(await facingPreview.isDisabled());

    assert(await grid.isVisible());
    assert(await maximized.locator(".vmac-catalog").isVisible());
    assert(await maximized.locator(".vmac-full-pose-format").isVisible());
    assert(await maximized.locator(".vmac-full-info").isVisible());
    assert(!(await maximized.locator(".vmac-title").textContent()).includes("v2.15.21"));
    let bounds=await maximized.boundingBox();
    assert(bounds.width>=1420&&bounds.height>=970);
    const maxDims=await dimensions();assert(maxDims.every(([w,h])=>w>400&&h>500));
    assert.deepEqual(await page.evaluate(()=>[...node.size]),maxNodeSize);
    assert.equal(await maximized.getByLabel("LoRA profile").inputValue(),await page.evaluate(()=>getWidget("lora_profile").value));
    // The existing nested pose library opens above the maximized editor.
    await maximized.getByLabel("Desired pose library",{exact:true}).click();
    const nested=page.getByRole("dialog",{name:"Desired pose library"});
    await nested.waitFor();await nested.getByRole("button",{name:"Close",exact:true}).click();
    assert(await maximized.isVisible());
    await page.setViewportSize({width:1250,height:840});await page.waitForTimeout(100);
    bounds=await maximized.boundingBox();assert(bounds.width>=1230&&bounds.height>=820);
    assert.deepEqual(await page.evaluate(()=>[...node.size]),maxNodeSize);
    await page.setViewportSize({width:1440,height:990});
    await maximized.getByRole("button",{name:"Restore normal editor",exact:true}).click();
    await maximized.waitFor({state:"detached"});
    await page.waitForTimeout(100);assert.deepEqual(await dimensions(),allOpen);
    assert.equal(await page.evaluate(()=>getWidget("pose_json").value),maxPose);
    assert.deepEqual(await page.evaluate(()=>[...node.size]),maxNodeSize);

    const hideOrbit=page.getByRole("button",{name:"Hide Orbit view",exact:true});
    await hideOrbit.click();
    assert.equal(await page.getByLabel("Interactive camera orbit").isVisible(),false);
    let rails=await page.locator(".vmac-pane").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().width));
    assert(Math.abs(rails[0]-28)<1);assert(Math.abs(rails[1]-rails[2])<1);assert(rails[1]>allOpen[1][0]);
    assert.deepEqual(await page.evaluate(()=>node.size),[1080,790]);
    await page.getByRole("button",{name:"Hide Front view",exact:true}).click();
    rails=await page.locator(".vmac-pane").evaluateAll(els=>els.map(e=>e.getBoundingClientRect().width));
    assert(Math.abs(rails[0]-28)<1&&Math.abs(rails[1]-28)<1&&rails[2]>950);
    await page.getByRole("button",{name:"Show Front view",exact:true}).click();
    await page.getByRole("button",{name:"Show Orbit view",exact:true}).click();
    assert.deepEqual(await dimensions(),allOpen);
    // Real keyboard events must stay inside the focused pose panel rather
    // than reaching a mock ComfyUI workflow undo handler on document.
    await page.evaluate(()=>{
      window.workflowUndos=0;
      document.addEventListener("keydown",e=>{if(e.ctrlKey&&["z","y"].includes(e.key.toLowerCase()))window.workflowUndos++;},true);
    });
    // Visual settings are intentionally full-view only.
    await page.getByRole("button",{name:"Maximize editor",exact:true}).click();
    await maximized.waitFor();
    assert(await grid.isVisible());
    const captureCanvases=()=>page.evaluate(()=>[node._vmac.preview.toDataURL(),node._vmac.desiredCanvas.toDataURL()]);
    await page.waitForTimeout(100);const noGrid=await captureCanvases();
    await grid.check();await page.waitForTimeout(100);assert(await snap.isChecked());
    const withGrid=await captureCanvases();
    assert.notEqual(withGrid[0],noGrid[0]);assert.notEqual(withGrid[1],noGrid[1]);
    const raw=()=>page.evaluate(()=>getWidget("pose_json").value);
    const original=await raw(),current=await page.evaluate(()=>node.properties.vmac_source_pose);
    const desired=page.getByLabel("Desired pose — projected joint editor");
    const dragJoint=async(j,dx,dy)=>{
      const hit=await page.evaluate(({j,dx,dy})=>{
        const state=node._vmac,view=state.desiredPosePanel.draw({az:0,el:0,grid:true}),
              q=view.hits.find(h=>h.key==="pose_keypoints_2d"&&h.j===j),r=state.desiredCanvas.getBoundingClientRect();
        return {x:r.left+q.point[0]*r.width/view.w,y:r.top+q.point[1]*r.height/view.h,
                dx:dx*view.g.sx*r.width/view.w,dy:dy*view.g.sy*r.height/view.h};
      },{j,dx,dy});
      await page.mouse.move(hit.x,hit.y);await page.mouse.down();await page.mouse.move(hit.x+hit.dx,hit.y+hit.dy,{steps:7});await page.mouse.up();
      await page.waitForTimeout(70);
    };
    await dragJoint(4,38,-28);const first=await raw();assert.notEqual(first,original);
    const wrist=JSON.parse(first).people[0].pose_keypoints_2d.slice(12,15);
    const p0=JSON.parse(first),step=Math.max(1,Math.round(p0.canvas_height/48));
    assert(Math.abs((wrist[0]-p0.canvas_width/2)/step-Math.round((wrist[0]-p0.canvas_width/2)/step))<1e-6);
    await dragJoint(13,0,180);const second=await raw();assert.notEqual(second,first);
    const p2=JSON.parse(second);assert.equal(p2.people[0].pose_keypoints_2d[40],p2.canvas_height-1);
    assert(await desired.evaluate(e=>document.activeElement===e));
    await page.keyboard.press("Control+z");assert.equal(await raw(),first);
    await page.keyboard.press("Control+z");assert.equal(await raw(),original);
    await page.keyboard.press("Control+z");assert.equal(await raw(),original);
    assert.equal(await page.evaluate(()=>window.workflowUndos),0);
    await page.keyboard.press("Control+y");assert.equal(await raw(),first);
    await page.keyboard.press("Control+Shift+z");assert.equal(await raw(),second);
    await page.keyboard.press("Control+z");await page.keyboard.press("Control+z");assert.equal(await raw(),original);
    assert.equal(await page.evaluate(()=>node.properties.vmac_source_pose),current);
    // An ordinary workflow shortcut outside the pose panel is still allowed.
    await grid.focus();await page.keyboard.press("Control+z");assert.equal(await page.evaluate(()=>window.workflowUndos),1);
    await grid.uncheck();
    await maximized.getByRole("button",{name:"Restore normal editor",exact:true}).click();
    await maximized.waitFor({state:"detached"});
    assert.equal(await grid.isVisible(),false);
    console.log("PASS: real browser grid in both pose panels, snap and floor, two drags, per-gesture undo/redo, no host undo leakage, untouched Current");
    // Browser-level modifier gestures: both hips move together, right-click
    // selects only the downhill chain and never opens a context menu.
    const selection=()=>page.evaluate(()=>node._vmac.desiredPosePanel.draw({az:0,el:0}).hits.filter(h=>h.multiSelected).map(h=>h.key+":"+h.j).sort());
    async function ctrlClick(j,button="left"){
      const hit=await page.evaluate(j=>{
        const state=node._vmac,view=state.desiredPosePanel.draw({az:0,el:0}),q=view.hits.find(h=>h.key==="pose_keypoints_2d"&&h.j===j),r=state.desiredCanvas.getBoundingClientRect();
        return {x:r.left+q.point[0]*r.width/view.w,y:r.top+q.point[1]*r.height/view.h};
      },j);
      await page.keyboard.down("Control");
      await page.mouse.click(hit.x,hit.y,{button});
      await page.keyboard.up("Control");
      await page.waitForTimeout(70);
    }
    await ctrlClick(8);await ctrlClick(11);
    assert.deepEqual(await selection(),["pose_keypoints_2d:11","pose_keypoints_2d:8"]);
    const hipsBefore=JSON.parse(await raw());
    await dragJoint(8,30,-25);
    const hipsAfter=JSON.parse(await raw());
    for(const j of [8,11])assert.notDeepEqual(hipsBefore.people[0].pose_keypoints_2d.slice(j*3,j*3+2),hipsAfter.people[0].pose_keypoints_2d.slice(j*3,j*3+2));
    assert.deepEqual(hipsBefore.people[0].pose_keypoints_2d.slice(0,8*3),hipsAfter.people[0].pose_keypoints_2d.slice(0,8*3));
    await page.keyboard.press("Control+z");assert.deepEqual(JSON.parse(await raw()),hipsBefore);
    await page.keyboard.press("Escape");assert.deepEqual(await selection(),[]);
    await ctrlClick(3,"right");
    assert.deepEqual(await selection(),["pose_keypoints_2d:3","pose_keypoints_2d:4"]);
    assert.equal(await page.locator(".vmac-connection-popup:visible").count(),0);
    await page.keyboard.press("Escape");
    console.log("PASS: real browser Ctrl+left multi-select, rigid multi-drag with one undo, Ctrl+right distal selection, Esc and no connection popup");
    const beforeMenu=await dimensions();
    await page.getByLabel("Desired pose options").click();await page.waitForTimeout(80);
    assert.deepEqual(await dimensions(),beforeMenu);
    await page.getByLabel("Desired pose options").click();
    await page.getByLabel("Desired pose options").click();
    await page.getByRole("button",{name:"Advanced",exact:true}).click();
    const modal=page.getByRole("dialog",{name:"Valhalla pose composer"});
    await modal.waitFor();
    await modal.getByLabel("Composer pose library").click();
    const library=page.getByRole("dialog",{name:"Composer pose library"});
    await library.getByRole("button",{name:"Sitting",exact:true}).click();
    await library.getByRole("button",{name:"Load Seated · chair",exact:true}).click();
    await modal.getByLabel("Composer pose name").fill("Elly seated");
    await modal.getByRole("button",{name:"Front",exact:true}).click();
    await modal.getByLabel("Snap pose to grid").uncheck();
    const viewport=modal.getByLabel("Interactive pose composer viewport");
    const startPose=await page.evaluate(async()=>{const {catalogPose}=await import("/extensions/camera/v21542/pose_catalog.js");return catalogPose("seated");});
    const jointPosition=async(pose,az,el,j)=>viewport.evaluate(async(cv,{pose,az,el,j})=>{
      const {projectionGeometry}=await import("/extensions/camera/v21542/pose_rotation.js");
      const {projectPose,posePoint,poseViewport}=await import("/extensions/camera/v21542/pose_core.js");
      const geometry=projectionGeometry({...pose,valhalla_pose:{...pose.valhalla_pose,fit_rotation:true}},az,el),projected=projectPose(pose,az,el,.5,.5,geometry),g=poseViewport(cv.clientWidth,cv.clientHeight,projected,1,null,[0,0]),p=posePoint(projected.people[0],j),r=cv.getBoundingClientRect();
      return {x:r.left+g.x+p[0]*g.sx,y:r.top+g.y+p[1]*g.sy,scale:g.sx};
    },{pose,az,el,j});
    const f=await jointPosition(startPose,0,0,4);
    await page.mouse.move(f.x,f.y);await page.mouse.down();await page.mouse.move(f.x+40*f.scale,f.y-15*f.scale,{steps:5});await page.mouse.up();
    await modal.getByRole("button",{name:"Side",exact:true}).click();
    const moved=structuredClone(startPose);moved.people[0].pose_keypoints_2d[12]+=40;moved.people[0].pose_keypoints_2d[13]-=15;
    const s=await jointPosition(moved,270,0,4);
    await page.mouse.move(s.x,s.y);await page.mouse.down();await page.mouse.move(s.x+55*s.scale,s.y,{steps:5});await page.mouse.up();
    await modal.getByRole("button",{name:"Save pose",exact:true}).click();
    const saveDialog=page.getByRole("dialog",{name:"Save pose to library"});
    assert.equal(await saveDialog.getByLabel("Save mode").inputValue(),"variant");
    await saveDialog.getByRole("button",{name:"Save pose",exact:true}).click();
    await saveDialog.waitFor({state:"detached"});
    assert.equal(savedPoses.length,1);assert.equal(savedPoses[0].parent_id,"preset:seated");
    if(process.env.POSE_SCREENSHOT)await page.screenshot({path:process.env.POSE_SCREENSHOT});
    const downloadPromise=page.waitForEvent("download");
    await modal.getByRole("button",{name:"Export pose"}).click();
    const download=await downloadPromise;
    assert.equal(download.suggestedFilename(),"Elly seated.json");
    const exported=JSON.parse(await fs.readFile(await download.path(),"utf8"));
    assert.equal(exported.valhalla_pose.name,"Elly seated");
    assert.ok(Math.abs(exported.people[0].pose_keypoints_2d[12]-(Math.round(.42*768)+40))<1);
    assert.ok(Math.abs(exported.valhalla_pose.depths[0][4]-150)<1);
    await modal.getByRole("button",{name:"Apply pose"}).click();
    assert.equal(await page.evaluate(()=>getWidget("pose_enabled").value),true);
    assert.deepEqual(JSON.parse(await page.evaluate(()=>getWidget("pose_json").value)).people,exported.people);
    // Rotate the projected skeleton using the existing Orbit controls.
    const camera=page.getByLabel("Interactive camera orbit");
    const r=await camera.boundingBox();await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width/2+100,r.y+r.height/2,{steps:6});await page.mouse.up();
    await page.waitForTimeout(80);
    assert.equal(await page.evaluate(()=>getWidget("azimuth").value),90);
    if(process.env.CAMERA_SCREENSHOT)await page.screenshot({path:process.env.CAMERA_SCREENSHOT});
    // Reopen, load a named file and cancel; workflow stays intact.
    await page.getByRole("button",{name:"Advanced",exact:true}).click();
    await modal.getByLabel("Composer pose name").fill("Canceled");
    await modal.getByRole("button",{name:"Cancel"}).click();
    assert.equal(JSON.parse(await page.evaluate(()=>getWidget("pose_json").value)).valhalla_pose.name,"Elly seated");
    await mode.click();assert.equal(await page.evaluate(()=>getWidget("pose_enabled").value),false);
    assert.equal(await page.evaluate(()=>node.size[0]),640);
    await mode.click();assert.equal(await page.evaluate(()=>getWidget("pose_enabled").value),true);
    await page.getByLabel("Desired pose options").click();
    await page.getByRole("button",{name:"Advanced",exact:true}).click();
    await modal.locator('input[type=file]').setInputFiles({name:"imported.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...exported,valhalla_pose:{...exported.valhalla_pose,name:"Reimported"}}))});
    await page.waitForFunction(()=>document.querySelector(".vmac-pose-editor .vmac-pose-name")?.value==="Reimported");
    await modal.getByRole("button",{name:"Apply pose"}).click();
    assert.equal(JSON.parse(await page.evaluate(()=>getWidget("pose_json").value)).valhalla_pose.name,"Reimported");
    assert.deepEqual(errors,[]);
    console.log("PASS: real Chromium node+modal, joint and depth drag, named JSON download, apply, camera rotation, cancel, disable, JSON reimport");
  }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});

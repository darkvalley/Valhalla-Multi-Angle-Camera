// Browser smoke test for the actual registered frontend and pointer mask editor.
// Optional SHEET_IMAGE=/path/to/sheet.webp uses a real four-view image.
const assert=require("node:assert/strict");
const { chromium }=require("playwright");
const fs=require("node:fs/promises");
const http=require("node:http");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const html=`<!doctype html><meta charset="utf-8"><style>body{background:#0d141e;color:#fff;margin:20px;font-family:system-ui}#node{position:relative;width:640px;height:640px;box-shadow:0 0 0 1px #74818e;background:#383838;border-radius:8px}.native-chrome{position:absolute;inset:0 0 auto;height:146px;padding:8px;box-sizing:border-box}.dom-widget{position:absolute;overflow:hidden}</style>
<div id="node"><div class="native-chrome">Native sockets and LoRA profile</div></div><script type="module">
import "/extensions/camera/v21519/valhalla_multi_angle.js";
const names={lora_profile:"Qwen 2.1 — Akhaliq MVA",azimuth:0,elevation:0,framing:"normal",pivot_x:.5,pivot_y:.5,snap_to_lora:true,batch_angles:"{}",steps_override:0,subject_description:"",pose_enabled:false,pose_json:"",pose_auto:false,character_masks:"",character_view_map:""};
const sheet={comfyClass:"LoadImage",widgets:[{name:"image",value:"sheet.webp"}]};
const batch={id:42,comfyClass:"BatchImagesNode"};
const normal={comfyClass:"LoadImage",widgets:[{name:"image",value:"normal.svg"}]};
class MockNode {
  constructor(){this.widgets=Object.entries(names).map(([name,value])=>({name,value,options:{}}));this.size=[640,640];this.properties={};this.graph={incrementVersion(){}};this.outputs=[];this.inputs=[{name:"image",type:"IMAGE",link:null},{name:"pose_input",type:"POSE_KEYPOINT",link:null},{name:"character_sheet",type:"IMAGE",link:null},{name:"character_views",type:"IMAGE",link:null}];}
  get width(){return this.size[0];}
  setSize(size){this.size=size;const host=document.querySelector("#node");host.style.width=size[0]+"px";host.style.height=size[1]+"px";this.onResize?.(size);this.arrange();}
  // Model the ComfyUI overlay: the native widget includes margins, and
  // clips children to its computed inner allocation. This catches grey
  // areas that a root-only DOM fixture cannot detect.
  arrange(){
    const w=this.widgets.find(w=>w.name==="camera_editor");if(!w)return;
    w.y=146;w.computedHeight=w.options.getHeight();
    Object.assign(w.wrapper.style,{left:"10px",top:(w.y+10)+"px",width:(this.width-20)+"px",height:(w.computedHeight-20)+"px"});
    w.options.onDraw();
  }
  addDOMWidget(name,type,root,options){
    const wrapper=document.createElement("div");wrapper.className="dom-widget";
    document.querySelector("#node").append(wrapper);wrapper.append(root);
    const w={name,type,root,options,wrapper,y:146,margin:10};this.widgets.push(w);this.arrange();return w;
  }
  getInputNode(i){return this.inputs[i]?.link==null?null:i===3?batch:i===2?sheet:i===0?normal:null;}
  setDirtyCanvas(){}
}
await window.cameraExtension.beforeRegisterNodeDef(MockNode,{name:"ValhallaCameraNativeV3"});
window.node=new MockNode();node.onNodeCreated();node.onAdded();
window.getWidget=k=>node.widgets.find(w=>w.name===k);
window.angle=a=>{getWidget("azimuth").value=a;node._vmac.requestDraw();};
window.connectNormal=()=>{node.inputs[0].link=1;node.onConnectionsChange();};
window.connectSheet=()=>{node.inputs[2].link=2;node.onConnectionsChange();};
window.connectViews=()=>{node.inputs[3].link=3;node.onConnectionsChange();};
window.disconnectViews=()=>{node.inputs[3].link=null;node.onConnectionsChange();};
window.receiveViews=count=>node.onExecuted({character_views_count:[count],character_view_previews:Array.from({length:count},(_,i)=>({filename:"frame-"+count+"-"+i+".svg"}))});
window.disconnectSheet=()=>{node.inputs[2].link=null;node.onConnectionsChange();};
window.resizeCamera=size=>{window.cameraApp.canvas.resizing_node=node;node.setSize(size);window.cameraApp.canvas.resizing_node=null;};
</script>`;
const synthetic='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="300" height="800" fill="#93b9bd"/><rect x="300" width="300" height="800" fill="#d2bd7a"/><rect x="600" width="300" height="800" fill="#9db77d"/><rect x="900" width="300" height="800" fill="#9475b6"/><path d="M75 100h100v600H75z M375 100h100v600H375z M675 100h100v600H675z M975 100h100v600H975z" fill="#423b34"/></svg>';
const server=http.createServer(async(req,res)=>{
  try{
    if(req.url==="/"){res.setHeader("Content-Type","text/html");return res.end(html);}
    if(req.url==="/scripts/app.js"){res.setHeader("Content-Type","text/javascript");return res.end("export const app=window.cameraApp={canvas:{},registerExtension(ext){window.cameraExtension=ext}};");}
    if(req.url==="/scripts/api.js"){res.setHeader("Content-Type","text/javascript");return res.end("export const api={fetchApi:()=>fetch('/profiles')};");}
    if(req.url==="/profiles"){res.setHeader("Content-Type","application/json");const p=JSON.parse(await fs.readFile(path.join(root,"web","camera_lora_profiles.json"),"utf8"));return res.end(JSON.stringify({...p,filename:"camera_lora_profiles.json",node_version:"2.15.19",node_type:"ValhallaCameraNativeV3"}));}
    if(req.url.startsWith("/view?")){
      const match=req.url.match(/frame-(?:4|6)-(\d)\.svg/);
      if(match){
        const color=["#72bba2","#d2bd7a","#9db77d","#9475b6","#c78c8c","#85a5f2"][Number(match[1])];
        res.setHeader("Content-Type","image/svg+xml");
        return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="600"><rect width="200" height="600" fill="'+color+'"/><text x="100" y="310" text-anchor="middle" font-size="56">'+(Number(match[1])+1)+'</text></svg>');
      }
      if(req.url.includes("sheet.webp")&&process.env.SHEET_IMAGE){res.setHeader("Content-Type","image/webp");return res.end(await fs.readFile(process.env.SHEET_IMAGE));}
      res.setHeader("Content-Type","image/svg+xml");return res.end(req.url.includes("sheet.webp")?synthetic:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="600"><rect width="200" height="600" fill="grey"/></svg>');
    }
    if(req.url.startsWith("/extensions/camera/")){res.setHeader("Content-Type","text/javascript");return res.end(await fs.readFile(path.join(root,"frontend_21519","v21519",path.basename(req.url))));}
    res.statusCode=404;res.end();
  }catch(e){res.statusCode=500;res.end(String(e));}
});
(async()=>{
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
    const page=await browser.newPage({viewport:{width:1440,height:1000}});
    const errors=[];page.on("pageerror",e=>errors.push(String(e)));
    await page.goto("http://127.0.0.1:"+server.address().port);
    const assertFit=async()=>{
      await page.waitForFunction(()=>{
        const n=document.querySelector("#node").getBoundingClientRect(),r=document.querySelector(".vmac-native-v21519").getBoundingClientRect(),w=document.querySelector(".dom-widget").getBoundingClientRect();
        // Compare real browser rectangles, not style strings. Native
        // chrome keeps its space; only inter-widget margins remain.
        return Math.abs(n.right-r.right-10)<1&&Math.abs(n.bottom-r.bottom-14)<1&&Math.abs(r.left-n.left-10)<1&&Math.abs(w.bottom-r.bottom)<1;
      });
    };
    const button=page.getByRole("button",{name:"Edit character sheet masks"});
    await page.waitForFunction(()=>{
      const r=document.querySelector(".vmac-native-v21519");if(!r)return false;
      const n=document.querySelector("#node").getBoundingClientRect();
      return r.dataset.layout==="static"&&Math.abs(n.width-560)<1&&Math.abs(n.height-490)<1&&Math.abs(r.getBoundingClientRect().height-112)<1;
    });
    // The empty node must resist a native oversized allocation after mount.
    await page.evaluate(()=>{
      const w=getWidget("camera_editor");w.y=200;w.computedHeight=4000;
      w.options.onDraw();w.options.afterResize();
    });
    assert.deepEqual(await page.evaluate(()=>node.size),[560,490]);
    assert.equal(await page.locator(".vmac-native-v21519").evaluate(e=>e.getBoundingClientRect().height),112);
    await page.evaluate(()=>connectNormal());
    await page.waitForFunction(()=>window.node?._vmac?.image?.naturalWidth===200);
    assert.equal(await button.isVisible(),false);
    await assertFit();
    await page.evaluate(()=>connectSheet());
    await page.waitForFunction(()=>node._vmac.sheetImage?.naturalWidth>1000);
    const modal=page.locator(".vmac-sheet-editor");
    assert.equal(await page.locator(".vmac-views canvas").count(),0);
    assert.equal(await button.isVisible(),false);
    await modal.waitFor();
    await assertFit();
    for(const size of [[940,850],[700,670],[1000,760]]){
      await page.evaluate(size=>resizeCamera(size),size);await assertFit();
      assert.deepEqual(await page.evaluate(()=>node.size),size);
    }
    assert(await modal.getByRole("button",{name:"Open camera views"}).isDisabled());
    const canvas=modal.locator("canvas"),box=await canvas.boundingBox();
    // Draw independently colored masks, excluding captions and neighbors.
    const masks=[
      ["Front · 0°",[.035,.015,.258,.93]],["3/4 · 45°",[.284,.015,.495,.93]],
      ["Side · 90°",[.53,.015,.724,.93]],["Back · 180°",[.743,.015,.978,.93]]
    ];
    for(const [name,[x0,y0,x1,y1]] of masks){
      await modal.getByRole("button",{name,exact:true}).click();
      await page.mouse.move(box.x+x0*box.width,box.y+y0*box.height);await page.mouse.down();
      await page.mouse.move(box.x+x1*box.width,box.y+y1*box.height,{steps:5});await page.mouse.up();
    }
    if(process.env.SHEET_SCREENSHOT)await page.screenshot({path:process.env.SHEET_SCREENSHOT});
    await modal.getByRole("button",{name:"Open camera views"}).click();
    await assertFit();
    const saved=await page.evaluate(()=>JSON.parse(getWidget("character_masks").value));
    for(let i=0;i<4;i++)assert(saved.masks[["front","three_quarter","side","back"][i]].every((v,j)=>Math.abs(v-masks[i][1][j])<.006));
    const orbitLabel=page.locator(".vmac-pane-label").first(),frontLabel=page.locator(".vmac-pane-label").nth(1);
    for(const [az,label] of [[0,"Front"],[45,"3/4"],[90,"Side"],[180,"Back"],[270,"Side · mirrored"],[315,"3/4 · mirrored"]]){
      await page.evaluate(a=>angle(a),az);await page.waitForFunction(label=>document.querySelectorAll(".vmac-pane-label")[1]?.textContent.endsWith(label),label);
      assert((await frontLabel.textContent()).endsWith(label));assert((await orbitLabel.textContent()).endsWith("Front reference (fixed)"));
    }
    // Cancel changes without overwriting the workflow.
    await button.click();await modal.getByRole("button",{name:"Clear all"}).click();
    await modal.getByRole("button",{name:"Cancel"}).click();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(getWidget("character_masks").value)),saved);
    await button.click();
    // Optional real regions are mouse-drawn just like mandatory regions.
    for(const [name,[x0,y0,x1,y1]] of [["Side · 270°",[.61,.08,.72,.92]],["3/4 · 315°",[.79,.08,.95,.92]]]){
      const currentBox=await modal.locator("canvas").boundingBox();
      await modal.getByRole("button",{name,exact:true}).click();
      await page.mouse.move(currentBox.x+x0*currentBox.width,currentBox.y+y0*currentBox.height);await page.mouse.down();
      await page.mouse.move(currentBox.x+x1*currentBox.width,currentBox.y+y1*currentBox.height,{steps:5});await page.mouse.up();
    }
    await modal.getByRole("button",{name:"Open camera views"}).click();
    await page.evaluate(()=>angle(270));
    await page.waitForFunction(()=>document.querySelectorAll(".vmac-pane-label")[1].textContent.endsWith("Side · 270°"));
    await page.evaluate(()=>angle(315));
    await page.waitForFunction(()=>document.querySelectorAll(".vmac-pane-label")[1].textContent.endsWith("3/4 · 315°"));
    await button.click();await modal.getByRole("button",{name:"Side · 270°",exact:true}).click();
    await modal.getByRole("button",{name:"Clear selected"}).click();
    await modal.getByRole("button",{name:"Open camera views"}).click();
    await page.evaluate(()=>angle(270));
    await page.waitForFunction(()=>document.querySelectorAll(".vmac-pane-label")[1].textContent.endsWith("Side · mirrored"));
    // Restore the original four custom rectangles before the lock regression.
    await page.evaluate(raw=>{getWidget("character_masks").value=raw;node._vmac.requestDraw();},JSON.stringify(saved));
    // Pose mode, independent locked target and resynchronized unlock.
    await page.evaluate(()=>angle(45));
    await page.getByRole("button",{name:"Switch 2D / 3D reference mode"}).click();
    await page.waitForFunction(()=>document.querySelectorAll(".vmac-pane-title")[1]?.textContent.includes("3/4"));
    await page.evaluate(()=>{angle(30);getWidget("elevation").value=30;node._vmac.requestDraw();});
    await page.waitForFunction(()=>document.querySelectorAll(".vmac-pane-title")[2]?.textContent==="DESIRED · AZ 330° / EL -30°");
    await page.evaluate(()=>{angle(45);getWidget("elevation").value=0;node._vmac.requestDraw();});
    await page.waitForFunction(()=>document.querySelectorAll(".vmac-pane-title")[2]?.textContent==="DESIRED · AZ 315° / EL 0°");
    await page.getByRole("button",{name:"Lock front pose and prompt"}).click();
    await page.evaluate(()=>{
      const p=JSON.parse(getWidget("pose_json").value);
      p.valhalla_pose.target_camera={session:node.properties.vmac_front_lock.session,azimuth:180,elevation:0};
      getWidget("pose_json").value=JSON.stringify(p);node._vmac.requestDraw();
    });
    await page.waitForFunction(()=>node._vmac.info?.cam.position[2]<0&&node._vmac.info.sheetOrbitView==="front");
    assert((await page.locator(".vmac-pane-title").nth(1).textContent()).includes("3/4"));
    // Disconnect sheet while retaining ordinary input; full source restores.
    await page.evaluate(()=>disconnectSheet());
    await page.waitForFunction(()=>node._vmac.image?.naturalWidth===200&&!node._vmac.sheetImage);
    assert.equal(await button.isVisible(),false);
    // Actual browser, native IMAGE batch: dropdown assignment, duplicate rejection,
    // preservation of prior masks, all six real frames and reopening mapping.
    const savedSheet=await page.evaluate(()=>getWidget("character_masks").value);
    await page.evaluate(()=>{connectViews();receiveViews(4);});
    const editor=page.getByRole("region",{name:"Character views assignment editor"});
    await editor.waitFor();
    assert.equal(await editor.locator("canvas").count(),4);
    await assertFit();
    const assign=(i,az)=>editor.getByRole("combobox",{name:"Assign image "+i}).selectOption(String(az));
    const apply=editor.getByRole("button",{name:"Open camera views"});
    await assign(1,270);await assign(2,180);await assign(3,0);await assign(4,45);
    assert(await apply.isEnabled());
    await assign(4,0);assert(await apply.isDisabled());
    assert.equal(await editor.getByRole("combobox",{name:"Assign image 3"}).inputValue(),"");
    await assign(4,45);await assign(3,0);assert(await apply.isEnabled());
    await apply.click();await page.waitForFunction(()=>node._vmac.viewsMounted);
    assert.equal(await page.evaluate(()=>node._vmac.image===node._vmac.batchViewImages[2]),true);
    if(await page.getByRole("button",{name:"Unlock front pose and prompt"}).isVisible())await page.getByRole("button",{name:"Unlock front pose and prompt"}).click();
    await page.evaluate(()=>{node.properties.vmac_front_lock=null;angle(90);});
    await page.waitForFunction(()=>node._vmac.sheetCache.has("frame:0:true"));
    await page.getByRole("button",{name:"Assign character view images"}).click();
    await editor.getByRole("button",{name:"Cancel"}).click();
    await page.evaluate(()=>receiveViews(6));await editor.waitFor();
    assert.equal(await editor.locator("canvas").count(),6);
    assert(await apply.isDisabled());
    for(const [i,az] of [[1,315],[2,0],[3,45],[4,90],[5,180],[6,270]])await assign(i,az);
    assert(await apply.isEnabled());
    if(process.env.VIEWS_SCREENSHOT)await page.screenshot({path:process.env.VIEWS_SCREENSHOT});
    await apply.click();await page.waitForFunction(()=>node._vmac.viewsMounted);
    await page.evaluate(()=>angle(315));await page.waitForFunction(()=>node._vmac.sheetCache.has("frame:0:false"));
    assert.equal(await page.evaluate(()=>getWidget("character_masks").value),savedSheet);
    const savedViews=await page.evaluate(()=>getWidget("character_view_map").value);
    await page.evaluate(()=>disconnectViews());await page.waitForFunction(()=>!node._vmac.viewsInput);
    assert.equal(await page.evaluate(()=>getWidget("character_view_map").value),savedViews);
    console.log("PASS: real Chromium separate 4/6 frame assignment, duplicate rejection, source priority, real and mirrored viewpoints, cancel and independent mapping");
    assert.deepEqual(errors,[]);
    console.log("PASS: real Chromium character sheet connection, four mouse-drawn masks, save/cancel, six view angles, front lock and ordinary input restoration");
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

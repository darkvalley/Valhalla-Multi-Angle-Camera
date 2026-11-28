// Valhalla's Calling — conceived and created by Werner de Jong.
// Copyright (c) 2026 Werner de Jong. MIT License.
const VERSION="1.7.7";
const REQUEST_URL="https://ko-fi.com/darkvalley/commissions?commissionAlias=c667d6fbec#buyShopCommissionModal";
const STYLE_ID="valhalla-multi-angle-camera-info-styles";
let activeDialog=null;

function installStyles(){
  if(document.getElementById(STYLE_ID))return;
  const style=document.createElement("style");
  style.id=STYLE_ID;
  // Match the existing Valhalla Batch Text help dialog.
  style.textContent=`
    dialog.valhalla-camera-info { position:fixed; inset:0; margin:auto; padding:0;
      width:min(690px,calc(100vw - 36px)); max-height:85vh; max-height:85dvh;
      color:#f1f5f9; background:#1e232b; border:1px solid #526071;
      border-radius:13px; z-index:2147483000; box-shadow:0 18px 65px #000a;
      font:14px/1.5 system-ui,Segoe UI,sans-serif; overflow:auto; }
    dialog.valhalla-camera-info::backdrop { background:#000a; }
    .valhalla-camera-info .vc-content { padding:22px 26px; }
    .valhalla-camera-info h2 { font-size:20px; margin:0 0 5px; }
    .valhalla-camera-info h3 { font-size:15px; margin:16px 0 5px; color:#a7c7e5; }
    .valhalla-camera-info p { margin:7px 0; }
    .valhalla-camera-info ol,.valhalla-camera-info ul { margin:6px 0; padding-left:22px; }
    .valhalla-camera-info li { margin:3px 0; }
    .valhalla-camera-info code { background:#303743; color:#dce8f4; padding:1px 5px; border-radius:4px; }
    .valhalla-camera-info .vc-meta { color:#9cb0c3; font-size:12px; }
    .valhalla-camera-info .vc-license { margin-top:17px; border-top:1px solid #46556a; padding-top:10px; }
    .valhalla-camera-info .vc-requests { margin-top:14px; padding:14px; border:1px solid #46556a; border-radius:9px; background:#252d38; }
    .valhalla-camera-info .vc-requests h3 { margin:0 0 5px; color:#a7c7e5; }
    .valhalla-camera-info .vc-request-link { display:inline-flex; max-width:100%; align-items:center; gap:7px; padding:9px 14px; margin-top:5px; border:1px solid #7abacf; border-radius:6px; background:#294c60; color:#f1f5f9; font-weight:600; text-decoration:none; }
    .valhalla-camera-info .vc-request-link:hover { background:#38667e; }
    .valhalla-camera-info .vc-request-link:focus-visible { outline:2px solid #82cfe3; outline-offset:3px; }
    .valhalla-camera-info .vc-actions { position:sticky; bottom:0; display:flex; justify-content:flex-end; padding:10px 26px; background:#1e232b; border-top:1px solid #46556a; }
    .valhalla-camera-info button { cursor:pointer; padding:8px 18px; color:#fff; background:#3b4657; border:1px solid #8794a6; border-radius:7px; font:inherit; }
    .valhalla-camera-info button:hover { background:#48596e; }
    .valhalla-camera-info button:focus-visible { outline:2px solid #82cfe3; outline-offset:2px; }
  `;
  document.head.append(style);
}

export function showCameraInfo(trigger){
  if(typeof document==="undefined"||!document.body)return null;
  if(activeDialog){activeDialog.button.focus?.();return activeDialog.dismiss;}
  installStyles();
  const dialog=document.createElement("dialog");
  dialog.className="valhalla-camera-info";
  dialog.setAttribute("aria-label","Valhalla Multi-Angle Camera — help and license");
  const previousFocus=trigger||document.activeElement;
  const content=document.createElement("div");
  content.className="vc-content";
  // Static, local help; no model files, workflows or external services accessed.
  content.innerHTML=`<h2>ⓘ Valhalla Multi-Angle Camera</h2>
    <p class="vc-meta">Valhalla's Calling · v${VERSION}</p>
    <p>Choose a camera angle visually and generate the matching prompt for a multi-angle image-edit LoRA. Your input image is passed through unchanged.</p>
    <h3>Getting started</h3>
    <ol>
      <li>Connect an <code>IMAGE</code> and select the matching <code>lora_profile</code>.</li>
      <li>Load the corresponding LoRA separately in your image-edit workflow. Selecting a profile here does not load the LoRA.</li>
      <li>Drag either viewer to choose azimuth (AZ) and elevation (EL). With snapping enabled (default), the pose snaps to the supported LoRA angles. Choose framing (e.g. Normal, Close-up or Wide shot) where supported.</li>
      <li>Connect the generated prompt to the image-edit text encoder and the image to its reference input. Use <strong>Copy</strong> to copy the current prompt.</li>
    </ol>
    <h3>Camera controls</h3>
    <ul>
      <li><strong>Orbit View:</strong> drag the camera; cyan and magenta handles control AZ and EL separately. Alt-drag or middle-drag inspects the orbit without changing the prompt.</li>
      <li><strong>Camera Look:</strong> preview the reference from the selected angle. The backside is a mirrored 2D illustration, not a generated 3D reconstruction.</li>
      <li><strong>Mouse wheel:</strong> zoom each viewer independently. Zoom does not affect the prompt or framing.</li>
      <li><strong>Reset camera:</strong> restore the default pose, framing and pivot. XYZ, Grid, Outline, Labels, Frustum, Mirror back and Back opacity are visual aids only.</li>
      <li>Source previews update automatically when available. Run the node once if the actual input image is not yet visible.</li>
    </ul>
    <h3>Batch angles</h3>
    <ul>
      <li>Choose a framing filter and click cells, or drag a rectangle across the grid. Start on an empty cell to select the range; start on a selected cell to deselect it. Release to apply.</li>
      <li>New selections update the current angle and prompt; deselection leaves them unchanged. Selections across different framings are retained.</li>
      <li><strong>Orbit Batch View:</strong> every selected camera position appears as a translucent marker. Drag either viewer to inspect both together without changing the selected prompts.</li>
      <li><strong>Lock orbit:</strong> resets and locks the orbit rotation while Camera Look remains independently rotatable. Wheel zoom stays independent.</li>
      <li><strong>Add current</strong> adds the current angle; <strong>Select all shown</strong> selects supported cells in the chosen framing; <strong>Clear batch</strong> clears the batch and resets the camera.</li>
    </ul>
    <h3>Output ports (top to bottom)</h3>
    <ol>
      <li><code>image</code> — unchanged input IMAGE.</li>
      <li><code>prompt</code> — current camera prompt (STRING).</li>
      <li><code>batch_prompt</code> — native STRING list in selection order, or the current prompt as a one-item list when no batch is selected. Compatible downstream nodes process each item separately.</li>
      <li><code>suggested_steps</code> — recommended steps (INT); connect to KSampler’s steps input. Edit the value to override it; return to Auto with Reset.</li>
    </ol>
    <p>When opening a known older or mixed-layout saved workflow, surviving camera output links are repaired by name and duplicate sockets removed. Removed ports are not restored. If validation still fails, check the connected nodes and reconnect the camera outputs.</p>
    <h3>LoRA profiles</h3>
    <p>The profile catalog defines supported camera angles, framing, prompt syntax and suggested steps. The active catalog filename and version are shown in the node. Editing the profile JSON requires a ComfyUI restart.</p>
    <div class="vc-license">
      <p><strong>Conceived and created by Werner de Jong.</strong></p>
      <p><strong>License:</strong> Free to use — MIT License. © 2026 Werner de Jong.</p>
      <p class="vc-meta">You may use, modify and redistribute this node, including commercially, provided the copyright and license notice are retained. Provided as is, without warranty. The included LICENSE covers the node code, not separately downloaded LoRAs or models.</p>
    </div>
    <section class="vc-requests" aria-label="Feature requests">
      <h3>Feature requests</h3>
      <p>Have an idea for a new feature, an improvement or a custom node? Submit your request through my Ko-fi commissions page.</p>
      <a class="vc-request-link" href="${REQUEST_URL}" target="_blank" rel="noopener noreferrer">Submit a request on Ko-fi ↗</a>
      <p class="vc-meta">Requests are optional and handled separately on Ko-fi. This node remains free to use under the MIT License.</p>
    </section>`;
  const actions=document.createElement("div");actions.className="vc-actions";
  const close=document.createElement("button");close.type="button";close.textContent="Close";
  actions.append(close);dialog.append(content,actions);
  document.body.append(dialog);

  let finished=false;
  function cleanup(){
    if(finished)return;
    finished=true;
    if(activeDialog?.dialog===dialog)activeDialog=null;
    dialog.remove();
    if(previousFocus?.isConnected)previousFocus.focus?.();
  }
  function dismiss(){
    // Cleanup synchronously even when the native close event arrives later.
    if(dialog.open&&typeof dialog.close==="function")dialog.close();
    cleanup();
  }
  activeDialog={dialog,button:close,dismiss};
  close.addEventListener("click",dismiss);
  dialog.addEventListener("close",cleanup);
  dialog.addEventListener("cancel",event=>{event.preventDefault();dismiss();});
  dialog.addEventListener("click",event=>{if(event.target===dialog)dismiss();});
  // Native dialog lives above the ComfyUI canvas and is keyboard accessible;
  // fallback for an older webview that lacks showModal().
  if(typeof dialog.showModal==="function")dialog.showModal();
  else {dialog.setAttribute("open","");dialog.setAttribute("aria-modal","true");}
  dialog.addEventListener("keydown",event=>{
    if(event.key==="Escape"){event.preventDefault();dismiss();}
    event.stopPropagation();
  });
  close.focus?.({preventScroll:true});
  dialog.scrollTop=0;
  return dismiss;
}

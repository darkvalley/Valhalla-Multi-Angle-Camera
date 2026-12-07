// Valhalla's Calling — conceived and created by Werner de Jong.
// Copyright (c) 2026 Werner de Jong. MIT License.
const VERSION="2.15.19";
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
    <p>Choose a camera angle visually in 2D for a multi-angle image-edit LoRA prompt, or edit the Desired pose in 3D for an XYZ-based biomechanical pose-transfer prompt. Single reference images pass through unchanged; character sheets output the chosen view crop.</p>
    <h3>Getting started</h3>
    <ol>
      <li>Connect <code>image</code>, <code>character_sheet</code> or <code>character_views</code> and select the matching <code>lora_profile</code>.</li>
      <li>Load the corresponding LoRA separately in your image-edit workflow. Selecting a profile here does not load the LoRA.</li>
      <li>Drag either viewer to choose azimuth (AZ) and elevation (EL). In 2D mode, snapping (default) selects supported LoRA angles. In 3D mode the physical camera can move freely. Choose framing (e.g. Normal, Close-up or Wide shot) where supported.</li>
      <li>Connect the generated prompt to the image-edit text encoder. In 3D, connect the identity image to image1 and the desired pose image to image2.</li>
    </ol>
    <h3>Character sheet</h3>
    <p>Connect a four-to-six-view sheet to <code>character_sheet</code>. Click <strong>Masks · 4/6</strong>, select each view, drag a rectangle around its figure, and save. Front, 3/4, Side and Back are always available. The opposite Side and 3/4 are optional; mapped photographs take precedence over mirrored fallback. Choose the required 3/4 and Side orientation, or reset to four/six equal columns. The nearest available azimuth is selected automatically. The image output is the full-resolution selected crop; elevation and modified target pose are supplied through the existing prompt and pose outputs. Front lock freezes the image output, while Orbit follows Desired. For pose detection, supply keypoints from the front crop.</p>
    <p>For separate photographs, connect four or six images through ComfyUI <strong>Batch Images</strong> to <code>character_views</code>. Run only the camera node once, assign the actual viewpoint of each thumbnail, then click <strong>Open camera views</strong>. Four images require Front, Back, one Side and one 3/4. Six require all six unique views. Missing counterparts may be mirrored. Open <strong>Views</strong> to edit assignments. Existing sheet masks are retained. The mapping saves frame indices; verify it if the input order changes. Until mapped, execution returns frame 1 for preview only, without pose output.</p>
    <h3>Camera controls</h3>
    <ul>
      <li><strong>Orbit View:</strong> drag the camera; cyan and magenta handles control AZ and EL separately. Alt-drag or middle-drag inspects the orbit without changing the prompt.</li>
      <li><strong>Camera Look:</strong> preview the reference from the selected angle. In ordinary image mode the backside is a mirrored 2D illustration; sheet mode displays the selected actual view. Neither mode generates a new 3D reconstruction.</li>
      <li><strong>Eye:</strong> click the centered eye icon above any viewport to collapse it to a narrow strip; click again to reopen. Visible panels fill the remaining width, with preferences saved in the workflow.</li>
      <li><strong>Mouse wheel:</strong> zoom each viewer independently. Zoom does not affect the prompt or framing.</li>
      <li><strong>Reset camera:</strong> restore the default pose, framing and pivot. XYZ, Grid, Labels, Frustum, Mirror back and Back opacity are visual aids only.</li>
      <li>Source previews update automatically when available. Run the node once if the actual input image is not yet visible.</li>
    </ul>
    <h3>Batch angles</h3>
    <ul>
      <li>Choose a framing filter and click cells, or drag a rectangle across the grid. Start on an empty cell to select the range; start on a selected cell to deselect it. Release to apply.</li>
      <li>New selections update the current angle and prompt; deselection leaves them unchanged. Selections across different framings are retained.</li>
      <li><strong>Orbit Batch View:</strong> every selected camera position appears as a translucent marker. Drag empty space in Orbit, Current or Desired to inspect the linked views without changing the selected prompts or canonical pose. With a character sheet, the center of the Orbit view switches to the nearest mapped photo in batch mode. Outside batch mode its Front photo stays fixed.</li>
      <li><strong>Lock orbit:</strong> resets and locks the orbit rotation and its center sheet crop at the home angle while Camera Look remains independently rotatable. Wheel zoom stays independent.</li>
      <li><strong>Add current</strong> adds the current angle; <strong>Select all shown</strong> selects supported cells in the chosen framing; <strong>Clear batch</strong> clears the batch and resets the camera.</li>
    </ul>
    <h3>Maximize editor</h3>
    <p>Normal view keeps the essential camera controls. Click the rectangle at the top right to expand the entire editor within the current ComfyUI window; catalog details, visual settings, subject description and hints are available there. From normal view, Batch angles also opens the maximized editor directly. All existing panels, pose menus, grid and batch controls remain live; choose the overlapping rectangles to return. The node's saved dimensions, camera, edits and undo history are not changed by maximizing. Escape restores the editor if no inner selection or dialog owns the key.</p>
    <h3>Pose Composer</h3>
    <p>Connect the same reference IMAGE to Anima Pose Control or DWPose Estimator and this node. Connect the detector's <code>POSE_KEYPOINT</code> output to <code>pose_input</code> and queue once. The first valid detection initializes Current and Desired; edited Desired poses survive new detections. Copy current explicitly replaces Desired. Reset detected restores the last detector snapshot.</p>
    <p>The Current reference and Desired pose follow the camera. The Current photo is a flat reference plane (or the selected real character-sheet crop); both editors project the stored 3D landmarks. Double-click empty space to add a free point. Left-drag an existing landmark to move it; left-drag empty space to rotate the same camera as Orbit. Right-drag connects. A small contextual dropdown offers only missing compatible landmarks (e.g. right hand at right wrist); select one to assign the point, or keep it free. Click existing connected free points to assign them later. Select + trash removes a point. Open ⋯ for Load pose, Save pose, Export pose, undo/redo, display groups, Z depth and contextual Add guide. Guides preserve existing joints and interpolate between placed finger landmarks. Wheel zoom; middle or Shift-drag empty space pans. 2D mode keeps both poses but disables pose output.</p>
    <p><strong>Pose library:</strong> open Pose library… in either panel or Advanced. Browse 371 categorized presets and saved poses using thumbnails, search and filters. Current aligns single-person library poses to the reference; Desired and Composer retain the stored orientation. Save pose creates a new record or a variant of the loaded pose in the shared server JSON library; Export pose downloads only that pose. Import pose JSON is available inside the library. Existing records are never overwritten.</p>
    <p><strong>Advanced Composer:</strong> the same editor in a larger orbit viewport, with Front/Side/Back shortcuts relative to the selected model, world Top/Orbit shortcuts and an always visible world floor. The blue local +Z axis points toward the camera in Front (dot) and away in Back (cross). Select a person to highlight every body/detail/custom point and drag it as a rigid group on the ground. Ground person aligns the lowest point to Y=0. Individual joints, Ctrl selections, guides and anatomical presets retain the same controls. Apply commits the working pose; Cancel discards it.</p>
    <p><strong>Front Lock:</strong> click the lock icon in the upper-right of Current to freeze its camera angle and prompt. Orbit retains its reference and active camera. The translucent LOCK camera marks the frozen Front angle, like a batch camera. Drag the active camera, its AZ/EL handles, or empty space in Desired to rotate only Desired. Desired counter-rotates: Orbit AZ 30° / EL 30° gives Desired AZ 330° / EL −30°. The same inverse object angles apply without Front Lock and to projected pose outputs. Desired XYZ axes follow the actual selected model and its exact projection; the ground alone follows the world Orbit camera independently of model rotation. Below ground, Back opacity also dims sketch, bones and joints. Empty-space camera drag in Current is blocked, but joints remain editable; Shift + horizontal drag rolls the target in place (e.g. lying sideways). Alt/middle-drag inspects the orbit. Undo/redo and workflow reload restore the active camera along with the pose. Reset target restores its rotation without changing joints; unlock reconnects Current and the prompt to the active orbit angle, while Desired keeps its inverse projection without double-applying the target rotation. Target-only rotation is saved with the pose and included in all pose outputs. Leave 3D mode to release the lock.</p>
    <p><strong>Multi-selection:</strong> Ctrl + left-click toggles any landmark, such as both hips or shoulders. Ctrl + right-click adds the anatomical branch from that landmark to its ends: elbow to wrist and all fingers, knee to ankle and all toes/heel, finger joint to fingertip. Drag any turquoise-highlighted point to move the entire selection as a rigid group. Existing detail or free points are included only when they belong to the branch; unrelated limbs are not added. Esc or a plain click on empty space clears the selection in normal editing mode. Ctrl+Z undoes one drag; Ctrl+Y / Ctrl+Shift+Z redoes it. The floor and Snap pose setting still apply.</p>
    <p><strong>Facial expressions:</strong> select a facial landmark in Advanced Composer, or select it and open the Current/Desired pose options (…). Search or filter the 32 expression thumbnails: all 27 requested emotion categories plus five basic presets. Templates are editable artistic sketches. Each creates 70 facial points, including two gold pupils that can move independently. Add guide upgrades a 68-point imported face without moving its existing landmarks. Applying an expression keeps the head position, jaw/nose and other regions intact; Undo restores the previous expression.</p>
    <p><strong>Local orbit:</strong> click the Local orbit OFF/ON button in Current, Desired or Composer. Ctrl+right-click a joint to select its branch or apply a detail gesture. Drag any selected point to rotate the entire group around the gold pivot (Shift-drag for roll). The projected X/Y/Z rings constrain rotation to a single pose axis; the outer gold ring rotates about the viewing direction. If no group is selected, grab a joint to select and rotate its connected branch. Other landmarks and lines are dimmed. Drag empty/dimmed space outside the rings to orbit the camera, middle/Shift-drag empty space to pan, and wheel to zoom. The mode and selection remain active across camera movements. Click ON again to restore normal translation and editing; Esc clears the selection. Rotation preserves group shape and floor constraints; Undo restores one drag.</p>
    <p><strong>Anatomical presets:</strong> Shift-click a joint to select the entire matching hand, arm, leg or head. Left-drag any highlighted landmark to translate the entire group, including attached free points, in the current camera plane. Click empty space to return to individual editing. The group retains its shape and one Undo restores it. Choose a local preset from the small dropdown; the wrist, shoulder or hip stays anchored. A hand preset creates all 21 editable points; arm/leg presets move existing hand/foot landmarks with the limb. Each preset is one undoable edit. Other people and body regions stay unchanged.</p>
    <p><strong>Sketch:</strong> enable Sketch in the fullscreen footer or Pose Composer. Choose Character 1, Character 2, etc., set the silhouette color, and adjust outline Width (Min to Max). Each numbered character keeps its own workflow-local appearance; matching slots in Current, Desired and Composer share it. The silhouette follows the actual 3D pose. These controls do not change landmarks, pose JSON or exported OpenPose images.</p>
    <p><strong>XYZ and Labels:</strong> show colored 3D axes in Orbit, Current and Desired, also inherited by Pose Composer. Labels add the cardinal angles and TOP/BOTTOM independently of the arrows. The axes follow each pane’s actual camera and pose orientation. These guides do not change the exported pose.</p>
    <p><strong>Front/back shading:</strong> both pose viewers blend vivid front colors into muted rear colors, using the active model orientation and authored depth. Back opacity controls rear color strength (0% very dim, 100% vivid). When looking upward (negative EL), the ground grid in Orbit, Current, Desired and Pose Composer also follows Back opacity: 0% hides it, 100% keeps normal grid visibility. At EL ≥ 0° the grid is unchanged. Mirror back hides/shows the mirrored source photo from behind. Pose editing remains available and exported OpenPose colors stay standard.</p>
    <p><strong>Full orbit:</strong> physical elevation in pose mode spans −90° (bottom) to +90° (top); the biomechanical prompt describes the actual Desired projection. Connect the pose image as an additional reference or compatible pose-conditioning guide. This is a joint sketch with manual depth, not a fully rigged body or automatic 3D reconstruction.</p>
    <h3>Output ports (top to bottom)</h3>
    <ol>
      <li><code>image</code> — unchanged input IMAGE or current character-sheet crop.</li>
      <li><code>prompt</code> — LoRA camera prompt in 2D, biomechanical Desired pose prompt in 3D (STRING).</li>
      <li><code>batch_image</code> — IMAGE list in selection order: one matching character-sheet crop or repeated ordinary reference per prompt.</li>
      <li><code>batch_prompt</code> — native STRING list in selection order, using the active 2D or 3D mode, or a one-item list when no batch is selected (current LoRA prompt in 2D; Reset camera pose prompt in 3D). Compatible downstream nodes process each item separately.</li>
      <li><code>suggested_steps</code> — recommended steps (INT); connect to KSampler’s steps input. Edit the value to override it; return to Auto with Reset.</li>
      <li><code>pose_image</code> — projected OpenPose image for the current angle.</li>
      <li><code>pose_data</code> — use the JSON/KPS badge next to this socket (or the Pose data button in the maximized header) to choose the projected OpenPose JSON string or native POSE_KEYPOINT object. Disconnect this output before switching types.</li>
      <li><code>batch_pose_image</code> — IMAGE list aligned item-for-item with batch_image and batch_prompt. With no batch angles in 3D, the single item uses the profile’s Reset camera view and centered pivot without changing the editor.</li>
      <li><code>desired_pose_prompt</code> — explicit biomechanical pose-transfer prompt (STRING).</li>
      <li><code>batch_desired_pose_prompt</code> — compact XYZ pose-transfer prompt with anatomical camera bearing and near/far spatial cues list aligned with batch_pose_image.</li>
    </ol>
    <p>When opening a known older or mixed-layout saved workflow, surviving camera output links are repaired by name and duplicate sockets removed. Old API type NativeV2 remains executable. Workflows using both old pose-data ports retain the compatibility node rather than losing links. If validation still fails, check the connected nodes and reconnect the camera outputs.</p>
    <h3>LoRA profiles</h3>
    <p>The profile catalog defines supported camera angles, framing, prompt syntax and suggested steps. The active catalog filename and version are shown in the node. Editing the profile JSON requires a ComfyUI restart.</p>
    <div class="vc-license">
      <p>OpenPose contract and color convention informed by andreszs / ComfyUI-OpenPose-Studio (MIT; LICENSE.OpenPoseStudio).</p>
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

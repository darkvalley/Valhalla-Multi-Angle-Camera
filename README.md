> **v2.15.42 — Effective Batch Counts:** the launcher counts current Desired/current camera as one when no explicit selection exists. Empty camera batches use the current generation camera, including the independent Desired target; Clear batch no longer resets the camera. See [release notes](RELEASE_2.15.42.md).

[Current user manual and Wiki](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/wiki) · [GitHub releases](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/releases) · [Report an issue](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/issues). Historical sections describe older versions; the v2.15.42 Wiki is the current operating guide.

> **v2.15.41 — P2 Visibility and Projection:** arm-height cues use actual joints and export projections; per-region occlusion estimates use the guide's anatomical volumes; shared local perspective rays support region and limb descriptions. See [release notes](RELEASE_2.15.41.md).

> **v2.15.40 — P1 Spatial Consistency and Camera Height:** independently describe chest, pelvis, face and legs; suppress hidden-eye directives, preserve declared support and separate physical camera height from aim. See [release notes](RELEASE_2.15.40.md).

> **v2.15.39 — Camera Height + Pose Prompt Disambiguation:** drag the gold focus point in Orbit to move camera aim height, and use stronger 3D prompt wording for frontal low poses so legs and torso are interpreted correctly. See [release notes](RELEASE_2.15.39.md).

> **v2.15.38 — Batch Poses:** select saved library poses in a numbered queue, then apply all selected camera angles to each pose in order. The compact node shows live counts. See [release notes](RELEASE_2.15.38.md).

## Batch poses quick start

Open **Start Editor → 3D reference → Batch → Batch poses → Choose from Pose Library…**. The picker starts on Saved poses; built-in library presets are available through the source filter. Click cards in order, then Apply selection. Use the up/down arrows to reorder, × to remove one pose and Clear poses to return to the current Desired. Choose camera angles normally. In Output, the frame selector and contact sheet identify the pose and camera. Each pose runs through the complete ordered camera list before the next pose. The selection is persisted by library ID in the existing workflow batch settings; it resolves the latest saved version at execution. The original Desired and library records are not overwritten. All selected poses share the active generation camera, projection, gaze and conditioning settings, while retaining their individual geometry and support contacts. See the release notes for defaults, limits and output semantics.

> **v2.15.37 — Artifact Prevention:** select the actual conditioning representation and skeleton opacity in Output. All 3D pose prompts now explicitly isolate guide colors, outlines and markings from appearance. See [release notes](RELEASE_2.15.37.md).
>
> **v2.15.36 — Five Findings Fix:** consistent multi-person prompts, natural occlusion, per-segment camera geometry, perspective editing and additional anatomy warnings. See [release notes](RELEASE_2.15.36.md).

## v2.15.37 conditioning controls

Open Start Editor → Output → Conditioning output. Choose **Colored Combined** (compatibility default), **Neutral Combined** (achromatic skeleton with gray anatomical volumes), **Volume Only** (no joint markings), or **Skeleton Only** (colored depth-aware OpenPose guide). Skeleton opacity 0–100% changes exported pigment, not editor colors or geometry. For combined modes 0% equals Volume Only; for Skeleton Only 0% is black. Opacity is disabled in Volume Only. Actual output and contact sheet show the selected conditioning frame. Skeleton/Volume inspection choices do not change output. Settings are serialized in pose JSON. All six ports and batch ordering remain unchanged. The optional third reference is for anatomical proportions, not pose or appearance. To isolate guide color artifacts, compare Colored Combined, Neutral Combined and Volume Only using identical inputs, seed, camera and model settings. No model-specific compatibility or elimination of generated artifacts is guaranteed.

Older sections below record historical changes; the v2.15.37 output contract supersedes legacy port descriptions.

> **v2.15.32:** Start Editor, batch gaze, per-landmark support and installation-wide view defaults. See [release notes](RELEASE_2.15.32.md).

## v2.15.29 — Anatomical Surface Rendering (P0)

- `batch_pose_image` now uses anatomical ellipsoids ported from the existing `pose_sketch.js` geometry (default width 100%). The head, neck, rib cage, waist, pelvis, limbs, palms, fingers and feet have separate solid volumes. Canonical masses are built once from original XYZ landmarks and projected with the existing camera/Facing Lock matrices for every frame.
- Analytic orthographic ray/ellipsoid intersections give the front surface depth at every covered pixel, including axial views. The combined image uses a shared surface visibility buffer and anatomical surface ownership; colored OpenPose strokes are composited as surface decals instead of additively blending independent images. A hidden limb cannot show through a different foreground anatomical group. This is still procedural ellipsoid geometry, not a detailed human mesh.
- Transfer fitting scales X, Y, Z, custom and detail depths together. The optional `valhalla_camera_depth.projection` metadata stores the projection and canonical masses for reproducible rendering; the existing OpenPose arrays and camera-depth rows retain their schema. JSON/KPS switching and all six native outputs remain in place.
- Camera behavior, pose editing, generated prompts and character-sheet crop logic remain unchanged. The frontend preview is still its existing vector renderer; its width/color and depth-shading preferences remain preview-only. Per-frame auto-fit and depth normalization remain enabled. No new dependencies are required.

For a clean installation, close ComfyUI, move the current node folder outside `custom_nodes`, extract the replacement folder, and restart. Confirm editor version 2.15.29 and make sure there is only one camera-node installation.

## v2.15.28 — reduced output ports

The active NativeV3 node now exposes exactly six outputs in this order: `batch_image`, `batch_prompt`, `suggested_steps`, `pose_data`, `batch_pose_image`, `batch_desired_pose_prompt`. `batch_pose_image` retains the combined Pose + Volume rendering and Facing Lock projection from v2.15.27. On workflow load, recognized saved output layouts are repaired by name, including duplicate old sockets; connections to intentionally removed outputs are disconnected, not reassigned. Back up your workflow before opening and saving it. NativeV2 and legacy API aliases retain their historical contracts. Raw NativeV3 API prompts must use the new numeric slots (0–5). No additional dependencies.

Historical notes below describe their respective older releases.

## v2.15.27 — Fixed-axis Facing Lock

With Facing Lock enabled, relative elevation is applied about the locked horizontal axis before azimuth. This preserves the vertical component of the facing direction at rear views (AZ 180, EL 0/30/60/90) and all other azimuths. This is a fixed-axis turntable mode, not a conventional spherical camera orbit: at side angles elevation includes screen roll and at rear angles positive elevation looks from the opposite vertical side. The same transform is used for preview, batch pose RGB, JSON and pose prompts. The world floor and original pose are unchanged. Clearing the last batch cell returns the locked preview to relative zero.

## v2.15.27 — Facing Lock

In Desired, orient the camera until the desired facing and horizon are visible. Click **Facing** to save that exact view as the batch origin. The Desired header reports the inverse camera angles (e.g. AZ 325 / EL -50 corresponds to actual Orbit AZ 35 / EL +50). Batch AZ 0 / EL 0 now uses the locked view; other angles are relative rotations around its camera frame, not sums of Euler angles. **Batch view** opens a relative preview at zero; select batch cells to inspect their relative angles, or drag empty space in Desired for inspection. **Normal view** returns to the ordinary absolute inspection camera. Click Facing again to unlock. The lock persists in the workflow pose JSON. Single pose outputs and reference sheet crop selection retain their existing semantics. Both batch pose images and batch pose JSON use the same composed camera basis; generated batch pose descriptions follow it. An empty batch uses relative zero. The editor's ground remains the world ground; no physical pose or joints are changed by the lock.

The active frontend has 13 outputs, matching the backend. Old 15-port workflows migrate retained links by name; disconnect retired mannequin links before upgrading. No extra dependencies.

# Valhalla Multi-Angle Camera
Version 2.15.21 — standalone ComfyUI custom node.

**2.15.21 — camera-space depth shading in pose outputs**

- `pose_image` and `batch_pose_image` render the original OpenPose RGB topology with depth-dependent brightness (40–100% of each color), interpolated along limbs. A per-pixel depth buffer draws nearer landmarks/segments over farther ones, based on the actual projected camera, including target rotation and all facial/hand/foot/custom landmarks.
- `pose_data` keeps the standard 2D coordinates/confidences and includes `valhalla_camera_depth` (larger Z = nearer; rows aligned with landmarks). New appended list output `batch_pose` provides one JSON string per `batch_pose_image` in the same order. No existing port indices change. No model or prompt changes.
- This is a depth-shaded skeleton, not a dense human depth map or a guarantee of Qwen pose adherence. No new dependencies or GPU inference.

**2.15.20 — fix node creation before graph attachment**

- Prevent the native LiteGraph factory from querying input connections when computing initial dimensions before graph attachment.
- Treat a temporarily detached node as having no resolvable upstream source; guard both native input lookup methods.
- Preserve the existing node ID, ports, profile/pose data, masks, batch selections and workflow migration behavior. No prompt or backend behavior changes.
- Regression tests reproduce the NullGraphError from the constructor and verify empty, connected, restored and temporarily detached editors.

**2.15.18 — guide-first camera-relative depth prompts**

- All 3D prompt outputs now use the pose guide as Qwen image_1 and the identity reference as image_2. Rewire existing 3D workflows accordingly; 2D LoRA prompt profiles are unchanged.
- Sort reliable camera-space Z landmarks from near to far, group nearly equal depths, separate staggered left/right limbs, and derive anatomical bearing, screen position and viewing elevation from the same world pose and camera as the skeleton.
- Preserve identity, appearance and illustration style generically; never enumerate garments or character attributes. Allow natural self-occlusion without inventing exact mesh visibility.
- Empty pose batches still use virtual Reset camera; explicit batches retain list ordering. Each encoder execution must receive one pose image, one identity image and the matching prompt, not a stacked pose tensor.
- For native Qwen 2.1, the encoder latent follows the first reference's aspect ratio. Connect its latent output to KSampler. No Pose Studio LoRA is required for this profile.

**2.15.17 — anatomical spatial camera prompts**

- Resolve camera bearing in the person's own anatomical plane (head/foot or front/back, plus left/right and oblique offset). Angles describe the body-relative bearing, not the editor's world azimuth.
- Describe nearer/farther head and feet, image-left/right arrangement, meaningful asymmetric knee depth and arm directions from the actual projected XYZ; do not infer missing landmarks or assert physical visibility.
- Six 60-degree views around a standard lying pose produce six distinguishable camera descriptions. Keep the compact positive template, unchanged pose images, batch ordering, empty-batch reset and 2D LoRA prompts.
- Multiple-person templates retain their explicit person count and receive per-person spatial cues.

**2.15.16 — compact positive XYZ pose-transfer template**

- Generates a concise eight-paragraph pose edit instruction in 3D: identity/pose reference roles, inferred world-space posture/support, selected limb and gaze cues, actual export-camera view, appearance preservation and one continuous full-body composition.
- Describes ground proximity, face-up/face-down/side poses and raised knees from XYZ geometry rather than fixed character attributes. No duplicated source-pose instructions or long negative lists.
- The appearance is inferred by the downstream image model from the identity reference, not guessed by the pose generator. Multi-person prompts retain their previous behavior.
- Single, explicit batch and empty-batch virtual Reset camera prompts all follow their corresponding pose images. 2D LoRA prompts are unchanged.

**2.15.15 — virtual camera reset for empty pose batches**

- With the batch selection empty in 3D pose mode, batch_pose_image renders exactly one desired pose from the selected profile's Reset camera azimuth/elevation and centered pivot.
- The batch_desired_pose_prompt and 3D batch_prompt describe the same reset view. The single pose outputs, current camera, locked Front, saved target geometry, identity image outputs and 2D batch behavior stay unchanged.
- Explicit batch selections retain their own angles and ordering.

**2.15.14 — single-subject pose transfer**

- Explicit identity-only and skeleton-only reference roles; complete replacement of the source posture, with exactly one character and no retained source figure.
- Small single-person 3D conditioning projections are uniformly enlarged and centered, with all keypoints and pose_data aligned. Normal-sized in-frame guides remain unchanged; multi-person composition is unaffected.
- Distinguishes face-up and face-down low poses when XYZ torso geometry supports that distinction.
- No new sockets, dependencies or model changes; 2D LoRA prompts are unchanged.

**2.15.13 — mode-aware prompt outputs**

- The existing `prompt` and `batch_prompt` ports automatically emit the
  selected LoRA camera prompt in 2D and the computed XYZ pose-transfer prompt
  in 3D. A 3D pose that is not ready produces an empty prompt, not a LoRA instruction.
- The inline prompt preview and Copy button are removed from both modes.
  Use an external string preview if needed.
- The two explicit desired-pose ports remain for workflow compatibility.
  All ten port indices, model settings, pose images and existing UI controls remain unchanged.

**2.15.12 — automatic XYZ desired-pose prompt**

- Appends two new STRING outputs: `desired_pose_prompt` (single) and
  `batch_desired_pose_prompt` (ordered list aligned with `batch_pose_image`).
  The previous eight port indices and legacy eight-port API types are unchanged.
- Calculates a ready-to-use English pose-transfer instruction from the current
  desired 3D keypoints, limb bends, relative ground proximity, body and head
  orientation, projected left/right/up/down/depth and actual output camera.
- Uses optional pupil and eye-contour landmarks to estimate eye glance relative
  to the head; does not claim exact eye fixation or infer hidden details.
- No new Python dependencies, external AI or model downloads.
- Connect the desired `pose_image` to Qwen `image_1`, the single selected identity
  image to `image_2`, and the new STRING to the text encoder prompt.
  For batch rendering connect the three corresponding batch outputs.
- The prompt defaults to a single full-body illustration on a light cream
  background, preserving identity and visual appearance from the reference.
  Pose output images, framing, original camera prompts and existing widgets
  are unchanged. Classification is heuristic, not biomechanical validation.

**2.15.11 — Orbit mouse sensitivity**

- A workflow-local Orbit sensitivity slider sits next to Sketch Width.
- Min tracks the mouse in the projected Orbit viewport (the camera remains
  on its orbital sphere; AZ/EL handles retain their axis constraints).
  Empty-space linked camera inspection also uses a finer angular rate.
- Max is the original drag speed and remains the default. Zoom, pose
  editing, Local Orbit, Front Lock, prompt and output math remain unchanged.
  Existing angle limits and snapping still apply.
- Cache-isolated assets: `frontend_21511/v21511/`.

**2.15.10 — Shared Orbit camera and fixed world XYZ**

- Desired model, sketch, joints, grid and world XYZ all use the real Orbit
  camera AZ and EL. Only the Desired title shows the apparent inverse
  AZ/EL (Orbit 30°/30° → Desired 330°/−30°).
- Model-only Local Orbit edits retain the fixed XYZ directions. The
  Composer Front/Side/Back shortcuts use world AZ 0°/270°/180°;
  they never reinterpret model anatomy or change the saved pose.
- Below-world EL (negative Orbit EL), Back opacity dims the floor, sketch,
  bones and joints without dimming the world axes or conditioning images.
- Single and explicit batch pose outputs use their real generation camera
  angles; independent Desired camera under Front Lock is preserved.
- Current view, layout, prompts, pose formats and socket order are unchanged.
- Cache-isolated assets: `frontend_21510/v21510/`.

**2.15.9 — Synchronized Desired model axes (superseded)**

- Desired XYZ now uses the selected model's actual local frame and the 
  exact same projection as its sketch, joints and limbs. Saved/reloaded 
  180° orientations and live Local Orbit drafts keep the blue positive Z 
  arrow pointing toward the model's front. The axes no longer follow the
  independent world-floor camera.
- The ground plane remains world-aligned, and underside opacity still
  uses the actual Orbit elevation. No changes to pose data, output angle
  calculation, prompts or camera gestures.
- Cache-isolated assets: `frontend_2159/v2159/`.

**2.15.8 — Model-relative Front view**

- Pose Composer Front now looks from the selected character's actual
  positive local Z (blue) direction, including saved whole-character
  rotations baked into keypoints and saved rigid rotation matrices.
  Side and Back use the same local frame; Top and Orbit remain world views.
- In Composer, projected model XYZ guides follow the selected character;
  the ground grid remains world-aligned. When a local arrow points straight
  at or away from the viewer, a dot or cross distinguishes its direction.
- Camera shortcuts do not edit geometry, library records, prompts or pose
  outputs. The main Desired pane retains its independent world guides.
- Cache-isolated assets: `frontend_2158/v2158/`.

**2.15.7 — Desired model orientation and underside visibility**

- Apply the counter-yaw to the Desired object rather than the camera basis.
  This reverses its facing without mirroring left/right landmarks or changing
  the canonical pose. The header reports the inverse object AZ/EL.
- Desired world XYZ, cardinal labels and ground use the actual Orbit camera,
  independently of the object rotation. They stay fixed during Local orbit.
- At negative world elevation, Back opacity dims the sketch, all joints,
  bones, detail and custom nodes, including selections and hover highlights.
  The opacity is display-only, never baked into the pose-conditioning output.
- Desired preview and single/batch pose outputs use the same model orientation.
  Current image and LoRA prompt are unaffected. Cache-isolated assets:
  `frontend_2157/v2157/`.

**2.15.6 — Counter-rotating Desired Pose**

- Desired uses inverse camera angles: AZ = (360 − Orbit AZ) mod 360,
  EL = −Orbit EL. For example, Orbit 30° / 30° becomes Desired 330° / −30°.
- Applies to the live editor, Front Lock, batch inspection and projected
  pose_image, pose_data (JSON/KPS) and batch_pose_image. Current, reference
  images, prompt, batch selections and canonical 3D pose remain unchanged.
- Cache-isolated assets: `frontend_2156/v2156/`.

**2.15.5 — Fixed-world camera orbit and full-character local rotation**

- Select a complete character or Select all, enable Local orbit and drag a
  point or an XYZ ring. Full-character rotation uses the skeleton centroid,
  not a hip or an ankle. Horizontal drag rotates about the vertical world
  axis even at a tilted camera angle. Rotate repeatedly through 360°.
- Full-body rotation preserves all bone lengths and detail geometry. A rigid
  vertical displacement keeps the model above Ground Y=0; padding is added
  only where needed to fit the rotated landmarks. Separate limbs still
  respect their joint, floor and canvas constraints.
- Ordinary camera drags change the camera only, including with Front Lock:
  Current and its prompt stay fixed, Desired uses its own actual AZ/EL.
  The fixed 3D pose is not rotated or rebased at unlock. Shift-drag Orbit
  remains an explicit target roll. Existing baked locks migrate without a
  visual jump. Reset camera no longer discards intentional pose rotation.
- Single pose outputs use the active Desired camera when Front is locked;
  explicitly selected batch poses use their own physical batch angles.
  No socket changes or additional dependencies.
- Cache-isolated assets: `frontend_2155/v2155/`.

**2.15.4 — Shared XYZ axes and orientation labels**

- Removed the redundant Outline photo-plane checkbox and its rendering;
  older workflows ignore the obsolete preference. The Sketch silhouette
  and its width/color controls are unchanged.
- The existing XYZ and Labels toggles now also control Current, Desired,
  and Pose Composer. The axes use the exact camera/pose projection,
  including pan, zoom and Front Lock, with consistent X red, Y green,
  Z blue and positive Y pointing upward. Labels show the cardinal
  azimuths and TOP/BOTTOM independently of XYZ.
- Visual aids only; no pose, conditioning image, or dependency changes.
  Cache-isolated assets: `frontend_2154/v2154/`.

**2.15.3 — Ground grid underside opacity**

- Back opacity now also controls ground-grid visibility when looking
  upward (negative inspection elevation) in Orbit, Current, Desired,
  and Pose Composer. At 0% the underside grid fades out entirely;
  at 100% it has its normal visibility. The grid at zero or positive
  elevation is unchanged, and each viewport uses its own camera angle.
- No new slider, pose-data changes, or Python dependencies. Grid snapping
  and world Y=0 constraints remain independent of visibility.
  Cache-isolated assets: `frontend_2153/v2153/`.

**2.15.2 — Expanded Head Postures**

- 29 head-posture presets in five categories: Neutral, Side tilt,
  Forward / backward, Head turn, and Combined. Includes subtle, standard
  and pronounced tilts/turns, backward tilt, near-profile shoulder looks,
  and combined rotations. All six primary cervical movement directions
  are represented (research: PMID 11853078, PMID 12177547).
- Shift-click head/face landmarks in Current, Desired or Composer to
  choose from the grouped Head posture menu independently of Facial
  expression. Composer Detail poses includes head-posture thumbnails
  with text search and category filters. Face-expression filters are
  remembered separately.
- Postures set an absolute orientation relative to the torso, not the
  inspection camera or the previously chosen posture. Upright faces
  the torso's front. The neck anchor stays fixed; all existing head,
  facial and attached custom points undergo one rigid 3D rotation.
  Existing expressions, confidences and bone distances are retained.
  If a pose does not fit the editable bounds, it is rejected without
  clipping or shrinking.
- The 371 full-body library poses and 32 facial expression presets are
  unchanged. No new Python dependencies or changes to node outputs.
  Cache-isolated assets: `frontend_2152/v2152/`.

**2.15.1 — Complete contextual Quick Poses**

- Shift-click a landmark in Current, Desired or Pose Composer to see
  separate dropdowns for every applicable local preset family. Head and
  face expose **Head posture** and **Facial expression**, including all
  32 expression templates grouped by the gallery's six categories.
- Arm and hand points expose arm posture and hand gestures for the
  selected side; leg and foot points expose leg and foot postures.
  The original primary region still controls Shift-drag until applying
  another family, which then highlights the affected region for local orbit.
- Combine choices without reopening the quick menu; each applied preset
  uses the same anatomical engine as Detail poses and one Undo action.
  The other character/body regions remain unchanged. The linked-landmark
  assignment popup and detailed thumbnail gallery remain available.
- No changes to the pose library, Python dependencies or node outputs.
  Cache-isolated assets: `frontend_2151/v2151/`.

**2.15.0 — Unified adult pose library & explicit reference fitting**

- All 371 built-in poses (415 people) use the original Standing adult
  3D skeleton: identical limb lengths, torso length, hip and shoulder
  spans, and canonical head geometry. Grounded gestures and lifted scenes
  are kept distinct. Multi-person presets use equal adult world units.
- Larger poses expand their editable canvas rather than shrinking their
  skeleton. The pose library's existing category, record and favorite IDs
  are retained. The server updates cached built-ins once and backs up the
  old library to `user/valhalla/pose_library.pre-adult-standing-v1.json`.
  Existing workflow poses, My poses and saved variants are not rewritten.
- Library selection in Current and Desired loads the pose at its own
  world scale, opens pose options, and resets viewport zoom/pan. Current
  retains the reference orientation calibration. The source photograph
  has its own frame, independent of the enlarged pose canvas.
- **Fit view** resets viewport zoom/pan only. **Fit reference** deliberately
  scales the complete 3D pose into the reference image bounds, maintaining
  proportions, orientation and relative positions. It is an undoable
  action, not an automatic consequence of loading. Available in Current,
  Desired and Composer when a reference is connected.
- **Normalize adult** is an explicit retarget operation on the editable copy,
  requiring all 18 body joints. Save as a new pose/variant to keep existing
  My poses intact. Arbitrary custom partner contacts may need manual
  adjustment. Built-in authored partner contacts use their IK/assembly
  rules rather than stretching limbs.
- No new Python dependencies. Cache-isolated assets: `frontend_2150/v2150/`.

**2.14.2 — Refined sketch width controls**

- Narrowed Sketch outline width to 75–170% of the neutral silhouette,
  retaining 5% increments. The slider shows only **Min** and **Max**, with
  no numerical readout, in Full View and Pose Composer.
- Previously saved sketch widths outside the new range are clamped without
  changing colors or poses. No other visual controls or outputs changed.
  Cache-isolated assets: `frontend_2142/v2142/`.

**2.14.1 — Individual character sketch appearance**

- Replaced the global gender-based sketch style with **Character 1, Character 2, …**,
  a native color picker and an outline Width slider (25–300%, 5% increments).
  Each numbered character has independent appearance preferences. New slots
  receive distinct default colors; the first retains the original neutral color.
- Width changes cross-sections in actual 3D (both width and depth), not joint
  coordinates, bone lengths or the exported pose. The joined silhouette is
  rendered separately for each person and sorted by approximate average
  camera-space depth. Individual limbs are not a full occlusion simulation.
- The Sketch controls are in the fullscreen camera options and also in
  Pose Composer. The same workflow-local preferences apply to matching
  character numbers in Current, Desired and Composer. They follow the
  numbered slots rather than permanent character IDs; deleting/reordering a
  person changes its slot. Settings for temporarily absent slots are retained.
- Appearance preferences persist with the workflow, not pose library JSON;
  no changes to OpenPose IMAGE/JSON/KPS outputs. Older workflows with the
  previous style migrate to neutral 100% (default) or approximately 115%
  width, without retaining the old selection label.
- No new Python dependencies. Cache-isolated assets: `frontend_2141/v2141/`.

**2.14.0 — Separate character-view IMAGE batches**

- New optional `character_views` IMAGE input accepts exactly four or six individual
  reference frames in one tensor (ComfyUI's native **Batch Images** output).
  This is distinct from the existing `character_sheet` contact-sheet input
  and from a ComfyUI execution list (OUTPUT_IS_LIST).
- Run the camera node once to obtain the real individual previews. In the
  same inline mapping area, assign each numbered thumbnail its absolute
  viewpoint: Front 0°, 3/4 45° (nose left), Side 90° (nose left),
  Back 180°, Side 270° (nose right), 3/4 315° (nose right).
  Four images require Front, Back, one Side and one 3/4; either side is
  valid. Six images require all six viewpoints. No duplicate assignments.
  Missing opposite views can be mirrored; real assigned opposite photos
  always take priority. Click **Open camera views**; use **Views** to reopen
  the assignment editor (including in maximized mode).
- The mapping stores frame indices in a separate hidden workflow field.
  Existing sheet crop boxes remain intact when changing input mode.
  Input priority: character_views, then character_sheet, then image.
  Changing the number of frames requires a new map; if you change the
  input order, verify/reassign the arrows manually.
- Current and Orbit use the selected real viewpoint. Single image output is
  a single original tensor frame (or its horizontal flip), not a preview
  thumbnail; batch_image remains an ordered IMAGE execution list matched to
  batch_prompt. Desired pose is unchanged. Before assignments are complete,
  the preview run returns the first frame and disables pose output;
  run only the camera node to acquire previews before running downstream
  generation. For detector input, supply keypoints from the assigned Front.
- Batch Images normalizes all input sizes to the first image as part of
  ComfyUI's upstream batching. Prefer matching resolutions/aspect ratios.
  Older ComfyUI installations can chain two-input ImageBatch nodes instead.
  No new Python dependencies. Cache-isolated assets: `frontend_2140/v2140/`.

**2.13.4 — Physical character-sheet orientation calibration**

- Fixed the source of the reversed Step forward / backward behavior when a library pose is loaded at Front then inspected from a mapped side. The legacy camera-side setting could describe the opposite of the actual photographed subject. Current now anchors new single-person sheet-library poses to canonical Front; a subsequent camera orbit does not change anatomy or world yaw.
- Character-sheet Masks defaults to **Auto · detect profile direction** for new and legacy configurations. A conservative, local, model-free check compares the actual nose/neck and shoe/ankle silhouettes of the original full-body Side crop. Only when both independently agree does it correct the physical side assignment; the original photo and mirrored counterpart are mapped to their actual camera sides. The same check runs on the ComfyUI backend before image/batch crops, even when no editor is open.
- Ambiguous/non-standing/cropped/noisy references retain the last configured side. Choose the visible Nose points LEFT or RIGHT option in Masks to explicitly override automatic detection. Manual overrides are persisted and never auto-reversed. When automatic calibration corrects a legacy mapping it removes the obsolete profile-overlay reversal to avoid a double flip. The independent Facing control remains available for exceptional references.
- Regression tests reproduce the exact Front-library-load → side orbit → Shift-click knee → Step forward sequence, both physical profile directions, mirrored fallback, undo, unchanged Desired and correct backend image/batch selection. No new dependencies, pose catalog or socket changes. Cache-isolated assets: `frontend_2134/v2134/`.

**2.13.3 — Reference-facing correction in Current**

- Library selections now retain the established single-person Current heading for both IMAGE and character sheets, rather than resetting sheet references to canonical yaw on every load.
- A compact **↔** button beside Current's lock reverses the reference-facing orientation. On a sheet, it calibrates the front/back pair or the profile/three-quarter pair, including real opposite views and mirrored fallback. The actual photo, camera, prompt, batch and Desired remain unchanged. The calibration is saved with the workflow and retained on further library loads; click again to restore the mapped direction. A new sheet resets the calibration.
- For a plain IMAGE, ↔ makes a rigid 180° yaw edit of all Current landmarks, including details and graph points; Undo restores it. Subsequent library selections keep that heading.
- The mask editor explicitly describes which way the subject's nose points. If the **camera-to-image mapping** itself is incorrect (rather than only the pose overlay), correct that choice in Masks; this also keeps image/batch outputs consistent with the named camera angles. A facing calibration changes Current only; it is not automatic visual recognition of the image.
- No changes to the pose library, Python dependencies or node sockets. Cache-isolated assets: `frontend_2133/v2133/`.

**2.13.2 — Reference-aligned Current pose orientation**

- Loading a single-person pose from Current's library aligns its world heading to the reference once; character sheets use their canonical front, ordinary IMAGE uses the established Current heading when available. Saved target rotation is baked into the loaded copy and yaw is aligned without rotating the camera again. All landmarks, including detail depths and custom points, share one uniform 3D fit. Multi-person scene orientations remain relative to each other.
- The Current sheet overlay and editing use the actual selected photo angle, including an unmirrored opposite fallback. Desired retains the continuous camera angle, as do the batch markers and generation settings. The sheet crop stays at its own aspect ratio and the overlay has room for a forward step outside the photograph.
- The sketch fallback feet and Quick Poses share a pelvic/shank direction. Collapsed side-view landmarks and clearly conflicting head/body axes use facial evidence instead of an arbitrary screen axis. On loading Current, an unambiguously backward pair of feet in an upright stance is corrected on the working copy only.
- Existing library records (371 built-ins, personal poses, favourites and variants) are not rewritten. Desired and Composer load authored orientation unchanged; the reference-alignment rule applies only to Current's library. A 2D reference cannot reveal unobserved 3D twist; manual orientation remains possible. No new dependencies. Cache-isolated assets: `frontend_2132/v2132/`.

**2.13.1 — Anatomical Quick Pose corrections**

- Reviewed all 95 quick-pose options in Current, Desired and Pose Composer (Shift-click preset menu and local detail gallery): 30 arm/leg options, 16 hand gestures, 12 foot options, five head postures and 32 facial expressions.
- Knee flexion follows the pelvic lateral axis and the existing thigh, including when the upper body is twisted. Bent knee keeps the hip and knee fixed; the lower leg flexes rearward. Forward/back/side steps, seated, kneeling and raised knee use valid posterior flexion, without knee hyperextension or sideways collapse.
- Bent elbow preserves the upper arm and flexes toward the anatomical anterior; hand-on-hip uses a fixed-length two-bone target solve. Humerus, forearm, femur and shank lengths are preserved. Existing hand/foot details travel with the distal limb using a local anatomical frame.
- Handed palm orientation corrects inward finger curls; finger segment lengths stay consistent and the pinch solves thumb-to-index contact. Foot presets use the shank-relative frame and retain the body anchor; near the floor, sole clearance is constrained. Head presets rotate all present head landmarks and face details rigidly around the neck. The inner lip ring follows the same curvature as the outer ring.
- If an edit cannot fit within the floor/canvas with its existing limb lengths, the editor reports insufficient space instead of shrinking bones; move the person/anchor and retry. The skeleton is an editable artistic approximation, not an anatomical joint-limit or musculoskeletal simulation.
- Leg and bent-arm thumbnails emphasize the side view. Previous 371 built-in presets and user save records remain unchanged; no new dependencies. Cache-isolated assets: `frontend_2131/v2131/`.

**2.13.0 — Activity gestures and glamour figure studies**

- 371 built-in presets across the same 16 categories. Added 77 activity studies covering running, jumping, loitering, breaking, ballet, playing, rocking, working, fighting, crowd gestures, walking, showing off and stretching. Added 14 adult glamour/portrait silhouettes in Sexy poses (now 46).
- Reference sketches were reviewed for distinct silhouettes; overlapping poses, repeat camera views and minor variants were consolidated. These are original 3D interpretations, not exact reconstructions or physical exercise instructions. No reference artwork or prop meshes are embedded.
- Each new person has 136 editable landmarks. Foot aims and hand orientation improve selected floor and cheek-framing poses. The linked-hands game joins three individually editable figures in one scene with shared ground and aligned palms. All 280 earlier records remain unchanged; saved custom poses, variants and favorites remain intact.
- No new Python dependencies. Cache-isolated assets: `frontend_2130/v2130/`.

**2.12.0 — Romantic partner pose collection**

- 280 built-in presets across 16 categories. Added 21 independently authored full-body couple compositions in the new **Partner poses** category, inspired by user-supplied posture sheets. Repeated compositions were consolidated; upper-body references received artistically inferred lower-body geometry.
- Includes cradle carry, playful lifted hugs, lifted kiss, supported front carry, cross-legged lap poses, chair back hug, seated/crouching and shoulder-rest poses, standing kisses and comforting embraces.
- Each partner has 136 independently editable 3D landmarks. A two-bone contact solve retains arm lengths while placing hand palms near authored shoulder, neck, waist, upper-leg and other partner contact targets. A common scene origin and ground plane preserve lifted and grounded compositions through load, edit, save and export.
- All 259 previous presets, their IDs, saved personal poses, variants and favorites remain unchanged. No reference artwork is embedded or distributed. These are stylized artist references, not exact 3D reconstructions, biomechanical simulations or instructions for physical lifts.
- No new Python dependencies. Cache-isolated assets: `frontend_2120/v2120/`.

**2.11.0 — Yoga, acrobatics, fashion and glamour pose expansion**

- 259 built-in presets across 15 categories. Added 20 Fitness & yoga, 18 Acrobatics & balance, 20 Fashion & portraits and 32 adult, non-explicit Sexy poses (glamour, pin-up and boudoir portrait silhouettes).
- The new yoga collection covers standing asanas, balance, seated, kneeling, prone and supported forms. The acrobatics collection includes nine two-person scenes, of which four are elevated partner balances.
- Elevated partner presets use scene-wide grounding rather than independently flattening each person when loaded into Pose Composer. The scene's lowest landmark remains on Y=0, while the supported participant retains its height. An explicit Ground person action still works on a single person.
- Every new participant has 136 editable 3D landmarks. All 169 previous presets, their IDs, existing saved poses, variants and favorites remain unchanged.
- Common pose vocabulary and posing styles were consulted as inspiration (Pocket Yoga's public pose dictionary, Tummee's public Acro Yoga taxonomy and general fashion/portrait references). All joint geometry is locally authored: no external images, illustrations, pose files or proprietary catalogs are distributed. These are stylized artist references, not physical training or safety instructions; empty-space props and support surfaces are not part of the skeleton data.
- No new Python dependencies. Cache-isolated assets: `frontend_2110/v2110/`.

**2.10.0 — Extended original 3D pose library**

- 169 built-in presets across 14 categories, including 147 new independently authored full-body poses. No third-party reference pose data or model assets are copied.
- New categories: Daily life, Fashion & portraits, Dance & ballet, Sports & athletics, Combat & action, Fitness & yoga, Acrobatics & balance.
- Each new person includes 18 body joints, 70 facial landmarks, 21 landmarks per hand and 3 per foot (136 landmarks total), with editable XYZ depth.
- Existing pose IDs, saved personal poses, variant links and favorites are preserved. The server merges newly shipped presets into the existing single JSON library automatically. Search, favorites, category filtering, thumbnail previews, and Pose Composer are unchanged.
- Jump, swimming and other non-standing poses are presented as grounded silhouettes (lowest landmark at Y=0); reposition them in the editor as desired. These are stylized artist references, not motion capture or biomechanical simulations.
- No new Python dependencies. Cache-isolated assets: `frontend_2100/v2100/`.

**2.9.9 — Full facial expressions and 3D rotation gizmo:**
- 70 complete facial landmarks, including right/left pupils (indices 68/69), for a total of 136 standard landmarks per fully detailed person. Pupils are gold in the editor and can move independently of the head. Imported 68-point poses remain unchanged until Add guide or a facial preset is applied; Add guide fills missing pupils at the existing eye centres, preserving existing geometry and depth.
- All 27 requested emotion categories, plus five basic presets (Neutral, Smile, Frown, Eyes closed, Right wink). A total of 32 original editable expression templates with individual brow, lid, mouth and gaze configurations. These are artistic approximations rather than a unique scientific classification. Existing Angry/Surprised preset IDs remain compatible under the Anger/Surprise labels.
- Click a facial landmark in Advanced Composer, or click it and open the pose options (…) in Current/Desired. The Facial expressions gallery offers thumbnails, category and text filters. Applying a template is one undoable edit and preserves the existing jaw/nose, head pose and unrelated regions.
- Local orbit now displays an original projected X (coral), Y (green), Z (blue) rotation gizmo and a gold view-roll ring around the selected pivot. Drag a ring to constrain the rotation to that axis; direct selected-landmark drag still works. Drag empty/dimmed space outside the rings to orbit the camera. The mode stays active; rotations preserve rigid geometry and floor constraints. Select person/all uses a hip pivot when available.
- No new Python dependencies. Cache-isolated assets: `frontend_299/v299/`.

**2.9.8 — Direct local orbit mode:**
- Each pose viewport (Current, Desired and Advanced Composer) has a compact Local orbit OFF/ON button. The former floating rotation pad and step controls are removed.
- Ctrl+right-click a joint to select its distal branch, apply a detail pose, or Ctrl+click a set of points. Turn on Local orbit and drag any selected landmark directly; the selected branch rotates rigidly around the gold pivot. With no group selected, grabbing a joint automatically selects its rotatable branch. Horizontal/vertical drag changes yaw/pitch in the current camera basis; Shift-drag rolls.
- In local orbit mode, unselected landmarks and their connections are rendered at 18% opacity. Empty or dimmed space still drives the existing camera orbit; middle/Shift-drag empty space pans and the wheel zooms. Selection and mode survive camera rotation and repeated drags. Esc clears the selection; the toggle restores normal editing. Front Lock still controls which camera can move.
- Each completed local rotation is one undoable edit; a cancelled gesture does not change the pose. Rigid floor/canvas/depth limits, existing batch/masks, native node geometry and output formats remain intact.
- No new Python dependencies. Cache-isolated assets: `frontend_298/v298/`.

**2.9.7 — Compact normal view and full editing workspace:**
- Normal view keeps the camera/pose panels, reference and masks controls, essential camera toolbar, suggested steps and prompt. Profile catalog details, visual options, subject description, hints and batch matrix are shown in the maximized editor; catalog errors remain visible in normal view.
- Click Batch angles from normal view to open the maximized batch editor. Restoring normal view preserves the batch selection, camera, poses and native graph size.
- The native node title carries the release version; neither editor header repeats it. An ⓘ button sits beside the first output row, and a JSON/KPS badge sits next to the pose_data output. Both actions are also available in the fullscreen header and node context menu.
- No new Python dependencies. Cache-isolated assets: `frontend_297/v297/`.

**2.9.6 — Context-sensitive detail poses and local 3D orbital control:**
- In Advanced Pose Composer, click any landmark (or choose it in the landmark selector) to reveal a **Detail poses** gallery with schematic thumbnails. Wrists/fingers offer handed gestures, ankles/toes offer isolated foot poses, facial landmarks offer expressions and head posture, and shoulders/elbows/hips/knees offer the associated limb. Choosing a related arm or leg is an explicit alternate category. Full pose browsing remains separate.
- Eight hand gestures per side, existing arm/leg presets, five head postures, six foot gestures per side, and seven facial expressions. Applying a hand, foot, or expression creates missing detail landmarks and preserves other regions, the selected person's body anchors, other people and the current camera. Applying a preset is one undoable edit.
- **Local orbit** appears after Ctrl+right-click branch selection in Current, Desired and Composer, or after a detail preset is applied. The gold double ring is the fixed pivot. Drag the orb horizontally/vertically for yaw/pitch in the current camera basis; Shift-drag for roll. Six ±10° buttons allow fine adjustments. A facial expression applied in the Composer selects the complete head and uses the neck as pivot when present.
- The local rotation rotates the actual selected 3D coordinates, including attached custom landmarks and relative depths, not the camera or global pose. All selected points move rigidly together; rotation stops at floor/canvas/depth bounds rather than deforming the shape. One drag (or step button) is one undo entry. Esc clears the selection; the orb close button hides the control without changing the pose. Existing camera navigation, group translation, JSON/KPS and batch outputs remain unchanged.
- No new Python dependencies. Cache-isolated assets: `frontend_296/v296/`.

**2.9.5 — Pose library management and landmark accessibility:**
- My poses is an inclusive collection of all personal records. Assign a saved pose to Standing, Movement, Sitting, or another category; it appears alongside the presets with a gold border. Uncategorized older records remain in My poses. Add a custom category if needed.
- Name, category, description and search tags can be edited with the pencil on personal pose cards. Search includes metadata. The star marks built-in or personal poses as favorites; Favorites is a separate collection. The trash button confirms removal of a personal pose without removing its variants or changing saved workflows.
- Pencil → Load to edit pose opens the pose for landmark editing. Save pose still defaults to a new variant; explicitly choose Update original to replace a personal record. Presets cannot be modified or removed. All metadata and favorites are saved in the existing server-side JSON, with backward-compatible fields and atomic writes. Deleted legacy browser poses stay deleted after reload.
- Point size (50–300%) is a shared, workflow-persisted visual slider in Current, Desired and Advanced. A bright ring indicates the exact point a normal left drag will pick, including detail and custom landmarks, coincident points and selected groups. It does not change canonical pose data, exports, or undo history.
- No new Python dependencies. Cache-isolated assets: `frontend_295/v295/`.

**2.9.4 — Synchronized batch pose inspection and paired outputs:**
- Current follows the live azimuth/elevation during batch inspection; Desired projects from the same camera and displays the inverse angles in its title. Drag an empty canvas in any of the three panes; the selected batch and canonical pose do not change. Lock orbit freezes the overview only. Existing Front Lock target rotation remains independent.
- Output order: image, prompt, batch_image, batch_prompt, suggested_steps, pose_image, pose_data, batch_pose_image, desired_pose_prompt, batch_desired_pose_prompt, batch_pose (appended in v2.15.21). The five batch lists have identical length and selection order. Each character-sheet batch image uses its own selected angle's full-resolution crop, including optional actual opposite views or mirrored fallback; a regular image is repeated. Differently sized crops remain individual IMAGE list items.
- **Pose data: JSON/KPS** switches the pose_data output format between a JSON string (default) and the existing POSE_KEYPOINT object. Disconnect pose_data before changing the type.
- Native node ID is now `ValhallaCameraNativeV3`; known saved workflow ports migrate by name and type, with existing JSON/KPS connections inferring the format. Old API clients and workflows wired to both legacy pose-data outputs retain a deprecated v2 compatibility node rather than losing wires. For that exceptional case, use a new v3 node for the new features.
- No new Python dependencies. Cache-isolated assets: `frontend_294/v294/`.

**2.9.3 — Character sheet views during batch inspection:**
- The Orbit center card now switches between the nearest mapped Front, 3/4, Side and Back views as the batch camera overview rotates. Optional opposite views take precedence over mirrored fallbacks. The displayed crop faces the viewer without an extra azimuth transform.
- Orbit lock fixes the center crop to the schematic home viewing direction; independently inspecting Camera Look/Current does not change it. Outside batch mode the established fixed Front card is retained.
- The front crop remains the canonical scene geometry: switching inspection crops (even those with different aspect ratios) does not move selected camera markers, change the pivot, generation angles, prompt, batch entries, source pose, or output image. No new dependencies. Cache-isolated assets: `frontend_293/v293/`.

**2.9.2 — Ground and move the complete pose:**
- **Ground** next to Focus/Fit moves all present landmarks of the entire pose vertically until the lowest point contacts world Y=0, including hands, face, feet, custom landmarks and every person. The operation preserves the relative geometry, depth, camera and source image; it does not scale or change the pose.
- **Select all** highlights every existing landmark, regardless of the previous detail filter. Drag any highlighted point to move the whole pose as one rigid group, with existing grid snap and floor constraints. Esc clears the selection. In Advanced, the existing Select person action remains available for an individual person's horizontal movement on the floor.
- Ground works even with the grid hidden; already grounded poses do not make a new undo entry. Ground and each complete group drag can be undone/redone in one step. If an imported pose is taller than its canvas, Ground reports that it cannot fit without changing its shape.
- Available in Current, Desired and Advanced, including the maximized editor. No new Python dependencies. Cache-isolated assets: `frontend_292/v292/`.

**2.9.1 — Maximize the complete editor inside ComfyUI:**
- The top-right rectangle button opens a full-window editing surface inside the current ComfyUI browser/Desktop window, with the original live Orbit/Current/Desired panels, pose options, batch controls and prompt. The overlapping-rectangles button restores the regular node. Escape restores the node when a local selection or nested dialog does not own it.
- Larger text and controls, responsive window resizing, and a synchronized LoRA profile selector (disabled when Front is locked). Existing pane visibility and 2D/3D mode are respected; three panes are available in 3D mode.
- The native widget remains mounted in the graph and keeps its dimensions. Only the live editor children move to a modal surface; no duplicate editor, camera or undo stack is created. Mode/batch changes while maximized do not resize the node; restoring retains committed edits, camera, selected points and settings. Node deletion/disconnect closes the overlay safely.
- No modifications to the shared pose library file, backend sockets, clean startup layout or Python dependencies. Cache-isolated assets: `frontend_291/v291/`.

**2.9.0 — Unified Pose Library and Advanced Composer:**
- A full-size modal above all view panels, with 22 original preinstalled body poses, eight categories, thumbnail cards, search, preset/saved filtering and pagination. Current, Desired and Advanced share one server-side library.
- **Load pose** browses that library. **Import pose JSON** is available inside the browser for existing OpenPose files. **Save pose** creates a new named record, with a default variant of the loaded pose and its category. Existing records are never overwritten; duplicates receive a suffix. **Export pose** alone downloads a standalone editable OpenPose JSON.
- Both presets and saved records live in one persistent file: `valhalla/pose_library.json` relative to the ComfyUI user directory (normally `ComfyUI/user/valhalla/pose_library.json`). The custom-node package contains the read-only initial catalog. First access creates the file; it survives server restarts, browser changes and custom-node updates. Legacy browser-stored named poses are copied idempotently and kept intact as a backup. Back up the library file to transfer all poses, including variants. Save errors are reported without claiming success.
- Advanced now shares the inline renderer, editing gestures, full detail groups, contextual guides, anatomical presets, manual/branch selection and local undo/redo. The larger orbit canvas has Front, Side, Back, Top and Orbit shortcuts. Drag empty space to orbit; wheel zooms; middle/Shift-drag pans. Ground is always shown; newly opened/loaded/added people are aligned to Y=0, individual edits cannot cross the floor. Choose a person (or Select person) to highlight all its landmarks, including details and custom points; drag to translate as a rigid group in X/Z on the floor, or Ground person to align it again. Snap can be disabled. Apply commits the composer as one edit; Cancel discards the working pose, but explicit library saves remain saved.
- Pose history is retained through native node reconfiguration when the pose is unchanged; genuine external pose replacement resets stale history. Undo and Redo operate on the focused editor and report availability. Library dialogs do not resize the node; the no-image startup and reference-gated layout are unchanged.
- Single node package, no added Python dependencies; version-isolated frontend `frontend_290/v290/`.

**2.8.9 — Manual and distal pose multi-selection:**
- Ctrl + left-click toggles individual landmarks in Current and Desired. Ctrl + right-click adds the clicked point and all distal points in its anatomical branch. For example, an elbow selects itself, the wrist and all present finger landmarks (not the shoulder); a knee selects itself, ankle, toes and heel (not the hip). Finger joints select toward the fingertip. Unrelated or upstream custom links are excluded. Ctrl + right-click can add several branches to the same selection.
- Turquoise highlights and the selected-point count identify the transient set. Left-drag any highlighted point (also Ctrl + left-drag when adding a point) to translate all selected points in the current camera plane. Ctrl + left-click deselects individual points; Esc or a plain click outside clears the selection. Pose selection is local to each panel, not saved in workflow JSON.
- One shared world-space delta keeps the selected group rigid, including multiple people, and respects grid snap and the floor. Relative detail depth is compensated so an unselected finger/face/foot does not move when just its body anchor is manually selected. A group drag remains a single local undo/redo operation. Shift-click anatomical presets, ordinary right-drag connections, zoom and pan remain available.
- No changes to the node outline, backend interfaces or dependencies. The release-specific frontend is `frontend_289/v289/`.

**2.8.8 — Pose-local Undo/Redo and world ground grid:**
- Ctrl+Z (Cmd+Z on macOS) undoes one completed edit in the focused Current or Desired pose editor; Ctrl+Y / Ctrl+Shift+Z redoes it. Click/drag focus stays in the pose canvas. Even an empty local history consumes the shortcut so it cannot undo the ComfyUI workflow. Cancelled or unchanged drags do not add history. The Advanced editor uses the same gesture-based undo.
- The existing Grid option draws a camera-projected X/Z ground plane in both editable pose views. At eye level it becomes a clearly marked ground line, Y=0. The floor is at the bottom usable canonical image row (OpenPose uses downward pixel Y). It is an editor overlay, not part of pose_image or the reference image.
- With Grid on, Snap pose is checked by default. Move single body/detail/free landmarks or whole selected groups on the world grid (16 canonical pixels on a 768px pose, scaled with canvas height). Disable Snap pose for finer positioning. The ground limit remains active with the grid hidden; moving an anchor or group stops at the floor without flattening its attached parts. Imported detector/library coordinates are not automatically re-authored.
- The empty-node layout, size restoration, image/sheet connection refresh and all ports are unchanged. Cache-isolated assets are now in `frontend_288/v288/`. No new dependencies.

**2.8.7 — Isolate the native editor from old JavaScript:**
- A reported screenshot showed a current native Python title but an unversioned camera editor with the older eager canvas layout. That cannot be rendered by the 2.8.6 editor, even with no reference connected.
- The current node now has a distinct stable ID, `ValhallaCameraNativeV2`, and a separate versioned extension registration, CSS root and profile route. A script targeting the old `ValhallaMultiAngleCamera` class can no longer attach to the new class. The same release cannot register twice if exposed via multiple paths.
- Old UI workflows are migrated on graph load (including subgraphs) and direct configure. The old API class remains executable as a deprecated alias. The input/output contract, links, positions, custom titles, stored masks, prompts and poses are retained.
- The only JavaScript assets for that release were in `frontend_287/v287/`; the `web/` directory contains the LoRA catalog, not a second frontend. A version/identity handshake prevents mismatched backend and frontend from silently binding.
- The empty 560 × 490 layout and 112px connect panel remain identical to v2.8.6. Use the included read-only `diagnose_frontend.py` to identify legacy scripts advertised by the running server and candidate disk copies. See INSTALL.md.

**2.8.6 — Fixed empty-node startup; reference-gated layout:**
- New empty nodes start at 560 × 490 graph units, with the original 112px connection panel. This approximates the supplied near-square reference screenshot; the free space below the panel is intentional.
- Do not use the reported native widget origin, rendered dimensions, or allocation to resize the empty editor. No active native arrange/reflow is scheduled while both IMAGE sockets are disconnected. The pose input alone does not activate the camera.
- On image or character_sheet connection, coalesce the native refresh; keep the small panel while a preview is pending. When a real image or sheet arrives, activate v2.8.5's full-width/full-height sizing and the existing 2D/sheet/3D defaults. Cancel queued refreshes on disconnect. A fresh node returns to the fixed empty layout; manual and saved dimensions remain unchanged.
- Added tests for valid and stale widget Y values, extreme rendered dimensions, no native setSize/arrange on empty redraws, pending/disconnected sources, and the original camera and mask behavior.

**2.8.5 — Native widget geometry and connection reflow:**
- Derive the remaining editor height from the camera widget's actual native Y position and margins, when available. Legacy hosts use the bounded graph-size fallback. The host allocation includes both margins; the inner editor does not. The dark editor fills the available outline in empty, mapping, 2D and 3D modes.
- Track the rendered node width and height independently of stale widget dimensions; never turn a stale computed height or DOM wrapper measurement into a graph-size request.
- Coalesce native re-layout on image or character_sheet connection/disconnection, and once the preview has actually decoded or the mapping/camera mode changes. Reapply the intended node size and invoke the host's arrange() method where available. Fresh nodes retain their compact/mode defaults; restored and manually resized nodes retain their dimensions.
- Added regressions for delayed previews, width/height changes, stale host allocation, changes in native widget Y, sheet priority and absence of resize feedback. No changes to image, prompt, pose, mask or batch contracts.

**2.8.4 — Fill unused space without changing node geometry:**
- Keep all 2.8.3 native sizing, minimum sizes, margins, restore logic and resize observers unchanged. The editor uses a separate bounded display-only height to fill a larger valid native widget allocation after a source is ready.
- Read the host's computed widget height, subtract its margins, and never allow it to exceed the current graph-node height. Ignore implausible or missing allocations. Empty nodes retain exactly the compact layout. Neither wrapper measurements nor the visual height feed back into native sizing, and no maximum node dimensions are imposed.
- Existing camera, mask, pose and visibility settings remain unchanged.

**2.8.3 — Restore the verified 2.8.0 sizing contract:**
- Restored the exact node-height budget, dynamically bounded root CSS, original DOM-widget registration (including margin/default behavior), resize callback/observer and source-state transition from 2.8.0. No DOM-wrapper height or native widget-Y measurements enter the sizing calculation.
- The CSS height bound follows the actual node geometry; it is not a fixed maximum. New nodes remain compact and manual/saved sizes are unrestricted. Existing accidentally enlarged nodes can be reset via the right-click Reset camera node size action.
- Retains fixed Orbit sheet reference and vertical perspective from 2.8.1 and shared camera gestures/collapsible panels from 2.8.2. No changes to inputs, outputs, masks or pose files.

**2.8.2 — Shared canvas camera gestures and collapsible viewports:**
- Left-drag empty space in either pose canvas to rotate the same active camera as Orbit. Front lock blocks camera movement from Current but permits joint edits there; Desired controls the independent target. Existing joint/group dragging, double-click placement, right-drag connections, zoom and pan remain available.
- Each viewport has a centered eye button. Collapse to a 28-pixel rail or reopen; other viewports automatically fill the remaining width. Hidden viewports are not rendered. Panel preferences are saved per workflow, without changing node size or pose/camera data. Desired is available only in 3D mode.

**2.8.1 — Fixed Orbit reference, vertical sheet tilt and fitted node panel:**
- Orbit always displays the saved Front crop, even while the active camera travels to Side or Back. Camera Look alone selects the nearest character-sheet mask, including optional opposite views.
- In both ordinary reference and Current pose modes, the selected sheet crop is projected with vertical perspective (different high/low trapezoids). Horizontal rotation is already represented by the real crop so it is not applied twice. At the top/bottom pole the flat photo is edge-on; the pose still projects normally. These are preview transforms; the output image remains the original selected crop.
- The HTML panel fills the actual allocated native widget height, with a smaller margin. Legacy sizing uses the widget's real graph Y position when known instead of estimating the remaining height; the native outline is explicitly updated when switching from masks to camera views. The successful 2.8.0 default node sizes, arbitrary user sizes and workflow geometry remain unchanged.

**2.8.0 — Inline character-sheet mapping and compact native outline:**
- A new node has only its native sockets, profile, header and connect message, at 560 × 324 graph units (no canvases or camera controls). The native setSize and foreground hooks also protect the new-node outline. The Compact button explicitly resets an existing stretched node. Saved/manual dimensions remain unrestricted.
- On character_sheet connection, the full sheet preview replaces the connect message. The node embeds the mask editor in the same space where Orbit/Front will appear. Draw four required independent boxes; two optional views can be mapped as well. Click Open camera views only once all required regions are drawn. Masks are saved as internal workflow state; no extra input socket or text field. Previously saved complete maps remain valid. Selecting a different direct file/crop invalidates the old map.
- If the upstream preview is unavailable, execute once to receive the full sheet. Unmapped sheet execution returns the full sheet instead of guessing equal columns; mapped execution returns the selected camera crop as before. Pose guidance is disabled during unmapped execution.
- New backend display name and versioned frontend header identify whether both components are really updated. Hidden technical inputs are marked hidden at creation, with a legacy type hiding fallback. See INSTALL.md.

**2.7.3 — Lazy reference views:**
- The Orbit, Camera Look and Desired canvases are detached and do not render before a real preview is available from the connected image or character_sheet input.
- A new reference-free node starts at 560 × 432 graph units; an untouched 2D node opens at 560 × 532 once the image is ready. 3D mode opens at its existing 1080 × 790 default.
- Disconnecting removes the canvases; a late result cannot reopen a disconnected node. Manual and saved sizes remain authoritative; there is no maximum.
- The legacy web/valhalla_multi_angle.js entry now forwards to the same current 2.7.3 release for compatibility with the old asset mount. The current backend mounts only frontend_273/v273/. The header must show v2.7.3. See INSTALL.md for clean upgrade steps.

**2.7.2 — Minimum initial canvas; unrestricted manual dimensions:**
- New 2D reference nodes start at the actual compact minimum: 560 × 532 graph units with the eight current output sockets. If the native slot count increases, the initial height accounts for those rows.
- Removed the 960-unit maximum height from 2.7.1. No maximum width or height is imposed on the node; intentionally sized and saved nodes retain their full dimensions.
- Only a new untouched node and the short construction/restore transaction reject unsolicited native layout changes. Native resize gestures and subsequently saved dimensions remain authoritative.
- The HTML editor uses the current node's available height as a dynamic viewport budget, not the height of its content. The native DOM widget exposes a minimum and numeric preferred height, but no maximum height.
- The 3D editor still defaults to 1080 × 790, with independent saved 2D/3D dimensions. The context menu resets to the corresponding default.
- In-place renames or stale duplicate extensions can load a much older frontend. The header must show **v2.7.2** with the 2D/3D toggle. See INSTALL.md for the clean update procedure.

**2.7.1 — Compact-height regression fix (superseded):**
- Introduced numeric editor height allocation to prevent native layout feedback. The fixed 960-unit total-height cap from that version has been removed in 2.7.2.

**2.7.0 — Six-view character sheet (four required, two optional):**
- Existing four-mask workflows load unchanged; the original Front, 3/4, Side and Back are required and default to four equal columns.
- Optionally draw real opposite Side and 3/4 masks (normally 270° and 315°). Each optional mask is independent; unassigned masks use the existing mirror/non-mirror fallback.
- A mapped optional view always uses its own original-resolution crop, never a mirrored counterpart, regardless of the mirror checkbox.
- The editor labels all six angles according to the existing required-side orientation dropdown and shows the mapped count. Reset to four or six equal columns, or remove only the selected optional mask. Six-column order follows the orbit: 0°, 45°, 90°, 180°, 270°, 315° for the default right orientation (reversed for left).
- No new inputs, outputs, dependencies or changes to pose/lock behavior.

**2.6.0 — Character sheet reference:**
- Connect a sheet to the optional `character_sheet` IMAGE input instead of `image`. A connected sheet takes precedence.
- The sheet opens automatically inside the node. Drag the four required labelled rectangular masks (Front, 3/4, Side, Back); optionally map the additional two views. Click **Open camera views** to persist the masks; exclude captions and neighboring figures. Reopen using the **Masks** button.
- Configure whether the sheet's 3/4 and Side show the right-view (+45°/+90°) or left-view (-45°/-90°) orientation, and whether missing opposite views may be mirrored.
- From 2.8.1, the Omni Orbit displays the fixed Front crop and the Camera Look selects the nearest real sheet view by azimuth. Front also tilts the selected crop with vertical perspective. The sheet does not contain real top/bottom images; this is a planar preview, not a reconstruction.
- The existing `image` output is the original-resolution selected rectangle, flipped horizontally only when mirroring is enabled and needed. No skeleton is baked into it. `pose_image` is the editable projected target OpenPose image; `prompt` is the existing LoRA camera prompt. No new image is synthesized by the camera.
- With Front locked, the output reference and prompt stay at the locked angle and only Desired/Omni follow the independent target. Unlock restores synchronization. Batch prompt and pose outputs are unchanged; `image` remains one active reference crop (or a tensor batch of sheets using the same masks).
- For external pose detection, supply keypoints detected on the **Front crop**, not the complete sheet. A single projected pose overlay is an approximation on the other sheet views, not independent detection of all figures.


**2.5.2 — Drag selected anatomical groups:**
- Shift-click a joint to select its existing anatomical group. Left-drag any
  highlighted point to move the entire group, or Shift-drag to select and
  move it in one gesture. Both Current and Desired support this.
- Preserve all relative 3D coordinates, detector confidences, missing joints,
  attached free points and graph links. The drag uses the current camera
  plane, so movement from side/elevated/rotated views adjusts depth correctly.
  A shared boundary limit prevents the group from being distorted.
- The selected group stays highlighted; the preset popup temporarily hides
  during motion and comes back afterwards. Click empty space to deselect.
  Each drag is one undoable edit. Canceling a drag discards its draft.
  Right-drag still connects individual points, and Shift-drag on empty space
  still pans. No new dependencies or workflow-schema changes.

**2.5.1 (retained) — Sequential anatomical landmark suggestions:**
- Connect a free point to a body wrist or its corresponding OpenPose hand root:
  only the five missing finger bases are offered. Once a base is assigned,
  right-drag to that joint for the next joint on the same finger, one step at a time.
  A completed fingertip offers nothing. A missing adjacent predecessor in an
  imported incomplete hand may be restored from its successor.
- Each body joint offers only missing direct neighbours in the COCO-18 skeleton.
  Ankles offer only their own missing foot landmarks; facial anchors offer
  relevant entry points (eye corners/brow, nose, lip or jaw), and face details
  continue along their own contour. Multiple recognized anchors must agree.
- A chain of linked free points keeps its anatomical context, but the popup
  requires an immediately connected recognized landmark. Assign the parent
  first, then click the next free point. Free bends and imported/saved poses
  remain unchanged; Keep free point and the explicit Add guide remain available.
- The same constraints apply in Current and Desired, even at rotated angles,
  and are checked again when a choice is made. No output/schema changes or
  extra model/dependency required.

**2.5.0 (retained) — Anatomy presets & vector sketch mannequin:**
- Shift + left-click any recognized joint in Current or Desired to highlight its
  anatomical region. A compact, local dropdown shows only that region's presets.
  Click a finger or wrist for its complete 21-point hand, an elbow/shoulder for
  its arm (including existing hand detail), or a hip/knee/ankle/foot for its leg.
  Face landmarks select the head. Ambiguous free points remain independent.
- Built-in original presets: Open palm, Relaxed, Closed fist, Pointing index,
  Victory/V, Pinch, Thumbs up, Grasp; seven arm positions and eight leg positions
  for each side; four head orientations. The hand presets fill missing OpenPose
  points. Limbs maintain their local anchor, existing segment proportions and
  attached hand/foot details where possible; if the canvas is tight, the local
  shape scales uniformly or asks for more room. Other regions and people stay
  untouched. Each preset is one undoable edit, and is saved as ordinary pose JSON.
- **Sketch** in the footer enables a joined procedural vector mannequin under
  both pose overlays. As of 2.14.1, choose each character's color and outline
  width without changing the landmarks. The ellipsoids are projected from the actual 3D
  pose, so they follow edits, side/rear/top/bottom views and target rotations.
  Missing limbs are not invented. The current photo remains faintly visible
  beneath its mannequin; all joint handles remain editable over the sketch.
  This is a display-only mannequin, not a reconstruction or a new image-output
  mode. No model files, external presets, packages or GPU inference required.
- Shift-drag on empty canvas space and middle-button drag still pan; Shift-drag
  in Orbit retains target roll. The sketch preference is stored in the workflow.

**2.4.0 (retained) — Linked unlock and directional pose shading:**
- Unlock adopts the current active orbit AZ/EL for both Current and Desired and
  resolves the prompt from that camera. Since 2.15.5, the target remains in
  fixed world coordinates, so its projected shape and explicit roll do not
  jump on unlock.
- Both inline pose editors use continuous front-to-back color shading based
  on the actual rotated model's normal. At oblique angles authored landmark
  depth also blends brightness along connected bones. Flat poses with no depth
  use the angle blend alone. Back opacity controls the minimum rear color
  strength: 0% strongly muted but visible; 100% original vivid colors.
  Full front retains the original OpenPose colors.
- Mirror back and Back opacity work for the Current reference photo again.
  Turning Mirror back off hides the rear photograph, not its editable pose.
  These display adjustments never modify exported OpenPose RGB colors, the
  original IMAGE, canonical keypoints, or the generated prompt.

**2.3.1 (retained) — Front Lock camera marker:**
- Orbit retains the reference image and its normal active camera, including both
  AZ/EL handles. Front Lock adds a translucent, dashed camera labeled LOCK in
  the style of the batch indicators. Its world position stays fixed; orbit
  inspection and zoom still work normally.
- With Front locked, the active camera travels freely from bottom to top and
  drives only the Desired view and its projected OpenPose output. The original
  camera inputs and prompt remain frozen. The active target camera is restored
  with undo/redo and workflow reload; shift-drag roll retains camera position.
  Batch cameras remain visible. Unlock removes the LOCK mark and synchronizes
  both pose editors to the active camera, preserving the visible target.

**2.3.0 (retained) — Front Lock & full orbit:**
- In 3D reference mode, physical elevation reaches **-90° (bottom)** through
  +90° (top), independent of the LoRA vocabulary. The prompt still uses the
  nearest supported LoRA pose; the footer reports any difference.
- The lock icon in the top-right of Front / Current freezes its displayed camera
  angle and the active prompt, including framing/profile and pivot.
- While locked, left-drag moves the independent Desired viewing camera
  around the fixed model (since 2.15.5); Shift + horizontal left-drag explicitly rolls the pose, e.g.
  from upright to lying sideways. Alt/middle-drag inspects the orbit.
  **Reset target** resets only the independent camera, not the pose's
  edited orientation or joints. Unlock reconnects both views at the active camera angle, preserving the visible target.
- Explicit target roll is stored as a validated rigid matrix in editable pose JSON,
  survives workflow and pose-library save/reload and is undoable. All body,
  face, hand, foot and custom landmarks rotate together. The rotated output
  expands to a square when needed so horizontal poses do not lose limbs.
  The original image and Current pose coordinates stay intact. Switching back
  to 2D releases Front Lock but retains both poses.

**2.2.0 (retained):** Front / Current follows Camera Look again in 3D mode. The photo
and all landmarks share the same camera projection; camera changes do not
rewrite either pose. A flat reference is edge-on at exactly 90 degrees and
mirrored at the back, rather than a synthesized side/back image. Batch
inspection remains independent from the selected generation angle.

Anatomical assignments: right-drag a free point to a recognized body or
detail landmark (or vice versa). A compact dropdown appears at the free point
with only compatible missing standard landmarks. Select one to convert the
free point into a canonical OpenPose point without changing its spatial
coordinates. Existing linked free points can be assigned by clicking them;
Keep free point or × dismisses the dropdown. The region context propagates along free-point chains; assign each free
point in order from the nearest recognized joint. Conflicting anchors are left
as free bends. Wrist context offers only its own missing finger bases (plus an
adjacent body joint if that joint is missing); continue one joint at a time.
Already filled landmarks never appear again.
Add guide offers only compatible groups with remaining missing points. When
fingertips/knuckles are already placed, missing intervening finger joints are
interpolated from them in 3D; existing points are not changed. The display
filter remains independent. No extra model or dependency required.

This release uses frontend_21521/v21521/. Restart ComfyUI and verify v2.15.21
in the native node title and frontend console. Editor headers intentionally omit the release number.

**2.1.0 (retained):** Three equal-size viewports in 3D reference mode, compact header
toggle, header-level pose library dropdowns, and collapsible overlay menus.
Direct mouse editing: double-click to add a free point; left-drag to move;
right-drag between points to connect; select and click the trash icon to delete.
Unconnected free points slowly blink white. The Local Image Browser v1.7 API
provides crop, rotated thumbnail and output dimensions immediately, without
executing the workflow (thumbnail quality until actual execution).
The compact initial node and saved per-mode sizes remain. 

**2.0.1 hotfix (retained):** Restore older workflows without a circular JSON reference when adding the optional pose input. Existing connected inputs, output links, saved poses and camera settings are retained.

The node provides an image-based, model-independent orbit camera editor.
It **does not load or apply LoRAs**, nor reconstruct unseen sides of a subject.
In 2D it produces the camera prompt for the selected LoRA protocol; in 3D it describes the Desired XYZ pose, viewing angle and gaze in English.

## Install

1. Stop the ComfyUI backend. Move any existing camera-node installation to a backup location **outside** `custom_nodes` (do not leave renamed copies inside it).
2. Extract this ZIP so that `ComfyUI/custom_nodes/Valhalla_Multi_Angle_Camera/__init__.py` exists. If you had custom LoRA profile JSON catalogs, copy only those JSON files back into this package's `web/` directory.
3. Restart the backend and hard-refresh its browser frontend (Ctrl+F5), or restart ComfyUI Desktop. Confirm that the native node title and frontend console report the installed release.
4. Search for **Valhalla Multi-Angle Camera** (category `Valhalla/Camera`).
5. Connect an IMAGE (e.g. Valhalla Load Image (Local Folder) or Load Image).
6. Load the matching LoRA separately with your own LoRA Loader.
7. Connect the node's `prompt` and `image` outputs to the image-edit workflow.

There are no new pip, npm, CDN or GPU dependencies. The preview uses Canvas 2D
with a 3D perspective projection instead of shipping a separate Three.js bundle.
The node uses the standard ComfyUI frontend DOM-widget API.

## Use

Click **ⓘ Info** in the toolbar for the in-node help dialog, controls, output port summary and license.

- Select the LoRA using the native `lora_profile` menu at the top of the node.
- Without a batch selection, left-drag in either viewport changes the shared
  camera azimuth/elevation. Both views and the prompt update.
  In the orbit viewport, cyan AZ controls azimuth only; magenta EL controls elevation only.
- With one or more selected batch poses, **Orbit Batch View** and Camera
  Look share a free inspection orientation. Left-drag in either viewport
  rotates both together without changing the active pose, prompt or batch
  selections. Their wheel zoom levels remain independent.
- The **Lock orbit** checkbox at the top-right of Orbit Batch View resets
  its rotation to the schematic home view (35° AZ, 22° EL) and holds it there.
  Camera Look can still rotate independently; wheel zoom remains available
  in both viewports. Unchecking immediately links the orbit to Camera Look
  again. This preference is saved in the workflow and only applies in batch mode.
- The mouse wheel zooms the respective viewport independently. Orbit zoom
  gives a close-up of the camera editor; camera-look zoom only magnifies the
  preview. Neither changes the prompt, camera rotation, framing or batch.
- New nodes without a reference start at **560 × 490 graph units** (near-square empty default), expanding to **560 × 532** when a preview becomes available if untouched.
  Technical widgets are hidden before the initial layout, with zero modern
  layout size. Startup reflows and later provisional narrow/tall collapses
  are corrected without a permanent aspect-ratio lock. The native workflow
  `size` stores both
  dimensions. Reloading, duplication and import preserve saved geometry
  (within the frontend's minimum layout constraints). Right-click the node
  and use **Reset camera node size** to repair a previously stretched node
  without changing the camera, profile, batch, connections or workflow values.
- The framing dropdown changes the prompt only. The two canvases consume the
  remaining node height; their side-by-side width ratio remains 1.3:1.
  In v1.7.7 the DOM widget width tracks the rendered node width during resize,
  restore and draw, so both panes expand/shrink horizontally with the node,
  retaining their 1.3:1 width split. Both projections are uniformly rescaled,
  with no image stretching or
  change to the saved zoom, angles or framing.
- In single-camera mode, Alt+drag (or middle mouse drag) rotates the orbit
  inspection view without changing the output camera.
- The gold point is the camera target. The Set pivot toolbar button is
  removed, but saved normalized pivot coordinates remain compatible.
- **Reset camera** resets pose, framing and pivot; it preserves selections
  and independent wheel zoom. **Clear batch** clears the active profile's
  selection without resetting the camera.
- Source previews are refreshed automatically from upstream standard or
  Valhalla Local Image Browser previews when available. For arbitrary
  IMAGE-producing nodes execute the node once (partial execution to this output
  node if available). The true incoming IMAGE is then displayed; an initial
  upstream preview may be only approximate when the upstream source performs
  its own image processing.
- The compact toolbar places Reset camera, Batch angles, Info, AZ/EL
  readouts and framing together; Suggested steps remains available and wraps
  to the next line if needed on narrow nodes.
- **Suggested steps** shows the selected profile's default sampling steps.
  Edit the value to override it for the node. Reset returns to Auto.
  Switching profiles restores the new profile's recommendation. The override
  is saved in the workflow and applies to every selected batch angle; it does
  not change the camera prompt.
  Since v1.6.1, loading a legacy workflow automatically repairs empty, null
  or invalid hidden steps values to the integer 0 (Auto) and converts valid
  numeric strings to integer overrides. The queue serializer independently
  guarantees an INT value. The display-only camera editor no longer persists
  a placeholder in workflow widget values. No workflow recreation is needed.
- To inspect the generated prompt, connect the STRING output to an external text preview node.
- Native technical widgets (azimuth, elevation, framing, pivot, snapping and batch JSON) are hidden but remain serialized. Framing is controlled by the editor dropdown.

In **2D reference mode**, with the internal **snap_to_lora** setting on (default), a free drag previews continuously and the
camera snaps to the nearest supported angle on release. With it off the visual
pose stays at the selected angle; the prompt is still
mapped to the nearest trained/described option. Equidistant choices use the
lower degree value. Azimuth wraps at 360°.

The X (red) and Y (green) axes lie in the reference image plane; Z (blue) is
perpendicular. When viewed exactly edge-on a visible thin edge and independent
axes preserve orientation. Axis labels at an end-on axis are shown as a dot
symbol. The rear face is naturally mirrored by the projection and rendered as
a blue-grey ghost with adjustable opacity (default 65%) and a dashed edge.
Toggle XYZ, grid, labels, frustum and mirrored backside independently. By default only Mirror back is enabled. Back opacity uses a 0–100% slider with no numeric readout and also controls the dimness of the rear pose skeleton in 3D mode.

The orbit view is schematic. View magnification is independent of the LoRA
framing choice and not a calibrated camera intrinsic. The actual LoRA
must imagine anything absent from the source image. In ordinary single-image mode the original image tensor
is **passed through unchanged**, including all batch items, dimensions and
channels. Sheet mode instead returns the selected full-resolution mask crop. For a batch only the first image is shown in the editor.

## Batch angles

Click **Batch angles** to open the AZ × EL matrix. Choose the framing filter
and click the desired cells; each selected cell is one prompt. The same angle
can be selected with different framings where the profile supports them.
Unavailable combinations are disabled. Click a cell to toggle it, or hold
the left mouse button and drag diagonally across the grid to select an
inclusive rectangular range. Starting on an empty cell selects every valid
cell inside the rectangle; starting on a checked cell deselects them.
While dragging, checkmarks and the preview count update without drawing a
selection rectangle, changing the serialized batch or moving either viewer.
Shrinking or reversing the drag restores cells outside the current rectangle.
Releasing the button commits the range in one operation and, for newly added
entries, activates the last valid newly added angle in drag order. A
one-cell click also activates that angle on release. Deselecting any
range, including the final cell, never changes the current pose, inspection
orientation or prompt. Pointer cancellation restores the original selection.
Other framings and profiles are unaffected; previously selected entries
retain their order and unsupported combinations are skipped.
**Add current** activates a newly added pose; **Select all shown** activates
the last newly selected legal pose. Clear batch clears the selected profile's angles without resetting the camera.

Whenever the current profile has a nonempty batch (even with the matrix
closed), the regular orbit ring and drag handles disappear. Instead, each
selected camera position is projected as a translucent camera glyph on the
orbit view. Multiple framings at the same AZ/EL share a glyph with a count.
Dragging empty space in any visible viewport rotates the linked inspection views together unless **Lock orbit** is checked (the two pose panels still rotate together). Front Lock retains its independent target controls. All batch
camera positions remain fixed relative to the reference image, and the
active prompt does not change. Removing the final individual selection
restores the normal orbit controls and the committed generation camera.
Inspection-only angles are not used for generation. Reset camera remains a separate action.

Selections are stored per LoRA profile in the hidden JSON widget
`batch_angles`, in the order they were selected. If no cells are selected,
`batch_prompt` returns a one-item list: in 2D, the current LoRA prompt;
in 3D, the desired pose-transfer prompt at the current generation camera.
The corresponding `batch_pose_image` uses the same camera, aim and height.
The single `prompt` and `pose_image` retain the actual current/Desired view,
regardless of the batch. The source identity image selection remains unchanged.

Connect **batch_prompt** (STRING list) to the native Qwen 2.1 Edit node's `prompt` input and **batch_image** (IMAGE list) to its reference image input. The encoder receives each string
separately; upstream single-item inputs are repeated automatically by ComfyUI.
The downstream sampler/decode/save nodes process all list items. This is
one queued workflow with per-node list processing, not separate queue jobs
and not a single GPU tensor batch. Independent branches may remain cached.
Use the same seed for controlled comparisons, or manage a seed list separately.
Start with a small number of angles; conditioning and intermediate results
may accumulate in RAM/VRAM for large lists.

Reference: https://docs.comfy.org/custom-nodes/backend/lists

## Profiles

On backend startup the node scans `web/camera_lora_profiles.json` and
versioned files such as `web/camera_lora_profiles_v1.3.0.json` (two-part
versions such as `v1.3` are also accepted). The highest **valid numeric
version** wins, independent of file modification time. For a versioned
filename, the filename defines the version; for the default filename the
optional JSON field `profile_version` defines it. An unversioned default
file ranks below explicitly versioned files. At equal versions, a named
sidecar wins over the default; equal-version sidecars use modification
time then filename as tiebreakers. Invalid catalogs are skipped with a
warning; if none is valid, node import fails with an explicit diagnostic.

The backend serves its validated catalog snapshot through a ComfyUI API
route, so the native LoRA selector, prompt editor, steps, batch selections,
and execution share one catalog. The editor displays the active filename,
version and number of profiles; hover for warnings. The backend logs the
selection; internal execution metadata includes the selected file and version.
The bundled catalog is version 1.3.0; node code is version 2.8.9.
Restart ComfyUI and refresh the frontend after adding or editing catalogs.
Do not install just the JavaScript or just the JSON: upgrade the Python
and web files together. Versioned custom catalogs may stay in the directory.

| Profile | Trigger | Selectable prompt combinations | Default steps |
|---|---|---:|---:|
| Qwen 2.1 — Akhaliq MVA v1/v2 | `<mva>` | 96 | 40 |
| Qwen 2.1 — Gribbliest QMA | `<qma>` | 96 | 30 |
| Qwen Edit 2511 — FAL SKS | `<sks>` | 96 | 40 |
| Qwen Edit 2509 — DX8152 Multi-Angles | none | 60 | 4 (Rapid-AIO / matching 4-step Lightning) |
| Qwen Edit 2509 — RunningHub Camera Scheduling | none | 36 independent commands | 40 (base-model fallback) |
| Qwen 2.1 — ML-Intern RGBA Orbit | `<orbit>` | 23 | 40 |
| FLUX.2 Dev — Lovis93 Multi-Angles v2 | `<sks>` | 216* | 50 (base-model fallback) |
| FLUX.3 Klein Base — Akhaliq MVA | `<mva>` | 80 | 50 |
| FLUX.3 Klein — Sint Angle (experimental) | `<ref_image_1>` | 6 independent commands | 16 (distilled) |

*These counts are **709 addressable prompt combinations**, not verified
training coverage. The Akhaliq Qwen model card lists 12 azimuths, 4 elevations
and 2 framings while reporting 72; the Lovis93 FLUX.2 card describes 72 poses
but lists 8 azimuths, 9 elevations and 3 distances, giving 216 syntactic
combinations. The actual training coverage is not confirmed. The latter's
degree-to-label mapping comes from the author's historical model card.
Where models specify qualitative elevations only, displayed degrees are
schematic proxies, not a guarantee of exact geometry.

Every profile records a source model card, base model, exact prompt grammar,
steps provenance, and relevant limitations in the JSON. For Qwen 2.1 Akhaliq
the v1 and recommended v2 checkpoint share a prompt protocol; no duplicate
profile is necessary. The user must load matching LoRA weights separately.

### Profile-specific notes

- **DX8152:** no fixed trigger; the Hugging Face demo composes bilingual
  rotation, tilt, and framing instructions. The selectable yaw range is
  limited to the documented demo's 0°, ±45°, and ±90°. The demo uses Rapid-AIO
  at 4 steps; this is not a recommendation to run the unaccelerated base at 4.
- **RunningHub:** independent direction, elevation, and framing commands.
  Pose combinations not explicitly documented are disabled. Commands for
  translation, pan, roll, and first-person perspective are recorded under
  `additional_commands` but are not mapped onto orbit.
- **ML-Intern:** source should be a transparent RGBA reference, and the
  documented 23 relative camera commands use an absolute elevation and a
  transparency suffix. The adapter is marked non-commercial by its author.
  The node never manufactures an alpha channel or changes the source tensor.
- **FLUX.2 Dev:** not a Klein adapter; steps use the official base-model
  example (50, with 28 suggested as a speed/quality trade-off).
- **FLUX.3 Klein Base MVA:** undistilled Base, not the FLUX.2 architecture.
  The author uses 50 steps and disabled prompt upsampling.
- **Sint Angle:** the original Civitai page was unavailable; the creator's
  archived description documents six independent camera commands, tested
  with distilled Klein at 16 steps and CFG 1. A profile-specific
  **Subject description** text field appends an optional user-written
  sentence to each prompt (provide one for the recommended usage).
  Portrait/square source images are recommended by its creator.

### Other camera-control adapters

The catalog's `external_control_profiles` records two related adapters that
cannot be supported by a 2D reference image plus an angle prompt alone:

- Qwen 2.1 **AnyAngle** (lilylilith): 20+ steps, CFG 3; requires a separately
  rendered target viewpoint from a 3D mesh or Gaussian splat, plus the
  original image.
- Krea 2 **Anygles** (yijunwang2): 8 steps, Euler/simple, CFG 1; requires
  SAM 3D Body, an aligned target normal image, and its dedicated spatial
  Control-LoRA model patch.

They are intentionally not selectable in the prompt-only node, as the
existing flat reference preview cannot supply the required spatial control.
Exact copies, weight conversions, non-camera next-scene adapters, video
camera motion adapters, single-angle-only adapters, and sprite-sheet LoRAs
are not separate orbit profiles.

### Adding profiles

Duplicate an object in `profiles`, choose a unique ID and name, define
the angle/label dictionaries, framing objects and default framing, trigger,
prompt template, integer `suggested_steps`, optional sources and notes.
Templates can use `{trigger}`, `{azimuth}`, `{elevation}` and `{framing}`.
Missing steps in older user profiles use a generic fallback of 40.

For sparse profiles use optional `pose_prompts`, an object mapping
`azimuth|elevation|framing` to the exact model command. Only its keys
are valid batch cells. On drag or framing change, the selected pose snaps to
the nearest available command in that framing; optional `default_pose`
specifies the Reset camera pose. `requires_subject_description` shows the
conditional text field. `requires_rgba` and `profile_note` identify
special input requirements. Restart ComfyUI and refresh its frontend after
editing the JSON.

## Pose Composer — OpenPose Full / external detection (v2.9.0)

The original 2D camera mode is retained; see Ports for the v2.9.4 output order.
The optional new input `pose_input` accepts the keypoint data from a separately
installed detector. No detector, weights, third-party pose library, or extra Python
dependency is bundled in Valhalla.

### Connect a detector

Connect the **same IMAGE** to both Valhalla's `image` and your detector's `image`.
Connect the detector's **POSE_KEYPOINT** output (not its colored skeleton IMAGE)
to Valhalla's new `pose_input`.

* [Anima Pose Control](https://huggingface.co/Claquasse/Anima-Control-Pose/tree/main/comfyui/ComfyUI-anima-pose-control):
  `keypoints` output. Enable redetect when changing the reference. This node returns
  a square-canvas COCO WholeBody-133 dictionary, including 17 body joints, 68 face
  landmarks, 21 landmarks for each hand, and six foot landmarks. Valhalla maps the
  square coordinates back to the reference's actual aspect ratio, inserts the neck
  from the two shoulders, and treats scores below 0.3 as missing. Its upstream
  implementation selects one person and the first image; detection failures may
  stop the upstream workflow.
* [DWPose Estimator](https://github.com/Fannovel16/comfyui_controlnet_aux):
  `POSE_KEYPOINT` output, with detect_body, detect_hand and detect_face enabled.
  Valhalla accepts its frame-array OpenPose dictionary (pixel or normalized
  coordinates), including multiple people in the first frame.
  Foot landmarks depend on the upstream format; they can be authored manually.
* Standard OpenPose COCO-17, COCO-18 and BODY-25 dictionaries are also accepted.
  For BODY-25, the six foot landmarks are retained in separate left/right arrays;
  core body indices are converted to COCO-18 for compatibility.

Queue the workflow once to analyze the image. A first successfully connected
detection creates Current and Desired and opens **3D mode** if there was no
previous Desired. If the run started in 2D mode, queue once more after editing
to produce the pose outputs. An existing edited Desired is never silently
replaced by a new detection; choose **Copy current** to replace it explicitly.
An auto-initialized, untouched Desired follows a new detector result. Re-running
the same input preserves Current corrections and all manually authored Desired
edits. **Reset detected** restores the last successful detector snapshot.
In the event of no visible keypoints, Valhalla shows an error and hides the
source overlay; manually authored desired data is kept. If an auto pose had
no valid detection, the automatic output is empty rather than obsolete.
The inline editor and rendered outputs use the first image/frame like the
reference preview; DWPose's people within that frame are supported.

### Inline editing

Use the small **2D/3D toggle** beside the reference-mode title to reveal three
equally sized viewports. Switching back retains both poses and saved node sizes.

1. **Orbit** — full physical elevation from -90° to +90° and camera AZ/EL and batch controls. Front Lock enables target-only yaw, pitch and Shift-drag roll.
2. **Front / Current pose** — source image with detected or manually composed
   skeleton overlay projected from the selected camera. **Desired** — independent target, editable in the projected
   camera plane, including depth changes from side/elevated views.
3. Double-click empty space inside either pose image to create a free point.
   A disconnected free point slowly blinks white. Left-click selects, left-drag
   moves, and right-drag from one point to another connects them without moving
   them. Click the trash icon in the header to remove a selected point and its
   custom links (canonical landmarks are marked missing). If a free point is
   connected to both ends of a standard bone, its straight line is replaced by
   the two edited segments. Points belong to one person. On connection,
   choose a missing compatible anatomical landmark in the small popup or keep
   a generic free point. Click an already connected free point to assign it. Shift-click a joint to select
   its anatomical region; left-drag a highlighted joint to move the group.
   Click empty space to deselect.
   Each assigned point enters the standard OpenPose array at the chosen index.
4. The **Pose library…** button opens a full-size categorized browser above all panels. Open/close **⋯** for
   Load pose, Save pose, Export pose, Undo/Redo, Copy current, Reset detected, Advanced,
   display groups, Focus/Fit, Ground/Select all, Hide overlay and independent Z depth. These
   menus overlay the viewport rather than changing its layout. Save pose stores a new entry or variant in the shared server library (or updates a personal record only when explicitly selected); Export pose downloads only that pose. Import pose JSON is inside the library browser. To restore a
   missing canonical landmark, select it in the menu then double-click its
   intended position. Add guide fills missing face/hand/foot landmarks with
   approximate anatomical positions; it never replaces detected points.
   The guide menu is filtered by the selected anatomical anchor and counts
   only missing landmarks. Existing finger tips or knuckles guide the missing
   intermediate joint positions and depths.
5. Scroll wheel zooms around the pointer; middle-button drag or Shift+left-drag
   pans. The standard body/face/hand/foot arrays keep their OpenPose indexing.
   Free points and custom links are retained in valhalla_pose.custom_graph
   in editable JSON, projected into valhalla_custom for generated JSON, and
   drawn into the pose images when connected. Unconnected points are editor-only
   in pose images. Third-party OpenPose readers may ignore the extension; use
   pose_image / batch_pose_image to see custom links in conditioning.

**Single view:** Keep the original `image` as the identity/reference input,
connect `prompt` to the text encoder and `pose_image` to an additional image
reference (Qwen Image Edit) or a compatible pose-conditioning input.
`pose_data` returns the standard OpenPose keypoint arrays plus optional Valhalla custom graph metadata. Choose JSON (STRING) or KPS (POSE_KEYPOINT) with the Pose data button.

**Batch views:** Connect `batch_image`, `batch_prompt` and `batch_pose_image`
to corresponding downstream inputs for ComfyUI list mapping.
They are aligned in exactly the same selection order: one reference IMAGE,
prompt and projected pose per selected angle. Regular input images repeat;
character sheets yield the corresponding real or mirrored crop at its original
size. With no selected angles, each list contains one item. In 3D the pose image
and pose-transfer prompt use the profile's Reset camera angle and centered pivot;
the source identity image still uses the current reference selection. The
single-view pose image uses the physical/Desired camera angle; explicitly selected
batch images use their selected LoRA angles,
not the free inspection angle. When 2D mode is active, the pose outputs are an
empty black image / empty pose and a matching list of empty images.

**Format and limits:** This is a joint-based spatial sketch, not a fully rigged
3D character with anatomy constraints, inverse kinematics or automatic
occlusion detection. The orthographic projection uses manual/estimated depth.
DWPose and Anima detection are 2D; confidence is not depth. Imported poses start
with zero body depth; edit the Z field, side view or projected landmarks to
produce meaningful side and overhead views. Each detail point has an optional
relative depth offset; moving its nose, wrist or ankle anchor moves the group.
Output uses COCO-18 body and OpenPose face/hand groups, with optional
`foot_left_keypoints_2d` and `foot_right_keypoints_2d` extension arrays (not
every downstream pose renderer consumes feet). It is not Anima's native 133-row
JSON or Anima-specific R0 artwork. Use `pose_image` as a generic OpenPose image
conditioning guide; models trained on a different render style may require
an additional conversion. Standard OpenPose anatomical topology is fixed:
arbitrary extra joints are not understood by standard pose conditioners.
Anima may return low-confidence or absent joints; edit or manually restore them.

In 2D, framing changes the LoRA prompt; it does not crop the skeleton.
Imported detector coordinates scale to a 768-pixel long edge, retaining the
source aspect ratio, and the initial target adds horizontal padding when
necessary. Manual JSON imports support 64–2048 pixels per dimension; very large
canvases and angle batches consume memory. Unrotated projections are clipped to their pose canvas; rotated targets automatically get a square canvas sized for their landmarks (up to 2048 pixels). Duplicate angles reuse rendered images. Original IMAGE passthrough
and the existing preview mechanism remain unchanged.

For actual generation, use the matching image-edit LoRA and/or a model's
compatible pose-conditioning method. The node only emits a guide, pose data
and camera prompt, not a generated character photograph.

## Ports

- INPUT: `image` (IMAGE), profile selector, azimuth, elevation, framing, pivot
  X/Y, snap to LoRA, batch selection, and optional `steps_override` (INT; 0 = Auto),
  `subject_description` (STRING; used by eligible profiles only), and optional
  `pose_enabled` (BOOLEAN), `pose_json` (STRING).
- OUTPUT (top to bottom):
  1. `image` (IMAGE)
  2. `prompt` (STRING, LoRA in 2D; biomechanics in 3D)
  3. `batch_image` (IMAGE list, one reference per selected angle)
  4. `batch_prompt` (STRING list, same mode as prompt)
  5. `suggested_steps` (INT)
  6. `pose_image` (IMAGE, current camera pose)
  7. `pose_data` (STRING JSON or POSE_KEYPOINT; use Pose data button)
  8. `batch_pose_image` (IMAGE list, aligned with batch_image and batch_prompt)
  9. `desired_pose_prompt` (STRING, complete Qwen edit instruction for image1 pose and image2 identity)
  10. `batch_desired_pose_prompt` (STRING list, aligned with batch_pose_image)
  11. `batch_pose` (STRING list of projected OpenPose JSON, including camera-relative depth, aligned with batch_pose_image)
- Connect `suggested_steps` to KSampler → `steps`. It is a single integer,
  repeated automatically for every item of `batch_prompt`.
- **v2.9.4 migration:** output positions change as listed above. Known UI workflows migrate to NativeV3 without guessing link types; one former pose-data output selects the corresponding format. Existing NativeV2 API contracts remain executable. Workflows using both old pose-data ports stay on the compatibility node; replace with a new v3 node when ready.
- **Breaking change in v1.7.0:** the output indices have changed. The
  `azimuth`, `elevation` and `camera_json` outputs have been removed.
  v1.7.6 fixes workflow validation and the duplicate ports that could
  reappear after restarting ComfyUI (public issue #2). It recognizes both
  the older six/seven-port layout and the mixed layout with four current
  outputs followed by obsolete/duplicate sockets. Retained links are
  remapped by output name and type; duplicate sockets are collapsed.
  The graph-load and native node-configuration paths both repair the
  saved data before LiteGraph can retain trailing slots. v1.8.0 appends four pose outputs without changing
  the original four port indices or types. Links to retired azimuth, elevation
  or camera_json ports are not guessed or deleted: reconnect or remove
  those manually. Raw API prompts and unknown layouts still require manual
  reconnection. Restart ComfyUI, refresh the frontend and reopen the saved
  workflow. Camera metadata remains internal.

## Tests

Run from the parent directory:

```sh
python -m unittest discover -s Valhalla_Multi_Angle_Camera/tests -v
node Valhalla_Multi_Angle_Camera/tests/test_core.mjs
node Valhalla_Multi_Angle_Camera/tests/test_batch_renderer.mjs
node Valhalla_Multi_Angle_Camera/tests/test_batch_range.mjs
node Valhalla_Multi_Angle_Camera/tests/test_camera_info.mjs
node Valhalla_Multi_Angle_Camera/tests/test_workflow_ports.mjs
node Valhalla_Multi_Angle_Camera/tests/test_widget_width.mjs
node Valhalla_Multi_Angle_Camera/tests/test_node_size.mjs
node Valhalla_Multi_Angle_Camera/tests/test_inline_pose.mjs
node Valhalla_Multi_Angle_Camera/tests/test_pose_core.mjs
node Valhalla_Multi_Angle_Camera/tests/test_pose_editor.mjs
```

The Python tests use a test tensor substitute (NumPy/Pillow) and validate
unchanged object identity, temp preview metadata, output contract, prompts, and numeric catalog selection (including invalid-file fallback).
JavaScript tests cover angle/prompt mapping, sparse command eligibility, subject descriptions, and camera projection. Rendering
was exercised on a local Canvas test harness for front, quarter, side, back
and top-down views. Mocked editor interaction tests verify independent wheel
zoom, resizing, batch persistence, hidden inputs, defaults and opacity range, sparse batch selection, and drag-to-rotate in both views. Batch regression tests verify exact selection jumps, unchanged deselection, translucent projected cameras, duplicate-framing counts, fixed 3D camera positions during inspection, orbit-lock projection stability, independent front inspection, and restoration of single-camera handles. Range tests cover 6 + 10 selections, live-preview shrinking, reverse deselection, stable order, other framings and disabled poses. Step migration tests cover empty, null, invalid and numeric-string overrides, workflow restore, and API prompt serialization.
The pose tests validate the projected coordinates in both JavaScript and Python,
OpenPose JSON round-trips, image pixel values, batch pairing, camera-only
compatibility, simulated pointer editing and file export/import. An optional
Chromium/Playwright harness is included as tests/test_pose_editor_browser.cjs;
it requires a working Chromium executable and Playwright installed for test use.
A live ComfyUI/ROCm installation and actual LoRA inference
were not available during development.

## License and attribution

Conceived and created by **Werner de Jong** (Valhalla's Calling).

Free to use — MIT License. © 2026 Werner de Jong. See [LICENSE](LICENSE) for the full license terms. Separately downloaded LoRAs and models retain their own licenses.

The COCO/OpenPose topology, color convention and data contract were informed by
[ComfyUI-OpenPose-Studio](https://github.com/andreszs/ComfyUI-OpenPose-Studio)
(© 2026 andreszs, MIT). See [LICENSE.OpenPoseStudio](LICENSE.OpenPoseStudio).
The pose editor and spatial projection are original Valhalla implementations.

## Feature requests

Have an idea for a new feature, an improvement or a custom node? [Submit a request on Ko-fi](https://ko-fi.com/darkvalley/commissions?commissionAlias=c667d6fbec#buyShopCommissionModal). Requests are optional and handled separately from the free MIT-licensed node. The same link is available in the Info popup.

### Desired Pose depth shading
Enable **Sketch**, then **Depth shading** in the sketch controls. Body volumes are drawn far-to-near in camera space, with nearer volumes brighter. The option is saved in the workflow view preferences and also applies in the advanced Pose Composer. The Sketch setting remains display-only. Exported RGB skeletons now have independent camera-space depth shading in v2.15.21; coordinates and prompts are unchanged.

## v2.15.30 — P1 anatomy and camera controls

The visible node still has the six batch-oriented outputs introduced in v2.15.28.
No external model or Python dependency is needed for the conditioning renderer.
In 3D mode, the two control bars directly below the three pose panels include:

- **Bone Lock OFF/ON**: capture the existing canonical COCO-18 body lengths
  (including shoulder, hip and torso cross-braces). Single body-joint drags are
  projected onto the locked length constraints. Unreachable or invalid edits are
  rejected; group moves/rotations must preserve the locked lengths. Detail
  landmarks follow the body anchors. This does not automatically repair an
  already malformed skeleton or enforce all anatomical joint limits. Unlock
  before changing topology, loading a different skeleton, or changing lengths.
- **Volume Lock OFF/ON**: save the current canonical landmarks and width as a
  separate reference. Freeze every anatomical ellipsoid's radii while letting
  its center and orientation follow the pose. Use a single enclosing 3D sphere
  for the batch framing, rather than a separate 2D fit per angle. For best
  continuity enable Bone Lock as well: otherwise stretching a bone can create
  a mismatch with the frozen masses. Unlock to edit the body width or topology.
- **Anatomy check**: non-destructive warning for collapsed body bones and >12%
  bilateral differences in arm/leg lengths. Orange joint rings appear in the
  editable Desired view. Hover over the warning text for the measurements.
  The threshold is a diagnostic heuristic, not a medical assessment or an
  exhaustive joint-limit check. Existing asymmetry is not corrected silently.
- **Facing Lock** + **3D orbit**: retain the locked Desired camera as AZ 0 / EL 0
  and rotate about that local frame with conventional elevation. A 90-degree
  elevation is overhead relative to the locked plane at every azimuth. This
  replaces the fixed-axis calculation by default, including older facing data
  without an explicit mode. Select **Fixed axis (legacy)** to reproduce the
  v2.15.27–29 projection. The blue world-axis arrow may change direction in a
  true orbit; its underlying world direction is not changed. **Roll °** rotates
  the image plane without changing the viewing direction; roll 0 keeps the
  original locked reference at relative 0/0.
- **Output preview**: select a batch entry and view the actual Python-generated
  conditioning PNG in the Desired panel, without running Qwen. Click **Edit
  pose** to return to the responsive editable view. The PNG is the same render
  as the execution path for the committed editor pose and selected batch entry
  (quantized to 8-bit RGB). The editable canvas is still a lightweight vector
  preview, not a live per-pixel rasterizer. If an automatic pose detector is
  about to replace the saved pose, queue the detector first.
- Existing **Depth shading** and **Width** controls now affect backend output.
  Turning shading off keeps volume and occlusion but removes depth-dependent
  brightness. A volume lock overrides the width setting until unlocked.

The locks and render settings are saved in `valhalla_pose.anatomy_options` in
workflow pose JSON. Camera mode and roll are stored in `batch_facing`.
The optional `/output-preview` route uses the same pose_outputs renderer as the
node. No GitHub publication or workflow schema/port migration is required.

### Regression tests

`python -m unittest discover -s tests -p 'test_*.py'` and `node tests/test_p1.mjs`.
Optional real browser fixture: `python tests/test_p1_browser.py` (Playwright and
Chromium, local HTTP access needed). This browser test is not a runtime dependency.


## v2.15.32 — P2 perspective, ground contact and batch diagnostics

Three controls in the 3D toolbar extend the existing P0/P1 renderer. The six
public output ports are unchanged. Existing saved poses default to orthographic
projection and legacy automatic posture/support inference until explicitly edited.

- **Orthographic / Perspective**: choose how `batch_pose_image` is rendered.
  Perspective uses a real pinhole camera for both landmarks and ray–ellipsoid
  surface intersections, including occlusion and colored pose strokes. Select
  a FOV of 20–80 degrees (default 40). A camera-invariant enclosing sphere
  frames the pose for all views at the same lens setting; it does not change
  canonical XYZ coordinates, anatomical masses or bone lengths. The editable
  vector canvas remains orthographic for interactive editing. Select **Output
  preview** to inspect the exact perspective output for each selected batch
  entry before running the downstream image model. FOV refers to the rendered
  square canvas, not the character-sheet crop.
- **Ground contact**: expand the panel, choose the character, physical posture
  and support surface, then check the declared contact parts (pelvis, back,
  chest, head, left/right hands, feet, knees or elbows). Auto/Auto preserves
  the old heuristic; explicit posture/support replaces that inference in the
  generated pose prompts. For a low seated body with feet extended and pelvis
  as the only support: Seated / Ground / Pelvis, feet unchecked. Airborne
  automatically sets support to None. Support and contacts are annotations,
  not a collision solver, inverse kinematics or a command to move joints;
  currently one declared support-surface type per character is supported.
  Existing editor grounding commands remain explicit separate operations.
  A custom downstream prompt must be updated by its author if it does not
  consume either generated pose-prompt output.
- **Batch diagnostics**: render and export a JSON report for the current batch
  without executing Qwen. The report includes selection order, requested
  angles, actual camera direction in world coordinates, effective elevation,
  camera basis, lens and distance, scale, canvas, foreground bounds and
  coverage, camera depths, bone lengths, reprojection error, declared support
  landmarks, and anatomy/clipping warnings. It does not evaluate generated
  Qwen images. Execution also returns the per-frame report as UI metadata.
  The exact output preview displays a compact summary for the selected frame;
  the full report is exported on request. The report renders one frame at a
  time to bound memory. This uses the local ComfyUI server only.

The settings are stored under `valhalla_pose.anatomy_options`:
`projection_mode`, `fov`, `ground_contacts` (ordered per character). Each
contact row contains `posture`, `support`, `contacts`. Explicit contact metadata
is also included in the exported pose_data. Perspective pose_data contains
screen-space XY plus camera-space Z and projection parameters, so recover
physical XYZ via inverse pinhole projection before comparing bone lengths.
The report uses that inverse projection for its round-trip error; contact
landmark heights and canonical lengths are independent of the selected camera.

Tests: `python -m pytest -q tests`, `node tests/test_p2.mjs`,
`node tests/test_p1_controls.mjs`. No new runtime dependencies.

## Current source version: v2.15.42

Close ComfyUI. Back up the previous node folder outside `custom_nodes` and your workflows. Extract the new node, restart ComfyUI, and confirm v2.15.42 in Start Editor. Ensure there is only one installed copy. See [release notes](RELEASE_2.15.42.md) and the [current Wiki](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/wiki). The Releases page may offer an older ZIP until release CI passes.

## Artifact prevention quick test

Start Editor → Output → Conditioning output → Neutral Combined, Skeleton opacity 100%. Choose Actual output to verify the guide contains no colored pixels. Run the same batch and seed as before. If outlines still transfer, try 50% opacity or Volume Only. Keep the identity reference in image2 and optional proportion sheet in image3; image1 receives batch_pose_image. Colored Combined remains the default for existing graphs. Skeleton Only retains standard colored skeletal guidance; its opacity can be reduced, but the LoRA may depend on those markings. The historical instructions below refer to older releases where indicated.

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

# Clean update — 2.15.27

The complete package is intended as a replacement, not an overlay that leaves
old JavaScript assets in place.

1. Stop the ComfyUI backend (and close ComfyUI Desktop if you use it).
2. Move your existing `Valhalla_Multi_Angle_Camera` folder **outside**
   `ComfyUI/custom_nodes` as a backup. Preserve any customized
   `web/camera_lora_profiles.json`.
3. Extract the new `Valhalla_Multi_Angle_Camera` folder into
   `ComfyUI/custom_nodes`. Its Python `__init__.py` should report
   VERSION = "2.15.27"; its WEB_DIRECTORY is `./frontend_21527`.
4. Ensure that no second copy of this node remains in custom_nodes, including
   older standalone packages or copies inside another Valhalla package.
   A read-only PowerShell check, from the actual custom_nodes folder:

   ```powershell
   Get-ChildItem -Recurse -Filter __init__.py | Select-String -SimpleMatch 'ValhallaMultiAngleCamera' | Select-Object -ExpandProperty Path -Unique
   ```

   Review matches; do not delete other custom nodes.
5. Restart ComfyUI, hard-refresh the browser (Ctrl+F5), or restart Desktop.
   The camera widget header intentionally omits the release number
   (the 2D/3D toggle appears when a reference is ready). The native node title for a NEW node must be
   Valhalla Multi-Angle Camera · v2.15.27. Choose that node, not the
   deprecated **Legacy compatibility** entry. The current node type is
   `ValhallaCameraNativeV3`. When reopening existing UI workflows, the
   current frontend migrates known old port layouts and chooses JSON or KPS from the existing connection. Workflows using both old pose-data outputs stay on the v2 compatibility node. API prompts using the legacy
   type remain executable. Saved sizes are retained.
   The frontend console reports `frontend v2.15.27 · compact default 560 × 490`.
6. Add a new camera node. It starts at 560 × 490 graph units without
   the Orbit or Front views. Connect image, character_sheet or character_views; when the actual
   preview becomes available, an ordinary image opens the views (560 × 532
   for an untouched 2D node). A character sheet first opens the inline mask
   editor (720 × 662 for an untouched node). Draw the four required rectangles,
   optionally add the two other masks, then click Open camera views.
   Sources without an available upstream preview require one run; in that
   case the unmapped sheet is returned unchanged until masks are saved.
   Disconnecting removes the views again. The Compact button resets a large
   empty node, without changing its workflow state.
   Existing saved node dimensions are retained, even for very large nodes.
   To compact an old, accidentally tall node, use its right-click
   **Reset camera node size** action without changing its saved masks,
   keypoints or prompts.

Width and height remain freely resizable, without a maximum imposed by
this node. The actual screen pixels depend on canvas zoom.

The new empty node retains the screenshot-style near-square outline with a small 112px connection panel. Native layout refresh begins only when an image, character_sheet or character_views socket is connected. The camera/mask editor then expands when the preview arrives. Test by
resizing the node in both directions, connecting image and character_sheet,
applying the sheet masks and toggling 2D/3D. A small native margin remains;
the editor must extend to the bottom of the node without a broad grey strip.

## Test separate character views

1. Load four or six separate images (prefer the same size/aspect ratio).
   Connect all to native **Batch Images** and its IMAGE output to
   **character_views**. Older ComfyUI builds can chain ImageBatch.
2. Execute only the camera node (use the node's partial-execution control
   if available, or an isolated preview workflow). The numbered thumbnails
   should appear in the inline assignment editor. Do not start downstream
   image generation until the views are mapped.
3. Assign Front 0°, Back 180°, a Side (90° or 270°) and a 3/4 (45° or 315°).
   Assign both sides and both 3/4 directions when using six images.
   **Open camera views** enables when all frames have unique valid assignments.
4. Rotate the camera through all six angles; with four frames, the missing
   counterparts use the mirror option. With six, each angle uses its real
   photo. Select batch angles and execute to test image/batch_image outputs.
5. Save/reopen the workflow and rerun the camera for previews. The assignment
   persists. If frame order changes, reopen **Views** and check assignments.
   Disconnect character_views to return to the existing sheet mask editor or
   ordinary image, preserving their saved configuration.

## Test per-character sketch settings

1. Open a 3D reference, load a multi-person pose in Desired or add people in
   Composer, then maximize the camera editor.
2. Enable **Sketch**. Choose **Character 1**, set its color and Width (Min–Max);
   choose **Character 2** and set a different color and width.
3. Switch between characters to check that the settings are independent.
   Orbit from front to side/back; the 3D outlines follow the camera.
4. Save/reopen the workflow and check both settings. The Composer also
   exposes these controls, using the same workflow preferences. Character
   numbers refer to the current people order, and appearance is strictly
   display-only (not part of the pose JSON or conditioning outputs).

## Test unified adult poses and reference fit

1. Open a 3D reference with a narrow portrait. Choose Standing · relaxed
   in Current's Pose library. The pose options open automatically and no
   automatic photo fit occurs.
2. Choose a seated, kneeling or partner pose. The 3D limb lengths remain
   those of Standing, while the scene canvas can expand to contain it.
3. Click **Fit reference** to scale the whole pose to the photo's bounds.
   Undo once to restore the previous world size. **Fit view** resets only
   zoom/pan, not keypoints. Repeat in Desired and Pose Composer.
4. Save an opt-in normalized personal pose with **Save pose → variant**.
   Existing My poses, favorites and workflows must retain their data.
5. The first library load after upgrade creates a backup next to the single
   library JSON and replaces only the shipped preset IDs.

## Test contextual Quick Poses

1. Shift-click a nose, neck, eye or facial landmark. The Quick Poses popup
   exposes **Head posture** and **Facial expression**. Choose an expression
   from the six grouped categories, then change the head posture without
   dismissing the popup. Each change is one Undo step.
2. Shift-click a shoulder, elbow, wrist or finger; both arm posture and
   hand gesture menus appear for the same side. Shift-click a hip, knee,
   ankle or toe; both leg and foot menus appear.
3. Apply a hand or foot preset and enable Local orbit. The affected hand
   or foot is selected around its anchor; camera dragging remains separate.
4. Repeat in Current, Desired and Advanced Pose Composer. The complete
   thumbnail gallery and custom-point assignment remain unchanged.

## If the frontend appears outdated

The editor header reading MULTI-ANGLE CAMERA • 2D REFERENCE without a
version is intentional. Check the native title and console for v2.15.27.
The normal editor must omit extended settings and show no Orbit/Front
canvases before a reference arrives. Open the maximized view for the
advanced controls, or click Batch angles to open its selection matrix.
The native ⓘ and JSON/KPS badge are next to the image and pose_data outputs.

While ComfyUI is running, open a terminal in the installed
Valhalla_Multi_Angle_Camera directory and run:

```powershell
python .\diagnose_frontend.py --url http://127.0.0.1:8188
```

If Desktop uses another port or custom_nodes directory, pass the actual
URL and optionally `--custom-nodes "C:\path\to\custom_nodes"`. The
script lists the active backend node types, verifies the versioned profile
response, reads the server's advertised JS extension URLs and searches
local candidate scripts. It does not modify any files. Move only confirmed
old camera packages outside the active custom_nodes directory; leave other
Valhalla nodes and customized catalogs intact. Restart the backend and
hard-refresh/restart the frontend. Add a new v2.15.27 node to verify the default
before reopening saved workflows; if an older workflow has a tall saved
size, click Compact to restore the new default.

## Pose editor smoke test

Open 3D mode, maximize the editor, and turn on **Grid**. The ground plane should be visible in
Current and Desired; at eye level it appears as a horizontal Y=0 line.
**Snap pose** is enabled by default when Grid is on. Drag a wrist and then
an ankle; Ctrl+Z restores only the ankle edit, then the wrist edit. Ctrl+Y
or Ctrl+Shift+Z redoes one edit. The shortcuts must not change the workflow
or the other panel. Move a point toward the ground: it must stop at Y=0,
including when Grid is hidden. Disable Snap pose for precise manual edits.
The Advanced dialog always displays the ground grid, offers Snap and shares
all local editor controls including Undo/Redo.

## Multi-selection smoke test

In Current or Desired, Ctrl + left-click both hips; both should highlight
turquoise. Left-drag either hip: both move together and nothing else moves.
Ctrl+Z undoes the entire drag. Ctrl + left-click a selected point to deselect
it, or Esc to clear the set. Ctrl + right-click an elbow: the elbow, wrist,
and existing fingers of that arm are selected, not the shoulder.
Ctrl + right-click a knee to add the knee, ankle, toes and heel to the same
selection. No anatomical preset or connection popup should open.
Drag a selected point and check the floor/snap behaviour. Shift-click
region presets and plain right-drag connections must still work.

## Pose library smoke test

Open Pose library… in Current, Desired or Advanced. The readable dialog
should cover the panels without resizing the node. Choose Sitting, search
for Chair, load Seated · chair, move a wrist, then choose Save pose. The
default save mode is a new variant of the preset. Save it with a name and
category. There must be no JSON download. Browse Saved poses to find the
new record and verify the preset remains unchanged. Use the record's pencil
to change its name, category, description and tags. It must remain in My poses
and appear in the chosen category, with a gold border. Mark a personal and
a preset card with the star and verify both appear under Favorites. The pencil
also offers Load to edit pose; Save pose defaults to a variant, or explicitly
choose Update original. Test the trash button with Cancel first, then confirm
deletion of a disposable test pose. Export pose creates a
single-pose JSON; use Import pose JSON inside the library to load such files.

The shared persistent library file is `valhalla/pose_library.json` in the
ComfyUI user directory (commonly `ComfyUI/user/valhalla/pose_library.json`).
It contains the preset catalog and all saved user records. Back up that one
file rather than the custom-node package; it is not overwritten by updates.
Old local browser poses are migrated automatically when the library is first
opened, and their original browser data is left untouched. Restart ComfyUI
and reload the library to confirm persistence.

For the 2.11.0 catalog upgrade, open Fitness & yoga, Acrobatics & balance,
Fashion & portraits or Sexy poses; each has the new searchable presets.
Load Acro duo · front bird from Acrobatics & balance in Advanced. Confirm
that the base is grounded and the flyer stays elevated when saving/exporting,
applying, reopening or grounding the entire scene. Explicit Ground person
still grounds one person. Check Favorites and My poses after the upgrade;
older poses and variants must remain intact. Use Next/Previous in All and
scroll the category list for the additional categories. The existing user
JSON library is extended on its first read.

For the 2.12.0 partner collection, open Partner poses and load Partner ·
cradle carry or Partner · cross-legged lap kiss. Verify that both people
are selectable, rotating the camera reveals their relative depth, and
Ground (whole scene) does not lower a supported person separately.
Save a variant and reopen it in Advanced. All 259 earlier presets are
preserved by the automatic catalog upgrade.

For 2.13.0, search for "Run · extended flight phase" in Movement,
"Breaking · L-kick" in Acrobatics & balance, "Three people · linked hands game"
in Multi-person, and "Glamour · both hands at cheeks" in Sexy poses.
Rotate Front/Side/Orbit to inspect the depth, and select each of the three
people independently. Check Favorites and My poses: the automatic upgrade
adds 91 presets without replacing the previous 280.

For 2.13.1, Shift-click a knee and select Bent knee in Current, Desired
and Advanced. The existing hip and knee must remain in place and the
shin must bend backward in the pelvis-relative 3D plane. Switch to Side
or rotate the camera; repeat with a seated pose and a twisted torso.
Try Bent elbow, hand-on-hip, Fist, Pinch, Tiptoe, Toes up, and Chin down.
Undo must restore the exact preceding pose. No limb may shorten to fit
the floor; if an edit has insufficient space, reposition the anchor.
The 371 existing presets are unchanged by this release.

For 2.13.2, load Standing · relaxed in Current while viewing a mapped
character sheet at 0°, 90°, 180°, 270° and the two 3/4 views. With the
side showing a nose to the left, Shift-click a hip/knee and select Step
forward: the moving leg must head left. In the mirrored side it heads
right. Disable mirroring and verify that an opposite fallback still
matches the actual photo. Load a previously rotated personal pose: Current
aligns its yaw to the reference, while Desired and Composer retain the
saved orientation. Undo restores one load or one step. Camera inspection
does not modify the stored pose or generation settings.

In Advanced, choose a person in the dropdown: all present body, face, hand,
foot, and custom nodes should highlight. Drag a highlighted point to move
that person on X/Z at Y=0; use Front, Side, Back, Top or Orbit to switch
view. Drag empty space to orbit, wheel to zoom, middle/Shift-drag to pan.
Ctrl-click and Ctrl-right-click work exactly as in the inline editors.
Increase Point size to 250%, then reduce it to 50%. Move the pointer across
body, finger, face, foot or custom points; the point to be grabbed must show a
bright ring before clicking. Moving away clears the ring. Point size is shared
with Current/Desired, saved in the workflow, and does not change pose data.
Undo/Redo should restore one full movement. Apply saves the working pose
back to the workflow; Cancel does not replace it.

## Context-sensitive detail presets and local orbit smoke test

Open Advanced Pose Composer. Click a right/left wrist without any modifier:
the Detail poses gallery should list hand gestures for the correct side.
Select Closed fist or Victory / V; only that hand changes and missing detail
landmarks are added. Choose the related arm category only when changing an
entire arm. Click an ankle or a face point to see foot gestures or facial
expressions, respectively. Head posture is a separate related category.
The face gallery contains all 27 requested emotions plus five basic
expressions; use its search/category filters. In Current/Desired, click
a facial point and open the pose options (…). Each expression generates
70 face points. Gold pupils can be edited independently. For a legacy
68-point face choose Add guide to fill only the two missing pupils.

After applying a gesture, the resulting group is highlighted. Click the
small Local orbit OFF button to enable the mode (gold ON). Drag any selected
landmark directly, horizontally/vertically for yaw/pitch or Shift-drag for
roll. Alternatively drag a colored X/Y/Z gizmo ring to rotate about the
corresponding canonical pose axis, or the outer gold ring for view roll. The gold pivot at the wrist, ankle or neck stays in place. Unselected
landmarks and skeleton lines are dimmed. Empty/dimmed space outside the rings still rotates
the camera without clearing the selection; middle/Shift-drag empty space
pans and the mouse wheel zooms. The mode stays active between rotations.
The shape and gesture, other people/regions, and camera angles remain
unchanged when dragging selected points. One Undo reverses the whole drag;
cancelled drags do not write anything. Try turning a foot through the
ground: rotation must stop rather than flatten the foot.
Ctrl+right-click an elbow, wrist, knee or ankle in Current/Desired/Advanced
to select the distal branch. With no group selected in Local orbit ON,
grab a joint to select its rotatable branch. Esc clears the selection;
click Local orbit ON again to restore normal editing and full brightness.

## Maximize editor smoke test

With a ready reference, click the rectangle at the top-right of the editor.
In 3D mode all three visible panels and options should expand to the current
ComfyUI window. Resize the application window; canvases should reflow.
Edit the desired pose, change the grid and collapse/reopen an eye panel.
Open and close the pose library from the maximized editor. Click the
overlapping rectangles (or press Escape when no selection/dialog owns it)
to restore. The graph outline must retain the original width and height,
and the edited pose, camera and undo history must remain available.
No-image startup is unchanged; the maximize button is hidden until a
reference is ready (or a character-sheet mask editor is available).

## Batch and pose data smoke test

With a mapped character sheet, select several different batch angles. Drag
the Orbit, Current or Desired canvas in 3D mode to see the inspection angles
and real reference views follow together. Verify the prompt and batch count
remain unchanged. Connect batch_image, batch_prompt and batch_pose_image to
matching list-mapped downstream inputs. Check that the selected angles produce
the corresponding reference crops in order. With pose_data disconnected,
toggle Pose data: JSON/KPS and verify the socket type and returned data.
Existing connections to the old JSON or KPS port should migrate to pose_data
with their original type.

### Verify the Current facing control (2.13.3)

1. Open a reference and enable 3D Reference. Load Standing · relaxed in the Current library. Orbit to the sheet's Side crop.
2. If the pose faces opposite the photographed person, click the **↔** button in Current's header next to the lock. The photo and camera do not change; the pose, the edited joints, and the quick-pose directions now follow the calibrated view. Rotate to the opposite side and verify it too. Front/back has its own independent calibration.
3. Save/reopen the workflow, and load another pose in Current. Both should retain the reference direction. Click ↔ again to undo the reference calibration.
4. If the underlying camera mapping is wrong, use Masks and choose the direction in which the original side photograph's nose actually points. This changes which crop is selected by each camera angle, including batch_image.
5. For a normal IMAGE, ↔ performs a 180° yaw edit of Current, which Ctrl+Z (when the pane has focus) undoes.

The correction is based on explicit reference calibration, not on visual recognition of arbitrary image pixels. Check the actual reference direction when importing a new sheet.

### Verify physical reference orientation (2.13.4)

Use an upright, full-body character sheet on a plain background. Keep Masks / Side orientation on **Auto · detect profile direction**. An existing legacy sheet is checked on preview load without redrawing masks. If the original Side photo faces right, its physical camera assignment becomes AZ 270°, and its mirrored counterpart AZ 90°.

1. Reset camera to AZ 0 / EL 0, enable 3D Reference, and load Standing · relaxed in Current.
2. Rotate to the original Side photo. Shift-click a knee, choose Step forward. The nose, foot sketch and chosen moving leg must face the same direction as the photo.
3. Undo, orbit to the opposite side, and repeat. If Mirror is on, both the photo and projected step direction reverse; the stored pose is not rotated by the camera.
4. Save and reopen the workflow. No repeated Facing button click is necessary with a confidently recognized profile.
5. For a profile that Auto cannot determine, select the direction the **original side photograph's nose** actually points in Masks. This overrides automatic detection for the workflow and also fixes image/batch crop assignment. The normal IMAGE path and independent front/back Facing correction are unchanged.

This is a deterministic silhouette check rather than a general image-understanding model. It deliberately abstains where the head and feet disagree, boundaries are clipped/unclear or the background is too busy.


## Head-posture smoke test (2.15.2)

1. Open a pose in Current, Desired or Pose Composer and Shift-click the
   nose, neck, ear, eye or a facial landmark.
2. Open **Head posture** and check the five categories (29 choices).
   Choose **Tilted backward**; then choose **Turn left · three-quarter**.
   The latter replaces the previous tilt instead of accumulating it.
3. Choose a facial expression, then a different head posture. Inspect
   from the front and side: the face shape and expression should rotate
   together about the neck. Ctrl+Z reverses one applied preset.
4. In Composer, click a head joint and select the Head posture detail tab.
   Check its thumbnails, search and categories; switch to Facial
   expression and back to verify filters remain independent.

## Underside grid smoke test (2.15.3)

Enable Grid, then orbit below the eye-level plane (EL < 0°). Move
Back opacity between 0 and 100: the grid should be hidden at 0 and
restore normal visibility at 100. At eye level or above, moving the
slider does not change the grid. Check the same behavior in Current,
Desired and Pose Composer; Composer keeps its always-on world grid.
Grid visibility does not affect snapping, grounding, or pose export.

## XYZ and Labels smoke test (2.15.27)

Enable 3D reference and maximize the editor. Outline is no longer in
the footer. Enable XYZ; check the colored coordinate axes in Orbit,
Current and Desired. Enable Labels; check cardinal angles, TOP/BOTTOM
and signed axes. Disable XYZ and verify directional labels remain.
Rotate, zoom and lock Front; verify guides follow each pane's geometry.
Open Pose Composer and check the same preferences there. Sketch outline
width/color, ground snapping and pose exports are unaffected.

## Full-character Local Orbit smoke test (2.15.27)

1. Select all in Desired or select an entire person in Pose Composer.
2. Enable Local orbit. Drag a selected landmark horizontally continuously:
   at 0.9 degrees per view-pixel, 400 pixels gives 360 degrees (use repeated
   drags if the panel is narrow). Try at an elevated camera too; the model
   turns about vertical Y without tipping through the floor.
3. Try each XYZ ring and the gold roll ring. The complete model rotates
   rigidly about its skeleton center. Its limbs and expression do not change.
   Floor contact can translate the complete selection to keep Y >= 0.
4. Drag empty space with Local orbit still enabled: the camera moves, the
   selected 3D model and its orientation stay unchanged. Try Front Lock:
   Current and its prompt stay fixed; Desired uses the active camera and displays inverse angles in its title.
5. Turn Local orbit off, and check regular point/branch editing and undo.
   Test pose_image/pose_data and explicit batch_pose_image against their
   corresponding viewing angles.

## Fixed-world Desired and Composer smoke test (2.15.27)

1. In 3D mode, enable XYZ, Labels, Grid and Sketch. Load the kneeling
   pose. Set Orbit AZ 0°, EL 0° and then AZ 30°, EL 0°:
   the positive blue Z axis and the model turn 30° left together.
   At AZ 330° both turn 30° right. At AZ 180° the world is viewed from
   behind. Complete a 360° round trip; the pose data must be unchanged.
2. Set Orbit AZ 30°, EL 30°. Desired title reads AZ 330°, EL -30°;
   both grid and model are viewed from above. At Orbit EL -30° both
   are viewed from below; set Back opacity to 30% and confirm that
   the grid, sketch, bones and joints fade but the XYZ axes stay bright.
3. In Pose Composer, select all model points and turn Local Orbit on.
   Rotate the pose 90° or 180°; only the model orientation changes.
   Save and reload, turn Local Orbit off, click Front. Camera AZ and
   EL must be 0°/0°; world +Z points toward the camera (dot, not cross).
   The model stays rotated. Back goes to AZ 180° (cross).
4. With Front Lock on, orbit Desired. Current and its prompt stay fixed.
   Confirm that the actual pose output uses the independent Desired
   camera, and that explicit batch outputs use their saved batch angles.
5. Current View, layout, editing, pose formats and ports should behave
   as before.


## Orbit sensitivity smoke test (2.15.27)

1. Maximize the camera editor. Find Orbit sensitivity Min–Max immediately
   after the Sketch Width control. The default Max is the existing speed.
2. Set Min. Pick up the cyan camera center and move the mouse a few pixels.
   The center follows the cursor within the reachable projected orbit.
   Repeat with AZ and EL handles: their motion stays on the corresponding
   constrained path. Repeat after wheel zoom and viewport resizing.
3. At intermediate settings, check the transition to the original fast
   drag behavior. Max should behave exactly like the previous release.
4. Save/reload the workflow and check the slider setting. Front Lock,
   pose geometry, Local Orbit, wheel zoom and generated output must retain
   their existing behavior. Normal angle limits and LoRA snapping apply.

## Desired pose prompt smoke test (2.15.27)

1. Restart ComfyUI after replacing the existing node folder and hard-refresh.
2. Open a saved 2.15.11 workflow. Verify the eight existing outputs and links
   remain unchanged and two new text outputs appear at the end.
3. Enable pose mode and choose a standing, kneeling or lying pose.
4. Connect pose_image -> Qwen images.image_1, image -> images.image_2,
   desired_pose_prompt -> Qwen prompt. Do not connect the full character sheet
   to the encoder for this two-reference recipe.
5. Connect desired_pose_prompt to Preview Any to inspect the generated English
   text; rotate the Desired camera or adjust gaze in the editor and queue again.
   The text updates to match actual projected pose orientation. Pupil cues
   are inferred only when reliable paired landmarks exist, not eye tracking.
6. For several explicit camera angles, connect batch_image, batch_pose_image
   and batch_desired_pose_prompt in the same order. No extra model needed.
7. For native node generation, use the same validated Qwen model settings
   and output canvas as your successful reference workflow. The new outputs
   do not change pose rendering, latent sizes or model parameters.

## Mode-aware prompt smoke test (2.15.27)

Connect the existing prompt or batch_prompt output to a text preview or Qwen.
In 2D it returns the selected LoRA camera prompt. In 3D with a valid desired pose it returns the full XYZ-based pose instruction for pose image1 and identity image2. The two explicit desired-pose outputs remain available for saved workflows. There is no inline prompt preview or Copy button.

## Single-subject pose-transfer regression (2.15.14)

Use the desired skeleton as image_1 and one cropped identity view as image_2 (guide-first from 2.15.27). Connect the matching desired pose prompt. For batch mode, map batch_image, batch_pose_image and batch_desired_pose_prompt in the same list order. Do not feed the full character sheet or a third reference image. Compare with the previous version using the same seed. A small skeleton should now occupy up to 82% of the canvas's limiting dimension (maximum 4x enlargement). This is not a guarantee of Qwen output compliance.

## Empty pose batch virtual Reset camera (2.15.15)

1. Enable 3D pose mode, set a desired pose and orbit to a non-default view; optionally lock Front and rotate Desired independently.
2. With no batch angles selected, queue once. The single pose_image follows the current Desired camera. batch_pose_image contains one image from the profile's default Reset camera view and centered pivot; batch_desired_pose_prompt and 3D batch_prompt describe that view. No visible camera widgets or stored pose are reset.
3. Select an explicit batch angle and confirm it is rendered instead of the reset angle. Clear or deselect the batch and verify the virtual reset fallback returns. 2D prompts and identity-image outputs retain their existing behavior.

## Compact XYZ pose-transfer template (2.15.16)

Use the same reference pair and seed as the successful manual compact prompt. Test a flat supine pose with raised knees, then a different standing or kneeling pose. Inspect desired_pose_prompt and batch_desired_pose_prompt with an external string preview: identity and appearance are supplied only by image2, posture and camera by image1. The posture paragraph should remain stable when only camera angle changes, but the view and projected head/gaze cues should change. Empty batches keep the profile-default Reset camera prompt. No image recognition or model is required by this node.

## Anatomical spatial camera prompts (2.15.27)

Select Lying · bent knees and six batch views at AZ 0, 60, 120, 180, 240 and 300, all at EL 0. Inspect batch_desired_pose_prompt: each view should describe its own body-relative bearing, image arrangement and near/far relationships. Rotate the desired pose itself and verify the wording follows the rotated anatomy, not hardcoded AZ labels. Repeat with EL 30. Ensure batch_pose_image and batch_desired_pose_prompt are sent item-for-item to the model. The node does not guarantee downstream image-model compliance or simulate physical occlusion.


## Guide-first depth prompt regression (2.15.27)

This is a breaking change in **reference order** for 3D workflows, not in port
indices. Connect `pose_image` (or `batch_pose_image`) to image_1 and `image`
(or `batch_image`) to image_2. Use the corresponding prompt output and the
native Text Encode Qwen Image 2.1 latent output for KSampler.
Do not stack the pose list into a BHWC tensor with six frames before encoding:
the native encoder reads the first frame of each image input.

Test opposite head/foot camera directions and a side view at EL 0, followed by
EL 30 and EL 90. Near-to-far descriptions are inferred from camera-space
landmark depth, not the AZ label; no fixed ground-level camera height is claimed
by the orthographic projection. Change the pose rotation and verify the
description follows the actual skeleton. Flat 2D inputs with no reliable depth
omit depth sorting. Natural occlusion is a prompt instruction, not a simulated
visibility mask. The downstream model may still change joint positions.

## Output depth shading (2.15.27)

Existing pose image outputs now use camera-relative depth shading automatically. No rewiring is required. The appended `batch_pose` STRING-list output exposes the matching per-view JSON, including the `valhalla_camera_depth` extension; it need not be connected for image editing. The editor Sketch toggle is independent. A clean replacement and restart are recommended.

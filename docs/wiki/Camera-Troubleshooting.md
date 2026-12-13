# Troubleshooting and Known Limits

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

| Symptom | Check / remedy |
|---|---|
| No editor or reference | Check Start Editor, attach an IMAGE source, run node once for actual preview and verify input priority. |
| Sheet shows uncut contact sheet | Map four valid masks; click Open camera views. Unmapped output intentionally passes sheet until ready. |
| Separate views error | Native IMAGE tensor must contain exactly four/six items; map unique angles; check upstream batch order. |
| Old title, duplicate ports or grey elongated node | Clean older installations outside custom_nodes, restart backend, hard-refresh or Desktop restart. Add NativeV3; verify compact Start Editor and six sockets. |
| Camera feels excessively fast | Open gear → Interaction → Orbit sensitivity near Min. |
| Changing zoom does not change camera shot | Wheel/fit view are display only; choose framing profile value. |
| Prompt angle differs from physical camera | Profile legal vocabulary and snap; free 3D angles can be outside training range. |
| Orbit movement doesn't change prompt | Check nonempty batch inspection or Front Lock. Clear batch/reset or unlock if deliberate generation angle change needed. |
| Pose does not move with camera | Camera rotates around fixed world, not stored geometry; this is correct. Use Local orbit to turn person. |
| Wrong side-facing nose/feet | Check original Side orientation under Masks, then Current Facing; do not reverse Desired to correct source. |
| Pose overlay missing | 2D mode, invalid detector or Current Hide overlay; enable 3D / Show overlay. |
| Pose output black | Enable 3D with valid Desired, finish mapping, queue again after detection/edit. |
| Pose from detector flattened | Detector is 2D; edit depth manually or use spatial templates. |
| Wrist/face detail missing | Choose missing point then double-click, or contextual Add guide. |
| Edit stops at ground | Y ≥ 0 is hard even with hidden grid/snap off. Raise limb or reposition anchor. |
| Undo graph instead of pose | Click/focus correct pose pane, use its Undo button or Ctrl+Z. |
| Shift-click changes wrong limb | Check correct side/person and reference calibration; orbit for visibility. |
| Wrong output type | Disconnect pose_data, choose JSON/KPS badge, reconnect correct consumer. |
| Batch outputs count mismatches expected GPU batch | They are aligned ComfyUI lists, not one tensor batch; inspect actual downstream list behavior. |
| Large batch memory issue | Reduce angles, output canvas, generation resolution and number of intermediates. |
| Wrong proportions | Check Anatomy warnings and reference proportions; correct baseline before Bone/Volume Lock. Normalize adult/Fit reference change geometry; Fit view does not. |
| Favorites/personal poses missing | Check active ComfyUI user directory/server; back up shared JSON; verify upgrade/migration. |
| LoRA prompt not producing correct view | Verify matching weights/base, grammar, reference, settings and training coverage. Suggested steps is not universal. |

## Diagnose installation (read-only)

From installed camera directory while server is running:
```powershell
python .\diagnose_frontend.py --url http://127.0.0.1:8188
```
Use actual backend URL and optionally `--custom-nodes "C:\path\to\custom_nodes"`. This checks active backend node types, versioned profile response, advertised extension URLs and local candidates; no files are modified. A Windows check for duplicate candidates, from actual custom_nodes:
```powershell
Get-ChildItem -Recurse -Filter __init__.py | Select-String -SimpleMatch 'ValhallaMultiAngleCamera' | Select-Object -ExpandProperty Path -Unique
```
Review results and move only confirmed obsolete camera packages outside custom_nodes. Leave unrelated nodes and profile catalogs intact. Restart and refresh; verify `VERSION = "2.15.42"`, `WEB_DIRECTORY = "./frontend_21542"`, native title and console. Back up your user library in the ComfyUI user directory.

## Limits

The editor is a spatial keypoint tool, not a rigged mesh, physical simulation, collision solver, automated inverse kinematics, medical anatomical model, or motion/animation generator. The camera preview is schematic. An external detector provides 2D detections, not actual depth. Estimation of side direction from silhouettes may abstain. A raw reference image cannot supply true hidden pixels. Preset bodies have canonical adult proportions, not measurements inferred from your actual person. Always inspect the pose guide from more than one view and validate actual model outputs. Large guide canvases and lists consume memory. No guarantees of compatibility with arbitrary LoRAs or downstream keypoint extensions.

## Report issues

Use [GitHub Issues](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/issues). Include node version, ComfyUI version/host, input path (image/sheet/views), selected profile, reproduction steps, expected vs actual, whether 2D/3D/front locked/batch, diagnostic summary, and sanitized workflow if possible. Avoid uploading private source images, keys or personal paths.

## Current version checks

| Symptom | Action |
|---|---|
| NoneType object is not subscriptable in pose_description.py / apply | Known v2.15.34 regression with absent/identity fit_rotation. Install v2.15.42 (includes the v2.15.35 fix) and restart. Do not alter valid pose JSON to manufacture a matrix. |
| Node has old single outputs or editor permanently embedded | Verify version in backend/frontend, remove duplicate old package outside custom_nodes, reload graph, inspect migrated ports. |
| Side view seems mirrored | Distinguish source Side orientation, Current Facing, world axes and relative batch Facing Lock; inspect exported reference and guide. |
| High-angle person stands up or looks at camera | Use Freeze pose + gaze, explicit contacts, exact Combined guide; verify image order and use fixed-seed comparison. |
| Arms collapse or double in generated image | Compare actual guide and decoded image. Use optional anatomy sheet and camera-relative limb description; test pose LoRA/conditioning strength separately. The renderer cannot force the model to obey. |
| Contact missing in a loaded preset | Shipped presets have no explicit contacts. Choose support, mark landmarks, save a personal variant, reload and inspect. |
| Joint cannot be moved or undo blocked | Check session-local joint locks, Bone Lock and floor constraints; unlock deliberately before edit. |
| Volume width disabled or apparent scales differ | Volume Lock freezes mass radii and export framing; unlock to edit width. Perspective changes apparent sizes naturally. |
| Editor view differs from output | Desired supports perspective joints and approximate volumes; Output Actual output is the backend conditioning image. Colored skeleton/Volume inspection choices do not change export. |
| Settings not reused in a new graph | Check active user directory and valhalla/editor_settings.json; save defaults in gear. Existing configured graphs retain their own settings. |

## Diagnostic evidence and known release limitations

Use Output → Batch diagnostics to export angles, projection basis, depth, anatomy, support and bounds. Include the problematic guide image and corresponding generated image, exact prompt, reference ordering, seed, model/LoRA strengths, projection and gaze mode. Remove private images/paths before sharing.

The v2.15.36 fix removed the contradictory single-person instruction from multi-person prompts and the side-view forced-limb-visibility rule. v2.15.40–41 added conservative regional bearings, support semantics, depth/visibility and gaze checks. These are geometric estimates, not an exact human mesh or general language verifier. The v2.15.42 source passed 200 Python tests and 385 subtests in local validation, but 10 of 43 JavaScript test scripts reported failures; several are stale expectations or direct Python imports. GitHub release CI remains strict. Full browser and real Qwen generation were not validated. Check Actions and Releases separately from main. A Windows ComfyUI smoke test remains important.

## Batch count, camera height and conditioning checks

| Symptom | Action |
|---|---|
| Zero count with current pose/angle | Upgrade to v2.15.42, restart backend and refresh frontend. The effective count is one even if the corresponding selection is empty. |
| No angle selected uses wrong camera | v2.15.42 uses the current committed absolute camera including independent Desired. Explicit Facing Lock cells remain relative. Do not confuse an inspection drag with a committed generation angle. |
| Saved pose missing/changed | Reopen the library and reselect existing records. Changes are resolved at execution; deleted IDs are an error. 3D/reference mapping is required. |
| Red/colored stripes on skin or clothing | Output → Neutral Combined; check Actual output, test opacity or Volume Only at fixed seed. Confirm image2 and image3 references. |
| Low angle is not as expected | Adjust Camera height offset separately from Aim height; inspect effective elevation in diagnostics. 2D LoRA vocabulary is discrete. |
| Rear view has inverted legs or unwanted visible eyes | Verify guide, actual per-side hip/knee/foot placement, head orientation and regional_visibility; use declared posture/support, Freeze gaze and correct image ordering. |
| Large pose batch | Reduce pose/angle counts; library pose batches are limited to 512 items. More than 64 warns about memory. |

Report actual guide, decoded image, generated prompt, frame/pose ID, references, model/LoRA settings and diagnostics, not only a screenshot of the editor. Do not include private images or credentials.

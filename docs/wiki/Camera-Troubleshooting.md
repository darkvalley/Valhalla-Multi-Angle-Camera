# Troubleshooting and Known Limits

> **Version scope:** This guide covers the supplied v2.15.35 build (Rotation Hotfix). The latest verified public release at the time of this documentation update is v2.15.19. Use the instructions for your installed version; the v2.15.35 release archive is not yet a verified public GitHub release.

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
Review results and move only confirmed obsolete camera packages outside custom_nodes. Leave unrelated nodes and profile catalogs intact. Restart and refresh; verify `VERSION = "2.15.35"`, `WEB_DIRECTORY = "./frontend_21535"`, native title and console. Back up your user library in the ComfyUI user directory.

## Limits

The editor is a spatial keypoint tool, not a rigged mesh, physical simulation, collision solver, automated inverse kinematics, medical anatomical model, or motion/animation generator. The camera preview is schematic. An external detector provides 2D detections, not actual depth. Estimation of side direction from silhouettes may abstain. A raw reference image cannot supply true hidden pixels. Preset bodies have canonical adult proportions, not measurements inferred from your actual person. Always inspect the pose guide from more than one view and validate actual model outputs. Large guide canvases and lists consume memory. No guarantees of compatibility with arbitrary LoRAs or downstream keypoint extensions.

## Report issues

Use [GitHub Issues](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/issues). Include node version, ComfyUI version/host, input path (image/sheet/views), selected profile, reproduction steps, expected vs actual, whether 2D/3D/front locked/batch, diagnostic summary, and sanitized workflow if possible. Avoid uploading private source images, keys or personal paths.

## v2.15.35 specific checks

| Symptom | Action |
|---|---|
| NoneType object is not subscriptable in pose_description.py / apply | Known v2.15.34 regression with absent/identity fit_rotation. Install v2.15.35 and restart. Do not alter valid pose JSON to manufacture a matrix. |
| Node has old single outputs or editor permanently embedded | Verify version in backend/frontend, remove duplicate old package outside custom_nodes, reload graph, inspect migrated ports. |
| Side view seems mirrored | Distinguish source Side orientation, Current Facing, world axes and relative batch Facing Lock; inspect exported reference and guide. |
| High-angle person stands up or looks at camera | Use Freeze pose + gaze, explicit contacts, exact Combined guide; verify image order and use fixed-seed comparison. |
| Arms collapse or double in generated image | Compare actual guide and decoded image. Use optional anatomy sheet and camera-relative limb description; test pose LoRA/conditioning strength separately. The renderer cannot force the model to obey. |
| Contact missing in a loaded preset | Shipped presets have no explicit contacts. Choose support, mark landmarks, save a personal variant, reload and inspect. |
| Joint cannot be moved or undo blocked | Check session-local joint locks, Bone Lock and floor constraints; unlock deliberately before edit. |
| Volume width disabled or apparent scales differ | Volume Lock freezes mass radii and export framing; unlock to edit width. Perspective changes apparent sizes naturally. |
| Editor view differs from output | Editable canvas is schematic; Output Combined is the backend conditioning image. Skeleton/Volume are inspection-only. |
| Settings not reused in a new graph | Check active user directory and valhalla/editor_settings.json; save defaults in gear. Existing configured graphs retain their own settings. |

## Diagnostic evidence and known release limitations

Use Output → Batch diagnostics to export angles, projection basis, depth, anatomy, support and bounds. Include the problematic guide image and corresponding generated image, exact prompt, reference ordering, seed, model/LoRA strengths, projection and gaze mode. Remove private images/paths before sharing.

The hotfix archive contains targeted rotation regression tests; full current-suite/browser validation is not established by this documentation review. Prior release notes record older catalog/layout and prompt-test issues, and real Chromium testing was blocked in the development environment. A Windows ComfyUI Desktop smoke test and actual generation tests remain important. The prompt's shared single-person anatomy sentence can conflict with multi-person count. A side-view rule also encourages visible arm segments even when real occlusion hides them; inspect or adapt the text. No automatic camera/body/gaze reconstruction guarantee is claimed.

# v2.15.38 — Batch Poses

> Historical release notes: v2.15.42 supersedes the empty-camera fallback and effective-count behavior below.

## User workflow
1. Open Start Editor and enable 3D reference with a valid Desired pose and reference mapping.
2. In Batch, choose the camera angles and click Choose from Pose Library. The picker starts on saved poses; the source filter also allows built-in library presets. Unsaved editor geometry cannot enter the queue.
3. Click cards in the intended order, then Apply selection. Use ↑ / ↓ to reorder, × to remove one, Clear poses to restore single-Desired behavior. Cancel/close discards pending selections.
4. Review the compact node counters and Output frame selector/contact sheet, then queue normally. For example, 3 poses × 4 angles = 12 planned image-edit items: all four angles for pose 1, all four for pose 2, then all four for pose 3.

## Contract
- Pose selection is stored by ID/name under `_valhalla_batch_poses` in the existing `batch_angles` JSON. No new sockets or widgets in the API contract. Each execution resolves current saved records. Deleted records cause a clear error; existing graphs without the key use the original behavior. A cache fingerprint tracks library record changes.
- The current Desired supplies shared projection/FOV, Facing Lock/orbit/roll, gaze, shading and conditioning mode/opacity. Each selected record retains its own physical geometry, contacts, and stored anatomical constraints; its saved camera session does not override the shared camera. Library poses are copied before applying shared settings.
- `batch_image`, `batch_prompt`, `batch_pose_image`, `batch_desired_pose_prompt` are aligned in pose-major / camera-minor order. `suggested_steps` remains scalar. `pose_data` remains a single value and describes the first actual batch frame when library poses are selected.
- Empty pose selection uses current Desired (or ordinary 2D reference); empty camera selection uses the existing one-view default. In 3D this is the profile home pose or the captured facing reference. Counters report explicit selections and the effective planned output count, not the number of images actually produced by a downstream sampler. 3D is required for library pose batches; incomplete reference mapping must be finished first.
- Safety guard: maximum 512 planned frames for a library pose batch, warning for more than 64; actual feasible size depends on canvas sizes and RAM/VRAM. ComfyUI maps lists; this does not add a temporal animation solver or a GPU-memory scheduler.
- Output contact sheet, exact preview and diagnostics use the same pose/camera ordering. Diagnostics include pose ID/name and zero-based pose, camera and frame indices.

## Validation
Full Python suite: 141 tests and 385 subtests passed. New backend tests cover pose-first ordering, shared settings, per-pose contacts, exact PNG preview parity, mapped reference routing, cache invalidation, deleted IDs, 2D rejection, frame limits and empty selections. The simulated frontend test covers multi-select, ordering, live counters, clearing, and eight-frame output preview. Actual Windows ComfyUI / Qwen image generation has not been tested here. No new dependencies. Existing six native outputs remain unchanged.

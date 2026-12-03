# Installation and Quick Start

## Install or upgrade

1. Stop the ComfyUI backend (including Desktop).
2. Download the approved [release ZIP](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/releases), or clone/download the standalone repository. Extract to a folder named `Valhalla_Multi_Angle_Camera` within the actual active `ComfyUI/custom_nodes` directory. The folder must directly contain `__init__.py`, `node.py`, `frontend_21511/v21511/valhalla_multi_angle.js`, `web/camera_lora_profiles.json` and `pose_library_presets.json`. Do not nest the package twice.
3. For an update, first move the previous node directory outside custom_nodes. Preserve your custom profile JSON sidecars from its web/ folder, and back up the shared user pose library. Do not copy previous JavaScript into the new package. Never leave a renamed older camera node inside custom_nodes.
4. Restart ComfyUI and hard-refresh its browser (Ctrl+F5) or restart Desktop. Search for **Valhalla Multi-Angle Camera · v2.15.11** under **Valhalla/Camera**. Do not choose the deprecated compatibility nodes for new workflows.
5. The native title and browser console should show 2.15.11. The custom header deliberately does not show a version. The frontend is mounted from `frontend_21511`, not `web`.

No additional pip/npm/CDN/GPU dependency is needed by this node. It uses ComfyUI's existing NumPy and Pillow. A pose detector, LoRA, diffusion model and any generation-specific nodes are separate installations. The editor uses Canvas 2D with spatial projection and works without a dedicated 3D graphics package.

## Your first camera view

1. Add **Load Image** and the camera node. Connect Load Image → IMAGE to the camera's `image`.
2. If the preview does not appear, execute the camera once. The empty near-square node expands when its preview is ready.
3. Choose a profile matching your installed LoRA (e.g. Qwen 2.1 — Akhaliq MVA). Load its matching weights using a normal LoRA loader in your generation branch.
4. Drag the camera in Orbit or Camera Look. Choose framing. Copy or connect the generated **prompt** to the image-edit encoder.
5. Connect **image** to the model's reference-image input. Use **suggested_steps** for the sampler if the recommendation suits your actual checkpoint/accelerator.
6. Queue a generation and compare it with the original. Adjust AZ/EL and prompt framing; visual preview zoom does not change output framing.

## Your first character pose

1. After a reference is ready, switch to **3D reference**.
2. Open Current's Pose library and load Standing · relaxed, or connect a detector as described in [Pose Editing](Camera-Pose-Editing).
3. From Desired options (⋯), choose Copy current, then drag an arm or load a different Desired preset.
4. Orbit to side and three-quarter views to check depth. Use Ground if the scene floats. Use Fit reference only if you deliberately want to scale the geometry to the reference.
5. Connect image and prompt as before plus **pose_image** to a compatible pose conditioning or extra image reference. Preview the actual guide first; the editor's visual sketch/axes are not part of it.

## Upgrade notes

Existing known UI workflow port layouts migrate to NativeV3. Older API IDs remain executable through compatibility implementations; workflows using both old pose JSON/KPS ports stay on v2 compatibility. Inspect connections when reopening older graphs (see [data formats](Camera-Inputs-Outputs-and-Data-Formats)). Save a copy of a valuable workflow before migrating. Existing user poses and saved node dimensions are retained.

A new empty node defaults to 560 × 490 graph units; an untouched 2D node expands to 560 × 532 once the preview arrives. A ready sheet mask editor starts at 720 × 662. These are graph units, not screen pixels. Resize freely. Compact (empty) or right-click → Reset camera node size repairs an oversized layout without changing your pose or workflow settings.

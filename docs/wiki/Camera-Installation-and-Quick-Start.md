# Installation and Quick Start

> **Version scope:** This guide covers the supplied v2.15.35 build (Rotation Hotfix). The latest verified public release at the time of this documentation update is v2.15.19. Use the instructions for your installed version; the v2.15.35 release archive is not yet a verified public GitHub release.

## Install or upgrade

1. Stop the active ComfyUI backend, including Desktop. Save a copy of your workflows.
2. Use the approved v2.15.35 ZIP when you have it. The [public releases page](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/releases) may still offer an older version; do not assume a repository clone contains v2.15.35 until its version is verified.
3. Back up the previous node outside custom_nodes, plus user/valhalla/pose_library.json and user/valhalla/editor_settings.json (actual user directory may differ). Preserve your custom web/camera_lora_profiles*.json sidecars separately. Never leave a second older camera installation inside custom_nodes.
4. Extract Valhalla_Multi_Angle_Camera into the active custom_nodes directory without double nesting. It must directly contain __init__.py, node.py, frontend_21535/v21535/valhalla_multi_angle.js, web/camera_lora_profiles.json and pose_library_presets.json. Do not copy obsolete JS into the new installation.
5. Restart backend and refresh frontend (Ctrl+F5 or Desktop restart). Search for **Valhalla Multi-Angle Camera · v2.15.35** in Valhalla/Camera. Verify the header/version and the six native outputs. The extension mounts frontend_21535; the v21535 path isolates cached earlier assets.

No additional node-specific pip/npm or GPU dependency is required beyond the ComfyUI environment. Models, LoRAs, detectors and samplers are separate. The node produces reference and conditioning data, not final generated images.

## Your first camera view

1. Connect Load Image → image (or a mapped character_sheet or character_views). If the preview is missing, execute the camera once in an isolated branch.
2. Click **Start Editor**. Select 2D reference mode for pure camera edits.
3. In **Batch**, choose the matching LoRA profile, framing and optional steps override. Load matching weights separately.
4. Drag empty Orbit/Camera space to set a viewpoint. With no batch selection, the list outputs have one item. Select a few legal cells if you want several viewpoints.
5. Wire batch_image to the reference encoder, batch_prompt to the text input, and optionally suggested_steps to the sampler. Connect list-compatible consumers.
6. Queue and compare with fixed seed. Editor zoom does not change model shot framing.

## Your first 3D pose

1. Enable 3D reference. Load a Current preset or detector, then Copy current to Desired or load a different target preset.
2. Edit the Desired joints and inspect from front, side and top. Use Anatomy check before locking bone lengths or volume. Select support and mark actual contacts in the Desired joint context menu.
3. In Camera choose Orthographic or Perspective (start with 40° FOV), and set Facing Lock if your batch should orbit a custom horizon. Keep roll at 0° for an initial test.
4. In Batch choose a small set of viewpoints and **Freeze pose + gaze** if the person must stay unchanged as the camera moves.
5. Open Output and inspect the Combined preview/contact sheet. Wire batch_pose_image as the target pose guide, batch_image (or a suitable appearance reference) as identity input and the pose prompt as described in [Workflow Examples](Camera-Workflow-Examples).
6. Close the editor to return to the compact graph. Queue generation only when the guide and reference ordering are correct.

## Existing workflows

NativeV3 has six outputs, unlike older layouts. Reopen saved graphs and verify each cable by name and type; save a backup before migration. Removed single-output ports must be replaced with corresponding list ports where appropriate. Older NativeV2 and legacy IDs remain deprecated compatibility nodes. They are not recommended for new graphs. See [Inputs and Outputs](Camera-Inputs-Outputs-and-Data-Formats).

The compact launcher has a nominal height of 280 graph units; previous expanded dimensions are migrated by the frontend. The gear's saved defaults are for new nodes; existing configured graphs retain their own settings. The shared library and defaults remain outside the node package.

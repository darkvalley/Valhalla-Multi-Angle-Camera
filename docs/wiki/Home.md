# Valhalla Multi-Angle Camera — User Manual v2.15.35

![Valhalla Multi-Angle Camera](https://raw.githubusercontent.com/darkvalley/Valhalla-Multi-Angle-Camera/main/docs/branding/multi-angle-camera-banner.jpg)

**A camera director, reference-view selector and editable spatial pose composer for ComfyUI.** © 2026 Werner de Jong · MIT.

> **Version scope:** This guide covers the supplied v2.15.35 build (Rotation Hotfix). The latest verified public release at the time of this documentation update is v2.15.19. Use the instructions for your installed version; the v2.15.35 release archive is not yet a verified public GitHub release.

## Start here

- [Installation and Quick Start](Camera-Installation-and-Quick-Start) → [Camera Controls](Camera-Controls) → [Workflow Examples](Camera-Workflow-Examples).
- [Reference Images and Character Views](Camera-Reference-Images-and-Character-Views) → [Pose Editing](Camera-Pose-Editing) → [Advanced Pose Composer](Camera-Advanced-Pose-Composer).
- [Pose Library](Camera-Pose-Library) → [Local Orbit and Coordinate System](Camera-Local-Orbit-and-Coordinate-System) → [Batch Angles](Camera-Batch-Angles).
- [LoRA Profiles and prompt behavior](Camera-LoRA-Profiles) → [Inputs, Outputs and Data Formats](Camera-Inputs-Outputs-and-Data-Formats) → [Troubleshooting](Camera-Troubleshooting).

## New since the earlier manual

| Area | Changes through v2.15.35 |
|---|---|
| Graph node | Compact Start Editor launcher; four task tabs in full-window editor |
| Conditioning | Combined colored pose and depth-shaded anatomical volumes on batch_pose_image |
| Anatomy | Bone Lock, Volume Lock, anatomy warnings and session-local joint locks |
| Camera | Facing Lock, relative batch horizon, true 3D orbit or legacy fixed axis, roll, perspective/FOV |
| Contacts | Per-person posture/support and selectable contact landmarks saved with pose variants |
| Batch | Freeze pose + gaze, Look at camera, compatibility prompt behavior; view-specific prose and optional anatomical reference |
| Inspection | Exact backend preview, skeleton/volume inspection, paginated contact sheet and JSON diagnostics |
| Defaults | Server-side editor_settings.json for display and generation defaults |
| Hotfix | Missing or identity fit-rotation matrix no longer causes prompt generation to fail |

## Typical workflow

Open **Start Editor**. Use **Pose** to author and validate the target, **Camera** to choose projection and reference orientation, **Batch** to choose viewpoints and character behavior, and **Output** to inspect actual conditioning frames before generation. The node supplies references, guide images and instructions, not generated artwork. Load the generation model, LoRA and sampler separately. A camera batch is independent viewpoints of one pose, not motion interpolation.

[Overview](Multi-Angle-Camera) · [Preset catalog](Camera-Pose-Catalog-Index) · [Source](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera) · [Public releases](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/releases) · [Issues](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/issues) · [Optional support](https://ko-fi.com/darkvalley)

# Valhalla Multi-Angle Camera — User Manual v2.15.42

![Valhalla Multi-Angle Camera](https://raw.githubusercontent.com/darkvalley/Valhalla-Multi-Angle-Camera/main/docs/branding/multi-angle-camera-banner.jpg)

**A camera director, reference-view selector and editable spatial pose composer for ComfyUI.** © 2026 Werner de Jong · MIT.

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

## Start here

- [Installation and Quick Start](Camera-Installation-and-Quick-Start) → [Camera Controls](Camera-Controls) → [Workflow Examples](Camera-Workflow-Examples).
- [Reference Images and Character Views](Camera-Reference-Images-and-Character-Views) → [Pose Editing](Camera-Pose-Editing) → [Advanced Pose Composer](Camera-Advanced-Pose-Composer).
- [Pose Library](Camera-Pose-Library) → [Local Orbit and Coordinate System](Camera-Local-Orbit-and-Coordinate-System) → [Batch Angles and Poses](Camera-Batch-Angles).
- [LoRA Profiles and prompt behavior](Camera-LoRA-Profiles) → [Inputs, Outputs and Data Formats](Camera-Inputs-Outputs-and-Data-Formats) → [Troubleshooting](Camera-Troubleshooting).

## Current capabilities

| Area | v2.15.42 |
|---|---|
| Graph node | Compact Start Editor; live effective counts: cameras × poses = planned images |
| Batch | Ordered library poses, pose-major/camera-minor lists, current Desired/current committed camera as one-item fallback |
| Conditioning | Colored Combined, Neutral Combined, Volume Only, Skeleton Only; skeleton opacity; guide appearance isolation |
| Camera | Facing Lock, 3D orbit/legacy fixed axis, roll, perspective/FOV, independent Camera height offset and Aim height |
| Anatomy | Bone/Volume Lock; warning checks; independent chest, pelvis and head frames; segment direction and angle cues |
| Contacts | Explicit posture/support and landmark contacts; no invented support if metadata is absent |
| Gaze | Freeze pose + gaze, Look at camera only when eyes can be visible, Existing prompt behaviour |
| Visibility | Local perspective rays and regional occlusion estimates; no forced exposure of hidden anatomy |
| Inspection | Actual output preview, contact sheet and batch diagnostics including regional visibility |

## Release evolution since the previous guide

v2.15.36 corrected multi-person counts and forced arm visibility, introduced per-segment prose, perspective editing and additional anatomy checks. v2.15.37 added conditioning choices and artifact isolation. v2.15.38 introduced library pose queues. v2.15.39 introduced aim height; v2.15.40 replaced unsafe frontal heuristics with regional spatial consistency and independent camera height. v2.15.41 added regional visibility and improved local rays and arm-height cues. v2.15.42 corrects effective counts and current-camera fallback.

## Typical workflow

Open **Start Editor**. Use **Pose** to author and validate the target, **Camera** to choose projection and camera/aim height, **Batch** to select viewpoints, saved poses and character behavior, and **Output** to inspect actual conditioning frames. No selected angle or pose means one effective item, not zero. Clear batch clears angle selections, not the current generation camera. The node supplies references, guide images and instructions, not generated artwork or interpolated animation. Load your compatible model, LoRA and sampler separately.

[Overview](Multi-Angle-Camera) · [Preset catalog](Camera-Pose-Catalog-Index) · [Source](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera) · [Public releases](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/releases) · [Issues](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/issues) · [Optional support](https://ko-fi.com/darkvalley)

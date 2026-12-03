# Valhalla Multi-Angle Camera — User Manual v2.15.11

![Valhalla Multi-Angle Camera](https://raw.githubusercontent.com/darkvalley/Valhalla-Multi-Angle-Camera/main/docs/branding/multi-angle-camera-banner.jpg)

**A camera director, reference-view selector and editable spatial pose composer for ComfyUI.** © 2026 Werner de Jong · MIT.

This manual describes the approved v2.15.11 release, not older screenshots or hypothetical animation features. Choose a learning path:

- **New user:** [Install and Quick Start](Camera-Installation-and-Quick-Start) → [Camera Controls](Camera-Controls) → [Workflow Examples](Camera-Workflow-Examples).
- **Character artist:** [Reference Images and Character Views](Camera-Reference-Images-and-Character-Views) → [Pose Editing](Camera-Pose-Editing) → [Advanced Pose Composer](Camera-Advanced-Pose-Composer).
- **Pose animator or storyboard artist:** [Pose Library](Camera-Pose-Library) → [Local Orbit and Coordinate System](Camera-Local-Orbit-and-Coordinate-System) → [Batch Angles](Camera-Batch-Angles). Batch angles here are independent camera views, **not motion interpolation**.
- **Workflow developer:** [LoRA Profiles](Camera-LoRA-Profiles) → [Inputs, Outputs and Data Formats](Camera-Inputs-Outputs-and-Data-Formats) → [Troubleshooting](Camera-Troubleshooting).

## What can I make?

| Goal | Use |
|---|---|
| Produce several camera angles of one image | 2D reference mode + matching image-edit LoRA |
| Use real front, side, rear and three-quarter references | Character sheet masks or four/six separate character views |
| Move a character's limbs, hands, feet and face | 3D reference mode, Current and Desired |
| Compose multiple people | Advanced Pose Composer |
| Store reusable personalized poses | Shared Pose library, variants and Favorites |
| Generate matching guide images for different viewpoints | Batch angles with aligned reference, prompt and pose image outputs |

The node creates **instructions and conditioning**, not generated artwork. Load the generation model/LoRA and sampler separately. Its 3D editor represents a spatial skeleton, not a fully rigged mesh or physics simulator.

[Download/source](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera) · [Releases](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/releases) · [Issues](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/issues) · [Support](https://ko-fi.com/darkvalley)

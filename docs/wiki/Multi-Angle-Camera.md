# Understanding the Multi-Angle Camera

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

## The four independent concepts

1. **Reference:** identity, appearance and source material. A flat image, a mapped contact sheet or a set of real viewpoints.
2. **Generation camera:** azimuth (AZ), elevation (EL), framing and selected LoRA vocabulary. This produces the text prompt and selects a real reference view where available.
3. **Pose geometry:** editable body, face, hand and foot landmarks in a fixed spatial coordinate system. Current represents the reference; Desired is the target to generate.
4. **Inspection:** move or zoom a viewport to examine your scene. Some inspection modes deliberately do not change the generation camera.

Confusing these leads to unnecessary editing. For example, wheel zoom is not a close-up generation request; a 180° Local orbit is not a camera orbit. A displayed rear image may be mirrored, not a newly generated rear view. An actual rear reference selected from a character sheet is a real crop.

## Mode comparison

| Feature | 2D reference | 3D reference |
|---|---|---|
| Orbit and camera look | Yes | Yes |
| Current source pose overlay | No | Yes |
| Desired pose editing | No | Yes |
| Pose library / Advanced | No | Yes |
| Camera elevation | Profile-based | Physical −90° to +90°; prompts still use profile vocabulary |
| Pose conditioning outputs | Empty/black placeholder | Projected Pose + Volume guide |
| Batch matrix | Yes | Yes |

Use 2D for identity-preserving camera angles where body posture should not change. Use 3D when you need explicit body positioning or pose conditioning. Switch modes using the small 2D/3D button in the editor title. Turning off 3D retains authored poses, but disables their generated conditioning until re-enabled.

## The pipeline

```mermaid
flowchart LR
  A[Single image or mapped reference views] --> B[Valhalla Camera]
  D[Optional external pose detector] --> B
  B --> C[batch_image list]
  B --> P[batch_prompt list]
  B --> S[batch_pose_image list]
  C --> E[Image edit or pose-conditioned model]
  P --> E
  S --> E
  E --> F[Sampler and decoded image]
```

The node is model-independent at the image-routing and skeleton level, but text prompts are model-specific. Select the corresponding LoRA profile; do not assume one LoRA understands all others' tokens.

## v2.15.42 capabilities

The compact graph node opens a full-window workspace. Pose, Camera, Batch and Output tabs organize tasks; the gear contains display, pose appearance, interaction and generation defaults. Current and Desired retain their separate roles, and the original pose catalog and multi-person Composer remain available.

The combined guide uses anatomical ellipsoids, spatial depth and occlusion, with the original colored joint overlay. Orthographic and perspective projection are supported. Bone and Volume Lock help retain authored dimensions; anatomy checks report asymmetry rather than automatically repairing it. The exact Actual output preview is authoritative. The Desired and Advanced Composer editors now support pinhole joint projection and approximate perspective volumes; the editable surfaces are still simplified.

Facing Lock defines the relative batch reference; camera roll and orbit are separate from rotating the model. Ground Contact expresses support semantics. Freeze pose + gaze asks the model to preserve the physical pose and head direction as the camera moves. Look at camera asks visible eyes to seek the camera. Neither mode edits the skeleton. The optional fit-rotation hotfix remains. Since v2.15.36, per-person prompt counts and natural limb concealment are consistent; v2.15.40–41 add independent regional orientation, explicit support semantics, local rays and visibility estimates.

These are conditioning and editing tools, not a fully rigged mesh, physics solver, animation system or guarantee that a diffusion model obeys the guide.

See [Camera Controls](Camera-Controls) and [Local Orbit and Coordinate System](Camera-Local-Orbit-and-Coordinate-System) for the distinction between camera and model movement.

## Ordered pose × camera batches

Select saved library poses in Batch, then camera entries. Each pose runs through the complete camera list before the next pose. The launcher shows effective counts, including one current Desired (or reference in 2D) and one current generation angle when nothing is selected. Explicit Facing Lock entries are relative to the captured basis; empty batches use the current absolute committed view, not relative zero. See [Batch Angles and Poses](Camera-Batch-Angles).

The actual conditioning image can be colored, neutral, volume-only or skeleton-only. Guide marks are isolated from appearance in the prompt. Camera height offset and aim height are independent controls. In 3D the output geometry, prompt and diagnostics share the effective projection. In 2D the model's discrete LoRA vocabulary limits exact physical camera control.

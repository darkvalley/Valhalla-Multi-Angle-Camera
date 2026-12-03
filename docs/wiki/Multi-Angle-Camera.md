# Understanding the Multi-Angle Camera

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
| Pose conditioning outputs | Empty | Projected desired pose |
| Batch matrix | Yes | Yes |

Use 2D for identity-preserving camera angles where body posture should not change. Use 3D when you need explicit body positioning or pose conditioning. Switch modes using the small 2D/3D button in the editor title. Turning off 3D retains authored poses, but disables their generated conditioning until re-enabled.

## The pipeline

```mermaid
flowchart LR
  A[Single image or mapped reference views] --> B[Valhalla Camera]
  D[Optional external pose detector] --> B
  B --> C[Reference IMAGE]
  B --> P[Camera prompt]
  B --> S[Desired pose guide]
  C --> E[Image edit or pose-conditioned model]
  P --> E
  S --> E
  E --> F[Sampler and decoded image]
```

The node is model-independent at the image-routing and skeleton level, but text prompts are model-specific. Select the corresponding LoRA profile; do not assume one LoRA understands all others' tokens.

## v2.15.11 highlights

- Adjustable Orbit sensitivity from direct cursor tracking to the original fast camera drag.
- Fixed-world Desired and Composer: camera orbit never changes stored model orientation; the blue +Z arrow remains world-forward during Local orbit edits.
- Continuous full-character Local orbit, including 360° yaw and explicit axis rings.
- Current/Desired/Composer coordinate guides, adjustable underside-grid opacity, 29 head postures and contextual Quick Poses.
- 371 full-body and scene templates, searchable detail presets, user variants, shared library and multi-person editing.
- Four/six individual character images, or four/six crops from a sheet, as sources; consistent ordered batch outputs.

See [Camera Controls](Camera-Controls) and [Local Orbit and Coordinate System](Camera-Local-Orbit-and-Coordinate-System) for the distinction between camera and model movement.

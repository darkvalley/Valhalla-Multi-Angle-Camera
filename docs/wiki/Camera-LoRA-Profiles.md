# LoRA Profiles and Prompt Vocabulary

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

The profile selector controls legal angles, framing, exact prompt grammar, optional descriptions, and sampling-step recommendations. It does **not** load weights. Choose a matching base model/LoRA yourself.

## Included profiles (catalog 1.3.0)

| Profile | Trigger | Addressable commands | Suggested steps |
|---|---|---:|---:|
| Qwen 2.1 — Akhaliq MVA | `<mva>` | 96 | 40 |
| Qwen 2.1 — Gribbliest QMA | `<qma>` | 96 | 30 |
| Qwen Edit 2511 — FAL SKS | `<sks>` | 96 | 40 |
| Qwen Edit 2509 — DX8152 Multi-Angles | None | 60 | 4 |
| Qwen Edit 2509 — RunningHub Camera Scheduling | None | 36 independent | 40 |
| Qwen 2.1 — ML-Intern RGBA Orbit | `<orbit>` | 23 | 40 |
| FLUX.2 Dev — Lovis93 Multi-Angles v2 | `<sks>` | 216 | 50 |
| FLUX.3 Klein Base — Akhaliq MVA | `<mva>` | 80 | 50 |
| FLUX.3 Klein — Sint Angle (experimental) | `<ref_image_1>` | 6 independent | 16 |

These are 709 addressable syntactic commands, **not verified training coverage or recommended inference settings for every derivative checkpoint**. Consult the bundled catalog's source model cards for weight licensing, compatible base model and provenance. Akhaliq Qwen v1/v2 share one grammar; v2 recommended in catalog. Lovis93 lists combinations and advertises 72 poses; the 216 shown by the syntax is not a claim of training coverage. Qualitative elevation labels may have schematic degree mappings.

## Special cases

- DX8152: relative yaw 0°, ±45°, ±90° with bilingual instruction grammar; four steps assumes Rapid-AIO / matching 4-step Lightning, not a generic unaccelerated model.
- RunningHub: 36 independent documented commands, not arbitrary mixing of AZ/EL/framing. Disabled matrix cells are intentional; vertical proxies are approximate.
- ML-Intern RGBA Orbit: provide transparent RGBA source, not a plain RGB photograph; relative yaw and absolute elevation; model-card noncommercial restriction.
- FLUX.2 Lovis93: use FLUX.2 Dev, not Klein. Historical model-card degree/label map.
- FLUX.3 Klein Base Akhaliq MVA: undistilled Base, raw MVA prompt, disable prompt upsampling. Distilled and base are not interchangeable.
- Sint Angle: six independent commands; enter a one-sentence Subject description when requested (the UI shows it only for eligible profiles). Catalog notes portrait/square, distilled Klein, CFG 1.
- AnyAngle (lilylilith) and Krea 2 Anygles are documented external-control profiles, **not selectable**. AnyAngle requires a separate coarse 3D target view; a rotated flat reference is unsuitable. Krea 2 Anygles requires aligned human normal, SAM 3D Body and custom model handling.

## Steps and framing

The Suggested steps field displays the profile recommendation. Enter positive integer override (1–10000), or click Reset/Auto to return to profile recommendation. Changing profile resets override. The output is one INT for the sampler, including batch list mapping. It doesn't load checkpoints, change CFG, sampler or scheduler. A recommended base-model step count may not suit your distilled/accelerated variant.

Framing options are defined per profile, e.g. normal/close-up or medium shot; choosing them changes the generated string only. Zooming an editor is independent. Sparse profiles allow only documented combinations.

## Custom catalog sidecars

The backend scans `web/camera_lora_profiles.json` and versioned files like `web/camera_lora_profiles_v1.4.0.json` (two-part numeric versions supported). Highest valid numeric version wins, not newest modtime. Named sidecars outrank the default at equal versions; tie among equal sidecars uses modification time then filename. Invalid files are skipped with warning; if none are valid, import fails explicitly. Backend and frontend use the same validated snapshot. Status/warning shows catalog or version mismatch.

Use a copy of the bundled JSON as schema example. Define a unique profile ID/name, source model, supported azimuth/elevation/framing keys and labels, defaults, trigger/template, steps and provenance. For independently trained commands use explicit preset command definitions; do not fabricate combinations. Save as new numeric sidecar. Restart backend and refresh frontend. Test the exact prompts and legal matrix cells before running costly generations. Keep your sidecars when upgrading; avoid legacy JS. The source of truth is [web/camera_lora_profiles.json](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/blob/main/web/camera_lora_profiles.json).

## Model-card links recorded by the bundled catalog

- [Qwen 2.1 — Akhaliq MVA](https://huggingface.co/akhaliq/Qwen-Image-2.1-Multiple-Angles-LoRA)
- [Qwen 2.1 — Gribbliest QMA](https://huggingface.co/gribbliest/qwen-image-2.1-qma-camera-angles)
- [Qwen Edit 2511 — FAL SKS](https://huggingface.co/fal/Qwen-Image-Edit-2511-Multiple-Angles-LoRA)
- [Qwen Edit 2509 — DX8152 Multi-Angles](https://huggingface.co/dx8152/Qwen-Edit-2509-Multiple-angles)
- [Qwen Edit 2509 — RunningHub Camera Scheduling](https://huggingface.co/RunningHubAI/rh-camera-scheduling-lora)
- [Qwen 2.1 — ML-Intern RGBA Orbit](https://huggingface.co/ML-Intern-lab/Qwen-Image-2.1-viewpoint-orbit-LoRA)
- [FLUX.2 Dev — Lovis93 Multi-Angles v2](https://huggingface.co/lovis93/Flux-2-Multi-Angles-LoRA-v2)
- [FLUX.3 Klein Base — Akhaliq MVA](https://huggingface.co/akhaliq/flux-3-image-klein-angles-lora)
- [FLUX.3 Klein — Sint Angle (experimental)](https://civitai.com/models/3055122)

## 2D versus 3D prompt contract in v2.15.42

The profile still defines legal angle/framing selections, vocabulary and step recommendations. In 2D, batch_prompt carries the profile's camera command. In 3D, batch_prompt and batch_desired_pose_prompt carry the same geometry-based edit text when a valid pose is present; do not assume the profile trigger is appended. The geometry prompt uses `<image1>` for target joint geometry, view and depth, `<image2>` for identity/clothing/style and optional `<image3>` for anatomical proportions. Supply these images to the actual edit encoder in this order; the node does not infer a third image connection.

In Batch, Freeze pose + gaze holds physical posture, support, head and gaze fixed in the instructions; Look at camera requests eye contact only where eyes are naturally visible. Existing prompt behaviour remains under Advanced. Camera-relative prose uses face/eye cues when supported by landmarks, left/right arm directions and bend descriptions, selected spatial overlap cues, body view classification (front, rear, side, three-quarter), and elevation rules. Explicit Ground Contact replaces automatic support assumptions; Freeze avoids inventing foot contact from the lowest image point. The optional anatomical-reference rule requests realistic proportions despite foreshortening. This is heuristic text, not a numeric per-joint solver or a guarantee of Qwen output. No automatic negative-prompt socket exists.

For difficult end-on arms or overhead views, inspect exact Combined guide and compare several fixed-seed tests; vary one conditioning factor at a time (pose LoRA, reference image, prompt or acceleration). Avoid adding a camera-facing instruction in Freeze mode. Keep genuine occlusion rather than forcing every limb visible. The v2.15.35 hotfix handles absent and identity rotation matrices in both single- and multi-person prompt paths. Since v2.15.36, the anatomy paragraph and final count agree for each multi-person target. Natural concealment is explicitly permitted; the prompt does not require every limb to be visible.

## Spatial consistency and visibility (v2.15.40–41)

- Estimate chest and pelvis frames independently from labelled bilateral landmarks and trunk axis, and head normal independently. Distinguish anatomical front/back from camera-relative near/far; use per-side hip-to-knee and hip-to-foot/ankle geometry.
- Front/rear/profile classification uses narrower 12-degree tolerance. A chest viewed from one direction does not force the pelvis or head to match it. Do not infer a seated or floor-supported pose from low joints alone; declared Posture and Ground Contact are authoritative.
- World arm height and projected elbow/wrist height are separate. Segment direction, transverse component and true joint angles use the actual geometry and local perspective ray when applicable. Do not infer limb length from its projected size.
- Preserve gaze in Freeze. Look at camera requests only naturally visible eyes. Face and body can face different directions; a heavily occluded head cannot trigger a new eye-contact instruction.
- The 128-pixel regional_visibility estimate uses the guide's anatomical masses across all people; only substantially or fully overlapped regions generate concealment cues. Regions with too few samples or at the frame edge are not classified as hidden. This is not a detailed human mesh or exact visibility of skin/eyes.
- Typed fact consistency checks suppress conflicting regional instructions. They do not validate arbitrary user-authored text or repair geometry.

The Visual Conditioning Isolation rule forbids transferring guide lines, joint markers, colors, simplified volumes, shading, outlines, markings or textures into appearance. Use image2 for actual appearance and optional image3 for anatomical proportions. Neutral Combined/Volume Only provide an independent way to reduce guide pigment.

In 2D the default profile prompt syntax is unchanged. Changed camera height resolves to supported vocabulary and omits conflicting extra phrases; check the camera config warning. Exact physical projection and local-ray prose are available in 3D.

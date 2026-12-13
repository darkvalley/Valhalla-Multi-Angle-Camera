# v2.15.37 — Artifact Prevention

## Changes

- Visual conditioning isolation in all nonempty 3D pose prompts (single and multi-person, all gaze modes). Guide pigment, joint markers, simplified volume surfaces and depth shading are geometry only; never reinterpret them as appearance, outlines, markings, seams or accessories. Preserve the appearance reference; optional image3 is for proportions only.
- Output tab now offers four actual batch_pose_image modes: Colored Combined (default), Neutral Combined, Volume Only and Skeleton Only. The two combined modes share identical anatomical surface ownership and occlusion. Neutral pigment is achromatic. Volume Only removes all pigment. Skeleton Only uses the standalone depth-aware skeleton.
- Skeleton opacity 0–100% blends pigment against the original volume surface, not overlapping strokes. At 0% combined modes equal Volume Only; Skeleton Only becomes black. Editor colors are unaffected. Volume Only disables the slider.
- Output preview and contact sheet use the same selected output as the queued node; raw Skeleton and Volume inspection modes remain independent. Batch diagnostics include mode and opacity; projected pose metadata stores nondefault render settings for reproducibility.
- Workflow serialization preserves mode and opacity through anatomy-option normalization. Old poses default to Colored Combined at 100%. No changes to camera geometry, preset library, prompt segment calculation, six output ports or dependencies.

## Testing guidance

Compare identical reference inputs, model settings and seed across Colored Combined, Neutral Combined and Volume Only. A monochrome guide cannot contain red pigment, but a model may still generate undesired outlines or colors from other conditioning or learned priors. Colored skeletons may be necessary for a particular pose LoRA. These tests validate conditioning, not decoded Qwen artwork.

## Installation

Stop ComfyUI, back up your previous node outside custom_nodes, extract the complete ZIP and restart. Confirm v2.15.37 and refresh the browser. Preserve user pose library and editor settings. Use Start Editor → Output to select the actual output mode.

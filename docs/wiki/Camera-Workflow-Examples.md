# Workflow Examples

> **Version scope:** This guide covers the supplied v2.15.35 build (Rotation Hotfix). The latest verified public release at the time of this documentation update is v2.15.19. Use the instructions for your installed version; the v2.15.35 release archive is not yet a verified public GitHub release.

Use compatible list-mapped encoder/conditioning nodes. These examples assume v2.15.35, not the removed single-output ports. Models, weights and detectors are separate.

## 1. Single-image camera edit (2D)

```text
Load Image IMAGE → Camera.image
Camera.batch_image → encoder reference image
Camera.batch_prompt → encoder prompt
Camera.suggested_steps → sampler steps (optional)
Matching model + LoRA → sampling → decode → preview/save
```

Open Start Editor, select 2D, set a matching profile and angle/framing. With no selected batch the output lists have one entry. Use a fixed seed to compare. The model, not the camera node, creates unseen pixels.

## 2. Six-view turnaround

Map four or six individual reference views or sheet crops. Test each side orientation and crop. Select six supported angles in Batch and connect batch_image and batch_prompt to the model. Preserve reference order; mirror fallback may be wrong for asymmetrical clothing. Different crop sizes are legal list items, not one tensor batch.

## 3. Target pose with Qwen multi-image editing

Connect a source image and optional detector's POSE_KEYPOINT to pose_input; queue once. Open 3D, copy Current to Desired or load a target preset. Inspect from several angles, validate anatomy, set physical contacts and choose projection.

```text
Camera.batch_pose_image          → edit encoder image1 (target guide)
Camera.batch_image               → edit encoder image2 (identity/appearance)
Original full character sheet    → edit encoder image3 (optional anatomy)
Camera.batch_desired_pose_prompt → edit encoder text
Camera.suggested_steps           → sampler steps (optional)
```

In 3D batch_prompt is equivalent to batch_desired_pose_prompt; use one, not both. The third input is connected independently, not automatically supplied by the camera. If your encoder expects another slot order, change the text or wiring accordingly. Use actual image preview to verify. Model/pose-LoRA compatibility is required; the combined image is not a calibrated ControlNet depth map.

## 4. Freeze a seated pose across elevations

Load a Desired floor pose, inspect front/side and correct asymmetry. Enable Bone and Volume Lock only after verifying the baseline. Select Seated and Ground, then mark the pelvis/hip landmarks as contacts if they truly support the pose; mark feet only when appropriate. Choose Camera → Perspective, start with 40° FOV, or keep Orthographic for comparison. Lock the desired facing reference, use 3D orbit, Roll 0°. In Batch choose Freeze pose + gaze and relative AZ 0° with EL 0°, 30°, 60°, 90° where legal. Inspect Combined contact sheet and each frame, export diagnostics, then generate with the same model/LoRAs/seed. The pelvis and gaze should stay fixed while visible surfaces and foreshortening change; this is a desired outcome, not a guaranteed model result.

## 5. Side and rear views

Test a side view after a successful front. Arms that point toward or away from camera can project short; inspect joint positions, overlap and depth rather than asking the model to make all limbs visible. Use a multi-view anatomy sheet as image3. Check that the generated face remains a profile or is naturally hidden from behind. In Look at camera mode only visible eyes should seek the camera. Freeze is more appropriate for storyboard continuity. For a manually written prompt, include actual support and view information; node metadata does not change hand-written downstream text.

## 6. Independent Current and Desired

Use Current Front Lock to freeze source camera and choose an independent target camera in Desired. This may deliberately pair a frontal identity reference with a side guide. Facing Lock defines the batch horizon; it is not a model turn. Use Local orbit only when the person should physically rotate. Check one-entry output and batch outputs separately.

## 7. Multi-person scene

Use Desired → Advanced, add/select people, arrange X/Z and inspect depth. Apply and set per-person support metadata; save a variant. The node does not automatically route a separate identity image to each person. Review the generated prompt count: the shared anatomy paragraph in v2.15.35 contains a single-person instruction even for multi-person targets, so manually correct it if needed. Use a model capable of multi-person guidance.

## 8. Export, reuse and storyboard

Save a named pose variant or Export pose JSON for editable backup. Import and save explicitly when moving between servers. pose_data is projected JSON/KPS for downstream keypoint consumers, not the editable world-state export. Batch angles are independent views, not interpolated motion or video. Author each physical key pose separately for animation/storyboarding.

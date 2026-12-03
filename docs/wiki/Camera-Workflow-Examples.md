# Workflow Examples

Use these recipes with the model's actual compatible encoding and conditioning nodes. Node input names vary across generation engines. No LoRA weights, model or pose detector are included.

## 1. Single-image camera edit (Qwen)

```text
Load Image IMAGE ──→ Camera.image
Matching checkpoint + LoRA ──→ image-edit model/encoder
Camera.image   ──→ encoder reference image
Camera.prompt  ──→ encoder prompt
Camera.suggested_steps ──→ KSampler.steps (optional)
encoder conditioning ──→ sampling ──→ VAE decode ──→ preview/save
```

Select 2D, set profile matching weights, choose angle/framing, and queue. For consistent comparisons retain initial seed. Preview is schematic; the generated unseen side is inferred by your model. Start with front/3/4 rather than immediately demanding an extreme rear/top view.

## 2. Six-view character turnaround

Load six matching views and combine with native Batch Images. Connect character_views, queue once and map all six. Alternatively draw masks on a character sheet. Test every view before connecting generation. Select six LoRA-supported viewpoints in Batch angles, wire **batch_image** and **batch_prompt** to model inputs. Save each output and compare recognizable identity/clothing. Mirroring can be inappropriate for asymmetrical details; favor six real source views.

## 3. Source photo with different target pose

Connect image to both camera and DWPose detector, POSE_KEYPOINT to pose_input. Queue once. Check Current, fill missing hand/face data, then Copy current to Desired. In Desired select Sitting or Kneeling as target, refine positions and expressions, inspect depth with side/overhead views. Return to desired camera angle. Connect image to identity reference, prompt to camera text, and **pose_image** as extra reference or appropriate OpenPose conditioning. Preview pose_image separately to verify it. Use your image-edit model's instruction to follow the pose guide while retaining identity; camera text describes viewpoint, not every desired limb detail.

## 4. Independent source and target cameras

Set Current to a frontal source reference. Click Front Lock. Turn Desired camera to side or three-quarter without rotating the model. In Desired turn the subject relative to fixed world if the story requires it, using Local orbit on the whole person. Verify reference/prompt stay locked and actual pose_image uses independent target camera. This may intentionally mix a frontal reference and side-view guide; the model must support separate conditioning. Unlock if you intended one common camera.

## 5. Multi-person scene

Open Advanced from Desired. Load Partner poses or Multi-person preset (or add people), position each in X/Z, choose expressions and gestures, rotate each subject via Local orbit. Use Top and Side to check overlap and depth, ground scene (not individual elevated flyer), Apply. Connect desired pose_image to a multi-person-compatible pose condition. Use one identity reference for each person only if your downstream model supports that routing; the node does not assign individual identity images to each skeleton automatically.

## 6. Batch target-pose coverage

Set one Desired pose. Select 3–6 angles and optional framing variants. Wire:
```text
batch_image      ──→ image/reference input
batch_prompt     ──→ text input
batch_pose_image ──→ compatible pose input
suggested_steps  ──→ sampler steps
```
All three lists have one matched entry per selected viewpoint. Use fixed seed for controlled tests. Queue once, not separately per angle. If a node consumes whole lists rather than mapping items, adapt your workflow to its contract. Do not rely on equal tensor sizes for mapped sheet crops.

## 7. Export and reuse without generation

Open a preset, refine it in Composer, Save pose as a named variant. Export pose creates one editable JSON for backup or sharing. Import pose JSON in a different node, then Apply. For external pose rendering instead connect pose_data JSON/KPS or pose_image according to the reader. These outputs represent projected view data; the editable export is preferable for later world-space edits.

## 8. Storyboard and future video work

Generate a series of independent key poses as personal variants, e.g. standing → kneeling → seated. Manually author each stage, keep body scale/world orientation consistent, and export the desired pose guides to your separate video workflow. Batch angles expands a single Desired across cameras. It does **not** calculate transitional motion, facial morphing over time, footsteps, inverse kinematics or video. Do not use a 100-angle batch as a substitute for 100 temporally ordered motion frames.

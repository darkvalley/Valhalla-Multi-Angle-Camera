# Batch Angles — many viewpoints in one execution

> **Version scope:** This guide covers the supplied v2.15.35 build (Rotation Hotfix). The latest verified public release at the time of this documentation update is v2.15.19. Use the instructions for your installed version; the v2.15.35 release archive is not yet a verified public GitHub release.

Batch angles produce an ordered collection of camera viewpoints and framing requests. They are not animation frames interpolated between poses. v2.15.35 does not contain Advanced Batch Movement or a motion solver.

## Build a batch

1. Select the desired LoRA profile and reference.
2. Open **Batch** (or the Orbit batch shortcut). The AZ × EL matrix uses legal values of the profile. Choose a framing filter. Unsupported combinations show disabled cells (—).
3. Click a legal cell to toggle it. A newly added angle becomes active; removing a selection does not change active angle or prompt.
4. Drag a rectangular range with left mouse button: starting empty adds legal cells, starting checked removes them. Live checkmarks/count reflect tentative selection; shrinking/reversing the range restores cells outside it. Release commits once. Cancel restores original marks.
5. Select all shown adds legal cells for current framing; Add current adds the current legal camera. Different framings can coexist at the same AZ/EL when supported.
6. Select a different framing to add it without altering previously selected entries. Batch selections are stored per profile and preserve selection order, not numerical sort.
7. Clear batch clears only active profile selections and resets camera. Removing the last cell individually restores normal camera controls without moving the viewport.

## Inspect without changing the generation plan

A nonempty batch shows translucent camera glyphs at saved positions; a count groups several framings at same AZ/EL. Normal single-camera drag handles disappear. Drag empty space in Orbit/Camera Look or 3D pose panes to orbit the inspection view; the saved batch camera locations and active prompt remain fixed. Lock orbit holds the Orbit schematic at 35° AZ / 22° EL while Camera Look can move independently. In 3D Current/Desired remain linked as appropriate; Front Lock is separate. Wheel zoom stays independent. The final deselection retains the last inspection orientation until you deliberately change/reset camera.

## Facing and character behavior

To capture a custom horizon, orient Desired, enable Facing Lock and inspect its reference AZ/EL readout. The matrix then expresses relative angles; 0/0 is that reference. Select 3D orbit for true relative elevation, or Fixed axis (legacy) for the earlier rotation order. Roll is independent. A top view in a tilted reference frame need not mean world-vertical overhead.

| Character behaviour | Prompt effect |
|---|---|
| Freeze pose + gaze | Keep physical pose, support, head orientation and original gaze fixed; only camera moves |
| Look at camera | Visible eyes may look at camera, without turning body/head or inventing a visible rear face |
| Existing prompt behaviour (Advanced) | Compatibility mode for older graphs |

These modes change batch text, not conditioning pixels. The pose prompt derives posture, head direction, arm cues, relative depth and visible body view from available landmarks. Front, side, rear, three-quarter, high and low views receive additional descriptive rules. See [LoRA Profiles](Camera-LoRA-Profiles) for the image-role contract and limitations.

## Wire the aligned lists

| Output | One item per angle |
|---|---|
| batch_image | Reference image or selected mapped crop/frame |
| batch_prompt | 2D profile instruction or 3D target-pose instruction |
| batch_pose_image | Combined projected skeleton and anatomical volumes |
| batch_desired_pose_prompt | 3D geometry prompt (same as batch_prompt in 3D); empty in 2D |

Use one prompt list, not both in series. These are native ComfyUI lists, not a stacked IMAGE tensor. With no selection each list contains one item. suggested_steps and pose_data are not lists. Check consumer list mapping and maintain matching indices. In 2D/no valid pose the guide can be black/empty.

## Inspect actual outputs

Open Output. Combined is the exact conditioning frame; Previous/Next or frame selector moves between batch entries. Skeleton and Volume are inspection-only. Contact sheet shows up to eight backend-rendered frames per page; click a thumbnail to open that frame. Return to Pose to edit. Batch diagnostics exports selected/effective angles, basis and projection, anatomical lengths, camera depths, contact metadata and support heights, image bounds and warnings. These measured values diagnose the guide, not Qwen's decoded result.

## Practical workflow example

Create a contact sheet of a standing character: choose Front, two 3/4 views, two side and Back with one framing. Select six supported angles, connect batch_image and batch_prompt to your matching image edit encoder, optionally batch_pose_image to compatible pose guidance (enable 3D for a meaningful guide). Connect one suggested_steps integer to sampler. Start with fixed seed to compare identity consistency; seed lists can vary deliberately. Preview or save downstream results.

A batch of 96 or 216 prompts can consume large RAM/VRAM because of accumulated images and conditioning. Start with 2–6 angles. Do not assume every syntactically addressable combination was trained; especially for qualitative elevation proxies and independent commands, verify a sample first.

# Batch Angles — many viewpoints in one execution

Batch angles produce an ordered collection of camera viewpoints and framing requests. They are not animation frames interpolated between poses. v2.15.11 does not contain Advanced Batch Movement or a motion solver.

## Build a batch

1. Select the desired LoRA profile and reference.
2. Click **Batch angles**. The AZ × EL matrix uses legal values of the profile. Choose a framing filter. Unsupported combinations show disabled cells (—).
3. Click a legal cell to toggle it. A newly added angle becomes active; removing a selection does not change active angle or prompt.
4. Drag a rectangular range with left mouse button: starting empty adds legal cells, starting checked removes them. Live checkmarks/count reflect tentative selection; shrinking/reversing the range restores cells outside it. Release commits once. Cancel restores original marks.
5. Select all shown adds legal cells for current framing; Add current adds the current legal camera. Different framings can coexist at the same AZ/EL when supported.
6. Select a different framing to add it without altering previously selected entries. Batch selections are stored per profile and preserve selection order, not numerical sort.
7. Clear batch clears only active profile selections and resets camera. Removing the last cell individually restores normal camera controls without moving the viewport.

## Inspect without changing the generation plan

A nonempty batch shows translucent camera glyphs at saved positions; a count groups several framings at same AZ/EL. Normal single-camera drag handles disappear. Drag empty space in Orbit/Camera Look or 3D pose panes to orbit the inspection view; the saved batch camera locations and active prompt remain fixed. Lock orbit holds the Orbit schematic at 35° AZ / 22° EL while Camera Look can move independently. In 3D Current/Desired remain linked as appropriate; Front Lock is separate. Wheel zoom stays independent. The final deselection retains the last inspection orientation until you deliberately change/reset camera.

## Wire the aligned lists

| Output | One item per selected angle |
|---|---|
| batch_image | Original source image repeated, or matching selected mapped reference crop/frame |
| batch_prompt | Profile-resolved prompt for the selected angle AND framing |
| batch_pose_image | Desired skeleton projected from that saved physical angle |

Connect these three list outputs to corresponding downstream inputs. They preserve exact selection order; same index belongs to the same camera. The list is not a stacked GPU tensor batch. ComfyUI's list-mapping mechanism executes compatible receiving nodes per item; single inputs are repeated. Check whether a particular downstream node consumes lists directly rather than standard mapping (see [ComfyUI list processing](https://docs.comfy.org/custom-nodes/backend/lists)).

No selection means each list returns one item at the current angle. Single outputs always represent the active single view, not all selected views. 2D mode returns empty pose guides with the same list count. Duplicate angles may reuse image tensors; framing text can differ even when skeleton and reference match.

## Practical workflow example

Create a contact sheet of a standing character: choose Front, two 3/4 views, two side and Back with one framing. Select six supported angles, connect batch_image and batch_prompt to your matching image edit encoder, optionally batch_pose_image to pose guidance. Connect one suggested_steps integer to sampler. Start with fixed seed to compare identity consistency; seed lists can vary deliberately. Preview or save downstream results.

A batch of 96 or 216 prompts can consume large RAM/VRAM because of accumulated images and conditioning. Start with 2–6 angles. Do not assume every syntactically addressable combination was trained; especially for qualitative elevation proxies and independent commands, verify a sample first.

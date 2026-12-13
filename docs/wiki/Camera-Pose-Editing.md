# Pose Editing — Current and Desired

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

## Getting started

Switch to 3D reference after a reference image is ready. Current is a spatial landmark overlay aligned to the source reference; Desired is the independently authored target. By default a manual standing template is available. Load a preset, edit Current to match your subject, then choose Copy current in Desired as a baseline if helpful. Editing Current alone is not the final pose output; the exported/projected target comes from Desired.

Current and Desired each have a Pose library… button, trash icon and ⋯ options. The menus overlay the canvas (they do not continually resize the node). Open Start Editor for the full-window workspace; use the Pose tab and gear for relevant controls.

## Optional automatic pose detection

Connect the same reference IMAGE to both your camera and an external detector. Connect the detector's **POSE_KEYPOINT** output, NOT its colored skeleton IMAGE, to `pose_input`.

- **Anima Pose Control:** keypoints output; enable redetection when changing image. Accepts COCO WholeBody-133 (17 body, 68 face, 21+21 hands, six feet), maps square coordinates back to actual reference aspect, inserts neck and treats confidence below 0.3 as missing. Its upstream detector selects first image and one person.
- **DWPose / OpenPose:** use POSE_KEYPOINT, enable body, hand and face if desired. Supports normalized or pixel coordinates, multiple people in first frame; feet depend on format.
- **Standard OpenPose COCO-17/18 and BODY-25:** remapped to core COCO-18; BODY-25 foot data retained.

Queue once to detect. If there was no Desired, first valid detection populates Current and Desired and opens 3D. Queue again after editing to generate new outputs. Re-executing the same input preserves Current corrections and edited Desired. A new detection replaces an untouched automatic Desired, but manually edited Desired is kept. Copy current explicitly replaces Desired. Reset detected restores the last successful Current snapshot. When no valid detection exists, errors are shown, stale automatic data is not used, and manually authored target data is preserved.

Detection is 2D, not a reconstruction of actual joint depth; it supplies coordinates/confidences. Use side views and the Z field to give the pose meaningful depth. Low-confidence and absent points can be restored manually.

## Interaction reference

| Gesture | Result |
|---|---|
| Hover joint | Bright ring previews the point that will be grabbed |
| Left-click | Select one visible joint; in Desired, open contextual actions on a click without dragging |
| Left-drag joint | Move joint in the projected camera plane |
| Left-drag empty space | Orbit camera (unless Current's Front Lock blocks its camera) |
| Double-click empty space | Add free point, or restore a selected missing anatomical landmark |
| Right-drag from point to point | Connect points without moving them |
| Ctrl+left-click | Toggle individual points into/out of multi-selection |
| Ctrl+right-click | Add joint plus its distal branch to selection, e.g. elbow → wrist/fingers |
| Shift-click joint | Select anatomical region and open contextual Quick Poses |
| Drag highlighted selection | Move selected points together |
| Esc | Clear active selection |
| Ctrl+Z | Undo one committed pose edit in focused panel |
| Ctrl+Y / Ctrl+Shift+Z | Redo one pose edit |
| Wheel | Zoom around pointer |
| Middle / Shift-drag empty canvas | Pan |

Dragging a highlighted group applies one edit; undo restores the entire operation. Current and Desired have independent history. A free point blinks white while unconnected. Connected free points may be retained as custom graph nodes, or assigned to a compatible missing anatomical landmark in the popup. A free point connected to both ends of a standard bone replaces the straight line with two segments. Deleting a canonical point marks it missing; deleting a custom point removes its custom links. Do not use trash if you only intend to deselect.

## Pose options (⋯)

| Control | Purpose |
|---|---|
| Pose name | Label the current working pose |
| Load pose / Save pose / Export pose | Load library; save server record; download standalone JSON (different operations) |
| Copy current (Desired) | Replace target with a copy of Current; check before replacing |
| Reset detected (Current) | Restore last detector result |
| Advanced (Desired) | Open full-size multi-person Composer |
| Normalize adult | Retarget editable copy to canonical Standing adult bone lengths; opt-in, save variant to keep original |
| Full / all points or group | Visual filter for body, hand, foot, face, custom landmarks; not destructive |
| Person selector | Choose person; Advanced selects whole person |
| Landmark selector | Select existing or missing canonical point |
| Z depth | Edit selected landmark's depth, in canonical pose pixels; positive toward front camera |
| Add guide | Fill only missing context-compatible landmarks, preserving existing ones |
| Point size 50–300% | Adjust drawn landmark size and mouse hit area, not exported coordinates |
| Focus | Center/fit selected points or active visible group |
| Fit view | Reset zoom and pan only |
| Fit reference | Uniformly scale pose to reference; changes geometry, undoable |
| Ground | Ground the scene at Y=0 as a group, preserving relative elevation |
| Select all | Select all relevant points for grouped editing or model rotation |
| Hide overlay / Show overlay (Current) | Hide visual source landmarks, not data |

For missing points, choose the group and missing landmark, then double-click where it belongs. For hand/face/foot details, select an anatomical anchor (wrist/ankle/nose etc.) then choose Add guide. The guide infers approximate missing positions from nearby existing landmarks; it does not overwrite detected ones. For a legacy 68-point face choose Add guide to supply the two missing pupils.

## Context-sensitive Quick Poses

Shift-click a landmark to see region-specific choices. This is faster than individually repositioning tens of points.

- Head/neck/eye/face: Head posture and Facial expression. Change posture without replacing the expression; a new head posture replaces the previous posture rather than accumulating it.
- Shoulder/elbow/wrist/finger: arm posture plus hand gesture for that side. Try bent elbow, hand on hip, fist, pinch or Victory / V.
- Hip/knee/ankle/toe: leg posture and foot posture. Try Bent knee, Step forward, Tiptoe or Toes up. Knee bending is relative to pelvis/limb anatomy; check side view. Ground clearance may prevent a requested limb edit, so reposition its anchor rather than shortening the limb.
- Detail gallery in Composer: select a joint normally to browse context-appropriate thumbnails; switch related tabs and search. Current/Desired expose facial detail gallery through options.

Facial expressions generate 70 landmarks (including separate pupils); head movement transforms them with the head/neck. 32 expression choices include 27 emotion categories and five basic expressions. Head posture has 29 choices in Neutral, Side tilt, Forward/backward, Head turn and Combined categories: subtle/deep tilts, chin up/down, tilted forward/backward, three-quarter turns, near-profile over-shoulder looks and combinations. Apply one, inspect from several cameras, then adjust. These are artistic presets, not medical range-of-motion guarantees.

## Grounding and proportions

Grid is a visible Y=0 reference plane; Snap pose discretizes edits while Grid is on. The floor is enforced even with Grid hidden and snapping off. Ground lowers the whole scene until its lowest node reaches the floor; partner lifts retain relative height. Ground person in Composer is a different command and intentionally grounds just one person. For an elevated flyer, avoid Ground person unless that is your intent.

Bundled full-body presets share a canonical adult Standing skeleton proportion set. Loading a preset does not silently shrink it to a portrait or resize it to your source. Fit reference explicitly scales all landmarks; Fit view only alters viewing zoom/pan. Normalize adult is optional for personal poses and may require adjusting partner contacts.

See [Local Orbit](Camera-Local-Orbit-and-Coordinate-System) for rotating a selected body, hand or limb without changing camera; see [Advanced Pose Composer](Camera-Advanced-Pose-Composer) for multi-person work.

## Bone Lock, Volume Lock and Anatomy check

In Pose, first inspect the actual anatomy. The checker compares left/right upper arms, forearms, thighs and shins in 3D; differences over 12% of the larger length and collapsed segments are warnings. Orange joint rings indicate problems. It is not a complete joint-limit or collision validator. Repair a poor baseline before enabling Bone Lock; the lock preserves captured lengths and can reject edits that violate constraints. Volume Lock captures anatomical mass dimensions and a camera-invariant export frame; unlock before changing body width or topology. Neither is an automatic retargeter to the character sheet.

## Joint context and support

Click a Desired landmark without dragging to open its menu. Set/remove contact, lock/unlock the joint, use local rotation, select its branch or reset to the selection-time position. Reset is subject to existing constraints. Green ring = declared contact; orange ring = anatomy warning; blue square = session-local lock. Right-drag still connects points, Ctrl selections remain available, and missing/custom landmark assignment takes priority when appropriate. Unlock joint locks before undo/redo if the editor blocks those operations.

Select person, posture and support in Pose. Supported posture values: Auto, Seated, Standing, Kneeling, Reclining, Lying, Crouching, Airborne, Inverted, Other. Support: Auto, Ground, Seat, Other, None, Unknown. Choose a real support before adding contact landmarks; airborne cannot have a supporting surface. Mark only genuine contacts (e.g. pelvis/hip landmarks for a seated pose, not feet unless they actually touch). Existing named contact chips can be removed. Ground Contact changes metadata and generated instructions, not joint position, collision or physical stability. Ground remains the geometric translation command.

Save a variant to persist contacts; check reloaded metadata. Joint Lock is session-local. Bone/Volume Lock and support metadata are distinct. See [Pose Library](Camera-Pose-Library).

## Updated anatomy and projection checks

The warning engine adds extreme flexion checks (elbow internal angle <20°, knee <15°, wrist bend >105°, neck deviation >85°, shoulder-pelvis torsion >105°). These conservative heuristics are not medical movement limits and do not enforce a full biomechanical rig. Current photo alignment remains orthographic; Desired and Composer support perspective landmarks, approximate volumes and depth-aware drag. Use actual exported output for exact assessment.

Independent chest, pelvic and facial orientation can be estimated only from available landmarks. Anatomical front/behind of each knee and foot is distinct from camera depth, so rear views do not invert leg attachment. Declare actual posture and support rather than relying on automatic floor inference. The visibility estimate allows overlapping limbs and hidden eyes without moving the pose. Save a named library variant before selecting it in Batch poses.

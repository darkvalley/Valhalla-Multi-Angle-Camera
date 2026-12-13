# Camera Controls and Editor Layout

> **Version scope:** This guide covers the supplied v2.15.35 build (Rotation Hotfix). The latest verified public release at the time of this documentation update is v2.15.19. Use the instructions for your installed version; the v2.15.35 release archive is not yet a verified public GitHub release.

## Open the full-window editor

The graph node contains the input/output sockets and **Start Editor**. Click it to open the full-window editor. The three panels remain Orbit, Current (source) and Desired (target). Each eye button collapses its pane to a narrow strip and the others fill the available width. Use the window restore/close control to return to the compact node. Escape is context-sensitive; a selection or dialog may consume it first.

| Tab | Use |
|---|---|
| Pose | Bone/Volume Lock, posture/support and contacts, anatomy check |
| Camera | Orthographic/Perspective, FOV, orbit mode, roll, framing and reference readout |
| Batch | LoRA profile, steps, optional subject description, behavior, framing filter and angle matrix |
| Output | Exact backend preview, frame navigation, representation, contact sheet and batch diagnostics |

Orbit owns Reset camera and AZ/EL controls; Current retains Facing, Front Lock and Pose library. Desired has Facing Lock, batch inspection, anatomy warnings and Output preview. The status bar summarizes view count, locks and warnings. Long help is available in tooltips and Info.

## Mouse and camera operations

| Action | Result |
|---|---|
| Left-drag empty viewport | Orbit camera; dragging a landmark edits the pose |
| Cyan AZ / magenta EL handles | Constrain rotation to azimuth / elevation |
| Alt/middle-drag 2D Orbit | Inspect orbit diagram without changing generation angle |
| Mouse wheel | Independent viewport zoom |
| Middle/Shift-drag empty pose canvas | Pan |
| Reset camera | Restore default camera/framing/pivot; preserve selected batch where applicable |
| Info ⓘ | Help and license |

The gold point is the camera target. AZ wraps at 360°; positive EL is above the subject. 3D allows physical EL −90° through +90°. 2D snap-to-LoRA resolves legal vocabulary. Physical views need not match nominal LoRA labels. Framing is text vocabulary, not editor zoom. For 3D pose outputs the exported guide and geometry prompt are the primary references.

## Four different locks

- **Front Lock (Current):** freeze the source camera while inspecting a separate target.
- **Lock orbit:** hold the batch Orbit schematic at its inspection orientation.
- **Facing Lock (Desired):** capture the desired camera as the relative batch reference. Relative AZ 0 / EL 0 means that locked view, not necessarily the global front. Unlock/relock to choose a different reference. The blue axis is world +Z, not the character's eyes.
- **Bone Lock / Volume Lock (Pose):** constrain physical anatomy, not camera movement.

In Camera choose **3D orbit** for true relative elevation around the locked reference, or **Fixed axis (legacy)** for earlier pitch-before-yaw behavior. Independent Roll rotates the image horizon. A world direction can project differently as the observer moves; a changing screen arrow alone does not mean the body turned.

## Orthographic vs Perspective

Orthographic is the compatibility default. Perspective uses a pinhole projection for joints and anatomical volumes. FOV 20–80° (default 40°) controls the strength of perspective; larger values can accentuate nearby limbs. Use the exact Output preview rather than the editable vector canvas to assess perspective. Neither projection changes stored bone lengths. Volume Lock uses a camera-invariant export frame, reducing per-view scale changes.

## Gear (next to Info)

| Category | Controls |
|---|---|
| Display | XYZ, Grid, Labels, Frustum, Mirror back, pane visibility |
| Pose appearance | Sketch, Depth shading, back opacity, character color/width, joint point size |
| Interaction | Snap pose, orbit sensitivity and interaction settings |
| Generation defaults | Profile, steps, projection, FOV, Character behaviour, camera mode, roll |

Orbit sensitivity 0 provides fine cursor tracking; 100 is the earlier fast drag. Back opacity dims rear/underside guides. Mirror back can select a mirrored reference; it does not mirror stored Desired coordinates. Depth shading and sketch width affect exported anatomical guidance, unlike purely visual axes, labels, pan and zoom. Width cannot change while Volume Lock is active.

**Save as defaults** or close the gear after editing to save defaults in the active ComfyUI user directory: valhalla/editor_settings.json. **Use current generation settings** copies the current configuration; **Restore defaults** resets view/future-node preferences, not stored pose geometry or contacts. Existing configured workflows take precedence. Back up this file with the pose library. Server settings use schema_version 1 and a whitelisted view object with generationDefaults.

# Camera Controls

## Panes and mode

**Orbit** is the schematic camera and reference. **Front / Camera Look** previews the selected perspective (Current pose overlay in 3D). **Desired** appears in 3D and is separately editable. Use each pane's eye button to collapse it to a narrow strip; the other panes expand. Click again to reopen. The rectangle at the top-right maximizes the editor within ComfyUI; overlapping rectangles restore it. Escape restores when no selection/dialog owns Escape. Maximizing exposes advanced display preferences, expands the controls, and does not change the graph-node's saved dimensions.

| Action | Result |
|---|---|
| Left-drag camera / empty viewport in single mode | Change camera AZ/EL; in 3D, dragging a joint edits the pose instead |
| Cyan AZ handle | Constrain rotation to azimuth |
| Magenta EL handle | Constrain rotation to elevation |
| Alt-drag or middle drag in 2D Orbit | Inspect orbit diagram without changing generation angle |
| Mouse wheel | Independent viewport zoom; in pose panels, around mouse pointer |
| Middle drag or Shift-drag empty pose canvas | Pan the pose view |
| Reset camera | Restore profile default angle/framing/pivot; preserve selected batch and wheel zoom |
| Copy | Copy live camera prompt |
| Info ⓘ | In-node help and license |
| Reset camera node size | Repair graph layout, not pose or camera data |

The gold point is the camera target. Saved normalized pivot coordinates remain compatible; there is no separate Set pivot button.

## Angle vocabulary versus physical angles

AZ wraps at 360°. EL is the vertical angle (positive means above the subject); 3D mode allows physical elevations from −90° through +90°. In 2D, snap-to-LoRA defaults on: a drag previews smoothly, then snaps to the closest legal angle. In 3D the actual camera may be between or outside LoRA-trained angle labels; the prompt resolves to a legal profile command. The physical guide may therefore differ from the text's nominal angle. Hover the readouts in 3D to inspect the prompt-resolved AZ/EL. If equidistant, the resolver uses the lower degree value. Framing changes text vocabulary only; neither skeleton geometry nor underlying reference tensor is cropped by framing.

For deliberate precision, select legal angles in the batch matrix; for pose analysis use physical free orbit. The flat preview is a schematic projection, not a calibrated lens, novel-view reconstruction or proof of the model's eventual output.

## Orbit sensitivity (v2.15.11)

Maximize the editor and look just after the Sketch Width control for **Orbit sensitivity Min—Max**.

- **Min (0):** grab the cyan camera center and move slowly; the camera tracks the cursor along the reachable projected orbit. AZ/EL handles remain constrained. Works after viewport resize and wheel zoom.
- **Intermediate:** blend toward higher angular responsiveness. Useful for fine framing or rapid navigation.
- **Max (100, default):** original fast orbit movement.

This changes mouse movement response, not the LoRA vocabulary, angular limits, generation steps, Local orbit model movement or wheel zoom. It persists in the workflow.

## Display controls (maximized)

| Setting | Meaning |
|---|---|
| XYZ | Red X, green Y, blue Z axes in Orbit, Current, Desired and Composer |
| Grid | Floor plane; at eye level appears as Y=0 line |
| Labels | Cardinal directions, TOP/BOTTOM and signed axis labels independently of XYZ |
| Frustum | Display the viewing-camera schematic |
| Mirror back | Display mirrored flat rear reference or missing counterpart as appropriate; never mirror actual stored skeleton geometry |
| Back opacity | Rear reference and dimmed rear skeletal features; below eye level, floor grid also fades. 0 hides underside grid; 100 restores it. Above/at eye level grid is not affected |
| Snap pose | Quantize moved points while Grid is on; turn off for fine manual editing; floor remains hard limit |
| Sketch | Optional body silhouette guide; not a render output |
| Character / color / Width Min–Max | Set sketch appearance independently for each character; order follows current people list |
| Orbit sensitivity | Camera dragging behavior |

The old Outline checkbox is no longer present. The sketch color, width, opacity, axes, labels, display point sizes, pan and zoom are visualization settings, not pose conditioning. The blue forward axis represents fixed world +Z, not whichever way a turned model faces.

## Front Lock versus Lock orbit

Front Lock (padlock in Current header) in 3D freezes the Current viewing/generation camera and the prompt fields. Orbit and empty Desired can still move the independent target-view camera; Shift-drag Orbit can roll the target. A translucent LOCK camera marks the frozen Front. Current point editing remains possible; camera movement in Current is locked. The single pose guide can use the independent target camera while reference and prompt stay at Front. This is intentional for source-vs-target conditioning.

Unlock transfers the active target camera to generation camera, while retaining the model's geometry and Local orbit orientation. Reset target resets the independent target orientation while locked. Do not confuse this with **Lock orbit**, a batch-only inspection setting that freezes Orbit at its home orientation (AZ 35°, EL 22°); other inspection views and zoom remain available. See [Batch Angles](Camera-Batch-Angles).

For fixed-world camera conventions and physical subject rotation, see [Local Orbit and Coordinate System](Camera-Local-Orbit-and-Coordinate-System).

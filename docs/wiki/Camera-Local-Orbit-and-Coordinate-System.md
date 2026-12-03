# Local Orbit and the Fixed World Coordinate System

## World versus object

Think of the model standing on a stage with painted axes that never move relative to the stage.
- **X (red):** horizontal world axis.
- **Y (green):** vertical; floor is Y=0.
- **Z (blue):** positive world-forward, front camera looks toward the character along this axis.

An orbit changes where the observer stands. The axes and model appear to turn together on screen because you are looking from a different angle. Local orbit rotates the selected object *relative to those axes*. The axes do not follow the object. If a body is turned 90° in Local orbit and you later return to AZ 0 / EL 0, you now see its profile, not a newly redefined front. This is crucial when matching a storyboard and moving characters.

At Orbit AZ 30°, Desired displays inverse AZ 330°; EL +30° corresponds to Desired EL −30°. This is a viewing-transform convention, not a second model rotation. The world and model remain fixed. At AZ 0 the +Z end faces the camera (dot); at AZ 180 the opposite end (cross). Looking from below uses negative EL on the Orbit camera and controls underside dimming. Test a full 360° camera orbit: exported world geometry should be unchanged.

## Rotate a hand, head, foot or limb

1. Select the region using Shift-click (e.g. wrist then a hand gesture) or Ctrl+right-click to include the distal branch. For precise custom selection use Ctrl+left-click points.
2. Click **Local orbit OFF** to enable it (gold ON). Selected landmarks brighten and unselected ones dim. A gold pivot appears near the anchor, e.g. wrist, ankle or neck.
3. Drag a selected landmark for yaw/pitch or Shift-drag for roll. Or drag the colored X/Y/Z gizmo rings for rotation about the named pose axis, and the outer gold ring for view roll.
4. Use the other camera views to inspect without altering the selection. Drag empty/dimmed space outside the rings to orbit camera; middle/Shift-drag empty space pans; mouse wheel zooms.
5. Undo one drag if needed. The mode stays active until toggled off. Esc clears the selection; toggling off returns to normal point movement and brightness.

The selected group rotates around its pivot instead of independently moving each joint. Its gesture and internal bone distances remain. A limb cannot pass through the floor; rotation stops if necessary. Other characters/regions remain unchanged. The system does not automatically implement biomechanical collision constraints between people.

## Turn the entire person through 360°

Select all for a one-person pose, or select a specific person from the Advanced Composer selector. Enable Local orbit and drag horizontally across a selected landmark. Full-character continuous yaw is 0.9° per view pixel; about 400 pixels gives 360°. Repeat drags if the panel is narrow. At elevated viewpoints yaw still uses vertical world Y. The X/Y/Z and gold ring are alternative exact-axis or view-roll controls.

The complete skeleton rotates rigidly about its center; floor contact may translate the selection upward to avoid penetration. Limbs/face maintain their relative positions. Check the blue world axis: it stays fixed even as the character turns. Save the rotated pose, reload it in Desired/Composer and return to Front. It should retain the authored rotation.

## Front Lock and output

Lock Current to freeze source camera and text prompt; inspect or project Desired from a different target camera. This doesn't change its world geometry. Unlock adopts target camera as active generation camera. Explicitly selected batch entries use their saved AZ/EL, not free inspection or current target orbit. The independent single-pose output uses the intended active physical target camera while locked. The reference image/prompt may intentionally stay at a different source view.

## Practical checks

- Camera drag accidentally changed pose? Check whether your cursor grabbed a joint; undo the pose edit, drag empty background instead.
- Local orbit did not turn whole model? Make sure all intended points or person are selected, not just a wrist/branch.
- Blue arrow looks like the model's back? This is valid when the model turned. Use axes as a world reference rather than a body-forward indicator.
- Pose appears mirrored against a real side photo? Correct mapped source orientation or Current Facing; do not rotate Desired to fix a source mapping problem.

# Advanced Pose Composer

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

Open 3D reference → Desired ⋯ → **Advanced**. This opens a full-sized working pose editor with the world grid, the same interaction and detail tools as inline editing, and dedicated person management. It operates on a working copy until **Apply pose**. Cancel closes without replacing the target.

## Compose a scene

1. Start from any Desired pose or load a full-body/scene preset in Composer.
2. Use Front (AZ 0), Side (AZ 270), Back (AZ 180), Top (near 90° EL) and Orbit (30° AZ, 18° EL) for quick inspection. They are viewing shortcuts, not model rotations.
3. **+ Person** adds a person; select Person 1, Person 2 etc. to highlight every visible and custom landmark of that person. **Remove person** removes selected person; use caution and Undo if necessary.
4. Drag a highlighted point to move the selected person. On the floor move across X/Z; choose different camera views and edit individual points for precise depth.
5. Load a multi-person preset (e.g. linked hands game, partner carry or acro duo front bird) to start with a coordinated arrangement. Choose each person independently and adjust limb geometry and contacts from Front, Side and Top.
6. Ground the whole scene as a group; Ground person is only for the chosen person. Do not accidentally lower an elevated supported character through the base.
7. Make facial and hand choices through the contextual gallery. Use search and tabs; a facial expression does not require replacing the rest of the pose. Use Local orbit for precise group or whole-person orientation.
8. Enable the world grid, adjust Snap, and inspect depth. Point size 50–300% changes hit targets. Separate sketch colors help inspect overlapping figures; body width also affects backend anatomical volumes.
9. Save a pose variant in the shared library or Export pose if you need a single editable JSON. Apply pose returns the result to Desired. Cancel discards unapplied working changes (explicitly saved server library records remain saved).

## A controlled two-person composition

For a conversation scene, start with a two-person template. Select one person, translate to desired separation, rotate them toward the other using Local orbit yaw. Inspect from above for overlapping feet, from side for face alignment and from front for readable silhouettes. Set the first face to a chosen expression and the other to a different expression. Check hand orientation, then Apply. Connect batch_pose_image to a compatible conditioning model.

For supported acrobatics, preserve relative heights with scene Ground and use Side/Top to check body contacts. The skeleton has no surface collision, mass distribution, balance or force simulation. Contacts need artistic review. The editable sketch is schematic; the combined backend guide has simplified anatomical masses, not a fully rigged human mesh.

## Why use Composer rather than Current?

Current aligns a source photo; Desired/Composer maintain authored world pose orientation independently of camera. Composer offers multiple people, person-level select and ground, more space, and the full detail gallery. Its camera preferences and pose point sizing are shared where appropriate, but its inspection changes do not become a new source photo. Apply is the explicit point at which edited target geometry enters the main node.

See [Pose Editing](Camera-Pose-Editing) for all shared controls and [Local Orbit](Camera-Local-Orbit-and-Coordinate-System) for rotation.

## Anatomy and contacts after Apply

The main editor has Pose, Camera, Batch and Output tabs; the dedicated Composer remains a working-copy editor. Use it for multi-person composition, then Apply and inspect the main Desired pose. Select each person's posture and support surface in Pose. Mark actual contact landmarks through the Desired joint context menu and save a variant. Ground (geometric translation) and Ground Contact (semantic metadata) are different. Verify per-person annotations after saving/loading. Bone Lock preserves captured lengths and Volume Lock preserves captured masses; enable only after correcting proportions. The session-local joint lock is not a permanent library or physics constraint. Output preview and Batch diagnostics allow inspection of the combined pose-volume guide. A model may still misinterpret overlapping people; inspect and test a small batch first.

## Perspective, per-person prompts and visibility

The editable Desired/Composer viewport now projects perspective landmarks and approximate masses, including depth-aware dragging. Current photo alignment stays orthographic. Anatomy Check adds warnings for extreme elbow, knee, wrist, neck and shoulder-pelvis torsion; thresholds are editing heuristics, not medical joint limits or a physics solver. The prompt uses each person's independent chest, pelvis and head bearing, support, actual limb heights and depth. Regional visibility estimates occlusion among all people, allowing hidden body parts to remain hidden. It does not repair poses or assign separate identities automatically. Save the finished scene to the Pose Library before adding it to Batch poses; unsaved drafts cannot be queued.

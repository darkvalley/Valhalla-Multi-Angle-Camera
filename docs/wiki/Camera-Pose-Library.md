# Pose Library and Presets

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

The library is a shared persistent server-side catalog, not a collection of separate files in the installation. Open Pose library… from Current, Desired or Composer. Choose a category, search, scroll or use pagination (Next/Previous) to find a thumbnail. Load the pose, edit, then save an independent variant.

## Full-body catalog

v2.15.42 ships **371** full-body/scene templates. These counts come from the shipped catalog, not a promise of anatomical correctness for every contact:

| Category | Templates |
|---|---:|
| Standing | 14 |
| Sitting | 13 |
| Kneeling & crouching | 11 |
| Lying & resting | 10 |
| Movement | 30 |
| Action & gestures | 27 |
| Combat & action | 17 |
| Fitness & yoga | 43 |
| Acrobatics & balance | 30 |
| Fashion & portraits | 27 |
| Sexy poses | 46 |
| Partner poses | 21 |
| Multi-person | 13 |
| Sports & athletics | 26 |
| Dance & ballet | 22 |
| Daily life | 21 |

Examples include Standing · relaxed, Seated · chair, Run · extended flight phase, Breaking · L-kick, Acro duo · front bird, Partner · cradle carry and Three people · linked hands game. Choose scene poses as baselines, not as film frames. Hand/foot gestures, 32 facial expressions and 29 head postures are **contextual detail presets**, separate from the 371 count. Use Quick Poses or detail gallery for modifying just a body region.

## Load, save and manage

- Load preset into Current to align to the reference; source yaw is aligned to the reference camera basis. Desired and Composer retain saved pose orientation. Current fitting is not automatic uniform scaling; use Fit reference if wanted.
- The pose options open on load; edit the working pose, then choose Save pose.
- Enter meaningful name, category, description and tags. Saving defaults to a new record or variant of the loaded record. A variant does not overwrite its source.
- My poses / Saved poses includes personal poses, also shown in their chosen category with gold border.
- Star a personal or shipped record to add it to Favorites; unstar to remove favorite status, not the pose.
- Use the personal record pencil to edit metadata or Load to edit pose. Choose Update original explicitly only when intending to replace that personal record's geometry. Shipped presets are not overwritten.
- The trash action in library deletes a personal record following confirmation; cancel if unsure. This is different from the joint trash button in the editor.

## Persistence, backup and moving poses

Shared persistent data lives at `valhalla/pose_library.json` under the actual ComfyUI user directory (often `ComfyUI/user/valhalla/pose_library.json`). It contains shipped presets and your saved, starred and variant records. Back up this single file before major upgrades or migrations. Existing browser-local poses can be migrated at first opening of the library, leaving original browser data intact. The upgraded bundled adult catalog replaces shipped preset IDs after creating a backup; personal records and favorites are preserved. Do not copy an old shipped preset catalog over the new one.

**Export pose** downloads one editable pose JSON for sharing or external storage. **Import pose JSON** is inside the library dialog; selecting a file opens an editable working copy, not automatically a library record. Save explicitly to persist it. The import dialog rejects files above 2 MB. Pose Data output in a queued workflow is different: it is projected output, not the full editable world-state export.

If multiple clients use the same ComfyUI server, they share the server-backed library. Keep backups before updating the same record from different clients. Saving the ComfyUI graph retains its own working pose and reference preferences even when you change a library record.

## Creating a reliable personal reusable pose

1. Pick a template and inspect it from all sides.
2. Add or refine depth, missing landmarks and facial details.
3. Use Normalize adult only if you intend canonical adult proportions; it changes bone lengths and partner contacts may need adjustment.
4. Save as variant, with a descriptive title such as “Guard kneeling, left-facing, concerned”.
5. Export a JSON copy for an external backup if the pose is valuable.
6. Load it in a different camera node/Composer and check identity of geometry, orientation, contacts and expression.

See the [complete searchable preset name index](Camera-Pose-Catalog-Index).

## Ground Contact and metadata roundtrip

The bundled 371 presets do not declare explicit support contacts. Do not assume that a preset name specifies which body parts touch the floor. Set posture and support, click actual Desired landmarks to mark contacts and save as a named variant. The editor preserves these even when Bone Lock or Volume Lock is active. Reload the variant and inspect the green contact rings and Pose controls.

Editable JSON stores per-person data inside valhalla_pose.anatomy_options.ground_contacts. Example for the first person (partial metadata, not a complete importable pose):

```json
{
  "ground_contacts": [
    {
      "posture": "seated",
      "support": "ground",
      "contacts": [],
      "landmarks": ["pose_keypoints_2d:8", "pose_keypoints_2d:11"]
    }
  ]
}
```

Indices 8 and 11 are the right and left hips in COCO-18. Legacy named contacts and exact landmark IDs are supported; the list is per person. Do not use contact annotations with none/unknown/auto support. The editor rejects invalid combinations. A pose variant retains authored support metadata, not a simulated contact solver. Existing presets and personal records are not overwritten by this documentation change. Session-local Joint Lock is not persisted as a library property.

Back up both valhalla/pose_library.json and valhalla/editor_settings.json under the actual ComfyUI user directory. The latter is installation-wide defaults, not a catalog of poses. A saved graph retains its own working pose and settings.

## Select saved poses for a batch

Enable 3D; open Batch → Choose from Pose Library. Select cards in order, Apply selection, then reorder with arrows or remove with ×. The picker defaults to Saved poses; built-in templates can be selected through the source filter. Only library IDs can enter the queue; save unsaved Desired work first. Each run resolves the latest saved record, and edits invalidate the cache; a deleted record raises an error. Shared generation camera/settings are applied to a copy of the saved geometry. Library records and the working Desired are not overwritten. Clear poses falls back to one current Desired. Empty camera selection falls back to one current committed angle. See [Batch Angles and Poses](Camera-Batch-Angles).

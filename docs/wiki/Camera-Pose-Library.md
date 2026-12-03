# Pose Library and Presets

The library is a shared persistent server-side catalog, not a collection of separate files in the installation. Open Pose library… from Current, Desired or Composer. Choose a category, search, scroll or use pagination (Next/Previous) to find a thumbnail. Load the pose, edit, then save an independent variant.

## Full-body catalog

v2.15.11 ships **371** full-body/scene templates. These counts come from the shipped catalog, not a promise of anatomical correctness for every contact:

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

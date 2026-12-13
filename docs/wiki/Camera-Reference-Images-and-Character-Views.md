# Reference Images and Character Views

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

## Three input paths

| Input | What to provide | What batch_image contains |
|---|---|---|
| image | Ordinary ComfyUI IMAGE | Exact original tensor (all batch items, original sizes/channels) |
| character_sheet | One sheet showing the same character from four to six viewpoints | Full-resolution selected rectangle, or its mirrored counterpart |
| character_views | Exactly four or six separate images as a native IMAGE batch | Selected real frame, or its mirrored counterpart |

If multiple ports are connected, **character_views overrides character_sheet, which overrides image**. Disconnect the higher-priority source to return to the previous configuration. The editor usually displays only the first image/frame; ordinary image passthrough is not reduced to its preview. A detector paired with mapped views must describe the Front reference. The node does not infer a 3D body from several images.

## A single reference

Use a clean image showing the person and clothing you want the edit model to preserve. Standard Load Image, Valhalla Local Image Browser and upstream preview-supported nodes may update the preview immediately. For arbitrary processed IMAGE sources, execute this output node once to receive its real incoming image; an earlier approximate preview could differ. The image is not rotated or cropped by Orbit. The generation model creates any unseen pixels.

## A sheet with four or six views

Prepare a sheet of consistent clothing, proportions, identity and scale, preferably full body without overlap. Connect to **character_sheet**. A mask editor opens before the camera panes. If the preview is unavailable, run once in an isolated branch; until mapped, the output may be the original unmapped sheet and pose conditioning stays empty.

Define rectangles around these distinct views:
- Front (0°).
- Three-quarter in one direction (45° or 315°).
- Side in one direction (90° or 270°).
- Back (180°).
- Optional opposite Side and opposite 3/4 (for six images).

Select each view label, draw/adjust its rectangle around only that character, and check the thumbnail/crop. Avoid clipping the hair, toes, hands or clothing. Choose the appropriate Side orientation setting (see below). Enable **Open camera views** once required masks are complete. To revise assignments, click **Masks** in the header. Each crop is returned at the original sheet resolution for its region, not scaled to the editor thumbnail.

In single-angle sheet mode Orbit's reference remains fixed at Front; selected camera look and Current use the corresponding actual crop. Batch inspection can show appropriate reference views independently. An angle between available real views selects a nearby view rather than interpolating pixels.

## Separate images — character_views

1. Load four or six individual images of the same person. Use equal width/height/channels where necessary for native Batch Images (or chained ImageBatch nodes).
2. Connect the combined IMAGE batch to **character_views**. This is different from the four native list outputs of this camera.
3. Run only the camera or an isolated preview workflow once. Exactly four or six numbered previews should appear in the **Views** assignment editor inside Start Editor.
4. Assign each numbered frame to a unique camera angle: Front, Back, a Side and a 3/4; with six, assign both Side and both 3/4 directions.
5. Click Open camera views. Test orbit at each angle, then reopen Views if you reorder the upstream batch. An unmapped batch currently returns its first frame and keeps pose conditioning empty; don't run downstream production before assignment.
6. Save the workflow. View assignments persist, but preview thumbnails may need a new run.

Four references cannot depict true left/right asymmetry at every viewpoint. Mirror back can use opposite fallback imagery; six views avoid that ambiguity at mapped angles. This matters for tattoos, asymmetrical coats, scars, weapons, hairstyle and accessories.

## Calibrate a side-facing reference

The **Side orientation** option in Masks can try Auto · detect profile direction. It is a deterministic silhouette heuristic, not general image recognition. It can abstain if a head/feet are unclear, clipped, inconsistent or the background is busy. Check it with your own eyes. Explicitly choose the direction the **original side photograph's nose points** if Auto fails. A right-facing original side corresponds to AZ 270°, its opposite counterpart to AZ 90°. This changes the actual reference crop mapping including batch_image.

Current pose's **↔ Facing** control is a separate correction: if the overlay looks backward relative to the real photo, it reverses Current's reference basis without changing that photograph, camera, prompt or Desired. Front/back and profiles maintain separate calibrations for mapped sources. In ordinary IMAGE mode it performs an actual 180° yaw edit of Current, which Ctrl+Z can undo. If the wrong photograph is selected, fix the mapping, not Facing. Verify by choosing Step forward on a knee in the side view and checking that the direction agrees with the photo.

## Recommended checks before generation

- Test AZ 0, 90, 180, 270 and both 3/4 viewpoints.
- Confirm source crops show one character each, correct orientation, and all relevant body features.
- Test the real batch_image output using Preview Image, not just the schematic.
- Select a small batch, then preview ordered reference and skeleton guide outputs.
- Save/reopen and validate mapping if upstream inputs changed.

## Appearance versus target pose for Qwen editing

The v2.15.42 3D prose prompt uses a guide-first image convention: `<image1>` is the projected target pose (batch_pose_image), `<image2>` is the appearance/identity reference (often the matched batch_image), and `<image3>`, if supplied, is an anatomical proportion reference such as the complete character sheet. Connect the actual image slots on your downstream multi-image encoder accordingly; these are prompt placeholders, not named camera inputs. The camera does not output the whole optional third reference automatically when a crop is selected. Wire the original sheet separately if your encoder supports it. Use one individual across all views; preserve anatomy and appearance without importing the sheet's standing pose or panel layout. For unrelated encoders or multiple people, adapt the text and references deliberately. The guide's ellipsoids and colors are construction cues, not final skin/clothing.

## Isolate appearance from conditioning

Guide colors, skeleton strokes, joint markers, simplified volumes and depth shading describe geometry only. The prompt explicitly forbids reproducing them as clothing, accessories, outlines, discoloration or surface texture. If visual leakage occurs, compare the actual Colored Combined, Neutral Combined and Volume Only outputs at identical seed and model settings. Skeleton opacity is independently adjustable. Editor colors are not changed. The optional third reference remains an anatomy reference, not a source of clothing, pose or the character-sheet layout. Every pose in a library batch uses the same reference mapping and camera list; multiple people do not automatically receive separate identity slots.

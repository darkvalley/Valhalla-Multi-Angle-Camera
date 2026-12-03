# Inputs, Outputs and Data Formats

## Inputs

| Port / widget | Type | Behavior |
|---|---|---|
| image | IMAGE | Ordinary reference input |
| character_sheet | IMAGE | Four/six mapped rectangular views on one sheet; overrides image |
| character_views | IMAGE | Exactly four or six native batched frames; overrides other references |
| pose_input | POSE_KEYPOINT | External Anima/DWPose/OpenPose detector data |
| lora_profile | Dropdown | Matching prompt vocabulary |
| azimuth, elevation, framing | Serialized | Generation camera and framing; UI controls |
| pivot_x, pivot_y | Serialized normalized values | Saved target pivot |
| snap_to_lora, batch_angles | Serialized | Angle resolution and per-profile ordered selection |
| steps_override | INT | 0 = Auto |
| subject_description | STRING | Eligible profiles only |
| pose_enabled, pose_json, pose_auto | Serialized | Working target/detector-follow state |
| character_masks, character_view_map | Hidden socketless config | Persistent explicit view assignments |
| pose_data_format | JSON or KPS | Choose concrete output type |

At least one IMAGE reference is required even for manual poses; this is a reference-camera node. The image source priority is character_views → character_sheet → image. Hidden technical controls are stored with graph state, not extra visible ports to wire.

## Output order (NativeV3)

| # | Output | Type | What to connect |
|---:|---|---|---|
| 1 | image | IMAGE | Reference encoder |
| 2 | prompt | STRING | Text / camera instruction encoder |
| 3 | batch_image | IMAGE list | Reference input of list-mapped encoder |
| 4 | batch_prompt | STRING list | Prompt input of list-mapped encoder |
| 5 | suggested_steps | INT | KSampler steps (if appropriate) |
| 6 | pose_image | IMAGE | Compatible OpenPose guide / additional edit reference |
| 7 | pose_data | STRING or POSE_KEYPOINT | JSON consumer or native pose-keypoint reader |
| 8 | batch_pose_image | IMAGE list | Matching pose-conditioning input in camera batch |

The lists are independent per-entry tensors, not necessarily equal-sized crops stacked together. All three are matched by selection order. The single image is unchanged passthrough in ordinary mode; in referenced-view modes it is chosen full-resolution crop/frame. Explicit batches use stored LoRA angles. Single pose output uses physical/independent target view when available, not an arbitrary inspection angle. With 2D or unmapped sources pose outputs are empty/black placeholder images and empty keypoint data; list length remains aligned.

## Pose data: JSON vs KPS

Use the native output badge **Pose data: JSON/KPS** (near pose_data port, also in maximized view). Disconnect pose_data before switching if the existing link's type would be incompatible. JSON emits an OpenPose-style JSON string; KPS emits POSE_KEYPOINT native data. A downstream node expecting one type may reject the other. The union is used for backend validation while the frontend exposes the selected concrete type.

Projected data contains COCO-18 body array, face and hand groups and optional left/right foot keypoint extensions. A point is represented by x, y, confidence. Editable export includes extra Valhalla geometry/depth/custom graph in valhalla_pose. Generated JSON may contain projected valhalla_custom metadata. Standard third-party OpenPose readers may ignore feet/custom extensions or the two extra pupil landmarks. Connected custom links appear in pose images; unconnected free nodes do not appear in generated pose images.

Anima WholeBody-133 input is normalized into this representation; pose_data is not the native Anima 133-row format or Anima-specific R0 artwork. Use generic pose_image for compatible OpenPose conditioning; if a model needs its own rendering format/conversion, supply that separately.

Detector import uses 768-pixel long edge with preserved aspect ratio. Manual imports support canvas dimensions 64–2048; large canvas/large batches consume memory. Unrotated output clips to its canvas; rotated pose may get square expansion up to 2048. Pose framing prompt doesn't crop the output skeleton. Depth is manual/estimated; projected guide is not a calibrated 3D mesh, occlusion renderer, physically solved movement or anatomical rig.

## Existing workflows and APIs

New node class ID: `ValhallaCameraNativeV3`. Older `ValhallaCameraNativeV2` and `ValhallaMultiAngleCamera` compatibility IDs preserve their old eight-port API contract (without batch_image, with separate pose_json and pose_kps). Known UI migrations connect the new common pose_data and choose format based on prior links. A workflow with both old pose data ports stays on compatibility. Very old azimuth/elevation/camera_json ports are retired; manually reconnect/remove them as necessary. Unknown layouts/raw API clients cannot rely on automatic UI migration. Refresh/reopen and inspect the graph; use new node for fresh workflows.

The node exposes temporary preview metadata and internal camera configuration for the editor; that is not an output port. Do not wire to internal route or property names as though they are stable public ports. The native info panel and this table are the current contract.

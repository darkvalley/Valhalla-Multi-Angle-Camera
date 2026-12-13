# Inputs, Outputs and Data Formats

> **Version scope:** This guide covers the v2.15.42 production source. The GitHub Releases page can offer an older downloadable archive until the automated release validation completes. Verify the installed node version. The guide documents intended conditioning and prompts, not guaranteed image-model results.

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

## Output order (NativeV3, v2.15.42)

| Zero-based index | Name | Backend type | List? | Purpose |
|---:|---|---|---|---|
| 0 | batch_image | IMAGE | Yes | Selected reference per view (or original IMAGE) |
| 1 | batch_prompt | STRING | Yes | 2D profile prompt or 3D geometry-based edit prompt |
| 2 | suggested_steps | INT | No | Profile recommendation or override |
| 3 | pose_data | STRING,POSE_KEYPOINT | No | Current projected pose in JSON or KPS |
| 4 | batch_pose_image | IMAGE | Yes | Combined pose, anatomical volume and depth guide |
| 5 | batch_desired_pose_prompt | STRING | Yes | Geometry-based target pose prompt; empty in 2D/no valid pose |

The four list outputs align in pose-major/camera-minor order. Effective list length = max(1, selected angle count) × max(1, selected library pose count). No selections means one item at the current committed generation camera and current Desired (or ordinary 2D reference). This is native ComfyUI list mapping, not a single stacked tensor. Mapped source crops can have different sizes. With pose mode enabled, batch_prompt uses the same desired pose prompts as batch_desired_pose_prompt; do not concatenate both by default. Without a ready pose, 3D prompt strings can be empty, rather than silently reverting to LoRA camera syntax.

The old NativeV3 single image, prompt, pose_image, desired_pose_prompt, batch_pose and separate volume/mannequin ports are no longer public. For one image/prompt/guide use a one-entry batch. Actual output follows the selected Conditioning output mode; Colored skeleton (inspection) and Volume (inspection) are inspection-only, not extra sockets.

## Data formats and coordinate metadata

In the full-window header select **Pose data: JSON/KPS**; disconnect an incompatible existing consumer before changing its type. JSON is OpenPose-style data; KPS is native POSE_KEYPOINT. COCO-18 body, face, hands and optional feet use x/y/confidence triples; these triples are not XYZ. Depth and Valhalla extensions may be ignored by generic pose readers. Projected JSON can include valhalla_camera_depth with near_is_larger=true, per-group camera depths and projection information (basis, origin, scale, anatomical masses and perspective parameters where present). Depth is relative camera-space geometry, not a calibrated metric depth map.

Editable library/export JSON retains valhalla_pose, world geometry/depth/custom graph and anatomy_options, including support landmark references. pose_data is a projected result, not a substitute for the editable library/export JSON. Diagnostics is a separate downloadable report in Output; it is not an output port. Standard readers may ignore additional foot, custom and pupil landmarks. The node normalizes Anima WholeBody-133 input; it does not emit the original native Anima 133-row format.

## Existing workflows and APIs

The supported native ID is ValhallaCameraNativeV3. NativeV2 and ValhallaMultiAngleCamera remain deprecated eight-port compatibility IDs: image, prompt, batch_prompt, suggested_steps, pose_image, pose_json, pose_kps, batch_pose_image. Inspect any frontend migration and manually reconnect unknown layouts or direct API clients as needed. Never assume a retired index has the same meaning after upgrade. Keep a backup of the graph.

The editor stores hidden widgets and pose data in the graph; they are not extra visible sockets. The shared pose library and editor defaults are separate server-side JSON files. See [Pose Library](Camera-Pose-Library) and [Camera Controls](Camera-Controls).

## Batch pose metadata and camera settings

The existing batch_angles JSON stores ordered library IDs/names under _valhalla_batch_poses and the shared height offset under _valhalla_camera_height. No new sockets are introduced. A saved library pose's own geometry/contacts are retained; generation camera and output settings are shared. With a pose queue, pose_data describes the first actual batch frame and remains scalar. suggested_steps stays scalar. Preview and diagnostics use the same ordered frame plan. The exact diagnostic payload includes pose identity and indices, regional_visibility, effective camera angles, height offset, projection and depth. Diagnostics is not an output socket.

Conditioning mode and skeleton_opacity live in pose anatomy settings and affect batch_pose_image only, not the reference crop or pose landmarks. Colorless or volume-only guide pixels are not an RGB depth-map calibration or a new ControlNet format. Regional visibility is an approximate semantic diagnostic, also available when Skeleton Only is exported.

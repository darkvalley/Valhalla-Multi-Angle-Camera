# v2.15.32 — Perspective, Ground Contact and Batch Diagnostics

Based on v2.15.30. The six public outputs and the existing node ID are unchanged.

## Install

Stop ComfyUI. Back up the current custom node outside custom_nodes, replace the
node directory with this package, and restart ComfyUI. Make sure only one
Valhalla Multi-Angle Camera package is installed. Refresh the browser or desktop
frontend and verify v2.15.32 in the editor header.

## Test a seated pose

1. Open a Desired Pose and select Perspective in the new 3D toolbar.
2. Start with FOV 40°. Use 55–60° to test a more pronounced perspective.
3. Set Ground contact: Character 1 / Seated / Ground / pelvis only (if that is
   the intended support). Leave both feet unchecked if they do not touch the
   ground. If the support surface is unknown, explicitly choose Unknown.
4. Use Facing Lock / 3D orbit and Roll 0°. Select AZ 0, EL 0/30/60/90.
5. Click Output preview to inspect the actual conditioning image per angle.
6. Click Batch diagnostics to export the JSON report for all selected frames.
7. Run the existing Qwen workflow using the same LoRAs, seed and sampler.

Ground contact is metadata and generated prompt guidance, not a physical
collision solver. A hand-written downstream prompt must contain matching
support instructions to benefit from the declared contact semantics. The
editable vector canvas remains orthographic; Output preview is the exact
rasterized conditioning image. Perspective uses automatic sphere framing at
the selected FOV and keeps canonical anatomy fixed across batch views.

## Validation

- 100 Python tests and 385 subtests passed (pytest).
- 37 of 41 JavaScript test scripts passed, including P2 serialization,
  simulated registered frontend controls, diagnostics download and exact-preview
  request handling. Four scripts also fail on the original v2.15.30 package:
  adult_skeleton, extended_catalog, partner_catalog, node_size.
- Real Chromium test blocked by the test environment's local HTTP policy.
- No Qwen/ROCm generation was run; test the actual image-model response locally.
- No GitHub publication.

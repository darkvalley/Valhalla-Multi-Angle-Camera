# v2.15.36 — Five Findings Fix

This update addresses the five findings from the v2.15.35 documentation review (including production issue #1). No new dependencies or native output sockets.

1. Multi-person anatomy instructions respect the target count. One-person constraints no longer contradict the multi-person final instruction.
2. Side-view prose permits naturally hidden limbs; it does not demand that all arm segments be visible. The optional third reference remains the authority for natural body proportions, not the pose.
3. Freeze pose + gaze adds descriptions of the eight major limb segments, based on actual camera-space directions, projected endpoints and elbow/knee angles. The transverse ratio measures angular foreshortening, not visible surface area. Perspective uses the local viewing ray; camera-relative elevation uses the effective view basis. Unknown 3D depth is not invented.
4. Desired and Advanced Composer use pinhole projection when Perspective is selected, including depth-aware dragging, grid and sketch volumes. Current photo alignment stays orthographic. The editable vector canvas approximates surface shading and shows selectable landmarks even when hidden; exact Output preview remains the authoritative Z-buffered conditioning image.
5. The anatomy checker additionally flags extreme elbow, knee, wrist and neck bending and shoulder/pelvis torsion in poses with meaningful depth. These conservative warnings are not an automatic correction, joint-axis reconstruction, collision solver or complete biomechanics validation.

The rotation hotfix, support metadata, settings, pose library, renderer and six-output contract are retained. The downstream image generator can still misinterpret guidance; actual model output must be checked separately.

Install by backing up the current node outside custom_nodes, replacing it with the new folder, restarting ComfyUI and refreshing the frontend. Verify v2.15.36 and inspect saved workflow links.

## Validation

- Full Python regression run before the final head-direction wording clarification: 124 passed, 385 subtests. Targeted prompt regressions repeated after the clarification.
- JavaScript: 38 of 42 test scripts passed, including mocked full-window controls and the new perspective parity tests. The four failing scripts (adult skeleton, extended catalog, partner catalog and node size) also fail on v2.15.35 in this environment.
- 377 perspective cases (all 371 presets plus six additional configurations): maximum checked numeric projection difference approximately 1.4e-12; custom graph and angle warning checks agree. Inverse drag and group translation tested.
- Real Chromium with mock host could not navigate to the test page due to ERR_BLOCKED_BY_ADMINISTRATOR. Actual ComfyUI Desktop and downstream Qwen inference are not validated here.

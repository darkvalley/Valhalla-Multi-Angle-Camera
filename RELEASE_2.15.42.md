# v2.15.42 — Effective Batch Counts

- Main node: zero selected angles count as one current camera; zero library poses count as one current Desired (one reference in 2D). Total is the product of the effective counts.
- Empty 3D angle batch uses the current committed absolute generation camera, including an independently edited Desired target, rather than profile home or the Facing Lock relative zero. Explicit batch angles still use the captured Facing Lock reference.
- Clear batch removes selections without resetting camera settings. The actual output, preview and diagnostics share the fallback camera.
- Six output sockets, library records, selected batch order and P1/P2 functionality remain unchanged. No new dependencies.

Validation: six counter cases passed in Node.js; 44 targeted Python tests (including the updated bottom-view regression) and three additional version/output tests passed, including eight current-camera/pose-library/lock combinations with exact PNG preview comparisons. Full browser and Qwen generation were not tested.

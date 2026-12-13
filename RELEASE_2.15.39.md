# v2.15.39 — Camera Height + Pose Prompt Disambiguation

## Added

- **Drag the gold focus point in Orbit** to move the camera aim on the reference plane.
  - Up/down shifts the effective camera target height.
  - Left/right also updates the existing hidden pivot target.
  - The resulting prompt now describes whether framing is biased toward the **upper body**, **mid-body**, or **lower body**.
- **Prompt-level camera height language** for both 2D camera prompts and 3D pose prompts.
- **Stronger front-view disambiguation** in 3D prompts.
  - Front-facing torsos are now explicitly preserved as front-facing.
  - Low seated / kneeling-open frontal poses are described more clearly to reduce flipped-leg and impossible hip-twist interpretations.
  - Wide lateral arm spreads are called out more directly.

## Changed

- Batch camera prompts inherit the current pivot/focus height wording.
- The editor hint text mentions that the gold focus dot can be dragged.

## Fixed

- Reduced a common failure mode where a frontal low pose was reinterpreted as a rear/underside/twisted pose.
- Reduced cases where the model recenters composition on the middle of the body despite a deliberate higher or lower focus target.

## Notes

- This release keeps all existing ports and batch-pose behavior from v2.15.38.
- The gold focus point updates the stored `pivot_x` / `pivot_y` values; no new workflow socket is introduced.

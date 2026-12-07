# Valhalla Multi-Angle Camera v2.15.19

## Fixed
- Fix NullGraphError during native ComfyUI node construction. The layout hook returns initial/saved dimensions before graph attachment; upstream source resolution guards against a missing graph.
- Existing nodes can be restored and new nodes can be created. Preserve the stable node ID, ports, poses, mask settings and batch settings.
- Includes the guide-first camera-relative depth prompts from 2.15.18; see README for 2D and 3D wiring.

## Validation
- The original failure was reproduced before the fix and the regression passes after it.
- 77 Python tests, 36 JavaScript regression scripts and 38 JavaScript syntax checks passed.
- User confirmed the fix in the affected ComfyUI installation.

Fixes [Valhalla issue #3](https://github.com/darkvalley/Valhalla/issues/3).

Install as a clean replacement; keep a backup outside custom_nodes and reopen the saved workflow. No graph migration by hand is required.

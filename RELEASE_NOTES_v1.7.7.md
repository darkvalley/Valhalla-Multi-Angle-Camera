# Valhalla Multi-Angle Camera v1.7.7

Stable maintenance release, incorporating the tested v1.7.5–v1.7.7 fixes.

## Fixes

- Repair known older six/seven-port layouts and mixed saved layouts with duplicated trailing sockets before graph and node configuration. Remap supported connections by output name and type, including after restarting ComfyUI.
- Keep exactly four current outputs: image, prompt, batch_prompt, suggested_steps. Preserve their existing types and order; invalid connections to retired outputs must be repaired manually instead of being silently deleted or guessed.
- Fix stale DOM widget width: the editor and both camera previews now expand and contract with node width and height, keeping the reference image aspect ratio and independent wheel zoom. Existing batch selection, orbit-lock, linked movement and prompt behavior remain intact.
- Keep suggested steps an integer, with zero selecting the profile default.

Addresses [production issue #2](https://github.com/darkvalley/Valhalla/issues/2).

## Verification

The approved Beta source is verified byte for byte before packaging. Regression tests cover backend output contracts, profiles, batch controls, port remapping and widget resizing. The maintainer confirmed the fixes working in the local ComfyUI installation.

## Upgrade

Stop ComfyUI, update the existing camera node with all release files, restart ComfyUI, refresh the frontend and reopen/save the workflow. Unknown legacy layouts, links to retired outputs and raw API prompts may still require manual reconnection. This release is independent of Valhalla Batch Text.

Free to use under MIT. See the [camera Wiki](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/wiki/Multi-Angle-Camera).

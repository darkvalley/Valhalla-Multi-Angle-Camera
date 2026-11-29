# Valhalla Multi-Angle Camera v1.7.9

Approved stable maintenance release, incorporating the v1.7.8–v1.7.9 geometry fixes.

## Improvements

- New nodes start at 960 × 680 graph units, a compact, wide layout.
- Preserve saved node width and height across workflow reload, duplication, and asynchronous camera-editor attachment. Initial layout reflows no longer replace the intended dimensions.
- Stabilize the DOM editor minimum height to prevent a narrow or elongated layout.
- Right-click the node and select **Reset camera node size** to restore the default layout without changing camera settings, profiles, batch selections, or output connections.
- Keep manual resizing available after startup. Existing output types, prompt generation, and LoRA profiles remain unchanged.

## Verification

The updated runtime and tests match the approved Beta version byte for byte. All 13 Python tests and seven JavaScript suites passed, including regression tests for factory sizing, late layout reflows, resize/reset, and workflow reload. The maintainer confirmed the fix works in the local ComfyUI installation.

## Upgrade

Stop ComfyUI, update the camera node, restart the backend, refresh the frontend and reopen/save the workflow. Use **Reset camera node size** for previously stretched nodes. Install only one copy of the camera node.

Free to use under MIT. See the [camera Wiki](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/wiki/Multi-Angle-Camera).

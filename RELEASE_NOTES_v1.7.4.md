# Valhalla Multi-Angle Camera v1.7.4

First public stable release of the independent Multi-Angle Camera node, created by Werner de Jong (MIT). Batch Text retains its own release series.

- Interactive orbit and camera-look reference previews, independent wheel zoom, aspect-preserving resize and ghosted mirrored back.
- Nine selectable LoRA prompt profiles, version-aware JSON catalog (v1.3.0), 709 addressable combinations (not a claim of training coverage).
- Rectangular batch selection and deselection, synchronized inspection, translucent batch camera position markers and orbit lock.
- Four outputs: image, prompt, batch_prompt (native STRING list), suggested_steps (INT). Steps can be overridden.
- In-node English help, attribution, license and optional Ko-fi feature requests.
- Original source IMAGE is unchanged; model weights and inference are not included.

## Installation
Download the camera-specific ZIP and extract into ComfyUI's custom_nodes directory. Restart ComfyUI and refresh its frontend. Install/load the matching LoRA separately. See the [user guide](https://github.com/darkvalley/Valhalla/tree/main/ComfyUI/Valhalla_Multi_Angle_Camera) and [Wiki](https://github.com/darkvalley/Valhalla/wiki/Multi-Angle-Camera).

## Compatibility
There is no automatic output-index migration from older beta builds. Replace or reconnect the old node using the four ports above. The editor is a schematic, not a 3D reconstruction. A live model/GPU inference test is not included in the automated regression suite.

This release is independent of Batch Text v1.6.3. Comfy Registry publication is a separate manual action.

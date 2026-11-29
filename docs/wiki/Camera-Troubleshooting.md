# Camera troubleshooting

| Problem | Check |
|---|---|
| Node missing | Check folder nesting and backend startup errors; restart backend and refresh frontend. |
| Empty or stale preview | Connect an IMAGE; run the node/workflow once if the source has no upstream preview. An upstream preview can be approximate until execution. |
| Wrong prompt syntax | Check matching profile and LoRA checkpoint; the node does not load the LoRA. |
| Batch does not multiply downstream results | Use batch_prompt, not prompt; verify each downstream node supports ComfyUI list mapping. |
| Orbit does not move in batch mode | Check Lock orbit; uncheck it to link rotation with Camera Look. |
| Can't see image at edge-on | Enable XYZ/outline. The source is a flat plane, not actual 3D geometry. |
| Hidden steps_override wrong type | v1.7.7 includes migration to a valid integer, with 0 = Auto. Restart and refresh after installing all files together. |
| Editor is too narrow or elongated after creation/reload | Install v1.7.9, restart ComfyUI and refresh. New nodes default to 960 × 680; right-click an existing stretched node and choose **Reset camera node size**, then save the workflow. |
| Old output cables incompatible | Known legacy and mixed output layouts are repaired on workflow load, including duplicate sockets after restart. Restart ComfyUI, refresh, reopen and save the workflow. Reconnect or remove any links to retired outputs manually; unknown layouts and raw API prompts still require manual reconnection. |
| Wrong profile catalog | Check the active file/version displayed in the editor; highest valid numeric version wins. Restart after editing JSON. |
| VRAM/RAM pressure | Reduce angle count, use appropriate model settings, and check intermediate list accumulation. |

Include ComfyUI/frontend version, camera version, selected profile, and a minimal reproduction when [reporting an issue](https://github.com/darkvalley/Valhalla-Multi-Angle-Camera/issues). Do not attach secrets or private references.

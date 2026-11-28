# LoRA profiles and suggested steps

The bundled catalog is v1.3.0. Choose the actual LoRA separately. The profile supplies the prompt grammar and an editable steps recommendation (Auto by default). Source model cards and provenance are recorded in the JSON.

| Profile / source model card | Addressable commands | Default steps |
|---|---:|---:|
| [Qwen 2.1 — Akhaliq MVA](https://huggingface.co/akhaliq/Qwen-Image-2.1-Multiple-Angles-LoRA) | 96 | 40 |
| [Qwen 2.1 — Gribbliest QMA](https://huggingface.co/gribbliest/qwen-image-2.1-qma-camera-angles) | 96 | 30 |
| [Qwen Edit 2511 — FAL SKS](https://huggingface.co/fal/Qwen-Image-Edit-2511-Multiple-Angles-LoRA) | 96 | 40 |
| [Qwen Edit 2509 — DX8152 Multi-Angles](https://huggingface.co/dx8152/Qwen-Edit-2509-Multiple-angles) | 60 | 4 |
| [Qwen Edit 2509 — RunningHub Camera Scheduling](https://huggingface.co/RunningHubAI/rh-camera-scheduling-lora) | 36 | 40 |
| [Qwen 2.1 — ML-Intern RGBA Orbit](https://huggingface.co/ML-Intern-lab/Qwen-Image-2.1-viewpoint-orbit-LoRA) | 23 | 40 |
| [FLUX.2 Dev — Lovis93 Multi-Angles v2](https://huggingface.co/lovis93/Flux-2-Multi-Angles-LoRA-v2) | 216 | 50 |
| [FLUX.3 Klein Base — Akhaliq MVA](https://huggingface.co/akhaliq/flux-3-image-klein-angles-lora) | 80 | 50 |
| [FLUX.3 Klein — Sint Angle (experimental)](https://civitai.com/models/3055122) | 6 | 16 |

709 addressable combinations are **not verified training coverage**. Some model cards state different training counts; qualitative angles are schematic proxies. DX8152’s 4 steps apply to its Rapid-AIO / matching accelerated configuration, not the unaccelerated base. FLUX.2 and RunningHub recommendations include base-model fallbacks. ML-Intern requires transparent RGBA and is marked non-commercial by its author. Sint Angle is experimental; use the subject-description field when appropriate. See the complete README for adapter-specific caveats.

## Custom catalogs

Use `web/camera_lora_profiles.json` or a versioned sidecar such as `camera_lora_profiles_v1.3.0.json`. Versions are compared numerically, not by date or alphabetically. The highest valid version wins; a same-version named sidecar takes priority over the default. Invalid files are skipped with warnings; the backend serves its validated catalog to the editor. The active filename and version appear in the UI. Restart backend and refresh frontend after modifications.

Duplicate a profile with a unique ID and name; define supported angles, framings, trigger, template, integer suggested_steps and sources. Sparse command profiles may define exact pose_prompts keys. Related models that require a rendered 3D viewpoint or spatial conditioning are documented but not selectable.

[Complete catalog and profile schema](https://github.com/darkvalley/Valhalla/blob/main/ComfyUI/Valhalla_Multi_Angle_Camera/README.md#profiles)

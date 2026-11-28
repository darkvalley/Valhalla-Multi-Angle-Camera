"""ComfyUI node. Only the preview is converted to pixels; IMAGE is passed through."""
import json
import logging
import uuid
from pathlib import Path

from .camera_profiles import PROFILES, FRAMINGS, resolve_camera, resolve_batch

LOGGER = logging.getLogger(__name__)


class ValhallaMultiAngleCamera:
    @classmethod
    def INPUT_TYPES(cls):
        first = next(iter(PROFILES.values()))
        return {
            "required": {
                "image": ("IMAGE",),
                "lora_profile": (list(PROFILES), {"default": first["name"]}),
                "azimuth": ("INT", {"default": 0, "min": 0, "max": 359, "step": 1, "display": "number"}),
                "elevation": ("INT", {"default": 0, "min": -90, "max": 90, "step": 1, "display": "number"}),
                "framing": (FRAMINGS, {"default": first["default_framing"]}),
                "pivot_x": ("FLOAT", {"default": 0.5, "min": 0.0, "max": 1.0, "step": 0.01, "display": "number"}),
                "pivot_y": ("FLOAT", {"default": 0.5, "min": 0.0, "max": 1.0, "step": 0.01, "display": "number"}),
                "snap_to_lora": ("BOOLEAN", {"default": True}),
                "batch_angles": ("STRING", {"default": "{}"}),
            },
            "optional": {
                "steps_override": ("INT", {"default": 0, "min": 0, "max": 10000, "step": 1, "display": "number", "tooltip": "0 = profile suggested steps; positive value = manual override"}),
                "subject_description": ("STRING", {"default": "", "multiline": False, "tooltip": "Only used by profiles requiring a description, e.g. Sint Angle."}),
            },
        }

    RETURN_TYPES = ("IMAGE", "STRING", "STRING", "INT")
    RETURN_NAMES = ("image", "prompt", "batch_prompt", "suggested_steps")
    OUTPUT_IS_LIST = (False, False, True, False)
    FUNCTION = "compose"
    CATEGORY = "Valhalla/Camera"
    DESCRIPTION = "Orbit a reference image, select a LoRA prompt profile and output the supported view. The original image is unchanged."
    OUTPUT_NODE = True

    @staticmethod
    def save_preview(image):
        import folder_paths
        import numpy as np
        from PIL import Image

        # ComfyUI image tensors are BHWC, float images in [0,1].
        pixels = image[0].detach().cpu().float().numpy()
        channels = pixels.shape[-1]
        if channels not in (1, 3, 4):
            raise ValueError(f"Unsupported IMAGE channel count: {channels}")
        pixels = (np.clip(np.nan_to_num(pixels), 0, 1) * 255).round().astype(np.uint8)
        if channels == 1:
            pixels = pixels[..., 0]
        preview = Image.fromarray(pixels)
        preview.thumbnail((1200, 1200), Image.Resampling.LANCZOS)
        subfolder = "valhalla_multi_angle_camera"
        directory = Path(folder_paths.get_temp_directory()) / subfolder
        directory.mkdir(parents=True, exist_ok=True)
        filename = f"reference_{uuid.uuid4().hex}.png"
        preview.save(directory / filename, format="PNG")
        return {"filename": filename, "subfolder": subfolder, "type": "temp"}

    def compose(self, image, lora_profile, azimuth, elevation, framing,
                pivot_x=0.5, pivot_y=0.5, snap_to_lora=True, batch_angles="{}", steps_override=0, subject_description=""):
        config = resolve_camera(lora_profile, azimuth, elevation, framing, pivot_x, pivot_y, steps_override, subject_description)
        config["snap_to_lora"] = bool(snap_to_lora)
        batch = resolve_batch(lora_profile, batch_angles, config)
        config["batch_count"] = len(batch)
        config["batch_angles"] = batch
        config["batch_uses_current_angle"] = not bool(json.loads(batch_angles or "{}").get(config["profile_id"], []))
        ui = {"camera_config": [json.dumps(config, ensure_ascii=False)]}
        try:
            if int(image.shape[0]) > 0:
                ui["camera_preview"] = [self.save_preview(image)]
        except Exception as exc:
            # Failure to display a thumbnail must not prevent prompt generation.
            LOGGER.warning("Valhalla camera preview unavailable: %s", exc)
            ui["camera_preview_error"] = [str(exc)]
        return {"ui": ui, "result": (
            image,
            config["prompt"],
            [entry["prompt"] for entry in batch],
            config["suggested_steps"],
        )}

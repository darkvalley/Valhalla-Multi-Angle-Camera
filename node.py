"""ComfyUI node. Pass through an image, select a sheet crop or an assigned batch frame."""
import json
import logging
import uuid
from pathlib import Path

from .camera_profiles import PROFILES, FRAMINGS, resolve_camera, resolve_batch
from .character_sheet import normalize_masks, select_view, crop_reference, explicit_masks_complete, resolve_sheet_facing
from .character_views import normalize_view_map, view_map_complete, select_batch_view, batch_frame
from .pose_core import pose_outputs
from .pose_description import pose_prompts
from .pose_input import normalize_input, desired_from_source, input_signature

LOGGER = logging.getLogger(__name__)


class ValhallaMultiAngleCamera:
    @classmethod
    def INPUT_TYPES(cls):
        first = next(iter(PROFILES.values()))
        return {
            "required": {
                "lora_profile": (list(PROFILES), {"default": first["name"]}),
                "azimuth": ("INT", {"hidden": True, "default": 0, "min": 0, "max": 359, "step": 1, "display": "number"}),
                "elevation": ("INT", {"hidden": True, "default": 0, "min": -90, "max": 90, "step": 1, "display": "number"}),
                "framing": (FRAMINGS, {"hidden": True, "default": first["default_framing"]}),
                "pivot_x": ("FLOAT", {"hidden": True, "default": 0.5, "min": 0.0, "max": 1.0, "step": 0.01, "display": "number"}),
                "pivot_y": ("FLOAT", {"hidden": True, "default": 0.5, "min": 0.0, "max": 1.0, "step": 0.01, "display": "number"}),
                "snap_to_lora": ("BOOLEAN", {"hidden": True, "default": True}),
                "batch_angles": ("STRING", {"hidden": True, "default": "{}"}),
            },
            "optional": {
                "image": ("IMAGE", {"tooltip": "Single reference image; optional when character_sheet or character_views is connected."}),
                "steps_override": ("INT", {"hidden": True, "default": 0, "min": 0, "max": 10000, "step": 1, "display": "number", "tooltip": "0 = profile suggested steps; positive value = manual override"}),
                "subject_description": ("STRING", {"hidden": True, "default": "", "multiline": False, "tooltip": "Only used by profiles requiring a description, e.g. Sint Angle."}),
                "pose_enabled": ("BOOLEAN", {"hidden": True, "default": False}),
                "pose_json": ("STRING", {"hidden": True, "default": "", "multiline": False}),
                "pose_input": ("POSE_KEYPOINT", {"tooltip": "Optional: Anima Pose Control keypoints or DWPose/OpenPose POSE_KEYPOINT from the same reference IMAGE."}),
                "pose_auto": ("BOOLEAN", {"hidden": True, "default": False}),
                "character_sheet": ("IMAGE", {"tooltip": "Four to six views: mark Front, 3/4, Side and Back; optionally map the opposite Side and 3/4. Takes priority over image."}),
                "character_masks": ("STRING", {"hidden": True, "socketless": True, "default": "", "multiline": False}),
                "pose_data_format": (["JSON", "KPS"], {"hidden": True, "socketless": True, "default": "JSON", "tooltip": "JSON STRING or native POSE_KEYPOINT data."}),
                "character_views": ("IMAGE", {"tooltip": "Connect Batch Images containing exactly four or six individual reference views, then assign each image in Views. Overrides character_sheet and image."}),
                "character_view_map": ("STRING", {"hidden": True, "socketless": True, "default": "", "multiline": False}),
            },
        }

    RETURN_TYPES = ("IMAGE", "STRING", "IMAGE", "STRING", "INT", "IMAGE", "STRING,POSE_KEYPOINT", "IMAGE", "STRING", "STRING")
    RETURN_NAMES = ("image", "prompt", "batch_image", "batch_prompt", "suggested_steps", "pose_image", "pose_data", "batch_pose_image", "desired_pose_prompt", "batch_desired_pose_prompt")
    OUTPUT_IS_LIST = (False, False, True, True, False, False, False, True, False, True)
    FUNCTION = "compose"
    CATEGORY = "Valhalla/Camera"
    DESCRIPTION = "Orbit a reference image, select a LoRA prompt profile and output the supported view. Accept external Anima or DWPose keypoints; edit and project optional full OpenPose guidance. For 3D Qwen pose prompts connect pose_image to image_1 and image to image_2. Use a four-to-six-view character sheet or a four/six frame IMAGE batch as an alternative image source; assign views and image output follows the selected camera."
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

    def compose(self, image=None, lora_profile=None, azimuth=0, elevation=0, framing=None,
                pivot_x=0.5, pivot_y=0.5, snap_to_lora=True, batch_angles="{}", steps_override=0, subject_description="", pose_enabled=False, pose_json="", pose_input=None, pose_auto=False, character_sheet=None, character_masks="", pose_data_format="JSON", character_views=None, character_view_map=""):
        if pose_data_format not in ("JSON", "KPS"):
            raise ValueError("Pose data format must be JSON or KPS.")
        if image is None and character_sheet is None and character_views is None:
            raise ValueError("Connect image or character_sheet or character_views to Valhalla Multi-Angle Camera.")
        first = next(iter(PROFILES.values()))
        lora_profile = lora_profile or first["name"]
        framing = framing or first["default_framing"]
        config = resolve_camera(lora_profile, azimuth, elevation, framing, pivot_x, pivot_y, steps_override, subject_description)
        config["snap_to_lora"] = bool(snap_to_lora)
        batch = resolve_batch(lora_profile, batch_angles, config)
        config["batch_count"] = len(batch)
        config["batch_angles"] = batch
        config["batch_uses_current_angle"] = not bool(json.loads(batch_angles or "{}").get(config["profile_id"], []))
        ui = {"camera_config": [json.dumps(config, ensure_ascii=False)]}
        preview_image = image
        detector_image = image
        masks = None
        view_config = None
        if character_views is not None:
            shape=character_views.shape
            count=int(shape[0]) if len(shape) else 0
            if len(shape)!=4 or count not in (4,6):
                raise ValueError("character_views requires an IMAGE batch containing exactly 4 or 6 images (use Batch Images). Received "+str(count)+".")
            ui["character_views_count"]=[count]
            preview_image=character_views
            if view_map_complete(character_view_map,count):
                view_config=normalize_view_map(character_view_map,count)
                selected=select_batch_view(view_config,azimuth)
                image=batch_frame(character_views,selected)
                detector_image=batch_frame(character_views,select_batch_view(view_config,0))
                ui["character_views_view"]=[json.dumps(selected)]
            else:
                # The first preview execution must succeed to open the
                # assignment editor. Do not invent a camera mapping.
                image=character_views[0:1]
                detector_image=None
                ui["character_views_pending"]=[True]
        elif character_sheet is not None:
            preview_image = character_sheet
            if explicit_masks_complete(character_masks):
                masks, facing = resolve_sheet_facing(character_sheet, normalize_masks(character_masks))
                selected = select_view(masks, azimuth)
                image = crop_reference(character_sheet, selected)
                detector_image = crop_reference(character_sheet, select_view(masks, 0))
                ui["character_sheet_view"] = [json.dumps(selected)]
                if facing:
                    ui["character_sheet_facing"] = [json.dumps(facing)]
            else:
                # A source without a frontend preview may require an execution
                # to acquire the full sheet. Never invent camera crop boxes.
                image = character_sheet
                detector_image = None
                ui["character_sheet_pending"] = [True]
        # ComfyUI IMAGE list, not a stacked tensor: independent crop sizes
        # and repeated framing entries must remain in exact selection order.
        if view_config is not None and not config["batch_uses_current_angle"]:
            cache={(selected["index"],selected["mirrored"]):image}
            batch_images=[]
            for entry in batch:
                view=select_batch_view(view_config,entry["azimuth"])
                key=(view["index"],view["mirrored"])
                if key not in cache:
                    cache[key]=batch_frame(character_views,view)
                batch_images.append(cache[key])
        elif masks is not None and not config["batch_uses_current_angle"]:
            cache = {(selected["view"], selected["mirrored"]): image}
            batch_images = []
            for entry in batch:
                view = select_view(masks, entry["azimuth"])
                key = (view["view"], view["mirrored"])
                if key not in cache:
                    cache[key] = crop_reference(character_sheet, view)
                batch_images.append(cache[key])
        else:
            # One item per prompt even when the source sheet is still pending.
            # With no selected angles, the list exactly matches single image.
            batch_images = [image for _ in batch]
        try:
            if character_views is not None:
                # Each preview corresponds to one tensor frame; the list
                # preserves exact order, never a resized contact sheet.
                ui["character_view_previews"]=[self.save_preview(character_views[i:i+1]) for i in range(count)]
            elif int(preview_image.shape[0]) > 0:
                ui["camera_preview"] = [self.save_preview(preview_image)]
        except Exception as exc:
            # Failure to display a thumbnail must not prevent prompt generation.
            LOGGER.warning("Valhalla camera preview unavailable: %s", exc)
            ui["camera_preview_error"] = [str(exc)]
        # A connected detector is an optional source, not a dependency.
        # UI state includes a stable signature so manual edits survive reruns.
        if pose_input is not None and detector_image is not None:
            try:
                source, label, frames = normalize_input(pose_input, detector_image)
                ui["pose_detection"] = [json.dumps({"source": source, "desired": desired_from_source(source),
                    "label": label, "frames": frames, "signature": input_signature(source,detector_image)}, ensure_ascii=False)]
                if pose_enabled and (pose_auto or not (pose_json or "").strip()):
                    pose_json = json.dumps(desired_from_source(source))
            except (ValueError, TypeError, OverflowError) as exc:
                ui["pose_detection_error"] = [str(exc)]
                if pose_auto:
                    pose_json = ""
                LOGGER.warning("Valhalla pose input: %s", exc)
        else:
            ui["pose_detection_disconnected"] = [True]
        # A physical pose angle may be outside the LoRA vocabulary. Keep
        # prompt resolution separate from the actual pose projection.
        pose_camera = {**config, "azimuth": float(azimuth) % 360, "elevation": max(-90, min(90, float(elevation)))} if pose_enabled else config
        if pose_enabled and config["batch_uses_current_angle"]:
            # An empty batch means a virtual Reset camera for the batch pose
            # branch only. Do not mutate the editor, locked Front, Desired
            # camera metadata, target XYZ rotation or single pose outputs.
            profile = PROFILES[lora_profile]
            home = profile.get("default_pose") or {
                "azimuth": 0, "elevation": 0, "framing": profile["default_framing"],
            }
            pose_batch = [{**home, "pivot": {"x": .5, "y": .5}}]
        else:
            pose_batch = batch
        active_pose = pose_enabled and "character_sheet_pending" not in ui and "character_views_pending" not in ui
        pose_result = pose_outputs(pose_json, active_pose, pose_camera, pose_batch, config["pivot"]["x"], config["pivot"]["y"])
        desired_prompt, batch_desired_prompts = pose_prompts(pose_json, active_pose, pose_camera, pose_batch)
        pose_image, pose_json_output, pose_kps, batch_pose_image = pose_result
        # 2D retains the selected LoRA profile; 3D uses the geometry-based
        # edit instruction, never a camera LoRA instruction as fallback.
        # If pose data are not yet ready, the 3D prompts are empty.
        output_prompt = desired_prompt if pose_enabled else config["prompt"]
        output_batch_prompts = batch_desired_prompts if pose_enabled else [entry["prompt"] for entry in batch]
        # The frontend exposes the selected concrete socket type; the server
        # advertises the two supported types using ComfyUI's union validation.
        return {"ui": ui, "result": (
            image, output_prompt, batch_images,
            output_batch_prompts, config["suggested_steps"],
            pose_image, pose_json_output if pose_data_format == "JSON" else pose_kps,
            batch_pose_image, desired_prompt, batch_desired_prompts,
        )}


class ValhallaCameraV2Compatibility(ValhallaMultiAngleCamera):
    """Old eight-port API contract for unmigrated workflows and API clients."""
    DEPRECATED = True
    RETURN_TYPES = ("IMAGE", "STRING", "STRING", "INT", "IMAGE", "STRING", "POSE_KEYPOINT", "IMAGE")
    RETURN_NAMES = ("image", "prompt", "batch_prompt", "suggested_steps", "pose_image", "pose_json", "pose_kps", "batch_pose_image")
    OUTPUT_IS_LIST = (False, False, True, False, False, False, False, True)

    @classmethod
    def INPUT_TYPES(cls):
        inputs = super().INPUT_TYPES()
        inputs["optional"].pop("pose_data_format", None)
        return inputs

    def compose(self, *args, **kwargs):
        # Keep the old types and port indices without rerendering the pose.
        kwargs["pose_data_format"] = "JSON"
        output = super().compose(*args, **kwargs)
        image, prompt, _, prompts, steps, pose_image, pose_json, pose_batch = output["result"][:8]
        output["result"] = (image, prompt, prompts, steps, pose_image, pose_json, json.loads(pose_json), pose_batch)
        return output

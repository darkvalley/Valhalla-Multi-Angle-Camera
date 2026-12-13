"""Valhalla Multi-Angle Camera for ComfyUI."""
from .node import ValhallaMultiAngleCamera, ValhallaCameraV2Compatibility

VERSION = "2.15.42"
NODE_ID = "ValhallaCameraNativeV3"
LEGACY_NODE_ID = "ValhallaMultiAngleCamera"

# The old frontend registered only for LEGACY_NODE_ID. New visible nodes use
# an isolated, stable identity so a cached/duplicate legacy script cannot
# claim their widgets or sizing callbacks. Keep the old API type executable.
class LegacyValhallaMultiAngleCamera(ValhallaCameraV2Compatibility):
    DEPRECATED = True
    DESCRIPTION = "Legacy workflow/API compatibility. Reopen the workflow with the current Valhalla frontend to migrate to the supported camera editor."

NODE_CLASS_MAPPINGS = {
    NODE_ID: ValhallaMultiAngleCamera,
    "ValhallaCameraNativeV2": ValhallaCameraV2Compatibility,
    LEGACY_NODE_ID: LegacyValhallaMultiAngleCamera,
}
NODE_DISPLAY_NAME_MAPPINGS = {
    NODE_ID: f"Valhalla Multi-Angle Camera · v{VERSION}",
    "ValhallaCameraNativeV2": "Valhalla Multi-Angle Camera (v2 compatibility)",
    LEGACY_NODE_ID: "Valhalla Multi-Angle Camera (Legacy compatibility)",
}
# Only this release's asset tree is exported. Older web/*.js files left by
# in-place upgrades are deliberately outside the mounted extension directory.
# The additional v21542 URL component cache-busts every frontend module.
WEB_DIRECTORY = "./frontend_21542"
__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]

# ComfyUI's native profile selector and the custom editor must use the same
# validated catalog snapshot. Do not fetch an independently chosen static JSON.
from .camera_profiles import PROFILE_CATALOG

try:
    from server import PromptServer
except ImportError:
    PromptServer = None  # Allow standalone profile/unit tests.

if PromptServer is not None and getattr(PromptServer, "instance", None) is not None:
    from aiohttp import web

    @PromptServer.instance.routes.get("/valhalla/multi-angle-camera/v21542/profiles")
    async def camera_profile_catalog(request):
        return web.json_response({**PROFILE_CATALOG, "node_version": VERSION, "node_type": NODE_ID, "frontend_entry": "v21542/valhalla_multi_angle.js"}, headers={"Cache-Control": "no-store"})

    from .pose_library import get_library, append_pose, update_pose, delete_pose, set_favorite
    import asyncio
    import logging

    @PromptServer.instance.routes.get("/valhalla/multi-angle-camera/v21542/pose-library")
    async def get_pose_library(request):
        try:
            data = await asyncio.to_thread(get_library)
            return web.json_response(data, headers={"Cache-Control": "no-store"})
        except Exception as exc:
            logging.getLogger(__name__).exception("Valhalla pose library read failed")
            return web.json_response({"error": str(exc)}, status=500)

    @PromptServer.instance.routes.post("/valhalla/multi-angle-camera/v21542/pose-library")
    async def store_pose_library(request):
        try:
            payload = await request.json()
            if not isinstance(payload, dict):
                raise ValueError("Expected a pose library record")
            action = payload.get("action", "append")
            if action == "append":
                record = await asyncio.to_thread(append_pose, payload, legacy=payload.get("legacy") is True)
            elif action in ("update", "delete", "favorite"):
                handler = {"update": update_pose, "delete": delete_pose, "favorite": set_favorite}[action]
                record = await asyncio.to_thread(handler, payload)
            else:
                raise ValueError("Unknown pose library action")
            return web.json_response(record, headers={"Cache-Control": "no-store"})
        except (ValueError, TypeError, KeyError) as exc:
            return web.json_response({"error": str(exc)}, status=400)
        except Exception as exc:
            logging.getLogger(__name__).exception("Valhalla pose library write failed")
            return web.json_response({"error": str(exc)}, status=500)

    @PromptServer.instance.routes.get("/valhalla/multi-angle-camera/v21542/editor-settings")
    async def editor_settings_get(request):
        from .editor_settings import load_settings
        try:return web.json_response(await asyncio.to_thread(load_settings),headers={"Cache-Control":"no-store"})
        except Exception as exc:return web.json_response({"error":str(exc)},status=500)

    @PromptServer.instance.routes.post("/valhalla/multi-angle-camera/v21542/editor-settings")
    async def editor_settings_post(request):
        from .editor_settings import save_settings
        try:
            if request.content_length and request.content_length>65536:raise ValueError("Editor settings too large")
            return web.json_response(await asyncio.to_thread(save_settings,await request.json()))
        except (ValueError,TypeError) as exc:return web.json_response({"error":str(exc)},status=400)
        except Exception as exc:return web.json_response({"error":str(exc)},status=500)

    # Serialize preview requests to keep CPU and memory bounded. This is
    # an on-demand image of the real batch output, not a second renderer.
    _preview_lock = asyncio.Lock()

    @PromptServer.instance.routes.post("/valhalla/multi-angle-camera/v21542/output-preview")
    async def output_preview(request):
        from .output_preview import preview_frame_details
        try:
            data=await request.json()
            async with _preview_lock:
                png,diag=await asyncio.to_thread(preview_frame_details,data)
            import json
            summary={k:diag.get(k) for k in ('projection','fov_deg','canvas','effective_world_elevation','foreground_bounds','depth_range','warnings')}
            return web.Response(body=png,content_type="image/png",headers={"Cache-Control":"no-store","X-Valhalla-Diagnostics":json.dumps(summary,ensure_ascii=True,separators=(",",":"))})
        except (ValueError,TypeError,KeyError,IndexError,OverflowError) as exc:
            return web.json_response({"error":str(exc)},status=400)
        except Exception as exc:
            logging.getLogger(__name__).exception("Valhalla output preview failed")
            return web.json_response({"error":str(exc)},status=500)

    @PromptServer.instance.routes.post("/valhalla/multi-angle-camera/v21542/batch-report")
    async def diagnostics_report(request):
        from .output_preview import batch_report
        try:
            data=await request.json()
            async with _preview_lock:
                report=await asyncio.to_thread(batch_report,data)
            return web.json_response(report,headers={"Cache-Control":"no-store"})
        except (ValueError,TypeError,KeyError,IndexError,OverflowError) as exc:
            return web.json_response({"error":str(exc)},status=400)
        except Exception as exc:
            logging.getLogger(__name__).exception("Valhalla batch report failed")
            return web.json_response({"error":str(exc)},status=500)

"""Valhalla Multi-Angle Camera for ComfyUI."""
from .node import ValhallaMultiAngleCamera

NODE_CLASS_MAPPINGS = {"ValhallaMultiAngleCamera": ValhallaMultiAngleCamera}
NODE_DISPLAY_NAME_MAPPINGS = {"ValhallaMultiAngleCamera": "Valhalla Multi-Angle Camera"}
WEB_DIRECTORY = "./web"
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

    @PromptServer.instance.routes.get("/valhalla/multi-angle-camera/profiles")
    async def camera_profile_catalog(request):
        return web.json_response(PROFILE_CATALOG, headers={"Cache-Control": "no-store"})

"""Portable four-to-six-view rectangular character-sheet masks, shared with the UI."""
import json
import math
from .sheet_facing import sample_profile_facing

VIEWS = ("front", "three_quarter", "side", "back")
OPTIONAL_VIEWS = ("opposite_side", "opposite_three_quarter")


def valid_mask(box):
    return (isinstance(box, (tuple, list)) and len(box) == 4
            and all(type(v) in (float, int) and 0 <= v <= 1 for v in box)
            and box[0] < box[2] and box[1] < box[3])


def explicit_masks_complete(raw):
    """Only real, stored required rectangles unlock sheet camera output."""
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except (ValueError, TypeError):
            return False
    saved = raw.get("masks") if isinstance(raw, dict) else None
    return isinstance(saved, dict) and all(valid_mask(saved.get(key)) for key in VIEWS)


def normalize_masks(raw=""):
    """Read workflow data; absent/invalid individual masks use equal columns."""
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except (ValueError, TypeError):
            raw = {}
    raw = raw if isinstance(raw, dict) else {}
    saved = raw.get("masks")
    saved = saved if isinstance(saved, dict) else {}
    masks = {}
    for i, key in enumerate(VIEWS):
        box = saved.get(key)
        if valid_mask(box):
            masks[key] = list(box)
        else:
            masks[key] = [i/4, 0, (i+1)/4, 1]
    # Missing optional masks remain absent: a v1 four-view workflow must
    # preserve its exact behavior rather than invent two additional crops.
    for key in OPTIONAL_VIEWS:
        box = saved.get(key)
        if valid_mask(box):
            masks[key] = list(box)
    return {"version": 2, "side": "left" if raw.get("side") == "left" else "right",
            "facing_mode": "manual" if raw.get("facing_mode") == "manual" else "auto",
            "mirror": raw.get("mirror") is not False, "masks": masks}


def select_view(config, azimuth):
    # Positive azimuth is the existing camera profile's right-view convention.
    direction = 1 if config["side"] == "right" else -1
    candidates = [("front", 0, False), ("back", 180, False),
                  ("three_quarter", 45*direction, False), ("side", 90*direction, False),
                  ("side", -90*direction, True), ("three_quarter", -45*direction, True)]
    name, angle, opposite = min(candidates, key=lambda x: abs((float(azimuth)-x[1]+180) % 360-180))
    if opposite:
        optional = "opposite_" + name
        if optional in config["masks"]:
            name, opposite = optional, False
    return {"view": name, "angle": angle % 360, "mirrored": opposite and config["mirror"],
            "opposite": opposite, "mask": config["masks"][name]}


def pixel_bounds(box, width, height):
    x0, y0, x1, y1 = box
    left = min(width-1, math.floor(x0*width + .5))
    top = min(height-1, math.floor(y0*height + .5))
    right = min(width, max(left+1, math.floor(x1*width + .5)))
    bottom = min(height, max(top+1, math.floor(y1*height + .5)))
    return left, top, right, bottom


def crop_reference(image, view):
    width, height = int(image.shape[2]), int(image.shape[1])
    if width < 1 or height < 1:
        raise ValueError("Character sheet must contain pixels")
    x0, y0, x1, y1 = pixel_bounds(view["mask"], width, height)
    crop = image[:, y0:y1, x0:x1, :]
    return crop.flip(2) if view["mirrored"] else crop


def resolve_sheet_facing(image, config):
    """An explicit manual assignment always wins; otherwise use actual profile."""
    if config.get("facing_mode") == "manual":
        return config, None
    bounds = pixel_bounds(config["masks"]["side"], int(image.shape[2]), int(image.shape[1]))
    detected = sample_profile_facing(image, bounds)
    if detected:
        return {**config, "side": detected["side"]}, detected
    return config, None

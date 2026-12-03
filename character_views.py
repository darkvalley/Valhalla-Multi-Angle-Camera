"""Explicit assignment of four/six tensor frames to absolute camera angles."""
import json

ANGLES = (0, 180, 45, 90, 270, 315)
NAMES = {0:"front",45:"three_quarter",90:"side",180:"back",270:"opposite_side",315:"opposite_three_quarter"}


def normalize_view_map(raw, count):
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except (ValueError, TypeError):
            raw = {}
    raw = raw if isinstance(raw, dict) else {}
    saved = raw.get("assignments")
    saved = saved if isinstance(saved, dict) else {}
    assignments, used = {}, set()
    # Do not silently restore a map for a different number of frames.
    if type(raw.get("count")) is int and raw["count"] == count and count in (4,6):
        for angle in ANGLES:
            idx = saved.get(str(angle))
            if type(idx) is int and 0 <= idx < count and idx not in used:
                assignments[str(angle)] = idx
                used.add(idx)
    return {"version":1,"count":count,"assignments":assignments,"mirror":raw.get("mirror") is not False}


def view_map_complete(raw, count):
    if count not in (4,6):
        return False
    m = normalize_view_map(raw,count)["assignments"]
    return (len(m)==count and "0" in m and "180" in m
            and any(a in m for a in ("45","315")) and any(a in m for a in ("90","270"))
            and (count==6 or (("45" in m) != ("315" in m) and ("90" in m) != ("270" in m))))


def select_batch_view(config, azimuth):
    # All six nominal viewpoints remain available; absent opposite
    # profiles use the chosen original photo, optionally mirrored.
    angle=min(ANGLES,key=lambda a:abs((float(azimuth)-a+180)%360-180))
    m=config["assignments"]
    opposite=str(angle) not in m
    source_angle=(360-angle)%360 if opposite else angle
    return {"view":NAMES[source_angle],"angle":angle,"index":m[str(source_angle)],
            "opposite":opposite,"mirrored":opposite and config["mirror"]}


def batch_frame(batch, view):
    idx=view["index"]
    frame=batch[idx:idx+1]
    return frame.flip(2) if view["mirrored"] else frame

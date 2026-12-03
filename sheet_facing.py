"""Conservative full-body profile silhouette check, matching sheet_facing.js.

Uses existing ComfyUI NumPy/Pillow dependencies; never downloads a model.
A missing or ambiguous observation preserves the configured side.
"""
import math
from collections import deque


def profile_facing_pixels(rgba):
    import numpy as np
    a = np.asarray(rgba, dtype=np.int16)
    if a.ndim != 3 or a.shape[-1] != 4:
        return None
    h, w, _ = a.shape
    if w < 16 or h < 64 or not .10 <= w / h <= .72:
        return None
    edge = max(1, int(w * .045))
    border = np.concatenate((a[:, :edge], a[:, -edge:]), axis=1).reshape(-1, 4)
    transparent = np.mean(border[:, 3] < 32) >= .8
    if transparent:
        fg = a[:, :, 3] >= 128
    else:
        opaque = border[border[:, 3] > 127]
        if not len(opaque):
            return None
        bg = np.median(opaque[:, :3], axis=0)
        if np.mean((border[:, 3] < 32) | (np.max(np.abs(border[:, :3] - bg), axis=1) <= 20)) < .72:
            return None
        fg = (a[:, :, 3] >= 128) & (np.max(np.abs(a[:, :, :3] - bg), axis=2) > 28)
    count = int(fg.sum())
    if not count:
        return None
    visited = np.zeros((h, w), dtype=bool)
    largest = []
    for y, x in np.argwhere(fg):
        y, x = int(y), int(x)
        if visited[y, x]:
            continue
        visited[y, x] = True
        queue = deque([(y, x)])
        group = []
        while queue:
            yy, xx = queue.popleft()
            group.append((yy, xx))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = yy + dy, xx + dx
                    if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        queue.append((ny, nx))
        if len(group) > len(largest):
            largest = group
    if not w*h*.10 <= len(largest) <= w*h*.80 or len(largest) < count*.75:
        return None
    points = np.asarray(largest)
    y0, x0 = points.min(axis=0)
    y1, x1 = points.max(axis=0)
    length = int(y1-y0+1)
    if length < h*.70 or length/(x1-x0+1) < 2.20:
        return None
    lo = np.full(h, np.inf)
    hi = np.full(h, -np.inf)
    np.minimum.at(lo, points[:, 0], points[:, 1])
    np.maximum.at(hi, points[:, 0], points[:, 1])

    def band(start, end):
        r = [y for y in range(int(y0), int(y1)+1) if start <= (y-y0)/(length-1) <= end and math.isfinite(lo[y])]
        return (lo[r], hi[r], hi[r]-lo[r]+1) if len(r) >= 3 else None
    head, neck, ankle, shoe = (band(a, b) for a, b in ((.055,.135),(.145,.195),(.84,.905),(.925,.985)))
    if any(v is None for v in (head, neck, ankle, shoe)):
        return None
    q, med = np.quantile, np.median
    hr, hl = q(head[1], .8)-med(neck[1]), med(neck[0])-q(head[0], .2)
    fr, fl = q(shoe[1], .85)-med(ankle[1]), med(ankle[0])-q(shoe[0], .15)
    hd, fd = hr-hl, fr-fl
    if (fd == 0 or np.sign(hd) != np.sign(fd) or abs(hd) < max(2,length*.017)
            or max(hr,hl) < max(1.5,length*.012) or abs(fd) < max(3,length*.035)
            or max(fr,fl) < max(3,length*.035) or med(shoe[2]) < med(ankle[2])*1.12):
        return None
    return {"side": "left" if fd > 0 else "right", "nose": "right" if fd > 0 else "left"}


def sample_profile_facing(image, bounds):
    """Sample only the mapped side rectangle of the first IMAGE frame."""
    try:
        import numpy as np
        from PIL import Image
        x0, y0, x1, y1 = bounds
        sw, sh = x1-x0, y1-y0
        h = min(sh, 192)
        w = math.floor(sw*h/sh+.5)
        if w < 16 or h < 64 or not .10 <= w/h <= .72:
            return None
        pixels = image[0, y0:y1, x0:x1, :].detach().cpu().float().numpy()
        a = (np.clip(np.nan_to_num(pixels), 0, 1)*255).round().astype(np.uint8)
        if a.shape[-1] == 1:
            a = a[..., 0]
        if a.ndim != 2 and a.shape[-1] not in (3, 4):
            return None
        sample = Image.fromarray(a).convert("RGBA").resize((w,h), Image.Resampling.NEAREST)
        return profile_facing_pixels(np.asarray(sample))
    except (AttributeError, TypeError, ValueError, IndexError, RuntimeError, ImportError):
        return None

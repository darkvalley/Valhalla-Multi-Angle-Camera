"""Camera translation relative to nominal orbit distance; Y down in pose space."""
import math
import json
HEIGHT_KEY="_valhalla_camera_height"

def normalize_height(value):
    if type(value) not in (int,float) or not math.isfinite(value) or not -.35<=value<=.35:
        raise ValueError("Camera height offset must be between -35% and +35% of nominal orbit radius")
    return float(value)

def read_height(raw):
    data=json.loads(raw or "{}")
    return normalize_height(data.get(HEIGHT_KEY,0)) if isinstance(data,dict) else 0.

def dot(a,b):return sum(x*y for x,y in zip(a,b))
def cross(a,b):return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(v):
    n=math.sqrt(dot(v,v));return tuple(x/n for x in v) if n>1e-9 else None

def shifted_basis(basis,height=0):
    """Translate camera along world up, re-aim at unchanged target.
    Return orthonormal basis and actual / nominal camera-target distance.
    Preserve original right direction as closely as possible (including roll).
    """
    height=normalize_height(height)
    if not height:return tuple(basis),1.
    z=(basis[6],basis[7]-height,basis[8]);factor=math.sqrt(dot(z,z));z=unit(z)
    r=basis[:3];d=dot(r,z);x=unit(tuple(a-d*b for a,b in zip(r,z)))
    if x is None:x=unit(cross(basis[3:6],z))
    y=cross(z,x)
    return (*x,*y,*z),factor

def effective_elevation(basis):return math.degrees(math.asin(max(-1,min(1,-basis[7]))))

def target_text(y):
    if y<.49:return "Aim at the higher part of the reference frame; preserve the target framing rather than recentering."
    if y>.51:return "Aim at the lower part of the reference frame; preserve the target framing rather than recentering."
    return ""

def height_text(height,elevation):
    if not height:return ""
    tilt=("looking upward from below" if elevation < -2 else "looking downward from above" if elevation > 2 else "looking approximately level")
    return f"The camera is {'raised' if height>0 else 'lowered'} relative to its nominal orbit, {tilt} (effective elevation {elevation:.0f} degrees). The aim point and physical pose remain fixed."

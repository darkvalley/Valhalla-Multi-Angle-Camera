"""Export-only pigment settings, independent from editor drawing colors."""
import math
MODES=("colored_combined", "neutral_combined", "volume_only", "skeleton_only")

def conditioning_options(options):
    mode=options.get("conditioning_mode", "colored_combined")
    if mode not in MODES: mode="colored_combined"
    opacity=options.get("skeleton_opacity",100)
    if type(opacity) not in (int,float) or not math.isfinite(opacity): opacity=100
    return mode, max(0.,min(100.,float(opacity)))/100.

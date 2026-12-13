"""Backend must recognize the same physical profile, even without the editor."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.sheet_facing import profile_facing_pixels, sample_profile_facing
from Valhalla_Multi_Angle_Camera.character_sheet import normalize_masks, resolve_sheet_facing, select_view
from Valhalla_Multi_Angle_Camera.node import ValhallaMultiAngleCamera
from Valhalla_Multi_Angle_Camera.camera_profiles import PROFILES

def profile(w=64,h=192,nose="right",feet=None,background="plain",cropped=False):
    """Same original synthetic test silhouette as the JavaScript fixture."""
    feet = feet or nose
    a = np.empty((h,w,4),dtype=np.uint8)
    a[:]=[240,223,198,0 if background=="transparent" else 255]
    if background=="clutter":
        y,x=np.indices((h,w))
        a[...,0]=(x*73+y*31)%256
        a[...,1]=(x*21+y*95)%256
        a[...,2]=(x*9+y*17)%256
    ranges=np.asarray([[0,.38,.64],[.03,.30,.70],[.06,.28,.76],[.105,.28,.78],[.135,.29,.72],
        [.15,.31,.52],[.19,.28,.53],[.25,.25,.70],[.37,.28,.65],[.46,.25,.68],
        [.60,.31,.60],[.70,.34,.52],[.80,.34,.50],[.89,.36,.48],[.915,.36,.49],
        [.94,.35,.72],[.97,.34,.76],[1,.36,.71]])
    for y in range(h):
        t=(y/h-.03)/.94
        if not 0<=t<=1 or cropped and t>.9: continue
        l,r=[np.interp(t,ranges[:,0],ranges[:,i]) for i in (1,2)]
        if (feet if t>.91 else nose)=="left":l,r=1-r,1-l
        a[y,(np.arange(w)/w>=l)&(np.arange(w)/w<=r)]=[80,70,55,255]
    return a

class Tensor:
    # ComfyUI BHWC float tensor protocol. Stays CPU-only for tests.
    def __init__(self,a):self.data=np.asarray(a);self.shape=self.data.shape
    def __getitem__(self,key):return Tensor(self.data[key])
    def detach(self):return self
    def cpu(self):return self
    def float(self):return self
    def numpy(self):return self.data
    def flip(self,dim):return Tensor(np.flip(self.data,axis=dim))

class AutoFacingTests(unittest.TestCase):
    def test_silhouette_both_directions_tolerates_clear_background(self):
        for w,h in [(48,144),(64,192),(83,192)]:
            for nose in ("left","right"):
                self.assertEqual(profile_facing_pixels(profile(w,h,nose)),{"side":"right" if nose=="left" else "left","nose":nose})
        self.assertEqual(profile_facing_pixels(profile(background="transparent")),{"side":"left","nose":"right"})

    def test_abstain_on_ambiguous_clutter_and_cropped(self):
        for opt in ({"feet":"left"},{"background":"clutter"},{"cropped":True}):
            self.assertIsNone(profile_facing_pixels(profile(**opt)))
        self.assertIsNone(profile_facing_pixels(np.zeros((192,64,4),dtype=np.uint8)))

    @patch("Valhalla_Multi_Angle_Camera.node.pose_outputs",return_value=("pose","json","kps","batch",["json"],"volume","combined"))
    def test_headless_compose_corrects_wrong_side_before_crop_and_batch(self, _pose):
        pixels=profile()
        # Four independently mapped full-height cards. Third is a known
        # right-facing original profile, NOT the legacy left-facing label.
        cards=[np.full_like(pixels, c) for c in (61,141)] + [pixels,np.full_like(pixels,201)]
        sheet=Tensor(np.concatenate(cards,axis=1)[None,:,:,:]/255)
        cfg=normalize_masks({"side":"right"})
        self.assertEqual(cfg["facing_mode"],"auto")
        resolved,facing=resolve_sheet_facing(sheet,cfg)
        self.assertEqual(facing,{"side":"left","nose":"right"})
        self.assertEqual(resolved["side"],"left")
        self.assertEqual(cfg["side"],"right","do not mutate request")
        self.assertEqual(resolved["masks"],cfg["masks"])
        p=next(iter(PROFILES.values()))
        batch=json.dumps({p["id"]:[{"azimuth":a,"elevation":0,"framing":"normal"} for a in (90,270,0)]})
        camera=ValhallaMultiAngleCamera()
        camera.save_preview=lambda image:{}
        result=camera._compose_full(character_sheet=sheet,character_masks=json.dumps(cfg),azimuth=270,batch_angles=batch)
        selected=json.loads(result["ui"]["character_sheet_view"][0])
        self.assertFalse(selected["mirrored"])
        expected=sheet.data[:,:,128:192,:]
        np.testing.assert_array_equal(result["result"][0].data,expected)
        np.testing.assert_array_equal(result["result"][2][0].data,expected[:,:,::-1,:])
        np.testing.assert_array_equal(result["result"][2][1].data,expected)
        np.testing.assert_array_equal(result["result"][2][2].data,sheet.data[:,:,:64,:])
        self.assertEqual(json.loads(result["ui"]["character_sheet_facing"][0]),facing)
        manual={**cfg,"facing_mode":"manual"}
        chosen,detected=resolve_sheet_facing(sheet,manual)
        self.assertIsNone(detected)
        self.assertEqual(chosen,manual)
        out=camera._compose_full(character_sheet=sheet,character_masks=json.dumps(manual),azimuth=270)
        self.assertTrue(json.loads(out["ui"]["character_sheet_view"][0])["mirrored"])
        np.testing.assert_array_equal(out["result"][0].data,expected[:,:,::-1,:])

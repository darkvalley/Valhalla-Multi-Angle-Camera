import copy
import json
import math
import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from Valhalla_Multi_Angle_Camera.pose_description import describe_pose,transfer_prompt,pose_prompts,_depth_order,_hand_depth_cues
from Valhalla_Multi_Angle_Camera.pose_core import parse_pose,resolve_target_camera

def standing():
    # Real XYZ landmark convention: X image right, Y down, Z toward front.
    xyz=[(384,100,35),(384,160,0),(300,180,0),(290,270,0),(280,350,0),
         (468,180,0),(478,270,0),(488,350,0),(340,390,0),(330,520,0),(325,660,0),
         (428,390,0),(438,520,0),(443,660,0),(370,90,25),(398,90,25),(350,105,-5),(418,105,-5)]
    return {"canvas_width":768,"canvas_height":768,"people":[{"pose_keypoints_2d":[v for x,y,z in xyz for v in (x,y,1)]}],
            "valhalla_pose":{"version":1,"depths":[[z for x,y,z in xyz]]}}

class DescriptionTests(unittest.TestCase):
    def test_view_and_gaze_flip(self):
        p=standing()
        a=describe_pose(p,0,0);b=describe_pose(p,180,0);c=describe_pose(p,90,0);d=describe_pose(p,270,0)
        self.assertIn("front view",a);self.assertIn("rear view",b)
        self.assertIn("face is oriented toward the camera",a)
        self.assertIn("face is oriented away from the camera",b)
        self.assertIn("face is oriented toward the left of the image",c)
        self.assertIn("face is oriented toward the right of the image",d)
    def test_head_turn_separate_from_body(self):
        p=standing()
        # head turns relative to upright torso
        b=p["people"][0]["pose_keypoints_2d"]; z=p["valhalla_pose"]["depths"][0]
        for j in (0,14,15,16,17):
            x=b[3*j]-384;oldz=z[j];b[3*j]=384+oldz;z[j]=-x
        s=describe_pose(p)
        self.assertIn("front view",s)
        self.assertIn("face is oriented toward the right of the image",s)
    def test_pupils(self):
        p=standing(); face=[(0,0,0)]*70
        for start,pupil,x in ((36,68,370),(42,69,398)):
            for i,(dx,dy) in enumerate([(-10,0),(-5,-4),(5,-4),(10,0),(5,4),(-5,4)]):
                face[start+i]=(x+dx,90+dy,1)
            face[pupil]=(x+5,90,1)
        p["people"][0]["face_keypoints_2d"]=[v for q in face for v in q]
        self.assertIn("eyes glance toward the right of the image",describe_pose(p))
        self.assertNotIn("eyes glance",describe_pose(p,180))
        self.assertIn("face is oriented away from the camera",describe_pose(p,180))
    def test_camera_and_batch_match(self):
        p=standing();p["valhalla_pose"]["target_camera"]={"view":"orbit","azimuth":270,"elevation":0}
        raw=json.dumps(p); current={"azimuth":90,"elevation":0}
        single,batch=pose_prompts(raw,True,current,[current])
        self.assertEqual(single,batch[0]);self.assertEqual(single,transfer_prompt(raw,270,0))
        single,batch=pose_prompts(raw,True,current,[dict(current),{"azimuth":180,"elevation":0}])
        self.assertEqual(batch,[transfer_prompt(raw,90,0),transfer_prompt(raw,180,0)])
        self.assertEqual(pose_prompts(raw,False,current,[current]),("",[""]))
    def test_rotation_and_missing_depth(self):
        p=standing();p["valhalla_pose"]["rotation"]=[0,0,1,0,1,0,-1,0,0]
        self.assertIn("face is oriented toward the right of the image",describe_pose(p))
        p["valhalla_pose"].pop("rotation");p["valhalla_pose"].pop("depths")
        self.assertNotIn("face is oriented toward the camera",describe_pose(p))
        p["people"][0]["pose_keypoints_2d"]=[0,0,0]*18
        self.assertIn("Follow the visible pose template",describe_pose(p))
    def test_single_identity_only_and_no_duplicate(self):
        p=standing()
        prompt=transfer_prompt(p)
        self.assertTrue(prompt.startswith("Edit the character in <image2> so the body takes the exact pose"))
        self.assertIn("Preserve the character's identity, appearance and illustration style from <image2>",prompt)
        self.assertIn("Use <image1> only for body pose, joint placement",prompt)
        self.assertIn("Use <image3>, if provided, as the anatomical proportion reference",prompt)
        self.assertIn("Allow nearer body parts to conceal more distant body parts.",prompt)
        self.assertIn("One continuous full-body illustration of a single person",prompt)
        self.assertNotIn("No duplicate",prompt)
        self.assertEqual(len(prompt.split("\n\n")),11)
        self.assertLess(len(prompt.split()),500)
        for word in ("clothing", "footwear", "hair"):
            self.assertIn(word,prompt.split("\n\n")[2])
        self.assertNotIn("blonde",prompt.lower())
        self.assertIn("face is oriented toward the camera",prompt)
        pair=copy.deepcopy(p)
        pair["people"].append(copy.deepcopy(pair["people"][0]))
        self.assertIn("Render exactly 2 distinct people",transfer_prompt(pair))
        self.assertNotIn("exactly one person",transfer_prompt(pair).lower())
    def test_supine_and_prone(self):
        p=standing()
        # Rotate the whole subject onto their back, then front.
        for sign,expected in ((1,"lying on their back"),(-1,"lying face down")):
            q=copy.deepcopy(p)
            b=q["people"][0]["pose_keypoints_2d"]
            z=q["valhalla_pose"]["depths"][0]
            for j in range(18):
                y=b[3*j+1]-384
                b[3*j+1]=384-sign*z[j]
                z[j]=sign*y
            self.assertIn(expected,describe_pose(q,0,45))

    def test_compact_supine_template_and_camera_reset(self):
        data=json.loads((Path(__file__).resolve().parents[1]/"pose_library_presets.json").read_text())
        p=next(x["pose"] for x in data if x["key"]=="lying-bent")
        a=transfer_prompt(p,0,45)
        b=transfer_prompt(p,0,0)
        self.assertIn("chest facing upward",a)
        self.assertIn("Support contact is unspecified",a)
        self.assertNotIn("supported by the ground",a)
        self.assertIn("Both knees are raised relative to the pelvis",a)
        self.assertIn("elevated oblique angle",a)
        self.assertIn("level angle",b)
        self.assertEqual(a.split("\n\n")[4],b.split("\n\n")[4])
        self.assertNotEqual(a,b)
        self.assertNotIn("blonde",a)
        self.assertNotIn("woman",a)
        self.assertLess(len(a.split()),850)
        current={"azimuth":0,"elevation":45}
        reset={"azimuth":0,"elevation":0,"pivot":{"x":.5,"y":.5}}
        p["valhalla_pose"]["target_camera"]={"view":"orbit","azimuth":0,"elevation":45}
        one,batch=pose_prompts(json.dumps(p),True,current,[reset])
        self.assertEqual(one,a)
        self.assertEqual(batch,[b])
    def test_compact_pose_specificity(self):
        data={x["key"]:x["pose"] for x in json.loads((Path(__file__).resolve().parents[1]/"pose_library_presets.json").read_text())}
        for key,phrase in (("standing","torso remains nearly vertical"),("kneeling","knee remains bent"),
                           ("original-crawl","chest facing downward"),("original-side-sleep","horizontal and side-facing"),
                           ("original-supine","Both legs are nearly extended")):
            with self.subTest(key=key):
                prompt=transfer_prompt(data[key],0,0)
                self.assertIn(phrase,prompt)
                self.assertIn("Support contact is unspecified",prompt)
                self.assertNotIn("supported by the ground",prompt)
        self.assertIn("The chest is viewed from its front aspect",transfer_prompt(data["standing"],0,0))
        self.assertIn("The chest is viewed from its back aspect",transfer_prompt(data["standing"],180,0))
        self.assertIn("almost straight down",transfer_prompt(data["standing"],0,90))
    def test_compact_rotation_changes_body_description(self):
        p=standing()
        p["valhalla_pose"]["rotation"]=[1,0,0,0,0,-1,0,1,0]
        self.assertIn("chest facing upward",transfer_prompt(p,0,0))
        # A camera transform must not alter inferred world-space contacts.
        self.assertEqual(transfer_prompt(p,0,0).split("\n\n")[4],transfer_prompt(p,90,45).split("\n\n")[4])

    def test_six_distinct_lying_camera_prompts_and_rotated_pose(self):
        data=json.loads((Path(__file__).resolve().parents[1]/"pose_library_presets.json").read_text())
        p=next(x["pose"] for x in data if x["key"]=="lying-bent")
        angles=[0,60,120,180,240,300]
        views=[transfer_prompt(p,a,0).split("\n\n")[6] for a in angles]
        self.assertEqual(len(set(views)),6)
        self.assertIn("from the foot end",views[0])
        self.assertIn("feet are nearer",views[0])
        self.assertIn("anatomical left side, about 30 degrees toward the foot end",views[1])
        self.assertIn("head is on the right",views[1])
        self.assertIn("anatomical left side, about 30 degrees toward the head end",views[2])
        self.assertIn("from the head end",views[3])
        self.assertIn("head is nearer",views[3])
        self.assertIn("From nearest to farthest",views[0])
        self.assertIn("From nearest to farthest",views[3])
        self.assertIn("feet",views[0].split("viewing direction: ")[1].split(",")[0])
        self.assertIn("head",views[3].split("viewing direction: ")[1].split(",")[0])
        self.assertTrue(all("looking parallel to the ground" in v for v in views))
        self.assertNotIn("looking parallel to the ground",transfer_prompt(p,0,30))
        self.assertIn("anatomical right side, about 30 degrees toward the head end",views[4])
        self.assertIn("head is on the left",views[4])
        self.assertIn("anatomical right side, about 30 degrees toward the foot end",views[5])
        # Rotating the pose itself moves the anatomical bearing, not just
        # the editor camera, reproducing the user's former duplicate case.
        c=math.cos(math.radians(30));v=math.sin(math.radians(30))
        p["valhalla_pose"]["rotation"]=[c,0,v,0,1,0,-v,0,c]
        for el in (0,30):
            prompts=[transfer_prompt(p,a,el) for a in angles]
            self.assertEqual(len(set(x.split("\n\n")[6] for x in prompts)),6)
            self.assertEqual(len(set(x.split("\n\n")[4] for x in prompts)),1)
        batch=[{"azimuth":a,"elevation":0} for a in angles]
        current={"azimuth":0,"elevation":0}
        _,outputs=pose_prompts(json.dumps(p),True,current,batch)
        self.assertEqual(outputs,[transfer_prompt(p,a,0) for a in angles])
    def test_spatial_arms_and_no_invented_depth(self):
        p=standing()
        # Bent right arm with raised forearm. The screen direction flips
        # for the opposite camera, but the anatomical label stays right.
        b=p["people"][0]["pose_keypoints_2d"]
        b[9:12]=[220,230,1];b[12:15]=[160,150,1]
        a=transfer_prompt(p,0,0).split("\n\n")[5]
        c=transfer_prompt(p,180,0).split("\n\n")[5]
        self.assertIn("The right elbow is",a)
        self.assertIn("The right elbow is",c)
        self.assertNotEqual(a,c)
        p["valhalla_pose"].pop("depths")
        view=transfer_prompt(p,0,0).split("\n\n")[6]
        self.assertNotIn("nearer the camera",view)
        self.assertNotIn("From nearest to farthest",view)
        self.assertNotIn("anatomical left side",view)

    def test_depth_sort_tracks_landmarks_not_hardcoded_body_order(self):
        q=[None]*18
        q[16]=q[17]=(0,0,10)
        q[2]=q[5]=(0,0,20)
        q[8]=q[11]=(0,0,40)
        q[9]=(0,0,90);q[12]=(0,0,5)
        q[10]=q[13]=(0,0,60)
        order=_depth_order(q,100,True)
        self.assertTrue(order.split("viewing direction: ")[1].startswith("right knee"))
        self.assertIn("left knee",order)
        self.assertLess(order.index("feet"),order.index("pelvis"))
        self.assertEqual(_depth_order(q,100,False),"")
        q[4]=(0,0,130)
        self.assertIn("The right hand is closer to the camera than the right knee, with space between them.",_hand_depth_cues(q,100,True))
        self.assertEqual(_hand_depth_cues(q,100,False),[])
        q[4]=(0,0,91)
        self.assertNotIn("The right hand is closer to the camera than the right knee, with space between them.",_hand_depth_cues(q,100,True))

    def test_all_library_entries(self):
        data=json.loads((Path(__file__).resolve().parents[1]/"pose_library_presets.json").read_text())
        for record in data:
            with self.subTest(pose=record["key"]):
                prompt=transfer_prompt(record["pose"],70,5)
                self.assertIn("<image1>",prompt);self.assertIn("<image2>",prompt)
                self.assertNotIn("nan",prompt.lower().split())
    def test_kneeling_preset(self):
        data=json.loads((Path(__file__).resolve().parents[1]/"pose_library_presets.json").read_text())
        p=next(x["pose"] for x in data if x["key"]=="kneeling")
        self.assertIn("kneeling",describe_pose(p,90,0))

if __name__=="__main__":unittest.main()

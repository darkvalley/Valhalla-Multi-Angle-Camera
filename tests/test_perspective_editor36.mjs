import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {normalizePose,presetPose,projectPose,moveProjectedPoint,pointDepth,BODY,posePoint} from '../frontend_21542/v21542/pose_core.js';
import {projectionGeometry,relativeCameraBasis,screenPoint,rotateTarget} from '../frontend_21542/v21542/pose_rotation.js';
import {anatomyIssues,volumeSnapshot} from '../frontend_21542/v21542/pose_constraints.js';
import {sketchGeometry} from '../frontend_21542/v21542/pose_sketch.js';
import {addFreePoint,moveFreePoint,connectPoints,graphRow} from '../frontend_21542/v21542/pose_graph.js';
import {translateSelection,selectionId} from '../frontend_21542/v21542/pose_selection.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const lib=JSON.parse(readFileSync(new URL('../pose_library_presets.json',import.meta.url),'utf8'));
const cases=[];
// Every shipped pose, with a different viewing configuration. No renderer
// is called here: this measures exact 3D geometry and projection parity.
for(let i=0;i<lib.length;i++){
  const p=normalizePose(lib[i].pose);p.valhalla_pose.anatomy_options={projection_mode:'perspective',fov:20+i%13*5,widths:p.people.map((_,j)=>75+(i+j)%20*5)};
  const az=i*37%360,el=[-90,-60,-20,0,20,60,90][i%7],px=.4+(i%3)*.1,py=.45+(i%2)*.1;
  const basis=i%3===0?relativeCameraBasis({azimuth:325,elevation:-50,mode:'orbit',roll:17},az,el):null;
  cases.push({pose:p,az,el,px,py,basis});
}
const sample=normalizePose(lib.find(x=>x.key==='original-glamour-21').pose);
sample.valhalla_pose.anatomy_options={projection_mode:'perspective',fov:55,widths:[120]};
const q=rotateTarget(sample,0,0,15,20,30);q.valhalla_pose.anatomy_options.volume_reference=volumeSnapshot(q);q.valhalla_pose.anatomy_options.locked_widths=[120];
// Add a non-trivial edit after locking radii, but no topology change.
q.people[0][BODY][7*3]+=3;
for(const [az,el] of [[0,0],[90,30],[180,60],[270,-30],[0,90]])cases.push({pose:q,az,el,px:.5,py:.5,basis:relativeCameraBasis({azimuth:325,elevation:-50,mode:'orbit',roll:20},az,el)});
const r=normalizePose(presetPose('standing'));r.valhalla_pose.anatomy_options={projection_mode:'perspective',fov:60};
const id=addFreePoint(r,0,r.canvas_width/2,r.canvas_height/2+12);connectPoints(r,0,'custom:'+id,BODY+':4');connectPoints(r,0,'custom:'+id,BODY+':3');cases.push({pose:r,az:90,el:30,px:.5,py:.5,basis:null});
const results=[];
for(const c of cases){
  const {pose,az,el,px,py,basis}=c, cameraHeight=[-.35,0,.35][results.length%3],g=projectionGeometry(pose,az,el,px,py,basis,{perspective:true,cameraHeight});
  assert.ok(g.focal>0&&g.distance>0);
  const result=projectPose(pose,az,el,px,py,g);
  results.push({pose,az,el,px,py,basis,cameraHeight,g:{width:g.width,height:g.height,scale:g.scale,focal:g.focal,distance:g.distance},projected:result,angles:anatomyIssues(pose).filter(x=>x.kind).map(x=>[x.pi+1,x.kind,x.joints,x.angle_deg])});
}
const py=`import sys,json,math,os\nsys.path.insert(0,os.path.dirname(os.getcwd()))\nfrom Valhalla_Multi_Angle_Camera.pose_core import parse_pose,project_pose\nfrom Valhalla_Multi_Angle_Camera.anatomical_renderer import geometry_from_pose\nfrom Valhalla_Multi_Angle_Camera.anatomy_validation import validate_anatomy\nframes=json.load(sys.stdin);largest=0;bad=[]\nfor i,t in enumerate(frames):\n p=parse_pose(t['pose']);o=t['pose']['valhalla_pose']['anatomy_options'];m=geometry_from_pose(p,o);j=project_pose(p,t['az'],t['el'],t['px'],t['py'],include_depth=True,view_basis=t['basis'],anatomical_geometry=m,perspective_fov=o['fov'],camera_height=t['cameraHeight']);g=j['valhalla_camera_depth']['projection'];f=t['g'];err=max(abs(g['scale']-f['scale']),abs(g['focal_px']-f['focal']),abs(g['distance']-f['distance']));largest=max(largest,err)\n if err>1e-6 or j['canvas_width']!=f['width'] or j['canvas_height']!=f['height']:bad.append([i,'camera',err,j['canvas_width'],f['width']]);continue\n for a,b in zip(j['people'],t['projected']['people']):\n  for key in ('pose_keypoints_2d','face_keypoints_2d','hand_left_keypoints_2d','hand_right_keypoints_2d','foot_left_keypoints_2d','foot_right_keypoints_2d'):\n   x,y=a.get(key) or [],b.get(key) or [];err=max([abs(v-w) for v,w in zip(x,y)] or [0]);largest=max(largest,err)\n   if len(x)!=len(y) or err>2e-5:bad.append([i,key,err]);break\n  if json.loads(json.dumps(a.get('valhalla_custom')))!=b.get('valhalla_custom'):bad.append([i,'custom'])\n angles=[[v['person'],v['kind'],v['joints'],v['angle_deg']] for v in validate_anatomy(p) if 'kind' in v];other=t['angles']\n if len(angles)!=len(other) or any(x[:3]!=y[:3] or abs(x[3]-y[3])>1e-6 for x,y in zip(angles,other)):bad.append([i,'anatomy',angles,other])\nprint(json.dumps({'count':len(frames),'max_error':largest,'bad':bad[:30],'bad_count':len(bad)}))`;
const proc=spawnSync('python',['-c',py],{cwd:root,input:JSON.stringify(results),encoding:'utf8',maxBuffer:10*1024*1024,timeout:60000});assert.equal(proc.status,0,proc.stderr);const summary=JSON.parse(proc.stdout);console.log(summary);assert.equal(summary.bad_count,0);
// Inverse drag uses the selected point depth. The perspective frame is held
// constant during a gesture; physical XYZ is the only mutable state.
const move=normalizePose(presetPose('standing'));move.valhalla_pose.anatomy_options={projection_mode:'perspective',fov:55};
const g=projectionGeometry(move,80,20,.5,.5,null,{perspective:true});
const getPoint=(pose,j)=>screenPoint(g,...posePoint(pose.people[0],j).slice(0,2),pointDepth(pose,0,BODY,j));
let before=getPoint(move,3);moveProjectedPoint(move,0,BODY,3,7,-4,80,20,g);let after=getPoint(move,3);assert.ok(Math.abs(after[0]-before[0]-7)<1e-6);assert.ok(Math.abs(after[1]-before[1]+4)<1e-6);
const free=addFreePoint(move,0,g.width/2+10,g.height/2-20,80,20,.5,.5,false,g);const xy=()=>{const p=graphRow(move,0).points.find(x=>x.id===free);return screenPoint(g,p.x,p.y,p.z);};before=xy();moveFreePoint(move,0,free,4,8,80,20,false,g);after=xy();assert.ok(Math.abs(after[0]-before[0]-4)<1e-6);assert.ok(Math.abs(after[1]-before[1]-8)<1e-6);
before=getPoint(move,3);const sel=[selectionId(0,BODY,3),selectionId(0,BODY,4)];translateSelection(move,sel,3,2,g,{anchor:sel[0]});after=getPoint(move,3);assert.ok(Math.abs(after[0]-before[0]-3)<1e-6);assert.ok(Math.abs(after[1]-before[1]-2)<1e-6);
const geo=sketchGeometry(move,g,{x:0,y:0,sx:1,sy:1},{});assert.ok(geo.shapes.length>10&&geo.shapes.every(shape=>shape.every(p=>p.every(Number.isFinite))));
const o=projectionGeometry(move,80,20,.5,.5);assert.equal(o.focal,undefined,'Current/source projection remains orthographic');
console.log('PASS: perspective outline, exact projection parity, selected-depth inverse drag, rigid group translation, canonical warnings');

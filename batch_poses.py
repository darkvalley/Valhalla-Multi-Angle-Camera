"""Ordered library-pose batch planning. No writes or edits to saved poses."""
import copy
import hashlib
import json
from .pose_library import get_library
from .pose_core import parse_pose, resolve_batch_facing

KEY = '_valhalla_batch_poses'
MAX_FRAMES = 512
# Only generation-wide settings are inherited. Geometry, contacts and captured
# bone/volume measurements belong to the selected library record.
SHARED = ('projection_mode', 'fov', 'batch_gaze', 'conditioning_mode', 'skeleton_opacity', 'shading')


def selections(batch_angles):
    try: data = json.loads(batch_angles or '{}')
    except (ValueError,TypeError): return []  # legacy camera-only recovery
    if not isinstance(data, dict): return []
    rows = data.get(KEY, [])
    if not isinstance(rows, list) or len(rows) > 512:
        raise ValueError('Invalid batch pose selection (maximum 512 poses).')
    seen = set()
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get('id'), str) or not row['id'] or len(row['id']) > 120 or row['id'] in seen:
            raise ValueError('Invalid or duplicate batch pose ID. Reselect poses in Batch.')
        seen.add(row['id'])
    return rows


def selected_records(batch_angles):
    rows = selections(batch_angles)
    if not rows:
        return []
    library = get_library()
    records = {r['id']: r for r in [*library.get('presets', []), *library.get('poses', [])]}
    result = []
    for row in rows:
        if row['id'] not in records:
            raise ValueError(f"Batch pose '{row.get('name') or row['id']}' no longer exists in the Pose Library. Remove or replace it in Batch poses.")
        result.append(records[row['id']])
    return result


def fingerprint(batch_angles):
    records = selected_records(batch_angles)
    return hashlib.sha256(json.dumps(records, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest() if records else ''


def pose_plan(raw, batch_angles, camera_count):
    """Return (raw pose, record or None) in pose-first order. Settings shared
    from the active Desired; stored geometry and metadata are never mutated."""
    records = selected_records(batch_angles)
    if not records:
        return [(raw, None)]
    if len(records) * camera_count > MAX_FRAMES:
        raise ValueError(f'Batch poses would create {len(records)*camera_count} frames. Maximum is {MAX_FRAMES}; reduce poses or camera angles.')
    if not raw or not raw.strip():
        raise ValueError('Enable 3D reference and keep a valid Desired pose for the shared camera settings.')
    active = json.loads(raw)
    if isinstance(active,list):active=active[0]
    meta = active.get('valhalla_pose', {})
    settings = meta.get('anatomy_options', {}) or {}
    facing = resolve_batch_facing(raw)
    plan=[]
    for record in records:
        pose = copy.deepcopy(record['pose'])
        pm = pose.setdefault('valhalla_pose', {})
        pm['name'] = record['name']
        # Reference-camera session and saved facing are not per-pose batch settings.
        for key in ('target_camera','reference_frame','batch_facing'):
            pm.pop(key, None)
        if facing is not None:pm['batch_facing']=copy.deepcopy(facing)
        options = pm.setdefault('anatomy_options', {})
        for key in SHARED:
            options.pop(key,None)
            if key in settings:options[key]=copy.deepcopy(settings[key])
        encoded=json.dumps(pose,ensure_ascii=False,separators=(',',':'))
        if not parse_pose(encoded)[2]:raise ValueError(f"Batch pose '{record['name']}' has no people.")
        plan.append((encoded,record))
    return plan


def annotate(payload, record, pose_index, camera_index, frame_index):
    if record is None:return payload
    diag=payload.setdefault('valhalla_batch_diagnostics', {})
    diag.update(pose_id=record['id'],pose_name=record['name'],pose_index=pose_index,camera_index=camera_index,frame_index=frame_index)
    return payload

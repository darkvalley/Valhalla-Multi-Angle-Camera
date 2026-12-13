"""Installation-wide, whitelisted editor appearance defaults."""
import json, math, threading, re, os, tempfile
from pathlib import Path
_LOCK=threading.RLock()
BOOL=('axes','grid','labels','frustum','mirror','poseSnap','sketch','depthShading','hiddenOrbit','hiddenFront','hiddenDesired','anatomyValidation','orbitLocked')
RANGES={'backOpacity':(0,1),'orbitSensitivity':(0,100),'posePointScale':(.25,4),'sketchCharacter':(0,15),'orbitZoom':(.1,20),'lookZoom':(.1,20)}
def settings_path():
    import folder_paths
    return Path(folder_paths.get_user_directory())/'valhalla'/'editor_settings.json'
def clean_view(view):
    if not isinstance(view,dict): raise ValueError('Expected editor view settings')
    out={k:view[k] for k in BOOL if type(view.get(k)) is bool}
    for k,(lo,hi) in RANGES.items():
        v=view.get(k)
        if type(v) in (int,float) and math.isfinite(v):out[k]=max(lo,min(hi,v))
    profiles=view.get('sketchProfiles')
    if isinstance(profiles,dict):
        out['sketchProfiles']={}
        for k,v in profiles.items():
            if k not in map(str,range(16)) or not isinstance(v,dict):continue
            p={}; c=v.get('color'); w=v.get('width')
            if isinstance(c,str) and re.fullmatch(r'#[0-9a-fA-F]{6}',c):p['color']=c.lower()
            if type(w) in (int,float) and math.isfinite(w):p['width']=max(75,min(170,w))
            out['sketchProfiles'][k]=p
    if view.get('batchGaze') in ('legacy','camera','freeze'):out['batchGaze']=view['batchGaze']
    gen=view.get('generationDefaults')
    if isinstance(gen,dict):
        d={}
        profile=gen.get('profile')
        if isinstance(profile,str) and len(profile)<=200:d['profile']=profile
        for key,lo,hi in [('steps',0,10000),('fov',20,80),('roll',-180,180)]:
            v=gen.get(key)
            if type(v) in (int,float) and math.isfinite(v):d[key]=int(max(lo,min(hi,v))) if key=='steps' else max(lo,min(hi,v))
        for key,choices in [('projection',('orthographic','perspective')),('gaze',('legacy','camera','freeze')),('orbit',('orbit','fixed'))]:
            if gen.get(key) in choices:d[key]=gen[key]
        if d:out['generationDefaults']=d
    return out
def load_settings():
    with _LOCK:
        p=settings_path()
        if not p.exists():return {}
        if p.stat().st_size>65536:raise ValueError('Editor settings file too large')
        data=json.loads(p.read_text(encoding='utf-8'))
        if data.get('schema_version')!=1:raise ValueError('Invalid editor settings schema')
        return clean_view(data['view'])
def save_settings(view):
    view=clean_view(view)
    with _LOCK:
        p=settings_path();p.parent.mkdir(parents=True,exist_ok=True)
        fd,tmp=tempfile.mkstemp(prefix='.editor-settings-',dir=p.parent)
        try:
            with os.fdopen(fd,'w',encoding='utf-8') as s:
                json.dump({'schema_version':1,'view':view},s,indent=2);s.flush();os.fsync(s.fileno())
            os.replace(tmp,p)
        finally:
            if os.path.exists(tmp):os.unlink(tmp)
    return view

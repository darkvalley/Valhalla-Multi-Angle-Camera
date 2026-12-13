"""Optional real Chromium smoke test with mock ComfyUI host and real Python preview.
Run separately: python tests/test_p1_browser.py
"""
import sys,json,threading,os
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root.parent))
from Valhalla_Multi_Angle_Camera.output_preview import preview_frame

# Reuse existing real DOM fixture rather than a synthetic widget-only test.
html=(root/'tests/test_pose_editor_browser.cjs').read_text().split('const html=`',1)[1].split('`;',1)[0]
class Handler(BaseHTTPRequestHandler):
    def respond(self,data,mime='text/plain',code=200):
        if isinstance(data,str):data=data.encode()
        self.send_response(code);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)
    def do_GET(self):
        path=self.path
        if path=='/':return self.respond(html,'text/html')
        if path=='/scripts/app.js':return self.respond('export const app={canvas:{},registerExtension(ext){window.cameraExtension=ext}};','text/javascript')
        if path=='/scripts/api.js':return self.respond('export const api={fetchApi:(path,opts)=>fetch(path.endsWith("/profiles")?"/profiles":path,opts)};','text/javascript')
        if path=='/profiles':
            d=json.loads((root/'web/camera_lora_profiles.json').read_text());d.update(filename='camera_lora_profiles.json',node_version='2.15.42',node_type='ValhallaCameraNativeV3');return self.respond(json.dumps(d),'application/json')
        if path.startswith('/view?'):return self.respond('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="grey"/></svg>','image/svg+xml')
        if path.startswith('/extensions/camera/'):
            p=root/'frontend_21542/v21542'/Path(path.split('?')[0]).name
            if p.is_file():return self.respond(p.read_bytes(),'text/javascript')
        if path.endswith('/editor-settings'):return self.respond('{}','application/json')
        if path.endswith('/pose-library'):return self.respond('{"schema_version":1,"presets":[],"poses":[]}','application/json')
        self.respond('Not found',code=404)
    def do_POST(self):
        if self.path.endswith('/output-preview'):
            try:return self.respond(preview_frame(json.loads(self.rfile.read(int(self.headers['Content-Length'])))),'image/png')
            except Exception as e:return self.respond(json.dumps({'error':str(e)}),'application/json',400)
        self.respond('Not found',code=404)
    def log_message(self,*a):pass

def run():
    from playwright.sync_api import sync_playwright
    srv=ThreadingHTTPServer(('127.0.0.1',0),Handler);threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
            page=browser.new_page(viewport={'width':1500,'height':1000});page.set_default_timeout(12000);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{srv.server_port}');page.wait_for_function('window.node?._vmac?.displayMode==="empty"')
            page.evaluate('connectReference()');page.wait_for_function('node._vmac.viewsMounted');page.get_by_role('button',name='Start Editor',exact=True).click();modal=page.get_by_role('dialog',name='Maximized Valhalla camera editor');modal.wait_for();modal.get_by_role('button',name='Switch 2D / 3D reference mode').click();modal.get_by_label('Desired pose — projected joint editor').wait_for()
            bone=modal.get_by_role('button',name='Bone Lock OFF');assert bone.is_visible();bone.click();assert page.evaluate('JSON.parse(getWidget("pose_json").value).valhalla_pose.anatomy_options.bones.length===1')
            vol=modal.get_by_role('button',name='Volume Lock OFF');assert vol.is_visible();vol.click();assert page.evaluate('!!JSON.parse(getWidget("pose_json").value).valhalla_pose.anatomy_options.volume_reference')
            facing=modal.get_by_role('button',name='Lock character facing for batch');facing.click();assert page.evaluate('JSON.parse(getWidget("pose_json").value).valhalla_pose.batch_facing.mode==="orbit"')
            modal.get_by_role("tab",name="Camera").click();roll=modal.locator('input[title="Independent image-plane camera roll, in degrees"]');roll.fill('25');roll.dispatch_event('change');assert page.evaluate('JSON.parse(getWidget("pose_json").value).valhalla_pose.batch_facing.roll===25')
            modal.get_by_role("tab",name="Output").click();page.wait_for_function('document.querySelector(".vmac-output-preview")?.naturalWidth>0');assert modal.get_by_text('Actual batch_pose_image',exact=True).is_visible()
            if os.environ.get('P1_SCREENSHOT'):page.screenshot(path=os.environ['P1_SCREENSHOT'])
            modal.get_by_role('button',name='Edit pose',exact=True).click();assert modal.get_by_label('Desired pose — projected joint editor').is_visible()
            assert not errors,errors
            browser.close();print('PASS: real Chromium maximized editor, lock controls, roll, actual Python PNG preview, return to editing')
    finally:srv.shutdown();srv.server_close()
if __name__=='__main__':run()

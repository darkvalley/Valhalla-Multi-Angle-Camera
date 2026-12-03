import assert from "node:assert/strict";
import {syncCameraWidgetWidth} from "../frontend_21511/v21511/camera_core.js";

// DOM host uses (widget.width ?? node.width) minus its own margins.
const widget={width:480,margin:10,computedHeight:500};
const node={size:[720,600],get width(){return this.size[0]}};
const hostWidth=()=> (widget.width??node.width)-widget.margin*2;
assert.equal(hostWidth(),460);
assert.equal(syncCameraWidgetWidth(node,widget),true);
assert.equal(hostWidth(),700);
assert.equal(syncCameraWidgetWidth(node,widget),false);
node.size=[1100,600];
assert.equal(syncCameraWidgetWidth(node,widget),true);
assert.equal(hostWidth(),1080);
node.size[0]=560;
assert.equal(syncCameraWidgetWidth(node,widget),true);
assert.equal(hostWidth(),540);
assert.equal(widget.computedHeight,500);
// New renderer width can temporarily differ from the persisted size.
const rendered={width:840,size:[720,600]};
syncCameraWidgetWidth(rendered,widget);
assert.equal(widget.width,840);
// Legacy node geometry, no width getter.
assert.equal(syncCameraWidgetWidth({size:[950,770]},widget),true);
assert.equal(widget.width,950);
assert.equal(syncCameraWidgetWidth({width:0,size:[650,770]},widget),true);
assert.equal(widget.width,650);
// Invalid/unavailable geometry must not overwrite the current width.
for(const invalid of [null,{}, {width:NaN,size:[0,3]}, {width:-10,size:[Infinity,500]}, {size:["900",400]}]){
  assert.equal(syncCameraWidgetWidth(invalid,widget),false);
  assert.equal(widget.width,650);
}
assert.equal(syncCameraWidgetWidth(node,null),false);
console.log("PASS: stale DOM-widget width, horizontal growth/shrink, rendered vs saved geometry, legacy fallback, native margins/height, idempotent draw");

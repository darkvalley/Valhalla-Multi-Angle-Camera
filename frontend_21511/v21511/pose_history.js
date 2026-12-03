// Take ownership of the shortcut only while a pose editor has focus.
// Capture on window before LiteGraph's document/canvas workflow undo.
export function poseHistoryShortcut(event,{undo,redo}){
  if(!(event.ctrlKey||event.metaKey)||event.altKey)return false;
  const key=event.key?.toLowerCase();
  if(key!=="z"&&key!=="y")return false;
  const target=event.composedPath?.()[0]||event.target;
  const tag=target?.tagName?.toUpperCase();
  // Native input editing owns its own undo. Do not let the shortcut escape
  // to the workflow, but keep the browser's default text undo/redo.
  if((tag==="INPUT"&&["text","number","search","email","url","password","tel",""].includes(target.type||""))||tag==="TEXTAREA"||target?.isContentEditable){
    event.stopImmediatePropagation?.();event.stopPropagation?.();return true;
  }
  event.preventDefault?.();event.stopImmediatePropagation?.();event.stopPropagation?.();
  if(!event.repeat)(key==="y"||event.shiftKey?redo:undo)();
  return true;
}
export function ownsPoseFocus(event,...roots){
  const path=event.composedPath?.()||[];
  const target=globalThis.document?.activeElement;
  const contains=(root,node)=>{if(root===node)return true;try{return Boolean(node&&root.contains?.(node));}catch{return false;}};
  return roots.some(root=>root&&(path.includes(root)||contains(root,event.target)||contains(root,target)));
}

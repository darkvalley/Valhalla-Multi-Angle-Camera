// A full-window editor must not resize/reparent ComfyUI's native DOM widget.
// Transfer its live children, never clone canvases or pose/editor state. The
// native root remains mounted and continues to own graph geometry.
let activeEditor=null;
const children=e=>Array.from(e.childNodes??e.children??[]);
export function createEditorMaximizer({root,button,onBeforeMove=()=>{},onChange=()=>{},bindStage=()=>{}}){
  let overlay=null,stage=null,disposed=false;
  const label=maximized=>maximized?"Restore normal editor":"Maximize editor";
  function buttonState(maximized){
    button.setAttribute("aria-label",label(maximized));
    button.setAttribute("aria-pressed",String(maximized));
    button.title=label(maximized);
  }
  buttonState(false);
  const controller={
    get maximized(){return Boolean(overlay);},
    get surface(){return stage||root;},
    dataset(key,value){root.dataset[key]=value;if(stage)stage.dataset[key]=value;},
    open(){
      if(disposed||overlay||button.disabled||button.hidden)return false;
      const d=document.createElement("dialog");
      if(typeof d.showModal!=="function")return false;
      if(activeEditor&&activeEditor!==controller)activeEditor.restore({focus:false});
      d.className="vmac-maximized-dialog";d.setAttribute("aria-label","Maximized Valhalla camera editor");
      const content=document.createElement("div");
      content.className=root.className+" vmac-maximized-stage";
      Object.assign(content.dataset,root.dataset);
      // The stage is not a native widget: no graph-space transform or
      // host-computed height/width is copied to it.
      const notice=document.createElement("div");notice.className="vmac-maximized-placeholder";notice.textContent="Camera editor is maximized";
      onBeforeMove();
      content.append(...children(root));
      root.append(notice);
      d.append(content);document.body.append(d);
      overlay=d;stage=content;activeEditor=controller;
      bindStage(content);
      d.addEventListener("cancel",e=>{e.preventDefault();controller.restore();});
      d.addEventListener("close",()=>{if(overlay===d)controller.restore({closeDialog:false});});
      buttonState(true);
      try{d.showModal();}catch{
        controller.restore({focus:false});return false;
      }
      onChange(true,content);
      button.focus?.({preventScroll:true});return true;
    },
    restore({focus=true,closeDialog=true}={}){
      if(!overlay)return false;
      const d=overlay,content=stage;
      onBeforeMove();
      overlay=stage=null;
      if(activeEditor===controller)activeEditor=null;
      root.replaceChildren(...children(content));
      buttonState(false);
      if(closeDialog&&d.open)d.close();
      d.remove();
      onChange(false,root);
      if(focus&&!button.hidden)button.focus?.({preventScroll:true});
      return true;
    },
    toggle(){return overlay?controller.restore():controller.open();},
    dispose(){disposed=true;controller.restore({focus:false});}
  };
  return controller;
}

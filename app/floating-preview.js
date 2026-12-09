export function constrainPreviewPosition(position,area,size,gap=16){
  function axis(value,extent,length){
    const space=Math.max(0,extent-length),inset=Math.min(gap,space/2);
    return Math.min(space-inset,Math.max(inset,value));
  }
  return {x:axis(position.x,area.width,size.width),y:axis(position.y,area.height,size.height)};
}

export function attachFloatingPreview(stage,overlay,panel,handle){
  let position=null,drag=null;
  function move(next){
    position=constrainPreviewPosition(next,{width:overlay.clientWidth,height:overlay.clientHeight},{width:panel.offsetWidth,height:panel.offsetHeight});
    panel.style.transform=`translate(${position.x}px,${position.y}px)`;
  }
  function resize(){
    // Overlay the scroll viewport, excluding its borders and scrollbars.
    Object.assign(overlay.style,{left:stage.clientLeft+'px',top:stage.clientTop+'px',width:stage.clientWidth+'px',height:stage.clientHeight+'px'});
    move(position||{x:overlay.clientWidth,y:overlay.clientHeight});
  }
  function finish(restore=false){
    const previous=drag;drag=null;
    if(!previous)return;
    if(restore)move(previous.position);
    panel.classList.remove('is-dragging');
    if(handle.hasPointerCapture(previous.pointerId))handle.releasePointerCapture(previous.pointerId);
  }
  function pointerPosition(e){
    const box=overlay.getBoundingClientRect();
    move({x:e.clientX-box.left-drag.offsetX,y:e.clientY-box.top-drag.offsetY});
  }
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||drag)return;
    e.preventDefault();handle.focus({preventScroll:true});
    const box=panel.getBoundingClientRect();
    drag={pointerId:e.pointerId,offsetX:e.clientX-box.left,offsetY:e.clientY-box.top,position:{...position}};
    handle.setPointerCapture(e.pointerId);panel.classList.add('is-dragging');
  });
  handle.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.pointerId)return;
    e.preventDefault();pointerPosition(e);
  });
  handle.addEventListener('pointerup',e=>{
    if(e.pointerId!==drag?.pointerId)return;
    pointerPosition(e);finish();
  });
  handle.addEventListener('pointercancel',e=>{if(e.pointerId===drag?.pointerId)finish(true);});
  handle.addEventListener('lostpointercapture',e=>{if(e.pointerId===drag?.pointerId)finish();});
  handle.addEventListener('dragstart',e=>e.preventDefault());
  handle.addEventListener('keydown',e=>{
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(e.key==='Escape'&&drag){e.preventDefault();finish(true);return;}
    if(drag||e.ctrlKey||e.metaKey||e.altKey||(!directions[e.key]&&e.key!=='Home'))return;
    e.preventDefault();
    if(e.key==='Home'){move({x:overlay.clientWidth,y:overlay.clientHeight});return;}
    const [x,y]=directions[e.key],step=e.shiftKey?40:10;
    move({x:position.x+x*step,y:position.y+y*step});
  });
  window.addEventListener('blur',()=>finish());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish();});
  const observer=new ResizeObserver(()=>{finish();resize();});
  observer.observe(stage);observer.observe(panel);
  resize();
}

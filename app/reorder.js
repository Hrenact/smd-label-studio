// Return a new order without changing any component's data or identity.
export function movePart(parts,id,index){
  const from=parts.findIndex(part=>part.id===id);
  if(from<0||!Number.isInteger(index)||index<0||index>=parts.length||from===index)return parts;
  const next=parts.slice();
  next.splice(index,0,...next.splice(from,1));
  return next;
}

// Bounds exclude the dragged row; the result is its index in the final order.
export function insertionIndex(bounds,y){
  const index=bounds.findIndex(box=>y<box.top+box.height/2);
  return index<0?bounds.length:index;
}

export function attachPartSorting(list,onMove){
  let drag=null,frame=0;
  const rows=()=>[...list.querySelectorAll('.part-row')];
  function focusHandle(id){
    const row=rows().find(row=>row.dataset.rowId===id);
    if(!row)return;
    row.querySelector('[data-reorder]').focus({preventScroll:true});
    const box=row.getBoundingClientRect(),top=list.getBoundingClientRect().top+list.clientTop;
    if(box.top<top)list.scrollTop+=box.top-top;
    else if(box.bottom>top+list.clientHeight)list.scrollTop+=box.bottom-top-list.clientHeight;
  }
  function cancel(){
    const previous=drag;drag=null;
    cancelAnimationFrame(frame);frame=0;
    if(!previous)return;
    previous.row.classList.remove('is-dragging');
    previous.ghost?.remove();previous.marker?.remove();
    document.body.classList.remove('sorting-parts');
    if(list.hasPointerCapture(previous.pointerId))list.releasePointerCapture(previous.pointerId);
  }
  function position(time){
    if(!drag?.active)return;
    if(!drag.row.isConnected||!list.clientHeight){cancel();return;}
    const box=list.getBoundingClientRect(),top=Math.max(0,box.top+list.clientTop);
    const bottom=Math.min(window.innerHeight,box.top+list.clientTop+list.clientHeight);
    drag.inside=drag.x>=box.left-24&&drag.x<=box.right+24&&drag.y>=top-48&&drag.y<=bottom+48;
    const dt=drag.lastTime?Math.min(time-drag.lastTime,32):16;
    drag.lastTime=time;
    if(drag.inside){
      const edge=Math.min(40,(bottom-top)/3);
      const speed=drag.y<top+edge?-Math.min(1,(top+edge-drag.y)/edge)
        :drag.y>bottom-edge?Math.min(1,(drag.y-bottom+edge)/edge):0;
      list.scrollTop+=speed*dt*.7;
    }
    const others=rows().filter(row=>row!==drag.row),bounds=others.map(row=>row.getBoundingClientRect());
    drag.index=insertionIndex(bounds,drag.y);
    const lineY=drag.index<bounds.length?bounds[drag.index].top-2:bounds.at(-1)?.bottom+2;
    drag.marker.hidden=!drag.inside;
    Object.assign(drag.marker.style,{left:box.left+'px',width:list.clientWidth+'px',top:Math.max(top,Math.min(bottom-2,lineY))+'px'});
    const y=Math.max(top,Math.min(bottom-drag.height,drag.y-drag.offsetY));
    Object.assign(drag.ghost.style,{left:box.left+'px',top:y+'px',width:list.clientWidth+'px'});
    frame=requestAnimationFrame(position);
  }
  list.addEventListener('pointerdown',e=>{
    const handle=e.target.closest('[data-reorder]');
    if(!handle||e.button!==0||!e.isPrimary||drag||rows().length<2)return;
    e.preventDefault();handle.focus({preventScroll:true});
    const row=handle.closest('.part-row'),box=row.getBoundingClientRect();
    drag={id:handle.dataset.reorder,row,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,offsetY:e.clientY-box.top,height:box.height,active:false};
    list.setPointerCapture(e.pointerId);
  });
  list.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.pointerId)return;
    e.preventDefault();drag.x=e.clientX;drag.y=e.clientY;
    if(!drag.active&&Math.hypot(drag.x-drag.startX,drag.y-drag.startY)>=5){
      drag.active=true;
      drag.ghost=drag.row.cloneNode(true);
      drag.ghost.classList.add('part-drag-ghost');
      drag.ghost.setAttribute('aria-hidden','true');drag.ghost.setAttribute('inert','');
      drag.marker=document.createElement('div');drag.marker.className='part-drop-marker';drag.marker.setAttribute('aria-hidden','true');
      document.body.append(drag.ghost,drag.marker);
      drag.row.classList.add('is-dragging');document.body.classList.add('sorting-parts');
      position(performance.now());
    }
  });
  list.addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.pointerId)return;
    // Include the release position even if no animation frame ran after the last move.
    if(drag.active){cancelAnimationFrame(frame);drag.x=e.clientX;drag.y=e.clientY;position(performance.now());}
    if(!drag)return;
    const {id,index,active,inside}=drag;
    cancel();
    if(active&&inside){onMove(id,index);focusHandle(id);}
  });
  for(const event of ['pointercancel','lostpointercapture'])list.addEventListener(event,e=>{if(e.pointerId===drag?.pointerId)cancel();});
  list.addEventListener('dragstart',e=>{if(e.target.closest('[data-reorder]'))e.preventDefault();});
  list.addEventListener('click',e=>{if(e.target.closest('[data-reorder]'))e.preventDefault();});
  list.addEventListener('keydown',e=>{
    const handle=e.target.closest('[data-reorder]');
    if(!handle||drag||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    e.preventDefault();
    const items=rows(),from=items.findIndex(row=>row.dataset.rowId===handle.dataset.reorder);
    const index=e.key==='Home'?0:e.key==='End'?items.length-1:from+(e.key==='ArrowUp'?-1:1);
    if(index<0||index>=items.length||index===from)return;
    onMove(handle.dataset.reorder,index);focusHandle(handle.dataset.reorder);
  });
  document.addEventListener('keydown',e=>{if(drag&&e.key==='Escape'){e.preventDefault();const id=drag.id;cancel();focusHandle(id);}});
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  return {cancel};
}

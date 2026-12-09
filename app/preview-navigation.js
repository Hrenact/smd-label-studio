function revealDelta(start,end,visibleStart,visibleEnd){
  if(end-start>visibleEnd-visibleStart)return start-visibleStart;
  if(start<visibleStart)return start-visibleStart;
  if(end>visibleEnd)return end-visibleEnd;
  return 0;
}

// Move only the preview viewport, never the editor or the outer document.
export function revealPreviewPart(stage,paper,partId){
  const box=stage.getBoundingClientRect(),padding=16;
  const left=box.left+stage.clientLeft+padding,top=box.top+stage.clientTop+padding;
  const right=left+stage.clientWidth-padding*2,bottom=top+stage.clientHeight-padding*2;
  let nearest=null;
  for(const hit of paper.querySelectorAll('[data-part-id]')){
    if(hit.dataset.partId!==partId)continue;
    const rect=hit.getBoundingClientRect();
    if(!rect.width||!rect.height)continue;
    const x=revealDelta(rect.left,rect.right,left,right),y=revealDelta(rect.top,rect.bottom,top,bottom);
    const distance=x*x+y*y;
    if(!nearest||distance<nearest.distance)nearest={x,y,distance};
    if(distance===0)return;
  }
  // An excluded component or a failed layout has no preview to reveal.
  if(!nearest)return;
  stage.scrollLeft+=nearest.x;stage.scrollTop+=nearest.y;
}

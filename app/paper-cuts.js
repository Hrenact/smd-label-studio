import {tr} from './i18n.js';
import {PAPERS,CUT_PRESETS} from './model.js';
export {CUT_PRESETS};

export function cutPlan(id){
  const preset=CUT_PRESETS.find(p=>p.id===id);
  if(!preset)throw new Error(tr('未知的纸张裁切预设。'));
  const source=PAPERS[preset.source],target=PAPERS[preset.target];
  const cellWidth=source.width/preset.columns,cellHeight=source.height/preset.rows;
  const cells=[];
  for(let row=0;row<preset.rows;row++)for(let col=0;col<preset.columns;col++){
    cells.push({x:col*cellWidth,y:row*cellHeight,width:cellWidth,height:cellHeight});
  }
  return {...preset,source,target,cells,count:cells.length,
    actualWidth:Math.min(cellWidth,cellHeight),actualHeight:Math.max(cellWidth,cellHeight)};
}

// Only ink inside the original or newly cut paper margins. Interior marks keep
// the second cut locatable after a four-up sheet has been divided in half.
export function cutSegments(plan,fullLines=false){
  const {source,columns,rows}=plan,segments=[];
  const line=(x1,y1,x2,y2)=>segments.push([x1,y1,x2,y2]);
  const marks=(start,end,draw)=>{
    if(fullLines){for(let p=start+5;p<end-5;p+=4)draw(p,Math.min(p+2,end-5));}
    else{draw(start+5,start+10);draw(end-10,end-5);}
  };
  for(let row=1;row<rows;row++){
    const y=source.height*row/rows;
    marks(0,source.width,(a,b)=>line(a,y,b,y));
  }
  for(let col=1;col<columns;col++){
    const x=source.width*col/columns;
    for(let row=0;row<rows;row++)marks(source.height*row/rows,source.height*(row+1)/rows,(a,b)=>line(x,a,x,b));
  }
  return segments;
}

export function renderCutSheet(plan,fullLines=false,monochrome=false){
  const {source,target,count}=plan;
  const paths=cutSegments(plan,fullLines).map(([x1,y1,x2,y2])=>`<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${monochrome?'#000000':'#333333'}" stroke-width="0.2"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${source.width}mm" height="${source.height}mm" viewBox="0 0 ${source.width} ${source.height}" role="img" aria-label="${tr`${source.name} 裁成 ${count} 张 ${target.name} 的裁切标记`}"><title>${source.name} to ${count} x ${target.name} - print at 100%</title>${paths}</svg>`;
}

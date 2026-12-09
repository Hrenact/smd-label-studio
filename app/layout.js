import {tr} from './i18n.js';
import {paperOf} from './model.js';
export function cellHeight(s) {return (s.labelMode==='strip'?0:s.frontLength)+(s.labelMode==='front'?0:s.stripLength)+(s.labelMode==='both'?s.gutter:0);}
export function buildLayout(parts,s) {
  const enabled=parts.filter(p=>p.enabled);
  const total=enabled.reduce((n,p)=>n+p.copies,0);
  if(total>5000)throw new Error(tr('一次最多排版 5000 套标签，请减少打印份数或分批打印。'));
  if(!total)return {pages:[],total:0};
  const paper=paperOf(s);
  const usable=paper.width-2*s.marginX, top=s.marginY+(s.ruler?7:0),bottom=paper.height-s.marginY,h=cellHeight(s);
  if(s.ruler&&usable<50)throw new Error(tr('请关闭校准线、减小边距或增大纸张。'));
  const rowGap=s.layout==='page'?s.gutter:Math.max(s.gutter,4);
  const perPage=Math.floor((bottom-top+rowGap)/(h+rowGap));
  if(perPage<1)throw new Error(tr`当前标签长度和页边距无法放入 ${tr(paper.name)}，请缩短标签或缩小边距。`);
  const all=enabled.flatMap(p=>Array.from({length:p.copies},()=>p));
  const groups=s.layout==='mixed'?[all]:[...new Set(enabled.map(p=>p.feeder))].sort((a,b)=>a-b).map(w=>all.filter(p=>p.feeder===w));
  const pages=[];
  for(const group of groups){
    const rows=[];let row=[],used=0;
    for(const p of group){
      if(p.feeder>usable)throw new Error(tr`标签宽度 ${p.feeder} mm 超出可打印区域。`);
      const pitch=p.feeder+(row.length?s.gutter:0);
      if(row.length && used+pitch>usable+1e-6){rows.push(row);row=[];used=0;}
      used+=p.feeder+(row.length?s.gutter:0);row.push(p);
    }
    if(row.length)rows.push(row);
    if(s.layout==='page'){
      for(let i=0;i<rows.length;i+=perPage)pages.push({rows:rows.slice(i,i+perPage),width:group[0].feeder});
    }else{
      for(const r of rows){if(!pages.length||pages.at(-1).rows.length>=perPage)pages.push({rows:[],width:null});pages.at(-1).rows.push(r);}
    }
  }
  return {total,pages:pages.map((page,index)=>{
    const cells=[];
    const rowData=page.rows.map((row,r)=>{
      let x=s.marginX;const y=top+r*(h+rowGap),start=cells.length;
      for(const p of row){cells.push({x,y,width:p.feeder,height:h,part:p});x+=p.feeder+s.gutter;}
      return {y,x:s.marginX,end:x-s.gutter,cells:cells.slice(start)};
    });
    return {...page,index,cells,rowData,height:h};
  })};
}

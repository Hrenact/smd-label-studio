import {tr} from './i18n.js';
import * as opentype from '../assets/vendor/opentype.mjs';
import qrcode from '../assets/vendor/qrcode.mjs';
import bwip from '../assets/vendor/bwip-js-gen.mjs';
import {classOf,partText,qrPayload,paperOf} from './model.js';
import {FIELD_LABELS,unsupportedIssues} from './characters.js';
qrcode.stringToBytes = s => Array.from(new TextEncoder().encode(s));
export const esc = v => String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const n = v => Number(v.toFixed(4));
// OpenType.js 2.0's SVG rounding can produce NaN near an integer (e.g.
// 4.000000000000001). Serialize the finite glyph coordinates without exponent
// shifting; retain all contours and quadratic segments.
export function serializePath(path){
  const keys={M:['x','y'],L:['x','y'],Q:['x1','y1','x','y'],C:['x1','y1','x2','y2','x','y'],Z:[]};
  return path.commands.map(c=>c.type+keys[c.type].map(k=>{if(!Number.isFinite(c[k]))throw new Error(tr('字体包含无效轮廓坐标。'));return Number(c[k].toFixed(6));}).join(' ')).join('');
}
const rect=(x,y,w,h,fill)=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"/>`;
export class FontEngine {
  constructor(latin,cjk){this.latin=latin;this.cjk=cjk;this.cache=new Map();}
  static async load(){
    const fonts=await Promise.all(['BarlowSemiCondensed-Bold.ttf','SMDLabelCJK-Regular.ttf'].map(async name=>{
      const response=await fetch(new URL('../assets/fonts/'+name,import.meta.url));
      if(!response.ok)throw new Error(tr('无法加载标签字体。请通过本地服务打开页面。'));
      return opentype.parse(await response.arrayBuffer());
    }));
    return new FontEngine(...fonts);
  }
  geometry(text){
    if(this.cache.has(text))return this.cache.get(text);
    const path=new opentype.Path();let x=0;const missing=[];
    for(const char of text){
      const font=this.latin.hasChar(char)?this.latin:this.cjk;
      if(!font.hasChar(char))missing.push(char);
      const glyph=font.charToGlyph(char);
      path.extend(glyph.getPath(x,0,1));x+=(glyph.advanceWidth||font.unitsPerEm)/font.unitsPerEm;
    }
    const box=path.getBoundingBox();
    const result={path,pathData:serializePath(path),width:Math.max(x,box.x2)-Math.min(0,box.x1),box,missing};
    if(this.cache.size>4000)this.cache.clear();this.cache.set(text,result);return result;
  }
  text(text,box,size,{fill='#17212B',align='start',min=1.45,issues=[],field=tr('文字'),sources=[]}={}){
    if(!text)return '';
    const g=this.geometry(text);
    if(g.missing.length)issues.push(...unsupportedIssues(text,g.missing,sources,field));
    const bh=g.box.y2-g.box.y1;
    const fit=Math.min(size,box.w/Math.max(g.width,.001),box.h/Math.max(bh,.001));
    if(fit<min-.001)issues.push({level:'error',message:tr`${field}“${text}”放不下，缩短内容、增大标签或减少显示字段。`});
    const inkWidth=(g.box.x2-g.box.x1)*fit;
    const x=box.x+(align==='center'?(box.w-inkWidth)/2:align==='end'?box.w-inkWidth:0)-g.box.x1*fit;
    const y=box.y+(box.h-bh*fit)/2-g.box.y1*fit;
    return `<path transform="translate(${n(x)} ${n(y)}) scale(${n(fit)})" d="${g.pathData}" fill="${fill}"/>`;
  }
}
const qrCache=new Map();
export function makeQR(payload,style='default'){
  const micro=style==='micro',key=JSON.stringify([micro,payload]);
  if(qrCache.has(key))return qrCache.get(key);
  let count,isDark;
  if(micro){
    if(!payload.trim())throw new Error(tr('请填写 Micro QR 内容。'));
    let q;
    try{q=bwip.raw({bcid:'microqrcode',text:payload,eclevel:'L',fixedeclevel:true})[0];}
    catch{throw new Error(tr('Micro QR 内容超出容量或无法编码。最多支持 35 位纯数字、21 位大写字母 / 数字，或 15 字节文本；请缩短内容或选择“通用二维码”。'));}
    count=q.pixx;isDark=(y,x)=>q.pixs[y*count+x]===1;
  }else{
    const q=qrcode(0,'L');
    q.addData(payload,/^[0-9A-Z $%*+\-./:]+$/.test(payload)?'Alphanumeric':'Byte');q.make();
    count=q.getModuleCount();isDark=(y,x)=>q.isDark(y,x);
  }
  const quiet=micro?2:4;let path='';
  for(let y=0;y<count;y++)for(let x=0;x<count;x++)if(isDark(y,x)){
    const start=x;while(x+1<count&&isDark(y,x+1))x++;
    path+=`M${start+quiet} ${y+quiet}h${x-start+1}v1h-${x-start+1}z`;
  }
  const result={count,path,total:count+quiet*2,quiet,version:micro?'M'+(count-9)/2:String((count-17)/4)};
  if(qrCache.size>2000)qrCache.clear();qrCache.set(key,result);return result;
}
function splitValue(value,fonts,width,size){
  if(fonts.geometry(value).width*size<=width)return [value];
  const chars=Array.from(value), options=[];
  for(let i=1;i<chars.length;i++){
    const a=chars.slice(0,i).join('').trim(),b=chars.slice(i).join('').trim();
    if(!a||!b)continue;
    const cost=Math.max(fonts.geometry(a).width,fonts.geometry(b).width);
    options.push({a,b,cost,preferred:/[\s-]/.test(chars[i-1])||chars[i]===' '});
  }
  const preferred=options.filter(o=>o.preferred);
  const best=(preferred.length?preferred:options).sort((a,b)=>a.cost-b.cost)[0];
  return best?[best.a,best.b]:[value];
}
export function renderPart(p,s,fonts){
  const issues=[],t=partText(p),w=p.feeder,f=s.fontScale;
  const monochrome=!s.color,color=monochrome?'#000000':(p.color||s.colors[classOf(p.kind)]);
  const text=(str,box,size,{sourceKeys=[],...opts}={})=>fonts.text(str,box,size*f,{issues,...opts,...(monochrome?{fill:opts.fill==='#FFFFFF'?'#FFFFFF':'#000000'}:{}),sources:sourceKeys.map(key=>({key,label:tr(FIELD_LABELS[key]),value:p[key]}))});
  let front=rect(0,0,w,s.frontLength,'#FFFFFF');
  const band=Math.min(2.95,s.frontLength*.28);
  front+=rect(0,0,w,band,color);
  front+=text(t.pkg,{x:.55,y:.25,w:w-1.1,h:band-.5},2.6,{align:'center',fill:'#FFFFFF',field:tr('封装'),min:1.4,sourceKeys:['footprint']});
  const sub=s.showSpec?t.sub:'';
  const valTop=band+.35,valBottom=s.frontLength-(sub?2.4:.6),valH=valBottom-valTop;
  const lines=splitValue(t.value,fonts,w-1.2,2.6*f);
  const lineH=(valH-.25*(lines.length-1))/lines.length;
  lines.forEach((line,i)=>{front+=text(line,{x:.6,y:valTop+i*(lineH+.25),w:w-1.2,h:lineH},3.2,{align:'center',field:tr('数值 / 型号'),min:1.55,sourceKeys:['value']});});
  if(sub)front+=text(sub,{x:.6,y:s.frontLength-2.05,w:w-1.2,h:1.55},2.3,{align:'center',fill:color,field:tr('额定参数'),min:1.35,sourceKeys:[['R','C'].includes(classOf(p.kind))?'rating':'tolerance']});
  const frontIssues=issues.splice(0);
  let qr=null;const payload=qrPayload(p),showQr=s.showQr&&!p.noQr,micro=p.qrStyle==='micro';
  if(showQr&&payload){try{qr=makeQR(payload,p.qrStyle);}catch(error){issues.push({level:'error',message:micro?error.message:tr('二维码内容过长，无法编码。')});}}
  const qs=qr?Math.min(w-.6,11):0;
  const tw=s.stripLength-(qr?qs+1.2:.5),bar=s.showStripBand===false?0:Math.min(w*.11875,2.5);
  let strip=rect(0,0,s.stripLength,w,'#FFFFFF')+(bar?rect(0,0,tw,bar,color):'');
  const rows=[{str:[t.value,t.pkg].filter(Boolean).join(' · '),size:2.15,fill:'#53616C',field:tr('数值 / 封装'),sourceKeys:['value','footprint']}];
  if(s.showSpec&&t.spec)rows.push({str:t.spec,size:2.6,fill:'#17212B',field:tr('规格'),sourceKeys:['tolerance','rating','subtype']});
  if(s.showSupplier&&p.sku)rows.push({str:t.supplier,size:1.85,fill:'#65717B',field:tr('供应商料号'),sourceKeys:['supplier','sku']});
  const available=w-bar-.8,gap=.3,each=(available-gap*(rows.length-1))/rows.length;
  rows.forEach((r,i)=>{strip+=text(r.str,{x:.65,y:bar+.35+i*(each+gap),w:tw-1.2,h:each},r.size,{fill:r.fill,field:r.field,min:1.3,sourceKeys:r.sourceKeys});});
  let qrInfo=null;
  if(qr){
    const module=qs/qr.total,x=s.stripLength-qs-.3,y=(w-qs)/2;
    strip+=`<path fill="#000000" transform="translate(${n(x)} ${n(y)}) scale(${n(module)})" d="${qr.path}"/>`;
    qrInfo={payload,modules:qr.count,module,size:qs,style:micro?'micro':'default',version:qr.version};
    if(module<.25)issues.push({level:'warning',message:tr`二维码单元 ${module.toFixed(3)} mm，偏小；建议高质量打印并试扫，或使用短链接 / 更宽标签。`});
    if(micro)issues.push({level:'info',message:tr`Micro QR ${qr.version} · ${qr.count} × ${qr.count} 单元，需使用支持 Micro QR 的软件识别。`});
    else if(payload&&!/^https?:\/\//i.test(payload))issues.push({level:'info',message:tr('二维码链接省略了协议，请确认手机能识别；可在“二维码内容”中填写完整 https:// 地址。')});
  }
  const stripIssues=issues.splice(0);
  const combined=s.labelMode==='front'?front:s.labelMode==='strip'?`<g transform="translate(${w} 0) rotate(90)">${strip}</g>`:front+`<g transform="translate(${w} ${n(s.frontLength+s.gutter)}) rotate(90)">${strip}</g>`;
  const seen=new Set();
  const allIssues=[...(s.labelMode!=='strip'?frontIssues:[]),...(s.labelMode!=='front'?stripIssues:[])].filter(issue=>{
    if(issue.type!=='unsupported-character')return true;
    const key=JSON.stringify([issue.fieldKey,issue.start,issue.character]);if(seen.has(key))return false;seen.add(key);return true;
  });
  return {front,strip,combined,qrInfo,issues:allIssues,color};
}
export function wrapSVG(body,width,height,description=tr('SMD 标签')){
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(description)}"><title>${esc(description)}</title>${body}</svg>`;
}
export function renderPreviewPages(pages,settings,renderings,selected=''){
  return pages.map(page=>`<div class="paper" data-page-index="${page.index}">${renderSheet(page,settings,renderings,{interactive:true,selected,idPrefix:'preview-'+page.index})}</div>`).join('');
}
export function renderSheet(page,s,renderings,{interactive=false,selected='',idPrefix='sheet-'+page.index,inline=false}={}){
  const paper=paperOf(s),monochrome=!s.color;
  let body=rect(0,0,paper.width,paper.height,'#FFFFFF'),defs='',art='',marks='';
  const ids=new Map();
  for(const cell of page.cells){if(!ids.has(cell.part.id)){const id=idPrefix+'-label-'+ids.size;ids.set(cell.part.id,id);defs+=`<g id="${id}">${renderings.get(cell.part.id).combined}</g>`;}}
  if(!inline)body+=`<defs>${defs}</defs>`;
  for(const cell of page.cells){
    const {x,y,width,height,part}=cell;
    art+=inline?`<g transform="translate(${n(x)} ${n(y)})">${renderings.get(part.id).combined}</g>`:`<use xlink:href="#${ids.get(part.id)}" x="${n(x)}" y="${n(y)}"/>`;
    if(interactive)art+=`<rect class="label-hit ${monochrome?'monochrome':''} ${selected===part.id?'is-selected':''}" data-part-id="${esc(part.id)}" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="transparent" stroke="${selected===part.id?(monochrome?'#000000':'#178577'):'transparent'}" stroke-width="0.3" role="button" tabindex="0" aria-label="${esc(tr`编辑 ${part.value} 标签`)}"/>`;
  }
  const line=(x1,y1,x2,y2)=>`<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" stroke="${monochrome?'#000000':'#65717B'}" stroke-width="0.15" fill="none"/>`;
  if(s.marks){
    for(const [rowIndex,row] of page.rowData.entries()){
      const y=row.y;
      const ys=[y,row.y+page.height];
      if(s.labelMode==='both')ys.push(y+s.frontLength+s.gutter/2);
      for(const cut of ys){marks+=line(row.x-2.5,cut,row.x-.5,cut)+line(row.end+.5,cut,row.end+2.5,cut);}
      const xs=[row.x,...row.cells.slice(1).map(c=>c.x-s.gutter/2),row.end];
      for(const cut of xs){
        if(s.layout!=='page'||rowIndex===0)marks+=line(cut,y-2.2,cut,y-.3);
        if(s.layout!=='page'||rowIndex===page.rowData.length-1)marks+=line(cut,y+page.height+.3,cut,y+page.height+2.2);
      }
    }
  }
  if(s.ruler){const y=page.rowData[0].y/2,start=(paper.width-50)/2;marks+=line(start,y,start+50,y);for(let x=start;x<=start+50;x+=10)marks+=line(x,y-1,x,y+1);}
  return wrapSVG(body+art+marks,paper.width,paper.height,tr`${tr(paper.name)} 标签，第 ${page.index+1} 页`);
}

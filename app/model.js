import {tr} from './i18n.js';
import {cleanUnit,splitValueUnit} from './units.js';
export const VERSION = 1;
export const STORAGE_KEY = 'smd-label-studio.v1';
export const COLUMNS = ['kind','value','unit','tolerance','rating','subtype','footprint','supplier','sku','url','quantity','feeder','copies','noQr','qrStyle','microText'];
export const PRESETS = {feeder:[8,12,16,24,32,44],supplier:['立创商城','淘宝','拼多多','京东','闲鱼','LCSC','DigiKey','Mouser']};
export function fieldOptions(parts,key,selectedId='') {
  const presets=PRESETS[key]||[],seen=new Set(presets.map(String)),custom=[];
  const ordered=[...parts.filter(p=>p.id!==selectedId),...parts.filter(p=>p.id===selectedId)];
  for(const p of ordered){
    const raw=String(p[key]??'').trim();
    if(!raw||(key==='feeder'&&(!Number.isFinite(Number(raw))||Number(raw)<6||Number(raw)>50)))continue;
    const value=key==='feeder'?String(Number(raw)):raw;
    if(!seen.has(value)){seen.add(value);custom.push({value,custom:true});}
  }
  return [...custom,...presets.map(value=>({value:String(value),custom:false}))];
}
export const COLORS = { R:'#B77720', C:'#2674AF', L:'#358365', D:'#BB5146', Q:'#8062AE', U:'#344454', J:'#168A88', X:'#78838C' };
export const KINDS = { R:'电阻', C:'电容', L:'电感', LED:'LED', D:'二极管', ESD:'ESD / TVS', Q:'晶体管 / MOS', IC:'集成电路', J:'连接器', X:'其他' };
const CLASSES = {R:'R',RES:'R',C:'C',CAP:'C',L:'L',IND:'L',LED:'D',D:'D',DIODE:'D',ESD:'D',TVS:'D',Q:'Q',FET:'Q',U:'U',IC:'U',J:'J',CONN:'J',X:'X'};
export const PAPERS = {A4:{name:'A4',width:210,height:297},B5:{name:'B5',width:176,height:250},A5:{name:'A5',width:148,height:210},B6:{name:'B6',width:125,height:176},B7:{name:'B7',width:88,height:125}};
export const CUT_PRESETS = [
  {id:'a4-a5',source:'A4',target:'A5',columns:1,rows:2},
  {id:'b5-b6',source:'B5',target:'B6',columns:1,rows:2},
  {id:'b6-b7',source:'B6',target:'B7',columns:1,rows:2},
  {id:'b5-b7',source:'B5',target:'B7',columns:2,rows:2}
];
export function paperOf(settings={}) {
  if(settings.paperSize==='custom')return {name:'自定义',width:number(settings.customWidth,210,20,2000),height:number(settings.customHeight,297,20,2000)};
  const paper=Object.hasOwn(PAPERS,settings.paperSize)?PAPERS[settings.paperSize]:PAPERS.A4;
  return settings.paperOrientation==='landscape'?{...paper,width:paper.height,height:paper.width}:paper;
}
export const DEFAULT_SETTINGS = { paperSize:'A4', paperOrientation:'portrait', customWidth:210, customHeight:297, layout:'mixed', labelMode:'both', marginX:10, marginY:20, gutter:0.25, frontLength:11, stripLength:37, fontScale:1, marks:true, ruler:true, showQr:true, showSpec:true, showSupplier:true, showStripBand:true, color:true, colors:COLORS, previewZoom:'fit', cutPreset:null, cutFullLines:false };
export const uid = () => globalThis.crypto.randomUUID();
export const classOf = kind => CLASSES[String(kind).toUpperCase()] || 'X';
export const number = (v, fallback, min, max) => Number.isFinite(Number(v)) && String(v).trim() !== '' ? Math.min(max,Math.max(min,Number(v))) : fallback;
const text = (v, max=120) => String(v ?? '').trim().slice(0,max);
const isQrContent = key => key==='url'||key==='microText';
export function cleanPart(p = {}) {
  const out = {id:uid(), enabled:p.enabled!==false};
  for(const key of COLUMNS) out[key] = isQrContent(key)?String(p[key]??'').slice(0,key==='url'?800:120):text(p[key]);
  out.kind = text(p.kind || 'X',16).toUpperCase();
  out.unit = cleanUnit(p.unit);
  out.feeder = number(String(p.feeder??8).replace(/mm$/i,''),8,6,50);
  out.copies = Math.round(number(p.copies,1,1,1000));
  out.supplier = text(p.supplier,40);
  out.color = /^#[0-9a-f]{6}$/i.test(p.color||'') ? p.color : '';
  out.noQr = p.noQr===true || ['true','1','yes','是'].includes(String(p.noQr??'').trim().toLowerCase());
  out.qrStyle = p.qrStyle==='micro'?'micro':'default';
  return out;
}
export function cleanSettings(s={}) {
  const d = DEFAULT_SETTINGS;
  const out={...d,colors:{...COLORS}};
  out.paperSize=s.paperSize==='custom'?'custom':paperOf(s).name;
  const limits={customWidth:[210,20,2000],customHeight:[297,20,2000],marginX:[10,3,40],marginY:[20,5,40],gutter:[.25,0,3],frontLength:[11,8,25],stripLength:[37,25,60],fontScale:[1,.7,1.4]};
  for(const [key,args] of Object.entries(limits)) out[key]=number(s[key],...args);
  if(['portrait','landscape'].includes(s.paperOrientation))out.paperOrientation=s.paperOrientation;
  // Custom dimensions are the actual width and height, including in older projects.
  if(out.paperSize==='custom'&&out.customWidth!==out.customHeight)out.paperOrientation=out.customWidth>out.customHeight?'landscape':'portrait';
  for(const k of ['marks','ruler','showQr','showSpec','showSupplier','showStripBand','color','cutFullLines']) if(typeof s[k]==='boolean')out[k]=s[k];
  // Migrate the retired switch once; subsequent edits only use color.
  if(s.monochrome===true)out.color=false;
  if(['page','row','mixed'].includes(s.layout))out.layout=s.layout;
  if(['both','front','strip'].includes(s.labelMode))out.labelMode=s.labelMode;
  if(['fit','100','150','200'].includes(String(s.previewZoom)))out.previewZoom=String(s.previewZoom);
  if(CUT_PRESETS.some(p=>p.id===s.cutPreset))out.cutPreset=s.cutPreset;
  for(const k of Object.keys(COLORS))if(/^#[0-9a-f]{6}$/i.test(s.colors?.[k]||''))out.colors[k]=s.colors[k];
  return out;
}
export function seedProject() {
  return {version:VERSION,name:'我的 SMD 标签',settings:cleanSettings(),parts:[]};
}
export function restoreProject(raw) {
  if(!raw || raw.version!==VERSION || !Array.isArray(raw.parts))throw new Error(tr('不是受支持的标签工程文件（需要 version: 1 和 parts）。'));
  if(raw.parts.length>1000)throw new Error(tr('一次最多导入 1000 种元件。'));
  for(const [i,p] of raw.parts.entries())for(const key of COLUMNS){if(String(p?.[key]??'').length>(key==='url'?800:120))throw new Error(tr`第 ${i+1} 个元件的 ${key} 太长，请缩短后导入。`);}
  return {version:VERSION,name:text(raw.name||'我的 SMD 标签',80),settings:cleanSettings(raw.settings),parts:raw.parts.map(cleanPart)};
}
export function normalizedValue(part) {
  const v=text(part.value),c=classOf(part.kind);
  if(!v)return '';
  if(part.unit){const inline=splitValueUnit(v,part.kind);return inline?inline.value+inline.unit:v+part.unit;}
  if(c==='C'){
    const m=v.match(/^([\d.]+)\s*([pnuµμm])f?$/i);
    if(m)return m[1]+({p:'pF',n:'nF',u:'µF','µ':'µF','μ':'µF',m:'mF'}[m[2].toLowerCase()]);
  }
  return v;
}
export function ratingText(part) {
  const r=text(part.rating);
  if(classOf(part.kind)==='R')return r.replace(/^([\d.]+)\s*m$/i,'$1mW');
  return r.replace(/(\d+(?:\.\d+)?)\s*v\b/ig,'$1V');
}
export function partText(p) {
  const cls=classOf(p.kind),rating=ratingText(p),value=normalizedValue(p);
  return {value,pkg:p.footprint,sub:cls==='R'?rating:cls==='C'?(rating.match(/[\d.]+V/)||[''])[0]:p.tolerance,
    spec:[p.tolerance,rating,p.subtype].filter(Boolean).join(' · '),
    supplier:[p.supplier,p.sku].filter(Boolean).join(' ')};
}
export function qrPayload(p) {
  return (p.qrStyle==='micro'?p.microText:p.url)||'';
}
export function webLink(value) {
  const content=String(value??'').trim();
  if(!content||/[\s\u0000-\u001f\u007f\\]/u.test(content))return '';
  const explicit=/^https?:\/\//i.test(content);
  if(!explicit){
    const host=content.replace(/^\/\//,'').split(/[/?#]/)[0].replace(/:\d+$/,'');
    const domain=/^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+(?:\p{L}{2,}|xn--[a-z\d-]+)\.?$/iu.test(host);
    const ipv4=/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)&&host.split('.').every(n=>Number(n)<=255);
    if(!domain&&!ipv4)return '';
  }
  try {
    const url=new URL(explicit?content:content.startsWith('//')?'https:'+content:'https://'+content);
    return ['http:','https:'].includes(url.protocol)&&url.hostname&&!url.username&&!url.password?url.href:'';
  }catch{return '';}
}
export function parseDelimited(source) {
  const input=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const header=input.split('\n',1)[0];
  const delim=header.includes('\t')?'\t':header.includes(',')?',':';';
  const rows=[];let row=[],field='',quoted=false,afterQuote=false;
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(quoted){if(c==='"'){if(input[i+1]==='"'){field+='"';i++;}else{quoted=false;afterQuote=true;}}else field+=c;}
    else if(c===delim || c==='\n'){row.push(field);field='';afterQuote=false;if(c==='\n'){rows.push(row);row=[];}}
    else if(c==='"' && !field && !afterQuote)quoted=true;
    else if(afterQuote && c.trim())throw new Error(tr('引号后的字符不合法，请检查 CSV 格式。'));
    else if(!afterQuote)field+=c;
  }
  if(quoted)throw new Error(tr('CSV 中有未闭合的引号。'));
  if(field||row.length){row.push(field);rows.push(row);}
  return rows.filter(r=>r.some(c=>String(c).trim()));
}
const ALIASES={package:'footprint',qty:'quantity',tape_width:'feeder',noqr:'noQr',qrstyle:'qrStyle',microtext:'microText','二维码样式':'qrStyle','microqr内容':'microText','micro_qr内容':'microText','不生成二维码':'noQr','类型':'kind','类别':'kind','数值':'value','型号':'value','封装':'footprint','精度':'tolerance','额定参数':'rating','供应商':'supplier','料号':'sku','链接':'url','宽度':'feeder','份数':'copies','打印份数':'copies','库存数量':'quantity'};
export function rowsToParts(rows) {
  if(!rows.length)throw new Error(tr('文件没有数据。'));
  const headers=rows[0].map(v=>{const k=String(v??'').trim().toLowerCase().replace(/ /g,'_');return ALIASES[k]||k;});
  if(new Set(headers.filter(Boolean)).size!==headers.filter(Boolean).length)throw new Error(tr('表头包含重复列名。'));
  for(const k of ['kind','value'])if(!headers.includes(k))throw new Error(tr`缺少 ${k} 列。请使用模板，或粘贴包含表头的数据。`);
  const data=rows.slice(1).filter(row=>row.some(v=>String(v??'').trim()));
  if(!data.length)throw new Error(tr('表头下面没有元件数据。'));
  if(data.length>1000)throw new Error(tr('一次最多导入 1000 种元件。'));
  const parts=data.map((row,i)=>{
    const p=Object.fromEntries(headers.map((key,j)=>[key,isQrContent(key)?String(row[j]??''):String(row[j]??'').trim()]));
    if(!p.kind||!p.value)throw new Error(tr`第 ${i+2} 行缺少类别或数值 / 型号。`);
    for(const key of COLUMNS)if((p[key]||'').length>(key==='url'?800:120))throw new Error(tr`第 ${i+2} 行的 ${key} 太长，请缩短后导入。`);
    if(p.feeder && (!Number.isFinite(Number(p.feeder.replace(/mm$/i,''))) || Number(p.feeder.replace(/mm$/i,''))<6 || Number(p.feeder.replace(/mm$/i,''))>50))throw new Error(tr`第 ${i+2} 行的标签宽度须为 6–50 mm。`);
    if(p.copies && (!/^\d+$/.test(p.copies)||Number(p.copies)<1||Number(p.copies)>1000))throw new Error(tr`第 ${i+2} 行的打印份数须为 1–1000 的整数。`);
    return cleanPart(p);
  });
  return {parts,unknown:headers.filter(k=>k&&!COLUMNS.includes(k))};
}
export function toCSV(parts) {
  const cell=v=>{let s=String(v??'');if(/^[=+@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  return '\uFEFF'+[COLUMNS.join(','),...parts.map(p=>COLUMNS.map(k=>cell(p[k])).join(','))].join('\r\n');
}

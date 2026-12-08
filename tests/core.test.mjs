import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as ot from '../assets/vendor/opentype.mjs';
import {cleanPart,cleanSettings,seedProject,restoreProject,parseDelimited,rowsToParts,toCSV,qrPayload,fieldOptions,PRESETS,paperOf,PAPERS} from '../app/model.js';
import {buildLayout} from '../app/layout.js';
import {FontEngine,renderPart,renderSheet,makeQR} from '../app/render.js';
import {pathOperations,transformMatrix,multiply} from '../app/pdf.js';
import {unsupportedIssues,removeUnsupportedCharacter} from '../app/characters.js';
const settings=()=>cleanSettings();
const part=(overrides={})=>cleanPart({kind:'R',value:'10k',footprint:'0603',...overrides});
const font=name=>{const b=fs.readFileSync(new URL('../assets/fonts/'+name,import.meta.url));return ot.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));};
const fonts=new FontEngine(font('BarlowSemiCondensed-Bold.ttf'),font('SMDLabelCJK-Regular.ttf'));

test('Monochrome mode persists without losing category or per-part colors; old projects stay colored',()=>{
  const project=seedProject();
  project.settings.monochrome=true;project.settings.colors.R='#AABBCC';project.parts[0].color='#123456';
  const restored=restoreProject(JSON.parse(JSON.stringify(project)));
  assert.equal(restored.settings.monochrome,true);
  assert.equal(restored.settings.colors.R,'#AABBCC');assert.equal(restored.parts[0].color,'#123456');
  assert.equal(cleanSettings().monochrome,false);
  assert.equal(cleanSettings({monochrome:'true'}).monochrome,false);
  const colorSettings={...restored.settings,monochrome:false};
  const original=renderPart(restored.parts[0],colorSettings,fonts);
  renderPart(restored.parts[0],restored.settings,fonts);
  assert.deepEqual(renderPart(restored.parts[0],colorSettings,fonts),original);
});

test('Monochrome artwork is strictly black/white, retaining reverse text, geometry and QR data',()=>{
  const colors=svg=>new Set([...svg.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/ig)].map(m=>m[1].toUpperCase()));
  const geometry=svg=>svg.replace(/fill="#[0-9a-f]{6}"/ig,'fill=""');
  const parts=seedProject().parts;
  parts[0].color='#FFFFFF';parts[1].color='#FE12AB';parts[2].qrStyle='micro';parts[2].microText='323882';parts[3].noQr=true;
  for(const color of [false,true])for(const labelMode of ['both','front','strip']){
    const original=cleanSettings({color,labelMode,layout:'mixed'}),s={...original,monochrome:true},renderings=new Map();
    for(const p of parts){
      const before=renderPart(p,original,fonts),after=renderPart(p,s,fonts);renderings.set(p.id,after);
      assert.deepEqual(colors(after.combined),new Set(['#FFFFFF','#000000']));
      assert.equal(geometry(after.combined),geometry(before.combined));
      assert.deepEqual(after.qrInfo,before.qrInfo);assert.deepEqual(after.issues,before.issues);
      assert.match(after.front,/<path[^>]+fill="#FFFFFF"/);
    }
    const page=buildLayout(parts,s).pages[0];
    for(const options of [{},{inline:true},{interactive:true,selected:parts[0].id}]){
      const sheet=renderSheet(page,s,renderings,options);
      assert.deepEqual(colors(sheet),new Set(['#FFFFFF','#000000']));
      assert.match(sheet,/stroke="#000000" stroke-width="0.15"/);
    }
  }
});

test('Dropdowns retain all presets and put unique project values first',()=>{
  const parts=[{id:'current',feeder:18,supplier:'我的商店'},{id:'other',feeder:20,supplier:'元件之家',enabled:false},{feeder:'20.0',supplier:' 元件之家 '},{feeder:12,supplier:'淘宝'},{feeder:'',supplier:''}];
  for(const key of ['feeder','supplier']){
    const options=fieldOptions(parts,key,'current');
    assert.deepEqual(options.filter(o=>!o.custom).map(o=>o.value),PRESETS[key].map(String));
    assert.deepEqual(options.slice(0,2).map(o=>o.value),key==='feeder'?['20','18']:['元件之家','我的商店']);
    assert.equal(new Set(options.map(o=>o.value)).size,options.length);
  }
});

test('Per-part QR opt-out survives copying, JSON and CSV without changing links',()=>{
  const original=part({noQr:true,url:'https://example.org/part'});
  assert.equal(cleanPart(original).noQr,true);
  const restored=restoreProject(JSON.parse(JSON.stringify({version:1,parts:[original]}))).parts[0];
  const csv=rowsToParts(parseDelimited(toCSV([original,part({noQr:false})]))).parts;
  for(const p of [restored,csv[0]]){assert.equal(p.noQr,true);assert.equal(p.url,original.url);}
  assert.equal(csv[1].noQr,false);assert.equal(part().noQr,false);assert.equal(part({noQr:'false'}).noQr,false);
  assert.equal(rowsToParts([['kind','value','不生成二维码'],['R','10k','是']]).parts[0].noQr,true);
});

test('QR opt-out removes QR artwork and warnings while reclaiming text space',()=>{
  const p=part({sku:'C25804',url:'https://example.org/part'}),s=settings();
  const withQr=renderPart(p,s,fonts),without=renderPart({...p,noQr:true},s,fonts),globalOff=renderPart(p,{...s,showQr:false},fonts);
  assert.ok(withQr.qrInfo);assert.equal(without.qrInfo,null);assert.equal(without.strip,globalOff.strip);
  assert.notEqual(without.strip,withQr.strip);assert.equal(without.front,withQr.front);
  const noLink=renderPart({...p,noQr:true,url:'',supplier:'淘宝'},s,fonts);
  assert.ok(!noLink.issues.some(i=>i.message.includes('二维码')||i.message.includes('链接')));
  assert.equal(renderPart(p,{...s,showQr:false},fonts).qrInfo,null);
  assert.ok(renderPart({...p,noQr:false},s,fonts).qrInfo);
});

test('CSV supports BOM, quoted multiline text, leading zeros and reordered aliases',()=>{
  const csv='\ufeffvalue,kind,package,rating,sku,feeder\r\n"100n",C,0603,"50V, X7R\nMLCC",C14663,8mm';
  const {parts}=rowsToParts(parseDelimited(csv));
  assert.equal(parts[0].footprint,'0603');assert.equal(parts[0].rating,'50V, X7R\nMLCC');assert.equal(parts[0].feeder,8);
  const roundtrip=rowsToParts(parseDelimited(toCSV(parts))).parts;
  assert.equal(roundtrip[0].rating,parts[0].rating);
});
test('Excel paste and Chinese column aliases retain values',()=>{
  const {parts}=rowsToParts(parseDelimited('类别\t数值\t封装\t份数\nR\t4.7k\t0402\t2'));
  assert.equal(parts[0].footprint,'0402');assert.equal(parts[0].copies,2);
});
test('Malformed headers and invalid dimensions fail before import',()=>{
  assert.throws(()=>rowsToParts([['kind','value','package','footprint'],['R','1k','0603','0402']]),/重复/);
  assert.throws(()=>rowsToParts([['kind','value','feeder'],['R','1k','-8']]),/6–50/);
  assert.throws(()=>parseDelimited('kind,value\nR,"abc'),/引号/);
  assert.throws(()=>rowsToParts([['kind','value'],['R','']]),/缺少/);
});
test('Project restoration normalizes settings and gives parts unique safe identities',()=>{
  const project=restoreProject({version:1,name:'项目',settings:{colors:{R:'" onclick="bad'},marginX:-10},parts:[{id:'same',kind:'R',value:'1k'},{id:'same',kind:'C',value:'1n'}]});
  assert.notEqual(project.parts[0].id,project.parts[1].id);assert.equal(project.settings.marginX,3);assert.equal(project.settings.colors.R,'#B77720');
});
test('116 pairs of 8 mm labels paginate as 115 + 1 on standard A4',()=>{
  const job=buildLayout([part({copies:116})],settings());
  assert.deepEqual(job.pages.map(p=>p.cells.length),[115,1]);
  assert.equal(job.pages[0].cells[0].width,8);assert.equal(job.pages[0].cells[0].height,48.25);
});
test('A5 settings survive project restore while older and invalid settings default to A4',()=>{
  const project=seedProject();project.settings.paperSize='A5';
  assert.equal(restoreProject(JSON.parse(JSON.stringify(project))).settings.paperSize,'A5');
  assert.equal(cleanSettings().paperSize,'A4');
  for(const paperSize of [undefined,'A3','constructor','__proto__'])assert.equal(cleanSettings({paperSize}).paperSize,'A4');
  assert.deepEqual(paperOf({paperSize:'A5'}),{name:'A5',width:148,height:210});
});
test('A5 repaginates 46 labels as 45 + 1 without scaling label dimensions',()=>{
  const p=part({copies:46}),a4=cleanSettings({paperSize:'A4'}),a5=cleanSettings({paperSize:'A5'});
  const large=buildLayout([p],a4),small=buildLayout([p],a5);
  assert.deepEqual(large.pages.map(page=>page.cells.length),[46]);
  assert.deepEqual(small.pages.map(page=>page.cells.length),[45,1]);
  assert.equal(small.pages[0].cells[0].width,large.pages[0].cells[0].width);
  assert.equal(small.pages[0].cells[0].height,large.pages[0].cells[0].height);
  assert.equal(renderPart(p,a5,fonts).combined,renderPart(p,a4,fonts).combined);
});
test('ISO B5/B6/B7 use their physical sizes and paginate at the correct boundaries',()=>{
  for(const [name,width,height,capacity] of [['B5',176,250,72],['B6',125,176,24],['B7',88,125,8]]){
    const s=cleanSettings({paperSize:name}),p=part({copies:capacity+1});
    assert.deepEqual(paperOf(s),{name,width,height});
    const pages=buildLayout([p],s).pages;
    assert.deepEqual(pages.map(page=>page.cells.length),[capacity,1]);
    const svg=renderSheet(pages[0],s,new Map([[p.id,renderPart(p,s,fonts)]]));
    assert.ok(svg.includes(`width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}"`));
    assert.equal(restoreProject({version:1,settings:s,parts:[p]}).settings.paperSize,name);
  }
});
test('Custom sizes preserve width/height order, decimals and values while using a preset',()=>{
  for(const [width,height] of [[120.5,80.5],[80.5,120.5],[100,100]]){
    const s=cleanSettings({paperSize:'custom',customWidth:width,customHeight:height,marginY:10}),p=part();
    const restored=restoreProject(JSON.parse(JSON.stringify({version:1,settings:s,parts:[p]}))).settings;
    assert.equal(restored.paperSize,'custom');
    assert.deepEqual(paperOf(restored),{name:'自定义',width,height});
    const preset=cleanSettings({...restored,paperSize:'A4'});
    assert.equal(preset.customWidth,width);assert.equal(preset.customHeight,height);
    assert.deepEqual(paperOf({...preset,paperSize:'custom'}),{name:'自定义',width,height});
    const page=buildLayout([p],s).pages[0],rendered=renderPart(p,s,fonts);
    assert.equal(rendered.combined,renderPart(p,settings(),fonts).combined);
    assert.ok(renderSheet(page,s,new Map([[p.id,rendered]])).includes(`width="${width}mm" height="${height}mm"`));
  }
});
test('Small custom sheets report unprintable labels or rulers instead of clipping',()=>{
  const p=part(),tiny=cleanSettings({paperSize:'custom',customWidth:40,customHeight:80,marginX:3,marginY:5});
  assert.throws(()=>buildLayout([p],tiny),/50 mm 校准线/);
  assert.equal(buildLayout([p],{...tiny,ruler:false}).total,1);
  assert.throws(()=>buildLayout([part({feeder:50})],{...tiny,ruler:false}),/超出可打印区域/);
  assert.throws(()=>buildLayout([p],{...tiny,ruler:false,customHeight:20}),/无法放入 自定义/);
  assert.deepEqual(paperOf({paperSize:'custom',customWidth:NaN,customHeight:Infinity}),{name:'自定义',width:210,height:297});
  const limits=cleanSettings({paperSize:'custom',customWidth:-1,customHeight:50000});
  assert.equal(limits.customWidth,20);assert.equal(limits.customHeight,2000);
});
test('Mixed widths and all label modes remain within paper margins without overlaps',()=>{
  const papers=[...Object.keys(PAPERS).map(paperSize=>({paperSize})),{paperSize:'custom',customWidth:200,customHeight:100},{paperSize:'custom',customWidth:90,customHeight:90,marginY:10}];
  for(const paperSettings of papers)for(const layout of ['page','row','mixed'])for(const labelMode of ['both','front','strip']){
    const s=cleanSettings({...paperSettings,layout,labelMode}),paper=paperOf(s);
    const input=[part({feeder:8,copies:31}),part({feeder:16,copies:24}),part({feeder:12,copies:7}),part({feeder:24,copies:9})];
    const job=buildLayout(input,s);assert.equal(job.pages.reduce((n,p)=>n+p.cells.length,0),71);
    for(const page of job.pages)for(const [i,c] of page.cells.entries()){
      assert.ok(c.x>=s.marginX&&c.x+c.width<=paper.width-s.marginX+.0001);assert.ok(c.y>=s.marginY&&c.y+c.height<=paper.height-s.marginY-7+.0001);
      for(const d of page.cells.slice(i+1))assert.ok(c.x+c.width<=d.x+.0001||d.x+d.width<=c.x+.0001||c.y+c.height<=d.y+.0001||d.y+d.height<=c.y+.0001);
    }
    if(layout==='mixed')assert.deepEqual(job.pages.flatMap(p=>p.cells.map(c=>c.part.id)),input.flatMap(p=>Array(p.copies).fill(p.id)));
  }
});
test('Only enabled parts print; print jobs are bounded',()=>{
  assert.equal(buildLayout([part({enabled:false})],settings()).pages.length,0);
  assert.throws(()=>buildLayout(Array.from({length:6},()=>part({copies:1000})),settings()),/5000/);
});
test('Fonts outline Chinese, units and sample labels without silent truncation',()=>{
  assert.deepEqual(fonts.geometry('测试电阻 Ω µF').missing,[]);
  const project=seedProject();for(const p of project.parts)assert.ok(!renderPart(p,project.settings,fonts).issues.some(i=>i.level==='error'));
  const long=renderPart(part({value:'非常非常非常非常非常非常非常长的元件型号'}),settings(),fonts);
  assert.ok(long.issues.some(i=>i.level==='error'));
});
test('QR override is preserved and includes a four-module quiet zone',()=>{
  const payload='https://example.org/元件/测试';assert.equal(qrPayload(part({url:payload,sku:'C123'})),payload);
  const qr=makeQR(payload);assert.equal(qr.total-qr.count,8);assert.ok(qr.path.startsWith('M4 4'));
  const rendered=renderPart(part({sku:'C25804'}),settings(),fonts);assert.equal(rendered.qrInfo.payload,'lcsc.com/product-detail/C25804.html');assert.ok(rendered.issues.some(i=>i.level==='warning'));
});
test('QR styles and separate payloads survive copy, JSON and CSV; old projects stay default',()=>{
  const original=part({qrStyle:'micro',microText:'00323882',url:'item.szlcsc.com/323882.html'});
  const restored=restoreProject({version:1,parts:[original]}).parts[0];
  const imported=rowsToParts(parseDelimited(toCSV([original])));
  assert.deepEqual(imported.unknown,[]);
  for(const p of [cleanPart(original),restored,imported.parts[0]]){
    assert.equal(p.qrStyle,'micro');assert.equal(qrPayload(p),'00323882');
    assert.equal(qrPayload({...p,qrStyle:'default'}),original.url);
  }
  assert.equal(restoreProject({version:1,parts:[{kind:'R',value:'1k'}]}).parts[0].qrStyle,'default');
  assert.equal(part({qrStyle:'unknown'}).qrStyle,'default');
});
test('Micro QR selects M1–M4 with two-module quiet zones and separate cache entries',()=>{
  for(const [payload,count] of [['12345',11],['323882',13],['C347222',13],['abc',15],['a'.repeat(15),17]]){
    const micro=makeQR(payload,'micro'),regular=makeQR(payload);
    assert.equal(micro.count,count);assert.equal(micro.total-count,4);
    assert.equal(micro.version,'M'+(count-9)/2);assert.match(micro.path,/^M2 2/);
    assert.ok(regular.count>=21);assert.equal(regular.total-regular.count,8);
    assert.equal(makeQR(payload,'micro'),micro);
  }
});
test('Micro QR enforces capacity without silently truncating or falling back',()=>{
  for(const value of ['1'.repeat(35),'A'.repeat(21),'a'.repeat(15)])assert.equal(makeQR(value,'micro').count,17);
  for(const value of ['1'.repeat(36),'A'.repeat(22),'a'.repeat(16),'item.szlcsc.com/323882.html'])assert.throws(()=>makeQR(value,'micro'),/超出容量/);
  assert.throws(()=>makeQR('','micro'),/请填写/);
  const p=part({qrStyle:'micro',microText:'a'.repeat(16)}),s=settings();
  assert.ok(renderPart(p,s,fonts).issues.some(i=>i.level==='error'&&i.message.includes('Micro QR')));
  for(const [input,options] of [[{...p,noQr:true},s],[p,{...s,showQr:false}],[p,{...s,labelMode:'front'}]]){
    assert.ok(!renderPart(input,options,fonts).issues.some(i=>i.message.includes('Micro QR')));
  }
});
test('Micro QR is vector artwork shared by label and A4 export, with suitable text hints',()=>{
  const p=part({qrStyle:'micro',microText:'323882'}),s=settings(),r=renderPart(p,s,fonts);
  assert.equal(r.qrInfo.payload,'323882');assert.equal(r.qrInfo.modules,13);
  assert.equal(r.qrInfo.style,'micro');assert.ok(r.qrInfo.module>.4);
  assert.ok(!r.issues.some(i=>i.level==='error'||i.message.includes('协议')));
  assert.match(r.strip,new RegExp(makeQR('323882','micro').path.slice(0,25)));
  const svg=renderSheet(buildLayout([p],s).pages[0],s,new Map([[p.id,r]]),{inline:true});
  assert.match(svg,/width="210mm" height="297mm"/);assert.ok(svg.includes(r.combined));
  assert.doesNotMatch(svg,/<image\b|NaN|Infinity/);
});
test('Export is physical A4, entirely vector, without editing overlays',()=>{
  const p=part(),s=settings(),r=new Map([[p.id,renderPart(p,s,fonts)]]),page=buildLayout([p],s).pages[0];
  const svg=renderSheet(page,s,r,{inline:true});assert.match(svg,/width="210mm" height="297mm"/);assert.doesNotMatch(svg,/<text\b|<image\b|label-hit|<use\b/);assert.match(svg,/<path/);
});
test('A5 SVG and its centered calibration ruler retain actual millimetres',()=>{
  const p=part(),s=cleanSettings({paperSize:'A5'}),page=buildLayout([p],s).pages[0];
  const svg=renderSheet(page,s,new Map([[p.id,renderPart(p,s,fonts)]]),{inline:true});
  assert.match(svg,/width="148mm" height="210mm" viewBox="0 0 148 210"/);
  assert.match(svg,/A5 标签，第 1 页/);
  assert.match(svg,/<rect x="0" y="0" width="148" height="210" fill="#FFFFFF"/);
  assert.match(svg,/d="M49 192L99 192"/);
  assert.doesNotMatch(svg,/<image\b|label-hit|NaN|Infinity/);
});
test('Crop marks never cross artwork on densely packed pages',()=>{
  for(const paperSize of Object.keys(PAPERS))for(const layout of ['page','row','mixed']){
    const p=part({copies:160}),s=cleanSettings({paperSize,layout}),r=new Map([[p.id,renderPart(p,s,fonts)]]);
    for(const page of buildLayout([p],s).pages){
      const svg=renderSheet(page,s,r);
      const lines=[...svg.matchAll(/<path d="M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)" stroke=/g)].map(m=>m.slice(1).map(Number));
      for(const [x1,y1,x2,y2] of lines)for(const cell of page.cells){
        const insideX=x1>cell.x+.0001&&x1<cell.x+cell.width-.0001;
        const insideY=y1>cell.y+.0001&&y1<cell.y+cell.height-.0001;
        if(x1===x2&&insideX)assert.ok(Math.max(y1,y2)<=cell.y||Math.min(y1,y2)>=cell.y+cell.height);
        if(y1===y2&&insideY)assert.ok(Math.max(x1,x2)<=cell.x||Math.min(x1,x2)>=cell.x+cell.width);
      }
    }
  }
});
test('PDF flattens rotation and preserves every quadratic glyph segment',()=>{
  const matrix=transformMatrix('translate(18 31.25) rotate(90)');
  const ops=pathOperations('M0 0h37v8h-37z',matrix);
  assert.deepEqual(ops[0],{op:'m',c:[18,31.25]});
  assert.ok(Math.abs(ops[1].c[1]-68.25)<1e-8);
  assert.ok(Math.abs(ops[2].c[0]-10)<1e-8);
  const glyph=pathOperations('M0 0Q3 3 6 0z');assert.equal(glyph[1].op,'c');assert.deepEqual(glyph[1].c,[2,2,4,2,6,0]);
  const path=fonts.geometry('LCSC C25804').pathData;
  assert.doesNotMatch(path,/NaN|Infinity/);
  const commands=pathOperations(path,multiply(matrix,transformMatrix('translate(0.552 14.0827) scale(1.85)')));
  assert.ok(commands.length>100);assert.ok(commands.flatMap(c=>c.c).every(Number.isFinite));
});
test('Invisible footprint errors identify the source field once, not each rendered label',()=>{
  const p=part({kind:'IC',value:'AMS1117',footprint:'SOT-223\u200B',feeder:12});
  const errors=renderPart(p,settings(),fonts).issues.filter(i=>i.type==='unsupported-character');
  assert.equal(errors.length,1);const issue=errors[0];
  assert.equal(issue.fieldKey,'footprint');assert.equal(issue.position,8);assert.equal(issue.codePoint,'U+200B');
  assert.equal(issue.context,'SOT-223[U+200B]');assert.match(issue.message,/零宽空格/);
  assert.deepEqual([issue.start,issue.end],[7,8]);
  assert.equal(removeUnsupportedCharacter(p.footprint,issue),'SOT-223');
  assert.equal(removeUnsupportedCharacter('SOT-223X',issue),null);
  assert.ok(!renderPart({...p,footprint:'SOT-223'},settings(),fonts).issues.some(i=>i.level==='error'));
});
test('Unsupported non-BMP characters retain code point positions and UTF-16 selections',()=>{
  const value='😀A\u200B';
  const issues=unsupportedIssues(value,['😀','\u200B'],[{key:'value',label:'数值 / 型号',value}]);
  assert.equal(issues[0].codePoint,'U+1F600');assert.equal(issues[0].removable,false);
  assert.equal(issues[1].position,3);assert.deepEqual([issues[1].start,issues[1].end],[3,4]);
  assert.equal(removeUnsupportedCharacter(value,issues[1]),'😀A');
});
test('Composite specifications map unsupported characters back to editable source fields',()=>{
  const p=part({rating:'50V',subtype:'MLCC\u200B',feeder:16});
  const issues=renderPart(p,settings(),fonts).issues.filter(i=>i.type==='unsupported-character');
  assert.equal(issues.length,1);assert.equal(issues[0].fieldKey,'subtype');assert.equal(issues[0].position,5);
  const hidden=renderPart(p,cleanSettings({showSpec:false}),fonts).issues;
  assert.ok(!hidden.some(i=>i.type==='unsupported-character'));
});

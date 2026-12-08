import {VERSION,STORAGE_KEY,COLUMNS,COLORS,KINDS,cleanPart,cleanSettings,seedProject,restoreProject,classOf,normalizedValue,parseDelimited,rowsToParts,toCSV,fieldOptions,paperOf} from './model.js';
import {buildLayout} from './layout.js';
import {FontEngine,esc,renderPart,renderSheet,wrapSVG} from './render.js';
import {drawSvgToPdf} from './pdf.js';
import {characterName,removeUnsupportedCharacter} from './characters.js';
import {attachChoices} from './choices.js';
import {CUT_PRESETS,cutPlan,renderCutSheet,renderCutDiagram} from './paper-cuts.js';

const $=id=>document.getElementById(id);
let project=seedProject(),selected='',fonts=null,layout={pages:[],total:0},renderings=new Map(),pageIndex=0,jobError='',undoState=null,importState=null,busy=false;
let toastTimer,saveTimer,renderTimer,renderPending=false;
let cutPresetId=null,cutPrintJob=null;
try {const raw=localStorage.getItem(STORAGE_KEY);if(raw)project=restoreProject(JSON.parse(raw));}catch {setTimeout(()=>toast('上次保存的数据无法读取，已载入示例。原记录会在下一次编辑时更新。',false,12000),500);}
selected=project.parts[0]?.id||'';
function current(){return project.parts.find(p=>p.id===selected);}
const choices=['kind','feeder','supplier'].map(key=>attachChoices($('choice-'+key),key==='kind'?undefined:()=>fieldOptions(project.parts,key,selected)));
function save(){
  $('save-status').textContent='保存中…';clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(project));$('save-status').textContent='已自动保存到此浏览器';}
    catch{$('save-status').textContent='本机存储不可用，请保存工程文件';toast('自动保存失败，请通过“保存 / 导出”备份工程。',false,12000);}
  },250);
}
function snapshot(){undoState=structuredClone(project);}
function toast(message,undo=false,delay=6500){clearTimeout(toastTimer);$('toast').querySelector('span').textContent=message;$('undo').hidden=!undo;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,delay);}
function updateProject(){save();renderList();renderPending=true;updateExportButtons();clearTimeout(renderTimer);renderTimer=setTimeout(renderWork,100);}
function activeTab(tab){
  choices.forEach(choice=>choice.close());
  for(const name of ['parts','settings']){$('tab-'+name).setAttribute('aria-selected',String(name===tab));$(name+'-panel').hidden=name!==tab;}
}
function renderList(){
  $('part-count').textContent=`${project.parts.length} 种元件 · ${project.parts.filter(p=>p.enabled).length} 种待打印`;
  $('part-list').innerHTML=project.parts.map(p=>`<div class="part-row ${p.id===selected?'selected':''} ${!p.enabled?'excluded':''}"><input type="checkbox" data-enable="${p.id}" ${p.enabled?'checked':''} aria-label="打印 ${esc(p.value||'未命名元件')}"><button class="part-select" data-select="${p.id}" aria-pressed="${p.id===selected}"><span class="kind-badge" style="background:${p.color||project.settings.colors[classOf(p.kind)]}">${esc(classOf(p.kind))}</span><span class="part-info"><strong>${esc(normalizedValue(p)||'未命名元件')}</strong><small>${esc([p.footprint,p.sku].filter(Boolean).join(' · ')||KINDS[p.kind]||p.kind)} · ${p.feeder} mm</small></span><span class="part-amount">× ${p.copies}</span></button></div>`).join('');
}
function fillEditor(){
  clearCharacterLocation();
  choices.forEach(choice=>choice.close());
  const p=current();$('part-form').hidden=!p;$('editor-empty').hidden=!!p;
  if(!p)return;
  const kind=$('field-kind');for(const option of [...kind.options])if(option.dataset.custom)option.remove();
  if(![...kind.options].some(o=>o.value===p.kind)){const option=new Option(p.kind,p.kind);option.dataset.custom='true';kind.add(option);}
  for(const key of [...COLUMNS,'color']){const input=$('field-'+key);if(input){if(input.type==='checkbox')input.checked=!!p[key];else input.value=key==='color'?(p.color||project.settings.colors[classOf(p.kind)]):p[key];input.removeAttribute('aria-invalid');}}
  choices.forEach(choice=>choice.sync());
  fillQrEditor();
}
function fillQrEditor(){
  const p=current();if(!p)return;
  const micro=p.qrStyle==='micro';
  for(const radio of document.querySelectorAll('input[name="qrStyle"]'))radio.checked=radio.value===p.qrStyle;
  $('default-qr-content').hidden=micro;$('micro-qr-content').hidden=!micro;
}
function fillSettings(){
  const form=$('settings-form');
  for(const [key,value] of Object.entries(project.settings)){const field=form.elements.namedItem(key);if(field){if(field.type==='checkbox')field.checked=value;else field.value=value;}}
  $('category-colors').innerHTML=Object.entries(project.settings.colors).map(([kind,color])=>`<label><input type="color" data-category="${kind}" value="${color}" aria-label="${kind} 类别颜色">${kind}</label>`).join('');
  syncPaperUi();
  syncColorUi();
}
function syncColorUi(){
  const monochrome=project.settings.monochrome;
  $('settings-form').elements.namedItem('color').disabled=monochrome;
  for(const input of $('category-colors').querySelectorAll('input'))input.disabled=monochrome;
  $('category-colors').classList.toggle('color-ignored',monochrome);
  $('field-color').disabled=monochrome;$('reset-part-color').disabled=monochrome;
  $('part-monochrome-note').hidden=!monochrome;
}
function syncPaperUi(){
  const paper=paperOf(project.settings);
  const custom=project.settings.paperSize==='custom',orientation=paper.width===paper.height?'方形':paper.width>paper.height?'横向':'纵向';
  $('custom-paper-fields').hidden=!custom;
  for(const key of ['customWidth','customHeight'])$('settings-form').elements.namedItem(key).disabled=!custom;
  $('paper-badge').textContent=`${paper.name} · ${orientation}`;
  $('paper-description').textContent=`${paper.width} × ${paper.height} mm · 整张不干胶，打印后裁切`;
  $('preview-title').textContent=`${paper.name} 打印预览`;
  $('print-paper-name').textContent=custom?`${paper.width} × ${paper.height} mm`:`${paper.name} ${orientation}`;
  document.documentElement.style.setProperty('--paper-ratio',`${paper.width} / ${paper.height}`);
  setPrintPaper(cutPrintJob?.paper||paper);
}
function setPrintPaper(paper){
  document.documentElement.style.setProperty('--paper-width',paper.width+'mm');
  document.documentElement.style.setProperty('--paper-height',paper.height+'mm');
  $('print-page-style').textContent=`@page{size:${paper.width}mm ${paper.height}mm;margin:0}`;
}
function selectPart(id){selected=id;renderList();fillEditor();renderPreview();renderDetail();}
function invalidFields(){return !$('settings-form').checkValidity()|| (!!current()?.enabled&&!$('part-form').checkValidity());}
function issuesOfJob(){return project.parts.filter(p=>p.enabled).flatMap(p=>(renderings.get(p.id)?.issues||[]).map(issue=>({...issue,part:p})));}
function canExport(){return fonts&&!busy&&!renderPending&&!jobError&&!invalidFields()&&layout.pages.length>0&&!issuesOfJob().some(i=>i.level==='error');}
function updateExportButtons(){
  const disabled=!canExport();$('print-open').disabled=disabled;$('export-svg').disabled=disabled;
  $('export-json').disabled=busy;$('export-csv').disabled=busy;
}
function renderWork(){
  if(!fonts)return;
  syncPaperUi();
  syncColorUi();
  renderPending=false;
  jobError='';renderings=new Map();
  try{
    for(const p of project.parts)renderings.set(p.id,renderPart(p,project.settings,fonts));
    layout=buildLayout(project.parts,project.settings);
  }catch(error){jobError=error.message;layout={pages:[],total:0};}
  pageIndex=Math.max(0,Math.min(pageIndex,layout.pages.length-1));
  renderPreview();renderDetail();renderJobIssues();updateExportButtons();
}
function renderPreview(){
  if(!fonts)return;
  const page=layout.pages[pageIndex],paper=paperOf(project.settings);
  $('paper-wrap').hidden=!page;$('empty-preview').hidden=!!page;
  $('job-summary').textContent=page?`${project.parts.filter(p=>p.enabled).length} 种元件 · ${layout.total} 套标签 · ${layout.pages.length} 页`:(jobError?'排版需要调整':'尚无待打印标签');
  $('page-info').textContent=page?`${pageIndex+1} / ${layout.pages.length}`:'0 / 0';
  $('page-prev').disabled=pageIndex===0||!page;$('page-next').disabled=!page||pageIndex===layout.pages.length-1;
  if(page){$('paper').innerHTML=renderSheet(page,project.settings,renderings,{interactive:true,selected,idPrefix:'preview'});$('page-width-note').textContent=`本页 ${page.cells.length} 套 · ${page.width?page.width+' mm 编带':'混合宽度'} · ${paper.name} ${paper.width} × ${paper.height} mm`;}
  else $('page-width-note').textContent='以实际毫米排版';
  applyZoom();
}
function applyZoom(){
  const stage=$('preview-stage'),zoom=$('zoom').value,paper=paperOf(project.settings);
  const spacing=getComputedStyle($('paper-wrap'));
  const horizontal=parseFloat(spacing.paddingLeft)+parseFloat(spacing.paddingRight)+2;
  const vertical=parseFloat(spacing.paddingTop)+parseFloat(spacing.paddingBottom)+2;
  const fit=Math.min(stage.clientWidth-horizontal,(stage.clientHeight-vertical)*paper.width/paper.height);
  $('paper').style.width=(zoom==='fit'?Math.max(1,fit):paper.width*96/25.4*Number(zoom)/100)+'px';
}
function renderDetail(){
  if(!fonts)return;
  const p=current(),r=p&&renderings.get(p.id),s=project.settings;
  if(!p||!r){$('label-detail').innerHTML='<p class="small muted">选择一个元件查看标签。</p>';$('detail-size').textContent='';$('selected-issues').innerHTML='';return;}
  const front=s.labelMode!=='strip'?`<div class="label-sample"><span>前端 · ${p.feeder} × ${s.frontLength} mm</span>${wrapSVG(r.front,p.feeder,s.frontLength,'前端标签：'+p.value)}</div>`:'';
  const strip=s.labelMode!=='front'?`<div class="label-sample"><span>顶部 · ${s.stripLength} × ${p.feeder} mm</span>${wrapSVG(r.strip,s.stripLength,p.feeder,'顶部标签：'+p.value)}</div>`:'';
  $('label-detail').innerHTML=front+strip;
  const svgs=$('label-detail').querySelectorAll('svg');
  svgs.forEach(svg=>svg.style.width=Number(svg.getAttribute('viewBox').split(' ')[2])*8+'px');
  $('detail-size').textContent=p.enabled?`${p.copies} 套待打印`:'本元件未勾选打印';
  $('selected-issues').innerHTML=r.issues.map((issue,index)=>`<div class="issue ${issue.level}"><div class="issue-content"><span>${esc(issue.message)}</span>${issue.context?`<code class="character-context">${esc(issue.context)}</code>`:''}${issue.fieldKey?`<div class="issue-actions"><button type="button" class="text-button" data-character-action="locate" data-issue-index="${index}">定位到${esc(issue.fieldLabel)}</button>${issue.removable?`<button type="button" class="text-button" data-character-action="remove" data-issue-index="${index}">移除此${esc(characterName(issue.character))}</button>`:''}</div>`:''}</div></div>`).join('');
}
function renderJobIssues(){
  let html='';const issues=issuesOfJob(),errors=issues.filter(i=>i.level==='error'),warnings=issues.filter(i=>i.level==='warning');
  if(jobError)html=`<div class="job-message">${esc(jobError)}</div>`;
  else if(invalidFields())html='<div class="job-message">有字段未填写或超出允许范围，请检查左侧输入后再导出。</div>';
  else if(errors.length){const first=errors[0];html=`<div class="job-message">${errors.length} 个内容问题阻止导出。<button data-issue-select="${first.part.id}">查看 ${esc(first.part.value||'未命名元件')}</button>：${esc(first.message)}</div>`;}
  else if(warnings.length)html=`<div class="job-message warning">${new Set(warnings.map(i=>i.part.id)).size} 种元件有打印提示。导出前请检查二维码尺寸与链接。</div>`;
  $('job-issues').innerHTML=html;
}
function clearCharacterLocation(){
  $('character-location')?.remove();
  document.querySelectorAll('.character-target').forEach(input=>{input.classList.remove('character-target');if(input.getAttribute('aria-describedby')==='character-location')input.removeAttribute('aria-describedby');});
}
function locateCharacter(issue){
  const p=current(),input=issue.fieldKey&&$('field-'+issue.fieldKey);
  if(!p||!input)return;
  if(String(p[issue.fieldKey]).slice(issue.start,issue.end)!==issue.character){renderWork();toast('内容已变化，请根据更新后的提示定位。');return;}
  activeTab('parts');clearCharacterLocation();
  const details=input.closest('details');if(details)details.open=true;
  input.classList.add('character-target');input.setAttribute('aria-describedby','character-location');
  const note=document.createElement('div');note.id='character-location';note.className='field-character-note';note.setAttribute('role','status');
  note.innerHTML=`<span>已选中第 ${issue.position} 个字符：${esc(characterName(issue.character))}（${issue.codePoint}）</span><code>${esc(issue.context)}</code>`;
  (input.closest('.field-group')||input.parentElement).append(note);input.focus();input.setSelectionRange(issue.start,issue.end);input.scrollIntoView({block:'center',behavior:'auto'});
}
function download(data,type,name){
  const blob=data instanceof Blob?data:new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function filename(suffix){return (project.name||'smd-labels').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_')+suffix;}
function addPart(){if(project.parts.length>=1000){toast('本工程已达到 1000 种元件上限。');return;}const p=cleanPart({kind:'R',value:'10k',footprint:'0603',feeder:current()?.feeder||8});project.parts.push(p);selected=p.id;activeTab('parts');fillEditor();updateProject();$('field-value').focus();$('field-value').select();}
$('tab-parts').addEventListener('click',()=>activeTab('parts'));
$('tab-settings').addEventListener('click',()=>activeTab('settings'));
document.querySelectorAll('[role=tab]').forEach(tab=>tab.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const next=tab.id==='tab-parts'?'settings':'parts';activeTab(next);$('tab-'+next).focus();e.preventDefault();}}));
$('project-name').addEventListener('input',e=>{project.name=e.target.value;save();});
$('add-part').addEventListener('click',addPart);$('empty-add').addEventListener('click',addPart);
$('part-list').addEventListener('click',e=>{const button=e.target.closest('[data-select]');if(button)selectPart(button.dataset.select);});
$('part-list').addEventListener('change',e=>{const p=project.parts.find(p=>p.id===e.target.dataset.enable);if(p){p.enabled=e.target.checked;updateProject();}});
$('part-form').addEventListener('submit',e=>e.preventDefault());
$('part-form').addEventListener('input',e=>{
  clearCharacterLocation();
  const field=e.target,p=current();if(!p||!field.name)return;
  if(field.type!=='number')p[field.name]=field.type==='checkbox'?field.checked:field.value;
  if(!field.checkValidity()){field.setAttribute('aria-invalid','true');if(field.type!=='number')updateProject();renderJobIssues();updateExportButtons();return;}
  field.removeAttribute('aria-invalid');p[field.name]=field.type==='checkbox'?field.checked:['feeder','copies'].includes(field.name)?Number(field.value):field.value;
  if(field.name==='kind'&&!p.color)$('field-color').value=project.settings.colors[classOf(p.kind)];
  if(field.name==='qrStyle')fillQrEditor();
  updateProject();
});
$('part-form').addEventListener('focusout',e=>{const f=e.target;if(f.type==='number'&&!f.checkValidity()&&current()){f.value=current()[f.name];f.removeAttribute('aria-invalid');renderJobIssues();updateExportButtons();toast('数字超出允许范围，已恢复上次有效值。');}});
$('reset-part-color').addEventListener('click',()=>{const p=current();if(p){p.color='';fillEditor();updateProject();}});
$('duplicate-part').addEventListener('click',()=>{if(!current())return;if(project.parts.length>=1000){toast('本工程已达到 1000 种元件上限。');return;}const copy=cleanPart(current());project.parts.splice(project.parts.indexOf(current())+1,0,copy);selected=copy.id;fillEditor();updateProject();toast('已复制元件。');});
$('delete-part').addEventListener('click',()=>{const p=current();if(!p)return;snapshot();const index=project.parts.indexOf(p);project.parts.splice(index,1);selected=project.parts[Math.min(index,project.parts.length-1)]?.id||'';fillEditor();updateProject();toast(`已删除 ${p.value||'元件'}`,true);});
$('undo').addEventListener('click',()=>{if(!undoState)return;project=undoState;undoState=null;selected=project.parts[0]?.id||'';$('project-name').value=project.name;fillEditor();fillSettings();updateProject();toast('已撤销。');});
$('settings-form').addEventListener('submit',e=>e.preventDefault());
$('settings-form').addEventListener('input',e=>{
  const field=e.target;
  if(field.dataset.category){project.settings.colors[field.dataset.category]=field.value;if(current()&&!current().color)$('field-color').value=project.settings.colors[classOf(current().kind)];}
  else if(field.name){if(!field.checkValidity()){field.setAttribute('aria-invalid','true');renderJobIssues();updateExportButtons();return;}field.removeAttribute('aria-invalid');project.settings[field.name]=field.type==='checkbox'?field.checked:field.type==='number'?Number(field.value):field.value;}
  if(field.name==='paperSize'){
    for(const key of ['customWidth','customHeight']){const input=$('settings-form').elements.namedItem(key);input.value=project.settings[key];input.removeAttribute('aria-invalid');}
    syncPaperUi();
  }
  updateProject();
});
$('settings-form').addEventListener('focusout',e=>{const f=e.target;if(f.type==='number'&&!f.checkValidity()){f.value=project.settings[f.name];f.removeAttribute('aria-invalid');renderJobIssues();updateExportButtons();toast('设置超出允许范围，已恢复上次有效值。');}});
$('reset-settings').addEventListener('click',()=>{snapshot();project.settings=cleanSettings();fillSettings();updateProject();toast('已恢复默认纸张与样式。',true);});
$('page-prev').addEventListener('click',()=>{pageIndex=Math.max(0,pageIndex-1);renderPreview();});
$('page-next').addEventListener('click',()=>{pageIndex=Math.min(layout.pages.length-1,pageIndex+1);renderPreview();});
$('zoom').addEventListener('change',applyZoom);new ResizeObserver(applyZoom).observe($('preview-stage'));
$('paper').addEventListener('click',e=>{const target=e.target.closest('[data-part-id]');if(target){selectPart(target.dataset.partId);activeTab('parts');}});
$('paper').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.dataset.partId){e.preventDefault();selectPart(e.target.dataset.partId);activeTab('parts');}});
$('job-issues').addEventListener('click',e=>{const button=e.target.closest('[data-issue-select]');if(button){selectPart(button.dataset.issueSelect);activeTab('parts');const issue=renderings.get(selected)?.issues.find(i=>i.level==='error');if(issue?.fieldKey)locateCharacter(issue);}});
$('selected-issues').addEventListener('click',e=>{
  const button=e.target.closest('[data-character-action]');if(!button)return;
  const issue=renderings.get(selected)?.issues[Number(button.dataset.issueIndex)],p=current();if(!issue?.fieldKey||!p)return;
  if(button.dataset.characterAction==='locate'){locateCharacter(issue);return;}
  const cleaned=removeUnsupportedCharacter(String(p[issue.fieldKey]),issue);
  if(cleaned===null){renderWork();toast('内容已变化，请根据更新后的提示操作。');return;}
  snapshot();p[issue.fieldKey]=cleaned;fillEditor();updateProject();toast(`已从${issue.fieldLabel}移除${characterName(issue.character)}（${issue.codePoint}）。`,true);
});
$('export-menu-button').addEventListener('click',()=>{const menu=$('export-menu');menu.hidden=!menu.hidden;$('export-menu-button').setAttribute('aria-expanded',String(!menu.hidden));});
document.addEventListener('click',e=>{if(!e.target.closest('.menu-wrap')){$('export-menu').hidden=true;$('export-menu-button').setAttribute('aria-expanded','false');}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('export-menu').hidden=true;$('export-menu-button').setAttribute('aria-expanded','false');}});
$('export-json').addEventListener('click',()=>{download(JSON.stringify(project,null,2),'application/json',filename('.smd-labels.json'));$('export-menu').hidden=true;toast('工程已导出，包含清单、颜色与纸张设置。');});
$('export-csv').addEventListener('click',()=>{download(toCSV(project.parts),'text/csv;charset=utf-8',filename('.csv'));$('export-menu').hidden=true;});
$('export-svg').addEventListener('click',()=>{if(!canExport())return;download(renderSheet(layout.pages[pageIndex],project.settings,renderings),'image/svg+xml',filename(`-${paperOf(project.settings).name}-${String(pageIndex+1).padStart(2,'0')}.svg`));$('export-menu').hidden=true;});
function resetImport(){importState=null;$('import-file').value='';$('paste-input').value='';$('import-result').hidden=true;$('import-error').textContent='';$('apply-import').disabled=true;}
$('import-open').addEventListener('click',()=>{resetImport();$('import-dialog').showModal();});
function stageImport(result){
  importState=result;const parts=result.project?.parts||result.parts;
  $('import-error').textContent=result.unknown?.length?'已忽略额外列：'+result.unknown.join('、'):'';
  $('import-summary').textContent=`${parts.length} 种元件${result.project?' · 工程：'+result.project.name:''}`;
  $('import-preview').innerHTML='<table><thead><tr><th>类别</th><th>数值 / 型号</th><th>封装</th><th>宽度</th></tr></thead><tbody>'+parts.slice(0,6).map(p=>`<tr><td>${esc(p.kind)}</td><td>${esc(p.value)}</td><td>${esc(p.footprint)}</td><td>${p.feeder} mm</td></tr>`).join('')+'</tbody></table>';
  $('import-mode').hidden=!!result.project;$('import-result').hidden=false;$('apply-import').disabled=false;$('apply-import').textContent=result.project?'恢复工程并替换当前清单':'导入清单';
}
async function readImport(file){
  importState=null;$('apply-import').disabled=true;$('import-result').hidden=true;$('import-error').textContent='';
  if(!file)return;
  try{
    if(file.size>20*1024*1024)throw new Error('文件超过 20 MB，请拆分后导入。');
    if(/\.json$/i.test(file.name)){stageImport({project:restoreProject(JSON.parse(await file.text()))});}
    else if(/\.xls[xm]$/i.test(file.name)){
      const workbook=window.XLSX.read(await file.arrayBuffer(),{type:'array',cellText:true,cellDates:false});
      const sheet=workbook.Sheets[workbook.SheetNames.includes('parts')?'parts':workbook.SheetNames[0]];
      const range=window.XLSX.utils.decode_range(sheet['!ref']||'A1');if(range.e.r>10001||range.e.c>200)throw new Error('表格范围过大，请只保留元件数据区域后再导入。');
      stageImport(rowsToParts(window.XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,defval:'',blankrows:false})));
    }else if(/\.(csv|tsv)$/i.test(file.name))stageImport(rowsToParts(parseDelimited(await file.text())));
    else throw new Error('请选择 CSV、TSV、XLSX 或工程 JSON 文件。');
  }catch(error){$('import-error').textContent=error.message;}
}
$('import-file').addEventListener('change',e=>readImport(e.target.files[0]));
for(const name of ['dragover','dragenter'])$('file-drop').addEventListener(name,e=>{e.preventDefault();$('file-drop').classList.add('dragging');});
for(const name of ['dragleave','drop'])$('file-drop').addEventListener(name,e=>{e.preventDefault();$('file-drop').classList.remove('dragging');});
$('file-drop').addEventListener('drop',e=>readImport(e.dataTransfer.files[0]));
$('parse-paste').addEventListener('click',()=>{try{stageImport(rowsToParts(parseDelimited($('paste-input').value)));}catch(error){importState=null;$('import-result').hidden=true;$('apply-import').disabled=true;$('import-error').textContent=error.message;}});
$('download-template').addEventListener('click',()=>download(toCSV(seedProject().parts),'text/csv;charset=utf-8','smd-parts-template.csv'));
$('apply-import').addEventListener('click',()=>{
  if(!importState)return;
  const replace=document.querySelector('input[name=import-mode]:checked').value==='replace';
  if(!importState.project&&!replace&&project.parts.length+importState.parts.length>1000){$('import-error').textContent='追加后超过 1000 种元件，请选择替换或拆分工程。';return;}
  snapshot();
  if(importState.project)project=importState.project;
  else project.parts=replace?importState.parts:[...project.parts,...importState.parts];
  selected=importState.parts?.[0]?.id||project.parts[0]?.id||'';pageIndex=0;$('project-name').value=project.name;fillEditor();fillSettings();updateProject();$('import-dialog').close();toast('导入完成。',true);activeTab('parts');
});
function printWarnings(){return issuesOfJob().filter(i=>i.level==='warning');}
function selectedCutPlan(){return cutPlan(cutPresetId||CUT_PRESETS[0].id);}
function updateCutTemplate(){
  const plan=selectedCutPlan(),{source,target,count}=plan;
  $('cut-diagram').innerHTML=renderCutDiagram(plan);
  $('cut-source').textContent=`原纸：${source.name} · ${source.width} × ${source.height} mm`;
  $('cut-result').textContent=`${count===4?'先横向对半，再分别将两半对半裁切':'沿纸张长边的中点对半裁切'}，得到 ${count} 张 ${target.name}。`;
  $('cut-size-note').textContent=plan.actualWidth!==target.width||plan.actualHeight!==target.height
    ?`正中对半的实际尺寸是 ${plan.actualWidth} × ${plan.actualHeight} mm，比标称 ${target.name} 的短边多 0.5 mm；需要精确尺寸时，可再修去这 0.5 mm。`
    :`裁切后每张 ${plan.actualWidth} × ${plan.actualHeight} mm，B 系列按 ISO 尺寸。`;
  $('cut-print-help').textContent=`打印时选 ${source.name} 原纸、100% / 实际大小，并关闭页眉页脚。仅打印裁切标记，不包含元件标签。`;
  $('cut-apply').textContent=`用 ${target.name} 排标签 →`;
  $('cut-ink-help').textContent=$('cut-full-lines').checked?'完整虚线会穿过纸面，沿线裁切。':'只打印距纸边 5–10 mm 的短标记，中间留白；四等分也保留第二刀的定位标记。';
  $('cut-status').textContent='';
}
$('paper-cuts-open').addEventListener('click',()=>{
  if(!cutPresetId){const name=paperOf(project.settings).name;cutPresetId=(CUT_PRESETS.find(p=>p.source===name)||CUT_PRESETS.find(p=>p.target===name)||CUT_PRESETS[0]).id;}
  $('cut-presets').innerHTML=CUT_PRESETS.map(p=>`<label class="cut-preset"><input type="radio" name="cut-preset" value="${p.id}" ${p.id===cutPresetId?'checked':''}><span><strong>${p.source} → ${p.columns*p.rows} 张 ${p.target}</strong><small>${p.columns*p.rows===4?'四等分':'对半切'}</small></span></label>`).join('');
  updateCutTemplate();$('paper-cuts-dialog').showModal();
});
$('cut-presets').addEventListener('change',e=>{if(e.target.name==='cut-preset'){cutPresetId=e.target.value;updateCutTemplate();}});
$('cut-full-lines').addEventListener('change',updateCutTemplate);
function cutFilename(extension){return `paper-cut-${selectedCutPlan().id}${$('cut-full-lines').checked?'-dashed':''}.${extension}`;}
$('cut-svg').addEventListener('click',()=>{
  download(renderCutSheet(selectedCutPlan(),$('cut-full-lines').checked,project.settings.monochrome),'image/svg+xml',cutFilename('svg'));
  $('cut-status').textContent='已下载实际毫米尺寸的 SVG；打印时保持 100% 比例。';
});
$('cut-pdf').addEventListener('click',()=>{
  try{
    const plan=selectedCutPlan(),{source}=plan;
    const pdf=new window.jspdf.jsPDF({unit:'mm',format:[source.width,source.height],orientation:'portrait',compress:true,precision:5});
    pdf.setProperties({title:`${source.name} to ${plan.count} x ${plan.target.name} - paper cutting guide`,creator:'SMD Label Studio'});
    const svg=new DOMParser().parseFromString(renderCutSheet(plan,$('cut-full-lines').checked,project.settings.monochrome),'image/svg+xml').documentElement;
    drawSvgToPdf(pdf,svg);download(pdf.output('blob'),'application/pdf',cutFilename('pdf'));
    $('cut-status').textContent=`已下载 ${source.name} 裁切模板 PDF。打印时选择“实际大小”。`;
  }catch(error){$('cut-status').textContent='裁切模板导出失败：'+error.message;console.error(error);}
});
function makeCutPrintJob(){const plan=selectedCutPlan();return {paper:plan.source,svg:renderCutSheet(plan,$('cut-full-lines').checked,project.settings.monochrome)};}
function finishPrint(){cutPrintJob=null;$('print-root').replaceChildren();setPrintPaper(paperOf(project.settings));}
$('cut-print').addEventListener('click',()=>{
  cutPrintJob=makeCutPrintJob();$('paper-cuts-dialog').close();preparePrint();
  try{window.print();}catch(error){finishPrint();toast('无法打开打印窗口，请下载裁切模板 PDF 后打印。');console.error(error);}
});
$('cut-apply').addEventListener('click',()=>{
  const plan=selectedCutPlan();snapshot();project.settings.paperSize=plan.target.name;pageIndex=0;fillSettings();updateProject();
  $('paper-cuts-dialog').close();activeTab('settings');toast(`已切换为 ${plan.target.name}，请放入裁好的纸张后打印标签。`,true);
});
function printReady(){return canExport()&&(!printWarnings().length||$('print-ack').checked);}
function updatePrintDialog(){const warnings=printWarnings();$('print-summary').textContent=`${layout.pages.length} 页 ${paperOf(project.settings).name} · ${layout.total} 套标签${warnings.length?' · '+new Set(warnings.map(i=>i.part.id)).size+' 种元件有二维码提示':''}`;$('print-ack').parentElement.hidden=!warnings.length;$('download-pdf').disabled=!printReady();$('browser-print').disabled=!printReady();}
$('print-open').addEventListener('click',()=>{if(!canExport())return;$('print-ack').checked=false;$('export-status').textContent='';updatePrintDialog();$('print-dialog').showModal();});
$('print-ack').addEventListener('change',updatePrintDialog);
function preparePrint(){
  if($('paper-cuts-dialog').open&&!cutPrintJob)cutPrintJob=makeCutPrintJob();
  if(cutPrintJob){setPrintPaper(cutPrintJob.paper);$('print-root').innerHTML=`<div class="print-sheet">${cutPrintJob.svg}</div>`;return;}
  setPrintPaper(paperOf(project.settings));$('print-root').replaceChildren();
  if(!canExport())return;
  $('print-root').innerHTML=layout.pages.map((page,i)=>`<div class="print-sheet">${renderSheet(page,project.settings,renderings,{idPrefix:'print-'+i})}</div>`).join('');
}
$('browser-print').addEventListener('click',()=>{if(!printReady())return;preparePrint();$('print-dialog').close();window.print();});
window.addEventListener('beforeprint',preparePrint);
window.addEventListener('afterprint',finishPrint);
$('download-pdf').addEventListener('click',async()=>{
  if(!printReady())return;busy=true;updateExportButtons();$('download-pdf').disabled=true;$('browser-print').disabled=true;
  try{
    const paper=paperOf(project.settings),format=[paper.width,paper.height],orientation=paper.width>paper.height?'landscape':'portrait';
    const {jsPDF}=window.jspdf;const pdf=new jsPDF({unit:'mm',format,orientation,compress:true,precision:5});
    pdf.setProperties({title:project.name,subject:`${paper.name} SMD tape magazine labels`,creator:'SMD Label Studio'});
    for(let i=0;i<layout.pages.length;i++){
      $('export-status').textContent=`正在生成第 ${i+1} / ${layout.pages.length} 页…`;
      await new Promise(r=>requestAnimationFrame(r));
      if(i)pdf.addPage(format,orientation);
      const svg=new DOMParser().parseFromString(renderSheet(layout.pages[i],project.settings,renderings,{idPrefix:'pdf-'+i,inline:true}),'image/svg+xml').documentElement;
      drawSvgToPdf(pdf,svg);
    }
    download(pdf.output('blob'),'application/pdf',filename(`-${paper.name}.pdf`));
    $('export-status').textContent=`已导出 ${layout.pages.length} 页 ${paper.name} 矢量 PDF。打印时选择“实际大小”。`;
  }catch(error){$('export-status').textContent='PDF 导出失败：'+error.message;console.error(error);}
  finally{busy=false;updateExportButtons();updatePrintDialog();}
});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();download(JSON.stringify(project,null,2),'application/json',filename('.smd-labels.json'));}});
window.addEventListener('pagehide',()=>{if(saveTimer){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(project));}catch{}}});
$('project-name').value=project.name;renderList();fillEditor();fillSettings();
try{fonts=await FontEngine.load();renderWork();$('save-status').textContent='本机自动保存已就绪';}
catch(error){$('paper').innerHTML=`<div class="loading-state"><strong>加载失败</strong><span>${esc(error.message)}</span><button class="button" onclick="location.reload()">重新加载</button></div>`;$('job-summary').textContent='字体加载失败';console.error(error);}

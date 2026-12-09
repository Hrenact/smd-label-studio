import {tr,initLanguageUI} from './i18n.js';
import {VERSION,STORAGE_KEY,COLUMNS,COLORS,KINDS,cleanPart,cleanSettings,seedProject,restoreProject,classOf,normalizedValue,fieldOptions,paperOf,webLink} from './model.js';
import {buildLayout} from './layout.js';
import {previewState} from './preview-state.js';
import {revealPreviewPart} from './preview-navigation.js';
import {attachFloatingPreview} from './floating-preview.js';
import {FontEngine,esc,renderPart,renderSheet,renderPreviewPages,wrapSVG} from './render.js';
import {drawSvgToPdf} from './pdf.js';
import {characterName,removeUnsupportedCharacter} from './characters.js';
import {attachChoices} from './choices.js';
import {attachPartSorting,movePart} from './reorder.js';
import {readProjectFile} from './project-import.js';
import {exportFilename,svgExportFiles} from './export.js';
import {CUT_PRESETS,cutPlan,renderCutSheet} from './paper-cuts.js';
import {unitOptions,splitValueUnit} from './units.js';

const $=id=>document.getElementById(id);
initLanguageUI();
let project=seedProject(),selected='',fonts=null,layout={pages:[],total:0},renderings=new Map(),jobError='',undoState=null,importState=null,busy=false;
let toastTimer,saveTimer,renderTimer,renderPending=false,pendingPreviewPart='';
let cutPrintJob=null,partSorter,importRequest=0,printDialogMode='print',svgExportJob=null;
try {const raw=localStorage.getItem(STORAGE_KEY);if(raw)project=restoreProject(JSON.parse(raw));}catch {setTimeout(()=>toast(tr('上次保存的数据无法读取，已创建空白工程。原记录会在下一次编辑时更新。'),false,12000),500);}
selected=project.parts[0]?.id||'';
function current(){return project.parts.find(p=>p.id===selected);}
const choices=['kind','unit','feeder','supplier','qrMode'].map(key=>attachChoices($('choice-'+key),['feeder','supplier'].includes(key)?()=>fieldOptions(project.parts,key,selected):undefined));
attachFloatingPreview($('preview-stage'),$('preview-overlay'),$('label-preview'),$('label-preview-handle'));
function save(){
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(project));}
    catch{toast(tr('自动保存失败，请通过“导出 / 另存为”备份工程。'),false,12000);}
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
  partSorter?.cancel();
  $('part-count').textContent=tr`${project.parts.length} 种元件 · ${project.parts.filter(p=>p.enabled).length} 种待打印`;
  $('part-list').innerHTML=project.parts.map(p=>`<div data-row-id="${p.id}" class="part-row ${p.id===selected?'selected':''} ${!p.enabled?'excluded':''}"><button type="button" class="part-drag-handle" data-reorder="${p.id}" aria-label="${esc(tr`拖动排序：${normalizedValue(p)||tr('未命名元件')}`)}" aria-describedby="part-sort-help" title="${tr('按住拖动排序；也可用 ↑ / ↓ 调整位置')}"><svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="4" r="1.5"/><circle cx="9" cy="4" r="1.5"/><circle cx="3" cy="9" r="1.5"/><circle cx="9" cy="9" r="1.5"/><circle cx="3" cy="14" r="1.5"/><circle cx="9" cy="14" r="1.5"/></g></svg></button><input type="checkbox" data-enable="${p.id}" ${p.enabled?'checked':''} aria-label="${esc(tr`打印 ${p.value||tr('未命名元件')}`)}"><button class="part-select" data-select="${p.id}" aria-pressed="${p.id===selected}"><span class="kind-badge" style="background:${p.color||project.settings.colors[classOf(p.kind)]}">${esc(classOf(p.kind))}</span><span class="part-info"><strong>${esc(normalizedValue(p)||tr('未命名元件'))}</strong><small>${esc([p.footprint,p.sku].filter(Boolean).join(' · ')||(KINDS[p.kind]?tr(KINDS[p.kind]):p.kind))} · ${p.feeder} mm</small></span><span class="part-amount">× ${p.copies}</span></button></div>`).join('');
}
function revealSelectedPart(atEnd=false){
  const list=$('part-list'),row=list.querySelector('.part-row.selected');
  if(!row)return;
  // Scroll only the list, leaving the paper preview and the page in place.
  if(atEnd){list.scrollTop=list.scrollHeight;return;}
  const listBox=list.getBoundingClientRect(),rowBox=row.getBoundingClientRect();
  const top=listBox.top+list.clientTop,bottom=top+list.clientHeight;
  if(rowBox.top<top)list.scrollTop+=rowBox.top-top;
  else if(rowBox.bottom>bottom)list.scrollTop+=rowBox.bottom-bottom;
}
function fillEditor(){
  clearCharacterLocation();
  choices.forEach(choice=>choice.close());
  const p=current();$('part-form').hidden=!p;$('editor-empty').hidden=!!p;
  if(!p)return;
  const kind=$('field-kind');for(const option of [...kind.options])if(option.dataset.custom)option.remove();
  if(![...kind.options].some(o=>o.value===p.kind)){const option=new Option(p.kind,p.kind);option.dataset.custom='true';kind.add(option);}
  fillUnitEditor();
  for(const key of [...COLUMNS,'color']){const input=$('field-'+key);if(input){if(input.type==='checkbox')input.checked=!!p[key];else input.value=key==='color'?(p.color||project.settings.colors[classOf(p.kind)]):p[key];input.removeAttribute('aria-invalid');}}
  fillQrEditor();
}
function fillUnitEditor(){
  const p=current();if(!p)return;
  const input=$('field-unit'),units=unitOptions(p.kind);
  input.replaceChildren(new Option(tr('无'), ''),...units.map(unit=>new Option(unit,unit)));
  if(p.unit&&!units.includes(p.unit))input.add(new Option(p.unit+tr('（当前）'),p.unit));
  input.value=p.unit;
  choices.forEach(choice=>choice.sync());
}
function fillQrEditor(){
  const p=current();if(!p)return;
  const mode=p.noQr?'none':p.qrStyle;
  $('field-qrMode').value=mode;
  $('default-qr-content').hidden=mode!=='default';$('micro-qr-content').hidden=mode!=='micro';
  choices.forEach(choice=>choice.sync());
  syncQrLinks();
}
function syncQrLinks(){
  for(const key of ['url','microText']){
    const link=$('open-'+key),href=webLink($('field-'+key).value);
    link.hidden=!href;
    if(href)link.href=href;else link.removeAttribute('href');
  }
}
function fillSettings(){
  const form=$('settings-form');
  for(const [key,value] of Object.entries(project.settings)){const field=form.elements.namedItem(key);if(field){if(field.type==='checkbox')field.checked=value;else field.value=value;}}
  $('zoom').value=project.settings.previewZoom;
  $('cut-full-lines').checked=project.settings.cutFullLines;
  $('category-colors').innerHTML=Object.entries(project.settings.colors).map(([kind,color])=>`<label><input type="color" data-category="${kind}" value="${color}" aria-label="${tr`${kind} 类别颜色`}">${kind}</label>`).join('');
  syncPaperUi();
  syncColorUi();
}
function syncColorUi(){
  const monochrome=!project.settings.color;
  for(const input of $('category-colors').querySelectorAll('input'))input.disabled=monochrome;
  $('category-colors').classList.toggle('color-ignored',monochrome);
  $('field-color').disabled=monochrome;$('reset-part-color').disabled=monochrome;
  $('part-monochrome-note').hidden=!monochrome;
}
function syncPaperUi(){
  const paper=paperOf(project.settings);
  const custom=project.settings.paperSize==='custom',orientation=paper.width===paper.height?tr('方形'):paper.width>paper.height?tr('横向'):tr('纵向');
  $('custom-paper-fields').hidden=!custom;
  for(const key of ['customWidth','customHeight'])$('settings-form').elements.namedItem(key).disabled=!custom;
  $('preview-title').textContent=tr`${tr(paper.name)} 打印预览`;
  $('print-paper-name').textContent=custom?`${paper.width}×${paper.height} mm`:`${tr(paper.name)} ${orientation}`;
  document.documentElement.style.setProperty('--paper-ratio',`${paper.width} / ${paper.height}`);
  setPrintPaper(cutPrintJob?.paper||paper);
}
function setPrintPaper(paper){
  document.documentElement.style.setProperty('--paper-width',paper.width+'mm');
  document.documentElement.style.setProperty('--paper-height',paper.height+'mm');
  $('print-page-style').textContent=`@page{size:${paper.width}mm ${paper.height}mm;margin:0}`;
}
function selectPart(id,{revealPreview=true}={}){
  selected=id;activeTab('parts');renderList();fillEditor();updatePreviewSelection();renderDetail();revealSelectedPart();
  pendingPreviewPart=revealPreview?id:'';
  if(fonts&&!renderPending){
    if(revealPreview)revealPreviewPart($('preview-stage'),$('paper'),id);
    pendingPreviewPart='';
  }
}
function updatePreviewSelection(){
  for(const hit of $('paper').querySelectorAll('[data-part-id]')){
    const active=hit.dataset.partId===selected;
    hit.classList.toggle('is-selected',active);
    hit.setAttribute('stroke',active?(project.settings.color?'#178577':'#000000'):'transparent');
  }
}
function invalidFields(){return !$('settings-form').checkValidity()|| (!!current()?.enabled&&!$('part-form').checkValidity());}
function issuesOfJob(){return project.parts.filter(p=>p.enabled).flatMap(p=>(renderings.get(p.id)?.issues||[]).map(issue=>({...issue,part:p})));}
function canExport(){return fonts&&!busy&&!renderPending&&!jobError&&!invalidFields()&&layout.pages.length>0&&!issuesOfJob().some(i=>i.level==='error');}
function updateExportButtons(){
  const disabled=!canExport();$('print-open').disabled=disabled;$('export-svg').disabled=disabled;$('export-pdf').disabled=disabled;
  $('export-json').disabled=busy;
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
  renderPreview();renderDetail();renderJobIssues();updateExportButtons();
}
function renderPreview(){
  if(!fonts)return;
  const page=layout.pages[0],stage=$('preview-stage');
  const scrollLeft=stage.scrollLeft,scrollTop=stage.scrollTop;
  const state=previewState(project.parts,page,jobError),ready=state.kind==='ready';
  $('paper-wrap').hidden=!ready;$('empty-preview').hidden=ready;
  if(!ready){
    $('empty-preview').classList.toggle('is-error',state.kind==='error');
    $('empty-symbol').textContent=state.symbol;$('empty-title').textContent=state.title;$('empty-message').textContent=state.message;
    for(const action of ['add','settings','parts'])$('empty-'+action).hidden=!state.actions.includes(action);
  }
  $('job-summary').textContent=ready?tr`${project.parts.filter(p=>p.enabled).length} 种元件 · ${layout.total} 套标签 · ${layout.pages.length} 页`:(state.kind==='error'?tr('排版需要调整'):tr('尚无待打印标签'));
  if(ready)$('paper').innerHTML=renderPreviewPages(layout.pages,project.settings,renderings,selected);
  else $('paper').replaceChildren();
  applyZoom();
  stage.scrollLeft=ready?scrollLeft:0;stage.scrollTop=ready?scrollTop:0;
  if(ready&&pendingPreviewPart===selected)revealPreviewPart(stage,$('paper'),selected);
  pendingPreviewPart='';
}
function applyZoom(){
  const stage=$('preview-stage'),zoom=$('zoom').value,paper=paperOf(project.settings);
  const spacing=getComputedStyle($('paper-wrap'));
  const horizontal=parseFloat(spacing.paddingLeft)+parseFloat(spacing.paddingRight)+2;
  const vertical=parseFloat(spacing.paddingTop)+parseFloat(spacing.paddingBottom)+2;
  const fit=Math.min(stage.clientWidth-horizontal,(stage.clientHeight-vertical)*paper.width/paper.height);
  $('paper').style.setProperty('--preview-paper-width',(zoom==='fit'?Math.max(1,fit):paper.width*96/25.4*Number(zoom)/100)+'px');
}
function renderDetail(){
  if(!fonts)return;
  const p=current(),r=p&&renderings.get(p.id),s=project.settings;
  $('label-preview').hidden=!p||!r;
  if(!p||!r){$('label-detail').innerHTML=`<p class="small muted">${tr('选择一个元件查看标签。')}</p>`;$('selected-issues').innerHTML='';return;}
  const front=s.labelMode!=='strip'?`<div class="label-sample">${wrapSVG(r.front,p.feeder,s.frontLength,tr('前端标签：')+p.value)}</div>`:'';
  const strip=s.labelMode!=='front'?`<div class="label-sample">${wrapSVG(r.strip,s.stripLength,p.feeder,tr('顶部标签：')+p.value)}</div>`:'';
  $('label-detail').innerHTML=front+strip;
  const svgs=$('label-detail').querySelectorAll('svg');
  svgs.forEach(svg=>svg.style.width=Number(svg.getAttribute('viewBox').split(' ')[2])*8+'px');
  $('selected-issues').innerHTML=r.issues.map((issue,index)=>issue.level==='error'?`<div class="issue ${issue.level}"><div class="issue-content"><span>${esc(issue.message)}</span>${issue.context?`<code class="character-context">${esc(issue.context)}</code>`:''}${issue.fieldKey?`<div class="issue-actions"><button type="button" class="text-button" data-character-action="locate" data-issue-index="${index}">${esc(tr`定位到${issue.fieldLabel}`)}</button>${issue.removable?`<button type="button" class="text-button" data-character-action="remove" data-issue-index="${index}">${esc(tr`移除此${characterName(issue.character)}`)}</button>`:''}</div>`:''}</div></div>`:'').join('');
}
function renderJobIssues(){
  let html='';const errors=issuesOfJob().filter(i=>i.level==='error');
  if(jobError)html=`<div class="job-message">${esc(jobError)}</div>`;
  else if(invalidFields())html=`<div class="job-message">${tr('有字段未填写或超出允许范围，请检查左侧输入后再导出。')}</div>`;
  else if(errors.length){const first=errors[0];html=`<div class="job-message">${tr`${errors.length} 个内容问题阻止导出。`}<button data-issue-select="${first.part.id}">${esc(tr`查看 ${first.part.value||tr('未命名元件')}`)}</button>: ${esc(first.message)}</div>`;}
  $('job-issues').innerHTML=html;
}
function clearCharacterLocation(){
  $('character-location')?.remove();
  document.querySelectorAll('.character-target').forEach(input=>{input.classList.remove('character-target');if(input.getAttribute('aria-describedby')==='character-location')input.removeAttribute('aria-describedby');});
}
function locateCharacter(issue){
  const p=current(),input=issue.fieldKey&&$('field-'+issue.fieldKey);
  if(!p||!input)return;
  if(String(p[issue.fieldKey]).slice(issue.start,issue.end)!==issue.character){renderWork();toast(tr('内容已变化，请根据更新后的提示定位。'));return;}
  activeTab('parts');clearCharacterLocation();
  const details=input.closest('details');if(details)details.open=true;
  input.classList.add('character-target');input.setAttribute('aria-describedby','character-location');
  const note=document.createElement('div');note.id='character-location';note.className='field-character-note';note.setAttribute('role','status');
  note.innerHTML=`<span>${esc(tr`已选中第 ${issue.position} 个字符：${characterName(issue.character)}（${issue.codePoint}）`)}</span><code>${esc(issue.context)}</code>`;
  (input.closest('.field-group')||input.parentElement).append(note);input.focus();input.setSelectionRange(issue.start,issue.end);input.scrollIntoView({block:'center',behavior:'auto'});
}
function download(data,type,name){
  const blob=data instanceof Blob?data:new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function filename(suffix){return exportFilename(project.name,suffix);}
function addPart(){if(project.parts.length>=1000){toast(tr('本工程已达到 1000 种元件上限。'));return;}const p=cleanPart();project.parts.push(p);selected=p.id;activeTab('parts');fillEditor();updateProject();revealSelectedPart(true);$('field-value').focus({preventScroll:true});}
$('tab-parts').addEventListener('click',()=>activeTab('parts'));
$('tab-settings').addEventListener('click',()=>activeTab('settings'));
document.querySelectorAll('[role=tab]').forEach(tab=>tab.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){const next=tab.id==='tab-parts'?'settings':'parts';activeTab(next);$('tab-'+next).focus();e.preventDefault();}}));
$('add-part').addEventListener('click',addPart);$('empty-add').addEventListener('click',addPart);
$('empty-settings').addEventListener('click',()=>{activeTab('settings');$('paper-size').focus({preventScroll:true});});
$('empty-parts').addEventListener('click',()=>{activeTab('parts');revealSelectedPart();});
$('part-list').addEventListener('click',e=>{const button=e.target.closest('[data-select]');if(button)selectPart(button.dataset.select);});
$('part-list').addEventListener('change',e=>{const p=project.parts.find(p=>p.id===e.target.dataset.enable);if(p){p.enabled=e.target.checked;updateProject();}});
partSorter=attachPartSorting($('part-list'),(id,index)=>{
  const next=movePart(project.parts,id,index);
  if(next===project.parts)return;
  snapshot();project.parts=next;updateProject();
  $('part-sort-status').textContent=tr`已将 ${normalizedValue(project.parts[index])||tr('未命名元件')} 移至第 ${index+1} 项，共 ${project.parts.length} 项。`;
  toast(tr('已调整元件顺序。'),true);
});
$('part-form').addEventListener('submit',e=>e.preventDefault());
$('part-form').addEventListener('input',e=>{
  clearCharacterLocation();
  const field=e.target,p=current();if(!p||!field.name)return;
  if(field.name==='qrMode'){
    p.noQr=field.value==='none';
    if(!p.noQr)p.qrStyle=field.value;
    fillQrEditor();updateProject();return;
  }
  if(field.name==='unit'){
    const inline=splitValueUnit(p.value,p.kind);
    if(inline){p.value=inline.value;$('field-value').value=p.value;}
  }
  if(field.type!=='number')p[field.name]=field.type==='checkbox'?field.checked:field.value;
  if(['url','microText'].includes(field.name))syncQrLinks();
  if(!field.checkValidity()){field.setAttribute('aria-invalid','true');if(field.type!=='number')updateProject();renderJobIssues();updateExportButtons();return;}
  field.removeAttribute('aria-invalid');p[field.name]=field.type==='checkbox'?field.checked:['feeder','copies'].includes(field.name)?Number(field.value):field.value;
  if(field.name==='value'&&p.unit){
    const inline=splitValueUnit(p.value,p.kind);
    if(inline)p.unit=inline.unit;
    fillUnitEditor();
  }
  if(field.name==='kind')fillUnitEditor();
  if(field.name==='kind'&&!p.color)$('field-color').value=project.settings.colors[classOf(p.kind)];
  updateProject();
});
$('part-form').addEventListener('focusout',e=>{const f=e.target;if(f.type==='number'&&!f.checkValidity()&&current()){f.value=current()[f.name];f.removeAttribute('aria-invalid');renderJobIssues();updateExportButtons();toast(tr('数字超出允许范围，已恢复上次有效值。'));}});
$('reset-part-color').addEventListener('click',()=>{const p=current();if(p){p.color='';fillEditor();updateProject();}});
$('duplicate-part').addEventListener('click',()=>{if(!current())return;if(project.parts.length>=1000){toast(tr('本工程已达到 1000 种元件上限。'));return;}const copy=cleanPart(current());project.parts.splice(project.parts.indexOf(current())+1,0,copy);selected=copy.id;fillEditor();updateProject();toast(tr('已复制元件。'));});
$('delete-part').addEventListener('click',()=>{const p=current();if(!p)return;snapshot();const index=project.parts.indexOf(p);project.parts.splice(index,1);selected=project.parts[Math.min(index,project.parts.length-1)]?.id||'';fillEditor();updateProject();toast(tr`已删除 ${p.value||tr('元件')}`,true);});
$('undo').addEventListener('click',()=>{if(!undoState)return;project=undoState;undoState=null;selected=project.parts[0]?.id||'';fillEditor();fillSettings();updateProject();toast(tr('已撤销。'));});
$('settings-form').addEventListener('submit',e=>e.preventDefault());
$('settings-form').addEventListener('input',e=>{
  const field=e.target;
  if(field.dataset.category){project.settings.colors[field.dataset.category]=field.value;if(current()&&!current().color)$('field-color').value=project.settings.colors[classOf(current().kind)];}
  else if(field.name){if(!field.checkValidity()){field.setAttribute('aria-invalid','true');renderJobIssues();updateExportButtons();return;}field.removeAttribute('aria-invalid');project.settings[field.name]=field.type==='checkbox'?field.checked:field.type==='number'?Number(field.value):field.value;}
  if(project.settings.paperSize==='custom'){
    const s=project.settings;
    if(field.name==='paperOrientation'){
      const short=Math.min(s.customWidth,s.customHeight),long=Math.max(s.customWidth,s.customHeight);
      s.customWidth=s.paperOrientation==='landscape'?long:short;s.customHeight=s.paperOrientation==='landscape'?short:long;
    }else if(['paperSize','customWidth','customHeight'].includes(field.name)&&s.customWidth!==s.customHeight){
      s.paperOrientation=s.customWidth>s.customHeight?'landscape':'portrait';$('paper-orientation').value=s.paperOrientation;
    }
  }
  if(['paperSize','paperOrientation'].includes(field.name)){
    for(const key of ['customWidth','customHeight']){const input=$('settings-form').elements.namedItem(key);input.value=project.settings[key];input.removeAttribute('aria-invalid');}
    syncPaperUi();
  }
  updateProject();
});
$('settings-form').addEventListener('focusout',e=>{const f=e.target;if(f.type==='number'&&!f.checkValidity()){f.value=project.settings[f.name];f.removeAttribute('aria-invalid');renderJobIssues();updateExportButtons();toast(tr('设置超出允许范围，已恢复上次有效值。'));}});
$('reset-settings').addEventListener('click',()=>{snapshot();project.settings=cleanSettings();fillSettings();updateProject();toast(tr('已恢复默认纸张与样式。'),true);});
$('reset-category-colors').addEventListener('click',()=>{snapshot();project.settings.colors={...COLORS};fillSettings();fillEditor();updateProject();toast(tr('已恢复默认类别配色。'),true);});
$('zoom').addEventListener('change',()=>{project.settings.previewZoom=$('zoom').value;save();applyZoom();});new ResizeObserver(applyZoom).observe($('preview-stage'));
$('preview-stage').addEventListener('wheel',e=>{
  const stage=e.currentTarget;
  // Keep normal vertical scrolling for enlarged sheets, and native touchpad / Shift-wheel gestures.
  if(e.ctrlKey||e.shiftKey||e.deltaX||stage.scrollHeight>stage.clientHeight+1||stage.scrollWidth<=stage.clientWidth+1)return;
  const previous=stage.scrollLeft,unit=e.deltaMode===1?16:e.deltaMode===2?stage.clientWidth:1;
  stage.scrollLeft+=e.deltaY*unit;
  if(stage.scrollLeft!==previous)e.preventDefault();
},{passive:false});
$('paper').addEventListener('click',e=>{const target=e.target.closest('[data-part-id]');if(target)selectPart(target.dataset.partId,{revealPreview:false});});
$('paper').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.dataset.partId){e.preventDefault();selectPart(e.target.dataset.partId,{revealPreview:false});}});
$('job-issues').addEventListener('click',e=>{const button=e.target.closest('[data-issue-select]');if(button){selectPart(button.dataset.issueSelect);const issue=renderings.get(selected)?.issues.find(i=>i.level==='error');if(issue?.fieldKey)locateCharacter(issue);}});
$('selected-issues').addEventListener('click',e=>{
  const button=e.target.closest('[data-character-action]');if(!button)return;
  const issue=renderings.get(selected)?.issues[Number(button.dataset.issueIndex)],p=current();if(!issue?.fieldKey||!p)return;
  if(button.dataset.characterAction==='locate'){locateCharacter(issue);return;}
  const cleaned=removeUnsupportedCharacter(String(p[issue.fieldKey]),issue);
  if(cleaned===null){renderWork();toast(tr('内容已变化，请根据更新后的提示操作。'));return;}
  snapshot();p[issue.fieldKey]=cleaned;fillEditor();updateProject();toast(tr`已从${issue.fieldLabel}移除${characterName(issue.character)}（${issue.codePoint}）。`,true);
});
function setExportMenu(open){$('export-menu').hidden=!open;$('export-menu-button').setAttribute('aria-expanded',String(open));}
$('export-menu-button').addEventListener('click',()=>setExportMenu($('export-menu').hidden));
document.addEventListener('click',e=>{if(!e.target.closest('.menu-wrap'))setExportMenu(false);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')setExportMenu(false);});
$('export-json').addEventListener('click',()=>{download(JSON.stringify(project,null,2),'application/json',filename('.smd-labels.json'));setExportMenu(false);toast(tr('工程已导出，包含清单、颜色与纸张设置。'));});
$('export-svg').addEventListener('click',()=>{
  if(!canExport())return;
  setExportMenu(false);
  try{
    const files=[...svgExportFiles(project,layout.pages,renderings)];
    if(files.length===1){download(files[0].data,'image/svg+xml',files[0].name);return;}
    svgExportJob={links:[],cancelled:false};$('svg-export-files').replaceChildren();
    for(const file of files){
      const li=document.createElement('li'),link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([file.data],{type:'image/svg+xml'}));link.download=file.name;link.textContent=file.name;
      svgExportJob.links.push(link);li.append(link);$('svg-export-files').append(li);
    }
    $('svg-export-summary').textContent=tr`共 ${files.length} 页，每页保存为一个 SVG 文件。`;
    $('svg-export-dialog').showModal();downloadAllSvg();
  }catch(error){toast(tr('SVG 导出失败：')+error.message,false,12000);console.error(error);}
});
async function downloadAllSvg(){
  const job=svgExportJob;if(!job||busy)return;
  busy=true;updateExportButtons();$('svg-download-all').disabled=true;
  try{
    for(let i=0;i<job.links.length;i++){
      if(job.cancelled)return;
      job.links[i].click();$('svg-export-status').textContent=tr`正在请求下载：${i+1} / ${job.links.length} 页…`;
      if(i+1<job.links.length)await new Promise(resolve=>setTimeout(resolve,300));
    }
    $('svg-export-status').textContent=tr`已发起 ${job.links.length} 个文件的下载。`;
  }catch(error){$('svg-export-status').textContent=tr('SVG 下载失败：')+error.message;console.error(error);}
  finally{busy=false;updateExportButtons();}
  $('svg-download-all').disabled=false;
}
$('svg-download-all').addEventListener('click',downloadAllSvg);
$('svg-export-dialog').addEventListener('close',()=>{
  if(!svgExportJob)return;
  svgExportJob.cancelled=true;
  for(const link of svgExportJob.links){const url=link.href;setTimeout(()=>URL.revokeObjectURL(url),30000);}
  svgExportJob=null;$('svg-export-files').replaceChildren();
});
function resetImport(){importRequest++;importState=null;$('import-file').value='';$('import-result').hidden=true;$('import-error').textContent='';$('apply-import').disabled=true;}
$('import-open').addEventListener('click',()=>{resetImport();$('import-dialog').showModal();});
$('import-dialog').addEventListener('close',resetImport);
function stageImport(importedProject){
  importState=importedProject;const {parts,name}=importedProject;
  $('import-error').textContent='';
  $('import-summary').textContent=tr`${parts.length} 种元件 · 工程：${name}`;
  $('import-preview').innerHTML=`<table><thead><tr>${['类别','数值 / 型号','封装','宽度'].map(key=>`<th>${tr(key)}</th>`).join('')}</tr></thead><tbody>`+parts.slice(0,6).map(p=>`<tr><td>${esc(p.kind)}</td><td>${esc(normalizedValue(p))}</td><td>${esc(p.footprint)}</td><td>${p.feeder} mm</td></tr>`).join('')+'</tbody></table>';
  $('import-result').hidden=false;$('apply-import').disabled=false;
}
async function readImport(file){
  const request=++importRequest;
  importState=null;$('apply-import').disabled=true;$('import-result').hidden=true;$('import-error').textContent='';
  if(!file)return;
  try{
    const importedProject=await readProjectFile(file);
    if(request===importRequest)stageImport(importedProject);
  }catch(error){if(request===importRequest)$('import-error').textContent=error.message;}
}
$('import-file').addEventListener('change',e=>readImport(e.target.files[0]));
for(const name of ['dragover','dragenter'])$('file-drop').addEventListener(name,e=>{e.preventDefault();$('file-drop').classList.add('dragging');});
for(const name of ['dragleave','drop'])$('file-drop').addEventListener(name,e=>{e.preventDefault();$('file-drop').classList.remove('dragging');});
$('file-drop').addEventListener('drop',e=>readImport(e.dataTransfer.files[0]));
$('apply-import').addEventListener('click',()=>{
  if(!importState)return;
  snapshot();project=importState;
  selected=project.parts[0]?.id||'';$('preview-stage').scrollLeft=0;$('preview-stage').scrollTop=0;fillEditor();fillSettings();updateProject();$('import-dialog').close();toast(tr('工程导入完成。'),true);activeTab('parts');
});
function selectedCutPlan(){
  const name=paperOf(project.settings).name;
  return cutPlan(project.settings.cutPreset||(CUT_PRESETS.find(p=>p.source===name)||CUT_PRESETS.find(p=>p.target===name)||CUT_PRESETS[0]).id);
}
function updateCutTemplate(){
  const plan=selectedCutPlan(),{source,target,count}=plan;
  $('cut-full-lines').checked=project.settings.cutFullLines;
  $('cut-preview').innerHTML=renderCutSheet(plan,project.settings.cutFullLines,!project.settings.color);
  $('cut-source').textContent=tr`原纸：${source.name} · ${source.width}×${source.height} mm`;
  $('cut-result').textContent=tr`${count===4?tr('先横向对半，再分别将两半对半裁切'):tr('沿纸张长边的中点对半裁切')}，得到 ${count} 张 ${target.name}。`;
  $('cut-size-note').textContent=plan.actualWidth!==target.width||plan.actualHeight!==target.height
    ?tr`正中对半的实际尺寸是 ${plan.actualWidth}×${plan.actualHeight} mm，比标称 ${target.name} 的短边多 0.5 mm；需要精确尺寸时，可再修去这 0.5 mm。`
    :tr`裁切后每张 ${plan.actualWidth}×${plan.actualHeight} mm，B 系列按 ISO 尺寸。`;
  $('cut-print-help').textContent=tr`打印时选 ${source.name} 原纸、100% / 实际大小，并关闭页眉页脚。仅打印裁切标记，不包含元件标签。`;
  $('cut-apply').textContent=tr`用 ${target.name} 排标签 →`;
  $('cut-status').textContent='';
}
function fillCutPresets(){
  const cutPresetId=selectedCutPlan().id;
  $('cut-presets').innerHTML=CUT_PRESETS.map(p=>`<label class="cut-preset"><input type="radio" name="cut-preset" value="${p.id}" ${p.id===cutPresetId?'checked':''}><span><strong>${tr`${p.source} → ${p.columns*p.rows} 张 ${p.target}`}</strong><small>${p.columns*p.rows===4?tr('四等分'):tr('对半切')}</small></span></label>`).join('');
  updateCutTemplate();
}
$('paper-cuts-open').addEventListener('click',()=>{fillCutPresets();$('paper-cuts-dialog').showModal();});
$('cut-presets').addEventListener('change',e=>{if(e.target.name==='cut-preset'){project.settings.cutPreset=e.target.value;save();updateCutTemplate();}});
$('cut-full-lines').addEventListener('change',e=>{project.settings.cutFullLines=e.target.checked;save();updateCutTemplate();});
function cutFilename(extension){return `paper-cut-${selectedCutPlan().id}${project.settings.cutFullLines?'-dashed':''}.${extension}`;}
$('cut-svg').addEventListener('click',()=>{
  download(renderCutSheet(selectedCutPlan(),project.settings.cutFullLines,!project.settings.color),'image/svg+xml',cutFilename('svg'));
  $('cut-status').textContent=tr('已下载实际毫米尺寸的 SVG；打印时保持 100% 比例。');
});
$('cut-pdf').addEventListener('click',()=>{
  try{
    const plan=selectedCutPlan(),{source}=plan;
    const pdf=new window.jspdf.jsPDF({unit:'mm',format:[source.width,source.height],orientation:'portrait',compress:true,precision:5});
    pdf.setProperties({title:`${source.name} to ${plan.count} x ${plan.target.name} - paper cutting guide`,creator:'SMD Label Studio'});
    const svg=new DOMParser().parseFromString(renderCutSheet(plan,project.settings.cutFullLines,!project.settings.color),'image/svg+xml').documentElement;
    drawSvgToPdf(pdf,svg);download(pdf.output('blob'),'application/pdf',cutFilename('pdf'));
    $('cut-status').textContent=tr`已下载 ${source.name} 裁切模板 PDF。打印时选择“实际大小”。`;
  }catch(error){$('cut-status').textContent=tr('裁切模板导出失败：')+error.message;console.error(error);}
});
function makeCutPrintJob(){const plan=selectedCutPlan();return {paper:plan.source,svg:renderCutSheet(plan,project.settings.cutFullLines,!project.settings.color)};}
function finishPrint(){cutPrintJob=null;$('print-root').replaceChildren();setPrintPaper(paperOf(project.settings));}
$('cut-print').addEventListener('click',()=>{
  cutPrintJob=makeCutPrintJob();$('paper-cuts-dialog').close();preparePrint();
  try{window.print();}catch(error){finishPrint();toast(tr('无法打开打印窗口，请下载裁切模板 PDF 后打印。'));console.error(error);}
});
$('cut-apply').addEventListener('click',()=>{
  const plan=selectedCutPlan();snapshot();project.settings.paperSize=plan.target.name;$('preview-stage').scrollLeft=0;$('preview-stage').scrollTop=0;fillSettings();updateProject();
  $('paper-cuts-dialog').close();activeTab('settings');toast(tr`已切换为 ${plan.target.name}，请放入裁好的纸张后打印标签。`,true);
});
function updatePrintDialog(){
  const pdf=printDialogMode==='pdf';
  $('print-title').textContent=pdf?tr('保存 PDF'):tr('打印');
  $('print-dialog-close').setAttribute('aria-label',pdf?tr('关闭 PDF 导出窗口'):tr('关闭打印窗口'));
  $('download-pdf').hidden=!pdf;$('browser-print').hidden=pdf;
  $('download-pdf').disabled=!canExport();$('browser-print').disabled=!canExport();
}
function openPrintDialog(mode){if(!canExport())return;setExportMenu(false);printDialogMode=mode;$('export-status').textContent='';updatePrintDialog();$('print-dialog').showModal();}
$('print-open').addEventListener('click',()=>openPrintDialog('print'));
$('export-pdf').addEventListener('click',()=>openPrintDialog('pdf'));
function preparePrint(){
  if($('paper-cuts-dialog').open&&!cutPrintJob)cutPrintJob=makeCutPrintJob();
  if(cutPrintJob){setPrintPaper(cutPrintJob.paper);$('print-root').innerHTML=`<div class="print-sheet">${cutPrintJob.svg}</div>`;return;}
  setPrintPaper(paperOf(project.settings));$('print-root').replaceChildren();
  if(!canExport())return;
  $('print-root').innerHTML=layout.pages.map((page,i)=>`<div class="print-sheet">${renderSheet(page,project.settings,renderings,{idPrefix:'print-'+i})}</div>`).join('');
}
$('browser-print').addEventListener('click',()=>{if(!canExport())return;preparePrint();$('print-dialog').close();window.print();});
window.addEventListener('beforeprint',preparePrint);
window.addEventListener('afterprint',finishPrint);
$('download-pdf').addEventListener('click',async()=>{
  if(!canExport())return;busy=true;updateExportButtons();$('download-pdf').disabled=true;$('browser-print').disabled=true;
  try{
    const paper=paperOf(project.settings),format=[paper.width,paper.height],orientation=paper.width>paper.height?'landscape':'portrait';
    const {jsPDF}=window.jspdf;const pdf=new jsPDF({unit:'mm',format,orientation,compress:true,precision:5});
    pdf.setProperties({title:project.name,subject:`${paper.name} SMD tape magazine labels`,creator:'SMD Label Studio'});
    for(let i=0;i<layout.pages.length;i++){
      $('export-status').textContent=tr`正在生成第 ${i+1} / ${layout.pages.length} 页…`;
      await new Promise(r=>requestAnimationFrame(r));
      if(i)pdf.addPage(format,orientation);
      const svg=new DOMParser().parseFromString(renderSheet(layout.pages[i],project.settings,renderings,{idPrefix:'pdf-'+i,inline:true}),'image/svg+xml').documentElement;
      drawSvgToPdf(pdf,svg);
    }
    download(pdf.output('blob'),'application/pdf',filename(`-${paper.name}.pdf`));
    $('export-status').textContent=tr`已导出 ${layout.pages.length} 页 ${paper.name} 矢量 PDF。`;
  }catch(error){$('export-status').textContent=tr('PDF 导出失败：')+error.message;console.error(error);}
  finally{busy=false;updateExportButtons();updatePrintDialog();}
});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();download(JSON.stringify(project,null,2),'application/json',filename('.smd-labels.json'));}});
window.addEventListener('pagehide',()=>{if(saveTimer){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(project));}catch{}}});
document.addEventListener('languagechange',()=>{
  choices.forEach(choice=>choice.close());
  $('toast').hidden=true; $('part-sort-status').textContent='';
  renderList();fillEditor();fillSettings();renderWork();
  if($('paper-cuts-dialog').open)fillCutPresets();
  if($('print-dialog').open){$('export-status').textContent='';updatePrintDialog();}
  if(importState)stageImport(importState);
});
renderList();fillEditor();fillSettings();
try{fonts=await FontEngine.load();renderWork();}
catch(error){$('paper').innerHTML=`<div class="paper"><div class="loading-state"><strong>${tr('加载失败')}</strong><span>${esc(error.message)}</span><button class="button" onclick="location.reload()">${tr('重新加载')}</button></div></div>`;$('job-summary').textContent=tr('字体加载失败');console.error(error);}

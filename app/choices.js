import {tr} from './i18n.js';
// Editable fields with a full, explicit list. Native datalists filter away
// presets when a value is already present, making alternatives hard to find.
export function attachChoices(root,getOptions) {
  const input=root.querySelector('input,select'),button=root.querySelector('button'),list=root.querySelector('[role=listbox]');
  const selectOnly=input.tagName==='SELECT',control=selectOnly?button:input;
  getOptions??=()=>[...input.options].map(option=>({value:option.value,label:option.textContent,custom:!!option.dataset.custom}));
  let options=[],active=-1;
  function sync(){if(selectOnly)button.querySelector('.choice-value').textContent=input.selectedOptions[0]?.textContent||'';}
  function close(){list.hidden=true;active=-1;control.setAttribute('aria-expanded','false');button.setAttribute('aria-expanded','false');control.removeAttribute('aria-activedescendant');}
  function highlight(index){
    active=index;
    [...list.children].forEach((row,i)=>row.classList.toggle('active',i===index));
    if(index<0)control.removeAttribute('aria-activedescendant');
    else{control.setAttribute('aria-activedescendant',list.children[index].id);list.children[index].scrollIntoView({block:'nearest'});}
  }
  function open(){
    options=getOptions();list.replaceChildren();active=-1;
    options.forEach((option,index)=>{
      const row=document.createElement('li');row.id=list.id+'-'+index;row.dataset.index=index;
      row.setAttribute('role','option');row.setAttribute('aria-selected',String(option.value===input.value));
      if(index&&options[index-1].custom&&!option.custom)row.classList.add('preset-start');
      const label=document.createElement('span');label.textContent=option.label??(option.value+(input.name==='feeder'?' mm':''));row.append(label);
      if(option.custom){const badge=document.createElement('small');badge.textContent=tr('本工程');row.append(badge);}
      list.append(row);
    });
    control.removeAttribute('aria-activedescendant');list.hidden=false;list.scrollTop=0;
    control.setAttribute('aria-expanded','true');button.setAttribute('aria-expanded','true');
  }
  function choose(index){
    if(!options[index])return;
    input.value=options[index].value;
    input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
    sync();close();control.focus();
  }
  button.addEventListener('mousedown',e=>e.preventDefault());
  button.addEventListener('click',()=>{const wasOpen=!list.hidden;control.focus();if(wasOpen)close();else open();});
  if(!selectOnly)input.addEventListener('click',()=>{if(list.hidden)open();});
  input.addEventListener('input',close);
  control.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();if(list.hidden)open();
      const index=active<0?(e.key==='ArrowDown'?0:options.length-1):(active+(e.key==='ArrowDown'?1:-1)+options.length)%options.length;
      highlight(index);
    }else if(selectOnly&&(e.key==='Enter'||e.key===' ')){
      e.preventDefault();if(list.hidden){open();highlight(Math.max(0,options.findIndex(option=>option.value===input.value)));}
      else if(active>=0)choose(active);else close();
    }else if(e.key==='Enter'&&!list.hidden&&active>=0){e.preventDefault();choose(active);}
    else if(selectOnly&&!list.hidden&&(e.key==='Home'||e.key==='End')){e.preventDefault();highlight(e.key==='Home'?0:options.length-1);}
    else if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopPropagation();close();}
    else if(e.key==='Tab')close();
  });
  list.addEventListener('mousedown',e=>e.preventDefault());
  list.addEventListener('click',e=>{const row=e.target.closest('[data-index]');if(row)choose(Number(row.dataset.index));});
  root.addEventListener('focusout',e=>{if(!root.contains(e.relatedTarget))close();});
  document.addEventListener('pointerdown',e=>{if(!root.contains(e.target))close();});
  sync();return {close,sync};
}

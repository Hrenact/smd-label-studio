import {EN} from './locales/en.js';

export const LANGUAGE_KEY='smd-label-studio.language';
let language='zh-CN';
export const getLanguage=()=>language;
export const normalizeLanguage=value=>value==='en'?'en':'zh-CN';

// Only interface-owned strings enter this function. Values are substituted
// literally: user text is never used as a translation key or interpreted as HTML.
export function tr(source,...values){
  const key=Array.isArray(source)?source.map((s,i)=>s+(i<values.length?`{${i}}`:'' )).join(''):source;
  const translated=language==='en'?(EN[key]??key):key;
  return values.length?translated.replace(/\{(\d+)\}/g,(match,index)=>index<values.length?String(values[index]):match):translated;
}
export function setLanguage(value){language=normalizeLanguage(value);return language;}

export function initLanguageUI(root=document){
  try{setLanguage(localStorage.getItem(LANGUAGE_KEY));}catch{}
  // Bind original static text once, before any user content is rendered.
  // No live DOM translation and no scanning of inputs or generated labels.
  const bindings=[],walker=root.createTreeWalker(root.documentElement,4);
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(!node.parentElement.closest('script,style,noscript')&&/\p{Script=Han}/u.test(node.data))bindings.push({node,key:node.data.trim(),before:node.data.match(/^\s*/)[0],after:node.data.match(/\s*$/)[0]});
  }
  for(const node of root.querySelectorAll('[aria-label],[title],meta[name="description"]')){
    if(node.id==='theme-toggle')continue;
    for(const attr of ['aria-label','title','content']){const key=node.getAttribute(attr);if(key&&/\p{Script=Han}/u.test(key))bindings.push({node,key,attr});}
  }
  const toggle=root.getElementById('language-toggle');
  function apply(){
    root.documentElement.lang=language;
    for(const {node,key,attr,before,after} of bindings){if(!node.isConnected)continue;if(attr)node.setAttribute(attr,tr(key));else node.data=before+tr(key)+after;}
    toggle.textContent=language==='en'?'中文':'English';
    toggle.lang=language==='en'?'zh-CN':'en';
    toggle.setAttribute('aria-label',language==='en'?'切换到中文':'Switch to English');
    root.dispatchEvent(new Event('languagechange'));
  }
  toggle.addEventListener('click',()=>{
    setLanguage(language==='en'?'zh-CN':'en');
    try{localStorage.setItem(LANGUAGE_KEY,language);}catch{}
    apply();
  });
  apply();
}

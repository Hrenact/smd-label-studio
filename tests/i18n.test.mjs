import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {tr,setLanguage,normalizeLanguage} from '../app/i18n.js';
import {EN} from '../app/locales/en.js';
import {seedProject,cleanPart,cleanSettings,restoreProject,qrPayload} from '../app/model.js';
import {buildLayout} from '../app/layout.js';
import {previewState} from '../app/preview-state.js';
import {characterName} from '../app/characters.js';
import {FontEngine,renderPart} from '../app/render.js';
import * as opentype from '../assets/vendor/opentype.mjs';

test('language fallback, reversible translation and literal interpolation',()=>{
  assert.equal(normalizeLanguage(null),'zh-CN');
  assert.equal(normalizeLanguage('fr'),'zh-CN');
  setLanguage('en');
  assert.equal(tr('打印'),'Print');
  assert.equal(tr`已删除 ${'打印 {0} $& <b>保留</b>'}`,'Deleted 打印 {0} $& <b>保留</b>');
  assert.equal(characterName('\u200B'),'zero-width space');
  assert.equal(previewState([],null).title,'Your next label starts here');
  assert.throws(()=>buildLayout([cleanPart()],cleanSettings({paperSize:'B7',marginX:25})),/calibration line/);
  setLanguage('zh-CN');
  assert.equal(tr('打印'),'打印');
  assert.equal(characterName('\u200B'),'零宽空格');
});

test('language does not alter project data, QR payload, layout or saved settings',()=>{
  const project=seedProject();project.parts=[cleanPart({value:'打印',supplier:'立创商城',url:' https://example.com/中文 ',microText:'C347222',unit:'µF'})];
  const saved=JSON.stringify(project),layout=buildLayout(project.parts,project.settings),payload=qrPayload(project.parts[0]);
  setLanguage('en');
  assert.equal(JSON.stringify(project),saved);
  assert.deepEqual(buildLayout(project.parts,project.settings),layout);
  assert.equal(qrPayload(project.parts[0]),payload);
  const restored=restoreProject(JSON.parse(saved));
  assert.equal(restored.parts[0].value,'打印');
  assert.equal(restored.parts[0].supplier,'立创商城');
  assert.equal(restored.parts[0].url,payload);
  setLanguage('zh-CN');
});

test('language switching leaves printable artwork byte-identical',()=>{
  const load=name=>{const bytes=fs.readFileSync(new URL('../assets/fonts/'+name,import.meta.url));return opentype.parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));};
  const fonts=new FontEngine(load('BarlowSemiCondensed-Bold.ttf'),load('SMDLabelCJK-Regular.ttf'));
  const settings=cleanSettings();
  for(const qrStyle of ['default','micro']){
    const part=cleanPart({kind:'C',value:'100',unit:'nF',footprint:'0603',rating:'50V',supplier:'立创商城',sku:'C14663',url:'example.com',microText:'C14663',qrStyle});
    setLanguage('zh-CN');const chinese=renderPart(part,settings,fonts);
    setLanguage('en');const english=renderPart(part,settings,fonts);
    assert.equal(english.front,chinese.front);assert.equal(english.strip,chinese.strip);assert.deepEqual(english.qrInfo,chinese.qrInfo);
  }
  setLanguage('zh-CN');
});

test('English catalog preserves every placeholder and covers static interface text',()=>{
  const slots=s=>[...s.matchAll(/\{\d+\}/g)].map(m=>m[0]).sort();
  for(const [key,value] of Object.entries(EN)){assert.deepEqual(slots(value),slots(key),key);assert.ok(!/\p{Script=Han}/u.test(value),key);}
  const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8').replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/g,'');
  const texts=[...html.matchAll(/>([^<>]+)</g)].map(m=>m[1].trim());
  const attrs=[...html.matchAll(/(?:aria-label|title|content)="([^"]+)"/g)].map(m=>m[1]);
  for(const key of [...texts,...attrs].filter(s=>/\p{Script=Han}/u.test(s)))assert.ok(Object.hasOwn(EN,key),`Missing: ${key}`);
});

test('theme starts dark and preserves an explicit saved light preference',()=>{
  const script=fs.readFileSync(new URL('../app/theme.js',import.meta.url),'utf8');
  for(const [stored,expected] of [[null,'dark'],['dark','dark'],['light','light'],['invalid','dark']]){
    const root={dataset:{},lang:'en'};
    vm.runInNewContext(script,{document:{documentElement:root,getElementById:()=>null,addEventListener(){}},localStorage:{getItem:()=>stored}});
    assert.equal(root.dataset.theme,expected);
  }
  const root={dataset:{}};
  vm.runInNewContext(script,{document:{documentElement:root,getElementById:()=>null,addEventListener(){}},localStorage:{getItem(){throw Error('unavailable');}}});
  assert.equal(root.dataset.theme,'dark');
});

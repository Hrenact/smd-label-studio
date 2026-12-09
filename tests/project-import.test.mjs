import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readProjectFile} from '../app/project-import.js';
import {seedProject,restoreProject} from '../app/model.js';

const file=(name,content)=>({name,size:Buffer.byteLength(content),text:async()=>content});
const fields=({id,...part})=>part;

test('Workbench import restores the complete project, ordered parts, and older JSON backups',async()=>{
  const original=restoreProject(JSON.parse(fs.readFileSync(new URL('../examples/starter.smd-labels.json',import.meta.url),'utf8')));original.name='导入检查';original.parts.reverse();original.parts[0].enabled=false;
  Object.assign(original.settings,{paperSize:'A5',paperOrientation:'landscape',previewZoom:'200',color:false});
  original.settings.colors.R='#112233';original.parts[0].color='#334455';
  const restored=await readProjectFile(file('工程.smd-labels.json',JSON.stringify(original)));
  assert.equal(restored.name,original.name);assert.deepEqual(restored.settings,original.settings);
  assert.deepEqual(restored.parts.map(fields),original.parts.map(fields));
  const legacy=fs.readFileSync(new URL('../examples/starter.smd-labels.json',import.meta.url),'utf8');
  const imported=await readProjectFile(file('renamed.JSON','\uFEFF'+legacy));
  const expected=restoreProject(JSON.parse(legacy));
  assert.deepEqual(imported.settings,expected.settings);assert.deepEqual(imported.parts.map(fields),expected.parts.map(fields));
  assert.deepEqual((await readProjectFile(file('empty.json','{"version":1,"parts":[]}'))).parts,[]);
});

test('CSV, TSV and spreadsheet files are rejected before reading, including dropped files',async()=>{
  for(const name of ['parts.csv','parts.tsv','parts.xlsx','parts.xlsm','parts.xls','project.txt','project.json.csv']){
    let read=false;
    await assert.rejects(readProjectFile({name,size:10,text:async()=>{read=true;return JSON.stringify(seedProject());}}),/仅支持工作台工程/);
    assert.equal(read,false);
  }
});

test('Renaming non-project data to JSON does not make it an accepted project',async()=>{
  for(const source of ['kind,value\nR,10k','{"version":','null','[]','{"hello":"world"}','{"version":2,"parts":[]}','{"version":1,"parts":{}}']){
    await assert.rejects(readProjectFile(file('data.json',source)),/JSON|工作台工程/);
  }
  for(const part of [null,42,'10k',[]])await assert.rejects(readProjectFile(file('invalid.json',JSON.stringify({version:1,parts:[part]}))),/第 1 个元件/);
  for(const settings of [null,[],true])await assert.rejects(readProjectFile(file('invalid.json',JSON.stringify({version:1,parts:[],settings}))),/设置格式/);
});

test('Unreadable and oversized project files fail without importing partial content',async()=>{
  await assert.rejects(readProjectFile({name:'big.json',size:20*1024*1024+1,text:async()=>{assert.fail('Oversized files must not be read');}}),/20 MB/);
  await assert.rejects(readProjectFile({name:'failed.json',size:10,text:async()=>{throw new Error('disk error');}}),/无法读取工程文件/);
  await assert.rejects(readProjectFile(file('too-many.json',JSON.stringify({version:1,parts:Array.from({length:1001},()=>({kind:'R',value:'1k'}))}))),/1000/);
});

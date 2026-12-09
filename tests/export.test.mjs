import test from 'node:test';
import assert from 'node:assert/strict';
import {exportFilename,svgExportFiles} from '../app/export.js';
import {cleanPart,cleanSettings} from '../app/model.js';
import {buildLayout} from '../app/layout.js';

function job(){
  const project={name:'批量导出检查',settings:cleanSettings({paperSize:'custom',customWidth:70,customHeight:80,marginX:5,marginY:5,ruler:false}),parts:Array.from({length:7},(_,i)=>cleanPart({value:'Part'+(i+1),feeder:16}))};
  const {pages}=buildLayout(project.parts,project.settings);
  const renderings=new Map(project.parts.map(p=>[p.id,{combined:`<text>${p.value}</text>`}]));
  return {project,pages,renderings};
}

test('SVG export includes every page as a separate, numbered, self-contained sheet',()=>{
  const {project,pages,renderings}=job(),files=[...svgExportFiles(project,pages,renderings)];
  assert.equal(files.length,3);
  assert.deepEqual(files.map(f=>f.name),['批量导出检查-自定义-01.svg','批量导出检查-自定义-02.svg','批量导出检查-自定义-03.svg']);
  for(const [i,file] of files.entries()){
    assert.ok(file.data.includes(`第 ${i+1} 页`));
    assert.match(file.data,/width="70mm" height="80mm"/);
    assert.equal((file.data.match(/<use /g)||[]).length,[3,3,1][i]);
    for(const p of project.parts)assert.equal(file.data.includes(`<text>${p.value}</text>`),pages[i].cells.some(c=>c.part.id===p.id));
    for(const [,id] of file.data.matchAll(/xlink:href="#([^"]+)"/g))assert.ok(file.data.includes(`id="${id}"`));
  }
});

test('An in-progress SVG batch retains its paper, name, page order and artwork',()=>{
  const {project,pages,renderings}=job(),expected=[...svgExportFiles(project,pages,renderings)];
  const batch=svgExportFiles(project,pages,renderings);
  assert.deepEqual(batch.next().value,expected[0]);
  project.name='changed';project.settings.customWidth=300;project.settings.colors.R='#000000';
  pages.reverse();renderings.clear();
  assert.deepEqual([...batch],expected.slice(1));
});

test('SVG file numbering handles single pages, empty jobs and page 100 without collisions',()=>{
  const {project,pages,renderings}=job();
  assert.deepEqual([...svgExportFiles(project,[],renderings)],[]);
  assert.match([...svgExportFiles(project,[pages[0]],renderings)][0].name,/-01\.svg$/);
  const many=Array.from({length:100},(_,index)=>({...pages[0],index}));
  const names=[...svgExportFiles(project,many,renderings)].map(f=>f.name);
  assert.equal(new Set(names).size,100);
  for(const n of [1,9,10,99,100])assert.ok(names[n-1].endsWith(`-${String(n).padStart(2,'0')}.svg`));
  assert.equal(exportFilename('a/b:c?.json','-A4-01.svg'),'a_b_c_.json-A4-01.svg');
});

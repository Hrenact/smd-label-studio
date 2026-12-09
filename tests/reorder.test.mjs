import test from 'node:test';
import assert from 'node:assert/strict';
import {movePart,insertionIndex} from '../app/reorder.js';
import {seedProject,cleanPart,restoreProject} from '../app/model.js';
import {buildLayout} from '../app/layout.js';

test('Moving either way uses the final index and preserves every component, including unchecked items',()=>{
  const parts=[cleanPart({value:'same',enabled:false,color:'#123456',copies:7}),cleanPart({value:'same'}),cleanPart({value:'last',feeder:16})];
  const saved=structuredClone(parts);
  const down=movePart(parts,parts[0].id,2);
  assert.deepEqual(down,[parts[1],parts[2],parts[0]]);
  assert.equal(down[2],parts[0]);
  assert.deepEqual(movePart(down,parts[0].id,0),parts);
  assert.deepEqual(parts,saved);
  for(const [id,index] of [[parts[0].id,0],['missing',1],[parts[1].id,-1],[parts[1].id,3],[parts[1].id,1.5]])assert.equal(movePart(parts,id,index),parts);
});

test('Reordered project saves and restores in order, and mixed-width printing follows that order',()=>{
  const project=seedProject();
  project.parts=[cleanPart({value:'first',feeder:8,copies:2}),cleanPart({value:'excluded',enabled:false}),cleanPart({value:'last',feeder:16,copies:1})];
  project.parts=movePart(project.parts,project.parts[2].id,0);
  const restored=restoreProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(restored.parts.map(p=>p.value),['last','first','excluded']);
  const job=buildLayout(restored.parts,restored.settings);
  assert.deepEqual(job.pages.flatMap(p=>p.cells.map(c=>c.part.value)),['last','first','first']);
  assert.equal(restored.parts[2].enabled,false);
  assert.equal(job.total,3);
});

test('Drop targets use remaining row midpoints, including variable heights and scrolled positions',()=>{
  const bounds=[{top:-25,height:50},{top:30,height:70},{top:105,height:50}];
  for(const [y,expected] of [[-40,0],[-1,0],[0,1],[40,1],[65,2],[110,2],[130,3],[200,3]])assert.equal(insertionIndex(bounds,y),expected);
  assert.equal(insertionIndex([],100),0);
});

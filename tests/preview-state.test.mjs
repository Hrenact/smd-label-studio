import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanPart,cleanSettings} from '../app/model.js';
import {buildLayout} from '../app/layout.js';
import {previewState} from '../app/preview-state.js';

function stateFor(parts,settings){
  try{return previewState(parts,buildLayout(parts,settings).pages[0]);}
  catch(error){return previewState(parts,undefined,error.message);}
}

test('B7 with 25 mm margins shows the actual ruler error, never the welcome action',()=>{
  const parts=[cleanPart({value:'10k'})];
  const state=stateFor(parts,cleanSettings({paperSize:'B7',marginX:25,marginY:25}));
  assert.equal(state.kind,'error');assert.equal(state.message,'请关闭校准线、减小边距或增大纸张。');
  assert.equal(state.actions.includes('add'),false);assert.ok(state.actions.includes('settings'));
});

test('Height, width and print-count failures retain their distinct error explanations',()=>{
  const cases=[
    [[cleanPart({value:'10k'})],{paperSize:'B7',marginY:40,ruler:false},/标签长度和页边距/],
    [[cleanPart({value:'10k',feeder:50})],{paperSize:'B7',marginX:25,ruler:false},/标签宽度 50 mm/],
    [Array.from({length:6},()=>cleanPart({value:'10k',copies:1000})),{},/5000 套/]
  ];
  for(const [parts,settings,message] of cases){
    const state=stateFor(parts,cleanSettings(settings));
    assert.equal(state.kind,'error');assert.match(state.message,message);
    assert.equal(state.actions.includes('add'),false);
  }
});

test('An empty project and an entirely unselected list have different recovery actions',()=>{
  const empty=stateFor([],cleanSettings()),unselected=stateFor([cleanPart({enabled:false})],cleanSettings());
  assert.equal(empty.kind,'empty');assert.deepEqual(empty.actions,['add']);
  assert.equal(unselected.kind,'unselected');assert.deepEqual(unselected.actions,['parts']);
});

test('Correcting settings or re-enabling a component restores the page state',()=>{
  const parts=[cleanPart({value:'10k'})],s=cleanSettings({paperSize:'B7',marginX:25,marginY:25});
  assert.equal(stateFor(parts,s).kind,'error');
  assert.equal(stateFor(parts,{...s,ruler:false}).kind,'ready');
  parts[0].enabled=false;assert.equal(stateFor(parts,s).kind,'unselected');
  parts[0].enabled=true;assert.equal(stateFor(parts,{...s,marginX:10}).kind,'ready');
  assert.equal(previewState(parts,undefined).kind,'error');
  assert.equal(previewState(parts,{},'Rendering failed').kind,'error');
});

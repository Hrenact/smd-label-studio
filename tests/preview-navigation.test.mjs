import test from 'node:test';
import assert from 'node:assert/strict';
import {revealPreviewPart} from '../app/preview-navigation.js';

function viewport(scrollLeft=0,scrollTop=0){
  return {scrollLeft,scrollTop,clientLeft:1,clientTop:1,clientWidth:600,clientHeight:400,
    getBoundingClientRect:()=>({left:100,top:200})};
}
function labels(...items){
  return {querySelectorAll:()=>items.map(([id,left,top,width=40,height=150])=>({
    dataset:{partId:id},getBoundingClientRect:()=>({left,top,width,height,right:left+width,bottom:top+height})
  }))};
}

test('Selecting an offscreen component reveals its label on both axes, and can return to earlier pages',()=>{
  const stage=viewport();
  revealPreviewPart(stage,labels(['other',180,240],['selected',1400,720]),'selected');
  assert.equal(stage.scrollLeft,755);assert.equal(stage.scrollTop,285);
  revealPreviewPart(stage,labels(['selected',-575,-45]),'selected');
  assert.equal(stage.scrollLeft,63);assert.equal(stage.scrollTop,23);
});

test('A visible copy stays in place; otherwise the nearest copy is revealed',()=>{
  const stage=viewport(900,100);
  revealPreviewPart(stage,labels(['selected',-700,240],['selected',200,240],['selected',1100,240]),'selected');
  assert.equal(stage.scrollLeft,900);assert.equal(stage.scrollTop,100);
  revealPreviewPart(stage,labels(['selected',-700,240],['selected',730,240]),'selected');
  assert.equal(stage.scrollLeft,985);assert.equal(stage.scrollTop,100);
});

test('Oversized labels reveal their start; missing or hidden labels leave the viewport unchanged',()=>{
  const stage=viewport();
  revealPreviewPart(stage,labels(['selected',900,700,700,800]),'selected');
  assert.equal(stage.scrollLeft,783);assert.equal(stage.scrollTop,483);
  revealPreviewPart(stage,labels(['other',1000,1000],['selected',0,0,0,0]),'selected');
  assert.equal(stage.scrollLeft,783);assert.equal(stage.scrollTop,483);
  revealPreviewPart(stage,labels(),'selected');
  assert.equal(stage.scrollLeft,783);assert.equal(stage.scrollTop,483);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {CUT_PRESETS,cutPlan,cutSegments,renderCutSheet} from '../app/paper-cuts.js';

test('Cutting presets conserve the original sheet and report true half-sheet dimensions',()=>{
  const expected={
    'a4-a5':{paper:[210,297],piece:[148.5,210],count:2},
    'b5-b6':{paper:[176,250],piece:[125,176],count:2},
    'b6-b7':{paper:[125,176],piece:[88,125],count:2},
    'b5-b7':{paper:[176,250],piece:[88,125],count:4}
  };
  for(const [id,want] of Object.entries(expected)){
    const plan=cutPlan(id);
    assert.deepEqual([plan.source.width,plan.source.height],want.paper);
    assert.deepEqual([plan.actualWidth,plan.actualHeight],want.piece);
    assert.equal(plan.count,want.count);
    assert.equal(plan.cells.reduce((area,c)=>area+c.width*c.height,0),want.paper[0]*want.paper[1]);
    for(const a of plan.cells)for(const b of plan.cells){
      if(a===b)continue;
      assert.ok(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y);
    }
  }
  assert.throws(()=>cutPlan('invalid'),/未知/);
});

test('Short cut marks avoid each resulting sheet interior and survive the first quartering cut',()=>{
  for(const preset of CUT_PRESETS){
    const plan=cutPlan(preset.id),segments=cutSegments(plan);
    for(const [x1,y1,x2,y2] of segments){
      assert.ok(x1>=5&&x2<=plan.source.width-5&&y1>=5&&y2<=plan.source.height-5);
      assert.equal(Math.hypot(x2-x1,y2-y1),5);
      for(const cell of plan.cells){
        const mx=(x1+x2)/2,my=(y1+y2)/2;
        assert.ok(mx<=cell.x+10||mx>=cell.x+cell.width-10||my<=cell.y+10||my>=cell.y+cell.height-10);
      }
    }
  }
  const quarter=cutSegments(cutPlan('b5-b7'));
  assert.ok(quarter.some(([x1,y1,x2,y2])=>x1===88&&x2===88&&y1===115&&y2===120));
  assert.ok(quarter.some(([x1,y1,x2,y2])=>x1===88&&x2===88&&y1===130&&y2===135));
});

test('Printable sheets use source dimensions and never include the illustrated panels',()=>{
  for(const preset of CUT_PRESETS){
    const plan=cutPlan(preset.id);
    for(const fullLines of [false,true]){
      const svg=renderCutSheet(plan,fullLines);
      assert.ok(svg.includes(`width="${plan.source.width}mm" height="${plan.source.height}mm"`));
      assert.doesNotMatch(svg,/<(?:rect|text|image|use)\b/);
      assert.equal((svg.match(/<path\b/g)||[]).length,cutSegments(plan,fullLines).length);
      assert.ok(cutSegments(plan,fullLines).every(([x1,y1,x2,y2])=>x1===x2||y1===y2));
    }
    assert.ok(cutSegments(plan,true).length>cutSegments(plan).length);
  }
});

test('Monochrome cutting guides use pure black strokes without moving cut marks',()=>{
  for(const preset of CUT_PRESETS)for(const dashed of [false,true]){
    const plan=cutPlan(preset.id),normal=renderCutSheet(plan,dashed),mono=renderCutSheet(plan,dashed,true);
    assert.equal(mono,normal.replaceAll('#333333','#000000'));
    assert.doesNotMatch(mono,/#333333/);
    assert.match(mono,/stroke="#000000"/);
  }
});

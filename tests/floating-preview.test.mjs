import test from 'node:test';
import assert from 'node:assert/strict';
import {constrainPreviewPosition} from '../app/floating-preview.js';

test('Floating preview defaults to the bottom right and clamps dragging at every viewport edge',()=>{
  const area={width:1000,height:600},size={width:420,height:180};
  const initial=constrainPreviewPosition({x:area.width,y:area.height},area,{width:0,height:0});
  assert.deepEqual(constrainPreviewPosition(initial,area,size),{x:564,y:404});
  assert.deepEqual(constrainPreviewPosition({x:16,y:16},area,size),{x:16,y:16});
  assert.deepEqual(constrainPreviewPosition({x:270,y:130},area,size),{x:270,y:130});
  assert.deepEqual(constrainPreviewPosition({x:-200,y:900},area,size),{x:16,y:404});
  assert.deepEqual(constrainPreviewPosition({x:1500,y:-300},area,size),{x:564,y:16});
});

test('Resizing the viewport or enlarging label content keeps the floating panel reachable',()=>{
  const position={x:560,y:400};
  assert.deepEqual(constrainPreviewPosition(position,{width:350,height:430},{width:318,height:398}),{x:16,y:16});
  assert.deepEqual(constrainPreviewPosition(position,{width:1000,height:600},{width:480,height:500}),{x:504,y:84});
  assert.deepEqual(constrainPreviewPosition(position,{width:320,height:200},{width:310,height:192}),{x:5,y:4});
  assert.deepEqual(constrainPreviewPosition(position,{width:100,height:100},{width:150,height:180}),{x:0,y:0});
});

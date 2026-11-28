import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unwrapTrack} from './longitude.js';
test('fits a local trip across the date line in either direction',()=>{
  for(const sign of [-1,1]){
    const points=[179.9,-179.9,-179.7].map(n=>({lat:-16,lng:n*sign}));
    const route=unwrapTrack(points);
    assert.ok(Math.abs(route[0].lng-route.at(-1).lng)<1);
    assert.equal(points[1].lng,-179.9*sign);
  }
});

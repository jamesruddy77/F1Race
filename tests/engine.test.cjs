const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'engine.js'), 'utf8');
const E = vm.runInNewContext(source + '\nRace3D');
const points = [[-40,-30],[40,-30],[40,30],[-40,30]].map(([x,z],i)=>({x,z,y:i*2}));

test('closed circuit wraps and has finite samples', () => {
  const track=E.circuit(points,75);
  assert.ok(track.length>250);
  assert.ok(track.samples.length>100);
  for(const p of track.samples) for(const v of Object.values(p)) assert.ok(Number.isFinite(v));
  const a=E.at(track,12),b=E.at(track,track.length+12);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-6);
  const near=E.nearest(track,a.x,a.z);
  assert.ok(near.d<2);
});

test('world and car meshes contain complete finite triangles', () => {
  const track=E.circuit(points,75);
  for(const mesh of [E.staticWorld(track,12,[{type:'boost',u:.3}],0,[.25,.5,.75]),E.car('#d6f35a')]){
    assert.ok(mesh.data.length>0);
    assert.equal(mesh.data.length%27,0);
    assert.ok(mesh.data.every(Number.isFinite));
  }
});

test('empty circuits are handled', () => {
  const track=E.circuit([],75);
  assert.equal(track.length,0);
  assert.equal(E.at(track,0),null);
});

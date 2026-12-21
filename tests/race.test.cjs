const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const E=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','engine.js'),'utf8')+'\nRace3D');
const S=require('../race.js');
const points=[[-45,-35],[45,-35],[45,35],[-45,35]].map(([x,z])=>({x,z,y:0}));
const track=E.circuit(points,75);
const cfg={width:12,start:0,checks:[.25,.5,.75],objects:[],laps:1,difficulty:'Normal'};
const make=()=>S.create(E,track,cfg,[{id:'p',name:'Player',cpu:false},{id:'b',name:'CPU',cpu:true}]);

test('all scenery and podium meshes contain finite triangles',()=>{
  for(let biome of Object.keys(E.biomes)){
    let mesh=E.staticWorld(track,12,[],0,cfg.checks,biome);
    assert.ok(mesh.data.length>0&&mesh.data.length%27===0);
    assert.ok(mesh.data.every(Number.isFinite));
  }
  for(let mesh of [E.podium(),E.driver('#d6f35a').body,E.driver('#d6f35a').arm])
    assert.ok(mesh.data.length>0&&mesh.data.every(Number.isFinite));
});

test('wall impact limits lateral position, damages and can detach a wheel',()=>{
  let sim=make(),c=sim.cars[0],p=E.at(track,30);
  sim.random=()=>0;
  c.x=p.x+p.dz*6.2;c.z=p.z-p.dx*6.2;c.yaw=Math.atan2(p.dz,-p.dx);
  c.speed=45;c.lastS=p.s;
  S.step(sim,E,track,cfg,{p:{gas:true}},1/60);
  assert.ok(c.damage>0);
  assert.notEqual(c.wheels,15);
  assert.equal(c.event.type,'impact');
  let q=E.nearest(track,c.x,c.z).p;
  assert.ok(Math.abs((c.x-q.x)*q.dz-(c.z-q.z)*q.dx)<6.5);
});

test('slow pit stop restores damage and wheels',()=>{
  let sim=make(),c=sim.cars[0],p=E.at(track,12),lane=-(cfg.width/2-1.65);
  Object.assign(c,{x:p.x+p.dz*lane,z:p.z-p.dx*lane,yaw:Math.atan2(p.dx,p.dz),speed:0,damage:60,wheels:14,lastS:p.s});
  for(let i=0;i<190;i++)S.step(sim,E,track,cfg,{p:{}},1/60);
  assert.equal(c.damage,0);assert.equal(c.wheels,15);assert.equal(c.event.type,'repair');
});

test('finish order uses actual finish times and snapshots are serializable',()=>{
  let sim=make();sim.cars[0].finish=12;sim.cars[1].finish=10;
  assert.equal(S.rank(sim)[0].id,'b');
  assert.doesNotThrow(()=>JSON.stringify(S.snapshot(sim)));
});

test('CPU completes a lap and the race ends after the finishing window',()=>{
  let sim=make();
  for(let i=0;i<60*150&&!sim.done;i++)S.step(sim,E,track,cfg,{},1/60);
  assert.ok(sim.done);assert.notEqual(sim.cars[1].finish,null);
  assert.equal(S.rank(sim)[0].id,'b');
});

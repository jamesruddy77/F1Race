const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const E=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','engine.js'),'utf8')+'\nRace3D');
const S=require('../race.js');
const V=require('../vehicle.js');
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

test('slow pit stop restores individual parts and wheels',()=>{
  let sim=make(),c=sim.cars[0],p=E.at(track,26),lane=E.pitOffset(cfg.width,26);
  c.parts.engine=40;c.parts.suspension[0]=0;V.sync(c);
  Object.assign(c,{x:p.x+p.dz*lane,z:p.z-p.dx*lane,yaw:Math.atan2(p.dx,p.dz),speed:0,lastS:p.s});
  for(let i=0;i<160;i++)S.step(sim,E,track,cfg,{p:{}},1/60);
  assert.equal(c.parts.engine,100);assert.equal(c.wheels,15);assert.equal(c.event.type,'repair');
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

test('impacts affect the contacted components and engine failure disables driving',()=>{
  let c=make().cars[0];
  V.hit(c,28,'side',1,()=>1);
  assert.ok(c.parts.leftBody<c.parts.rightBody);
  assert.equal(c.parts.engine,100);
  V.hit(c,100,'engine',1,()=>1);
  assert.equal(c.parts.engine,0);assert.equal(c.disabled,true);
  assert.equal(V.performance(c).max,0);assert.ok(c.burst>0);
});

test('jump ramp launches a car and air controls change its orientation',()=>{
  let sim=make(),c=sim.cars[0],p=E.at(track,20);
  let config={...cfg,ramps:[{u:20/track.length,height:2,angle:20}]};
  Object.assign(c,{x:p.x,z:p.z,y:p.y+.11,yaw:Math.atan2(p.dx,p.dz),speed:20,lastS:p.s});
  let launched=false;
  for(let i=0;i<45;i++){S.step(sim,E,track,config,{p:{gas:true}},1/60);if(c.air){launched=true;break;}}
  assert.ok(launched);
  let pitch=c.pitch;S.step(sim,E,track,config,{p:{gas:true,steer:1}},1/60);
  assert.notEqual(c.pitch,pitch);assert.notEqual(c.roll,0);
});

test('failed engine needs a tow and replacement at the pit',()=>{
  let sim=make(),c=sim.cars[0];c.parts.engine=0;V.sync(c);
  let x=c.x,z=c.z;for(let i=0;i<60;i++)S.step(sim,E,track,cfg,{p:{gas:true}},1/60);
  assert.equal(c.x,x);assert.equal(c.z,z);assert.equal(c.disabled,true);
  for(let i=0;i<730;i++)S.step(sim,E,track,cfg,{p:{tow:true}},1/60);
  assert.equal(c.disabled,false);assert.equal(c.parts.engine,100);
});

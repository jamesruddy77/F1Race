/* Shared arcade race simulation. Host and solo play use the same step. */
const RaceSim = (() => {
  const V=typeof module!=='undefined'&&module.exports?require('./vehicle.js'):Vehicle;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const laneAt=(p,x,z)=>(x-p.x)*p.dz-(z-p.z)*p.dx;
  const colors=['#d6f35a','#f36c50','#5db9ee','#e8ba59','#bd88e5','#53cdb5'];
  function create(E,track,cfg,entries){
    let sim={time:0,firstFinish:null,cars:[],seed:173,contacts:{},done:false};
    sim.random=()=>{sim.seed=(sim.seed*1664525+1013904223)>>>0;return sim.seed/4294967296;};
    sim.event=(c,type,extra={})=>{c.event={seq:(c.event?.seq||0)+1,type,...extra};};
    entries.forEach((e,i)=>{
      let p=E.at(track,cfg.start*track.length-5-i*5),lane=(i%2?-1:1)*cfg.width*.21;
      let c={id:e.id,name:e.name,cpu:!!e.cpu,color:i%colors.length,x:p.x+p.dz*lane,z:p.z-p.dx*lane,y:p.y+.11,
        yaw:Math.atan2(p.dx,p.dz),speed:0,progress:-5-i*5,lastS:p.s,lap:0,checkpoint:0,
        parts:V.fresh(),boost:0,slow:0,slick:0,rumble:0,pitTime:0,wallCooldown:0,finish:null,event:null,
        air:false,vy:0,vx:0,vz:0,pitch:0,roll:0,spin:0,tumble:0,rampHeight:0,rampAngle:0,
        disabled:false,offCourse:false,towTime:0,driver:null,burst:0};
      V.sync(c);sim.cars.push(c);
    });return sim;
  }
  function step(sim,E,track,cfg,inputs,dt){
    if(sim.done||!track.length)return;
    sim.time+=dt;
    let checks=cfg.checks.map(u=>((u-cfg.start+1)%1)*track.length).filter(s=>s>1).sort((a,b)=>a-b);
    let pitS=s=>((s-cfg.start*track.length)%track.length+track.length)%track.length;
    function impact(c,force,zone,side){
      if(force>=45)V.eject(c,force);
      let result=V.hit(c,force,zone,side,sim.random);
      if(result)sim.event(c,result.failed?'failure':'impact',{strength:result.strength,wheel:result.lost,kind:zone});
      if(force>=45&&!c.disabled){c.offCourse=true;c.speed=0;}
    }
    function progress(c,p){
      let delta=p.s-c.lastS;if(delta>track.length/2)delta-=track.length;if(delta<-track.length/2)delta+=track.length;
      if(Math.abs(delta)<Math.max(3,c.speed*dt*2+2))c.progress+=delta;
      c.lastS=p.s;
      let base=c.lap*track.length;
      while(c.checkpoint<checks.length&&c.progress>=base+checks[c.checkpoint])c.checkpoint++;
      if(c.progress>=base+track.length&&c.checkpoint===checks.length){
        c.lap++;c.checkpoint=0;
        if(c.lap>=cfg.laps){c.finish=sim.time;c.speed=0;if(sim.firstFinish===null)sim.firstFinish=sim.time;}
      }
    }
    function tow(c){
      let p=E.at(track,cfg.start*track.length+26),lane=E.pitOffset(cfg.width,26);
      c.x=p.x+p.dz*lane;c.z=p.z-p.dx*lane;c.y=p.y+.15;c.yaw=Math.atan2(p.dx,p.dz);
      let base=Math.floor((c.progress-26)/track.length)*track.length+26;
      if(c.progress<26&&c.lap===0)base=-5;
      c.progress=base;c.lastS=p.s;c.lap=Math.max(0,Math.floor(Math.max(0,base)/track.length));
      let rel=base-c.lap*track.length;c.checkpoint=checks.filter(s=>s<=rel).length;
      c.speed=0;c.air=false;c.offCourse=false;c.tumble=0;c.pitch=0;c.roll=0;c.spin=0;c.driver=null;
      c.towTime=0;c.pitTime=0;c.wallCooldown=0;V.repair(c);sim.event(c,'repair');
    }
    function hazards(c,p,lane){
      for(let ob of cfg.objects){
        let q=E.at(track,ob.u*track.length),ds=Math.abs(p.s-q.s);ds=Math.min(ds,track.length-ds);
        if(ds>(['slick','slow'].includes(ob.type)?5:3))continue;
        if(ob.type==='boost')c.boost=1.1;
        if(ob.type==='hazard'||ob.type==='slow')c.slow=1.5;
        if(ob.type==='slick')c.slick=1.5;
        if(ob.type==='rumble'){c.rumble=.4;c.speed*=Math.max(.8,1-dt*1.6);}
        if(ob.type==='gate'&&Math.abs(lane-Math.sin(sim.time*1.8+ob.u*20)*(cfg.width/2-2))<2.5&&!c.wallCooldown){
          impact(c,c.speed*.75,'front',Math.sign(lane)||1);c.speed*=.45;c.wallCooldown=.8;
        }
      }
    }
    function bounds(p){
      let s=pitS(p.s),half=cfg.width/2+.12;
      return s<52?[-Math.max(half,-E.pitOffset(cfg.width,s)+1.9),half]:[-half,half];
    }
    for(let c of sim.cars){
      if(c.finish!==null)continue;
      for(let k of ['boost','slow','slick','rumble','wallCooldown','burst'])c[k]=Math.max(0,c[k]-dt);
      if(c.driver){
        let ground=E.project(track,c.driver.x,c.driver.z);
        V.updateDriver(c,dt,ground.d<cfg.width/2+8?ground.p.y:-.7);
      }
      if(c.towTime>0){c.towTime-=dt;c.speed=0;if(c.towTime<=0)tow(c);continue;}
      let input=inputs[c.id]||{};
      if((c.disabled||c.offCourse)&&(input.tow||c.cpu)){
        c.towTime=c.cpu?8:12;sim.event(c,'tow');continue;
      }
      if(c.cpu&&!c.disabled&&!c.offCourse){
        let p=E.at(track,cfg.start*track.length+c.progress),ahead=E.at(track,p.s+9);
        let bend=Math.abs(wrap(Math.atan2(ahead.dx,ahead.dz)-Math.atan2(p.dx,p.dz)));
        let perf=V.performance(c),base={Easy:24,Normal:30,Hard:36}[cfg.difficulty]||30;
        let target=Math.min(perf.max,base*(1-Math.min(.43,bend*.55))*(1+(c.color%3-1)*.035));
        if(c.slow)target*=.65;if(c.boost)target*=1.2;
        let s=pitS(p.s),need=c.damage>5,pit=need&&(s>track.length-18||s<52);
        if(pit)target=Math.min(target,4);
        c.speed+=(target-c.speed)*Math.min(1,dt*1.7);c.progress+=c.speed*dt;
        p=E.at(track,cfg.start*track.length+c.progress);s=pitS(p.s);
        let normalLane=(c.color%2?-1:1)*cfg.width*.20+Math.sin(sim.time*1.1+c.color)*.25;
        let blend=s>track.length-18?(s-(track.length-18))/18:s>36?clamp((52-s)/16,0,1):1;
        let lane=pit?normalLane*(1-blend)+E.pitOffset(cfg.width,s)*blend:normalLane;
        c.x=p.x+p.dz*lane;c.z=p.z-p.dx*lane;c.y=p.y+.11;c.yaw=Math.atan2(p.dx,p.dz);c.lastS=p.s;
        let ramp=Math.abs(lane)<cfg.width*.29?E.rampAt(track,cfg.ramps,p.s):null;
        c.pitch=ramp?.angle||0;c.y+=ramp?.height||0;
        if(ramp)c.rampHeight=ramp.height;
        else if(c.rampHeight>0){c.vy=c.speed*Math.tan(c.rampAngle||.2);c.airTime=.01;c.rampHeight=0;}
        if(ramp){c.rampAngle=ramp.angle;c.air=false;c.airTime=0;}
        if(!ramp&&c.airTime>0){c.airTime+=dt;let h=c.speed*Math.tan(c.rampAngle||.2)*c.airTime-4.905*c.airTime*c.airTime;
          if(h>0){c.air=true;c.y+=h;c.pitch=Math.atan((c.speed*Math.tan(c.rampAngle||.2)-9.81*c.airTime)/Math.max(1,c.speed));}
          else {c.air=false;c.airTime=0;c.pitch=0;}}
        hazards(c,p,lane);
        if(pit&&s>=21&&s<=32&&c.speed<7){c.pitTime+=dt;if(c.pitTime>=2.5){V.repair(c);c.pitTime=0;sim.event(c,'repair');}}
        else c.pitTime=0;
        let baseLap=c.lap*track.length;
        while(c.checkpoint<checks.length&&c.progress>=baseLap+checks[c.checkpoint])c.checkpoint++;
        if(c.progress>=baseLap+track.length&&c.checkpoint===checks.length){
          c.lap++;c.checkpoint=0;if(c.lap>=cfg.laps){c.finish=sim.time;c.speed=0;if(sim.firstFinish===null)sim.firstFinish=sim.time;}}
        continue;
      }
      if(c.disabled||c.offCourse){
        if(c.air){
          c.vy-=9.81*dt;c.y+=c.vy*dt;c.x+=c.vx*dt;c.z+=c.vz*dt;c.roll=wrap(c.roll+dt*4);
          let floor=E.project(track,c.x,c.z).p.y+.11;
          if(c.y<=floor){c.y=floor;c.air=false;}
        }
        c.speed=0;if(c.tumble>0){c.tumble=Math.max(0,c.tumble-dt);c.roll+=dt*4;}continue;
      }
      let steer=clamp(+input.steer||0,-1,1),gas=input.gas?1:0,brake=input.brake?1:0,perf=V.performance(c);
      let oldRamp=c.rampHeight,oldAngle=c.rampAngle||0;
      if(c.air){
        c.yaw=wrap(c.yaw+(-steer*.85+c.spin)*dt);c.pitch=wrap(c.pitch+(gas-brake)*1.3*dt);
        c.roll=wrap(c.roll+(-steer*1.7+c.spin*.35)*dt);
        c.vy-=9.81*dt;c.x+=c.vx*dt;c.z+=c.vz*dt;c.y+=c.vy*dt;
        c.speed=Math.hypot(c.vx,c.vz);
      }else{
        let max=c.slow?Math.min(perf.max,19):c.boost?Math.min(perf.max*1.2,66):perf.max;
        c.speed=clamp(c.speed+(gas*15*perf.power-brake*29-1.1-c.speed*.032)*dt,0,max);
        let pull=perf.missing?((c.wheels&3?1:0)-(c.wheels&12?1:0))*.22:0;
        c.yaw=wrap(c.yaw+(-steer*1.95*c.speed/(c.speed+8)*(1-c.speed*.007)*perf.grip*(c.slick?.38:1)+pull+c.spin)*dt);
        c.spin*=Math.exp(-dt*3);
        if(c.tumble>0){c.tumble=Math.max(0,c.tumble-dt);c.roll=wrap(c.roll+dt*7);c.pitch=wrap(c.pitch+dt*3);c.speed*=Math.exp(-dt*2);}
        else {c.roll*=Math.exp(-dt*5);c.pitch*=Math.exp(-dt*5);}
        c.x+=Math.sin(c.yaw)*c.speed*dt;c.z+=Math.cos(c.yaw)*c.speed*dt;
      }
      let hit=E.project(track,c.x,c.z),p=hit.p,lane=laneAt(p,c.x,c.z),lim=bounds(p);
      let inBounds=lane>=lim[0]&&lane<=lim[1];
      let ramp=inBounds&&Math.abs(lane)<cfg.width*.29?E.rampAt(track,cfg.ramps,p.s):null;
      let surface=inBounds?p.y+.11+(ramp?.height||0):-.7;
      if(c.air&&!inBounds&&c.y<p.y+2.7){
        let sign=lane<lim[0]?-1:1,limit=sign<0?lim[0]:lim[1];
        let nx=p.dz*sign,nz=-p.dx*sign,force=Math.max(0,c.vx*nx+c.vz*nz);
        c.x=p.x+p.dz*limit;c.z=p.z-p.dx*limit;
        c.vx-=nx*force*1.4;c.vz-=nz*force*1.4;c.spin+=sign*force*.06;
        if(force>2&&!c.wallCooldown){impact(c,force,V.classify(c,nx,nz),sign);c.wallCooldown=.24;}
        inBounds=true;surface=p.y+.11;
      }
      if(!c.air&&oldRamp>.1&&!ramp&&c.speed>3&&Math.cos(c.yaw-Math.atan2(p.dx,p.dz))>.7){
        c.air=true;c.vx=Math.sin(c.yaw)*c.speed;c.vz=Math.cos(c.yaw)*c.speed;
        c.vy=c.speed*Math.tan(oldAngle);c.pitch=oldAngle;c.y+=c.vy*dt;
      }
      if(c.air&&c.y<=surface&&c.vy<=0){
        let bad=Math.abs(wrap(c.pitch))>.65||Math.abs(wrap(c.roll))>.75,force=Math.abs(c.vy);
        c.air=false;c.y=surface;c.vy=0;
        if(bad||force>13){
          impact(c,Math.max(force,c.speed*(bad?.65:.25)),'side',Math.sign(c.roll)||1);
          c.tumble=1.2;c.spin=(Math.sign(c.roll)||1)*2.8;c.speed*=.5;
        }else {c.pitch=0;c.roll=0;}
        if(!inBounds){c.offCourse=true;c.speed=0;sim.event(c,'offcourse');}
      }
      if(!c.air){
        if(!inBounds&&!c.offCourse){
          let sign=lane<lim[0]?-1:1,limit=sign<0?lim[0]:lim[1],yaw=Math.atan2(p.dx,p.dz);
          let normal=Math.max(0,c.speed*Math.sin(c.yaw-yaw)*sign);
          c.x=p.x+p.dz*limit;c.z=p.z-p.dx*limit;lane=limit;
          if(normal>1&&!c.wallCooldown){
            let nx=p.dz*sign,nz=-p.dx*sign,zone=V.classify(c,nx,nz);
            impact(c,normal,zone,sign);c.speed*=1-Math.min(.72,normal*.022);
            c.yaw=wrap(c.yaw-sign*Math.min(.48,normal*.018));c.wallCooldown=.24;
          }
        }
        if(!c.offCourse)c.y=surface;
        if(ramp)c.pitch=ramp.angle;
      }
      c.rampHeight=ramp?.height||0;c.rampAngle=ramp?.angle||0;
      if(!c.offCourse){progress(c,p);if(!c.air)hazards(c,p,lane);}
      let s=pitS(p.s),pitLane=E.pitOffset(cfg.width,s);
      if(!c.air&&!c.disabled&&!c.offCourse&&s>=21&&s<=32&&Math.abs(lane-pitLane)<1.25&&c.speed<7&&c.damage>0){
        c.pitTime+=dt;c.speed=Math.min(c.speed,2);
        if(c.pitTime>=2.5){V.repair(c);c.pitTime=0;sim.event(c,'repair');}
      }else c.pitTime=0;
    }
    // Vehicle contact transfers momentum and can destabilize airborne cars.
    function radius(c,nx,nz){
      let x=Math.sin(c.yaw),z=Math.cos(c.yaw),a=(nx*x+nz*z)/2.05,b=(nx*z-nz*x)/.95;
      return 1/Math.sqrt(a*a+b*b||1);
    }
    for(let i=0;i<sim.cars.length;i++)for(let j=i+1;j<sim.cars.length;j++){
      let a=sim.cars[i],b=sim.cars[j];if(a.finish!==null||b.finish!==null||Math.abs(a.y-b.y)>1.6)continue;
      let dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d>4.2)continue;
      let nx=d>.001?dx/d:1,nz=d>.001?dz/d:0,sep=radius(a,nx,nz)+radius(b,nx,nz)-d;
      if(sep<=0)continue;
      if(!a.cpu){a.x-=nx*sep*.52;a.z-=nz*sep*.52;}
      if(!b.cpu){b.x+=nx*sep*.52;b.z+=nz*sep*.52;}
      let ax=Math.sin(a.yaw),az=Math.cos(a.yaw),bx=Math.sin(b.yaw),bz=Math.cos(b.yaw);
      let closing=Math.max(0,(ax*a.speed-bx*b.speed)*nx+(az*a.speed-bz*b.speed)*nz),key=i+':'+j;
      if(closing>2&&(!sim.contacts[key]||sim.time-sim.contacts[key]>.45)){
        sim.contacts[key]=sim.time;
        for(let [c,x,z] of [[a,nx,nz],[b,-nx,-nz]]){
          let side=Math.sign(Math.cos(c.yaw)*x-Math.sin(c.yaw)*z)||1;
          impact(c,closing,V.classify(c,x,z),side);
          if(closing>12){c.spin+=side*Math.min(5,closing*.12);
            if(c.air&&!c.cpu){c.vx+=x*-closing*.35;c.vz+=z*-closing*.35;c.vy+=closing*.09;}}
          c.speed*=.78;
        }
      }
    }
    if(sim.cars.every(c=>c.finish!==null)||(sim.firstFinish!==null&&sim.time-sim.firstFinish>75))sim.done=true;
  }
  function rank(sim){return [...sim.cars].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.progress-a.progress);}
  function snapshot(sim){return {time:sim.time,done:sim.done,firstFinish:sim.firstFinish,cars:sim.cars.map(c=>({...c}))};}
  return {create,step,rank,snapshot,colors};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RaceSim;

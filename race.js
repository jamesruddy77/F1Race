/* Deterministic arcade race simulation shared by solo and hosted races. */
const RaceSim = (() => {
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  const forward=c=>[Math.sin(c.yaw),Math.cos(c.yaw)];
  const laneAt=(p,x,z)=>(x-p.x)*p.dz-(z-p.z)*p.dx;
  const colors=['#d6f35a','#f36c50','#5db9ee','#e8ba59','#bd88e5','#53cdb5'];
  function create(E,track,config,entries){
    let sim={time:0,firstFinish:null,cars:[],events:[],seed:173,contacts:{},done:false};
    function random(){sim.seed=(sim.seed*1664525+1013904223)>>>0;return sim.seed/4294967296;}
    function event(c,type,extra={}){c.event={seq:(c.event?.seq||0)+1,type,...extra};}
    entries.forEach((e,i)=>{
      let s=config.start*track.length-5-i*5,p=E.at(track,s),lane=(i%2?-1:1)*config.width*.21;
      sim.cars.push({id:e.id,name:e.name,cpu:!!e.cpu,color:i%colors.length,x:p.x+p.dz*lane,z:p.z-p.dx*lane,y:p.y+.11,
        yaw:Math.atan2(p.dx,p.dz),speed:0,progress:-5-i*5,lastS:p.s,lap:0,checkpoint:0,
        damage:0,wheels:15,boost:0,slow:0,slick:0,rumble:0,pitTime:0,wallCooldown:0,finish:null,event:null});
    });
    sim.event=event;sim.random=random;return sim;
  }
  function step(sim,E,track,cfg,inputs,dt){
    if(sim.done||!track.length)return;
    sim.time+=dt;
    const checks=cfg.checks.map(u=>((u-cfg.start+1)%1)*track.length).filter(s=>s>1).sort((a,b)=>a-b);
    const impact=(c,force,kind,side=1)=>{
      if(force<2)return;
      let factor=kind==='front'?1.35:kind==='side' ? .85 : 1;
      let amount=clamp(Math.pow(force/12,1.55)*5*factor,0,45);
      c.damage=clamp(c.damage+amount,0,100);
      let wheel=-1;
      if(force>12&&sim.random()<Math.min(.75,(force-10)/55*factor)){
        let candidates=kind==='front'?[1,3]:side>0?[2,3]:[0,1];
        candidates=candidates.filter(i=>c.wheels&(1<<i));
        if(candidates.length){wheel=candidates[Math.floor(sim.random()*candidates.length)];c.wheels&=~(1<<wheel);}
      }
      sim.event(c,'impact',{strength:clamp(force/42,0,1),kind,wheel});
    };
    const gateLane=u=>Math.sin(sim.time*1.8+u*20)*(cfg.width/2-2);
    function hazards(c,p,lane){
      for(let ob of cfg.objects){
        let q=E.at(track,ob.u*track.length),ds=Math.abs(p.s-q.s);ds=Math.min(ds,track.length-ds);
        if(ds>(['slick','slow'].includes(ob.type)?5:3))continue;
        if(ob.type==='boost')c.boost=1.1;
        if(ob.type==='hazard'||ob.type==='slow')c.slow=1.5;
        if(ob.type==='slick')c.slick=1.5;
        if(ob.type==='rumble'){c.rumble=.4;c.speed*=Math.max(.8,1-dt*1.6);}
        if(ob.type==='gate'&&Math.abs(lane-gateLane(ob.u))<2.5&&!c.wallCooldown){
          impact(c,c.speed*.75,'front',Math.sign(lane)||1);c.speed*=.45;c.wallCooldown=.8;
        }
      }
    }
    function progress(c,p){
      let delta=p.s-c.lastS;if(delta>track.length/2)delta-=track.length;if(delta<-track.length/2)delta+=track.length;
      if(Math.abs(delta)<Math.max(3,c.speed*dt*2+2))c.progress+=delta;
      c.lastS=p.s;
      let base=c.lap*track.length;
      if(c.checkpoint<checks.length&&c.progress>=base+checks[c.checkpoint])c.checkpoint++;
      if(c.progress>=base+track.length&&c.checkpoint===checks.length){
        c.lap++;c.checkpoint=0;
        if(c.lap>=cfg.laps){c.finish=sim.time;c.speed=0;if(sim.firstFinish===null)sim.firstFinish=sim.time;}
      }
    }
    for(let c of sim.cars){
      if(c.finish!==null)continue;
      for(let k of ['boost','slow','slick','rumble','wallCooldown'])c[k]=Math.max(0,c[k]-dt);
      if(c.cpu){
        let p=E.at(track,cfg.start*track.length+c.progress),ahead=E.at(track,p.s+9);
        let bend=Math.abs(wrap(Math.atan2(ahead.dx,ahead.dz)-Math.atan2(p.dx,p.dz)));
        let base={Easy:24,Normal:30,Hard:36}[cfg.difficulty]||30;
        let target=base*(1-Math.min(.43,bend*.55))*(1+(c.color%3-1)*.035);
        if(c.slow)target*=.65;if(c.boost)target*=1.2;
        if(c.damage>50)target=Math.min(target,10);
        let pitS=((p.s-cfg.start*track.length+track.length)%track.length),needsPit=c.damage>12||c.wheels!==15;
        let pitApproach=needsPit&&(pitS>track.length-18||pitS<24);
        if(pitApproach)target=Math.min(target,4);
        c.speed+=(target-c.speed)*Math.min(1,dt*1.7);c.progress+=c.speed*dt;
        p=E.at(track,cfg.start*track.length+c.progress);
        let lane=pitApproach?-(cfg.width/2-1.65):(c.color%2?-1:1)*cfg.width*.20+Math.sin(sim.time*1.1+c.color)*.25;
        c.x=p.x+p.dz*lane;c.z=p.z-p.dx*lane;c.y=p.y+.11;c.yaw=Math.atan2(p.dx,p.dz);c.lastS=p.s;
        hazards(c,p,lane);
        pitS=((p.s-cfg.start*track.length+track.length)%track.length);
        if(pitApproach&&pitS>=8&&pitS<=24&&c.speed<7){
          c.pitTime+=dt;
          if(c.pitTime>=3){c.damage=0;c.wheels=15;c.pitTime=0;sim.event(c,'repair');}
        }else c.pitTime=0;
        let baseLap=c.lap*track.length;
        if(c.checkpoint<checks.length&&c.progress>=baseLap+checks[c.checkpoint])c.checkpoint++;
        if(c.progress>=baseLap+track.length&&c.checkpoint===checks.length){
          c.lap++;c.checkpoint=0;
          if(c.lap>=cfg.laps){c.finish=sim.time;c.speed=0;if(sim.firstFinish===null)sim.firstFinish=sim.time;}
        }
        continue;
      }
      let input=inputs[c.id]||{},steer=clamp(+input.steer||0,-1,1),gas=input.gas?1:0,brake=input.brake?1:0;
      let missing=4-[0,1,2,3].filter(i=>c.wheels&(1<<i)).length;
      let max=missing>=2?4:missing?9:c.slow?19:c.boost?66:55;
      c.speed=clamp(c.speed+(gas*15-brake*29-1.1-c.speed*.032)*dt,0,max);
      let pull=missing?((c.wheels&3?1:0)-(c.wheels&12?1:0))*.22:0;
      c.yaw=wrap(c.yaw+(-steer*1.95*(c.speed/(c.speed+8))*(1-c.speed*.007)*(c.slick ? .38 : 1)+pull)*dt);
      let [dx,dz]=forward(c);c.x+=dx*c.speed*dt;c.z+=dz*c.speed*dt;
      let p=E.nearest(track,c.x,c.z).p,lane=laneAt(p,c.x,c.z),limit=cfg.width/2+.12;
      if(Math.abs(lane)>limit){
        let sign=Math.sign(lane),trackYaw=Math.atan2(p.dx,p.dz),normal=Math.max(0,c.speed*Math.sin(c.yaw-trackYaw)*sign);
        c.x=p.x+p.dz*sign*limit;c.z=p.z-p.dx*sign*limit;
        if(normal>1&&!c.wallCooldown){
          let kind=normal/Math.max(c.speed,1)>.65?'front':'side';
          impact(c,normal,kind,sign);c.speed*=1-Math.min(.72,normal*.022);
          c.yaw=wrap(c.yaw-sign*Math.min(.48,normal*.018));c.wallCooldown=.24;
        }
        lane=sign*limit;
      }
      c.y=p.y+.11;progress(c,p);hazards(c,p,lane);
      let pitS=((p.s-cfg.start*track.length+track.length)%track.length),pitLane=-(cfg.width/2-1.65);
      if(pitS>=8&&pitS<=24&&Math.abs(lane-pitLane)<1.15&&c.speed<7&&(c.damage>0||c.wheels!==15)){
        c.pitTime+=dt;c.speed=Math.min(c.speed,2);
        if(c.pitTime>=3){c.damage=0;c.wheels=15;c.pitTime=0;sim.event(c,'repair');}
      }else c.pitTime=0;
    }
    // Resolve vehicle overlap in the direction of contact.
    function radius(c,nx,nz){let [x,z]=forward(c),a=(nx*x+nz*z)/2.05,b=(nx*z-nz*x)/.95;return 1/Math.sqrt(a*a+b*b||1);}
    for(let i=0;i<sim.cars.length;i++)for(let j=i+1;j<sim.cars.length;j++){
      let a=sim.cars[i],b=sim.cars[j];if(a.finish!==null||b.finish!==null)continue;
      let dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d>4.2)continue;
      let nx=d>.001?dx/d:1,nz=d>.001?dz/d:0,sep=radius(a,nx,nz)+radius(b,nx,nz)-d;
      if(sep<=0)continue;
      if(!a.cpu){a.x-=nx*sep*.52;a.z-=nz*sep*.52;}
      if(!b.cpu){b.x+=nx*sep*.52;b.z+=nz*sep*.52;}
      let [ax,az]=forward(a),[bx,bz]=forward(b);
      let closing=Math.max(0,(ax*a.speed-bx*b.speed)*nx+(az*a.speed-bz*b.speed)*nz);
      let key=i+':'+j;
      if(closing>2&&(!sim.contacts[key]||sim.time-sim.contacts[key]>.45)){
        sim.contacts[key]=sim.time;
        impact(a,closing,ax*nx+az*nz>.65?'front':'side',Math.sign(ax*nz-az*nx)||1);a.speed*=.78;
        impact(b,closing,-bx*nx-bz*nz>.65?'front':'side',Math.sign(bx*nz-bz*nx)||1);b.speed*=.78;
      }
    }
    if(sim.cars.every(c=>c.finish!==null)||(sim.firstFinish!==null&&sim.time-sim.firstFinish>75))sim.done=true;
  }
  function rank(sim){
    return [...sim.cars].sort((a,b)=>a.finish!==null&&b.finish!==null?a.finish-b.finish:a.finish!==null?-1:b.finish!==null?1:b.progress-a.progress);
  }
  function snapshot(sim){return {time:sim.time,done:sim.done,firstFinish:sim.firstFinish,cars:sim.cars.map(c=>({...c}))};}
  return {create,step,rank,snapshot,colors};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RaceSim;

/* Room-based peer-to-peer races. The room creator runs the simulation. */
class RaceRoom {
  constructor(callbacks){
    this.cb=callbacks;this.peer=null;this.connections=new Map();this.members=[];this.host=false;
    this.id=null;this.code=null;this.config=null;this.closed=false;this.acc=0;this.sendAcc=0;
    this.latest=null;this.previous=null;this.received=0;this.inputs={};this.sim=null;this.sentDone=false;
  }
  cleanName(name){return String(name||'Racer').trim().replace(/[\x00-\x1f]/g,'').slice(0,18)||'Racer';}
  codeFor(){let a='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',v=new Uint8Array(6);crypto.getRandomValues(v);return Array.from(v,n=>a[n%a.length]).join('');}
  create(name,config){
    this.host=true;this.id='host';this.code=this.codeFor();this.config=config;
    this.members=[{id:this.id,name:this.cleanName(name),ready:true}];
    this.open('f1race-'+this.code);
  }
  join(code,name){
    this.code=String(code).trim().toUpperCase();
    if(!/^[A-Z2-9]{6}$/.test(this.code)){this.cb.error('Enter a six-character room code.');return;}
    this.name=this.cleanName(name);this.open();
  }
  open(peerId){
    try{this.peer=peerId?new Peer(peerId):new Peer();}catch(e){this.fail('Could not open online rooms.');return;}
    this.timer=setTimeout(()=>this.fail('Could not connect to the room service. Try again.'),18000);
    this.peer.on('open',()=>{
      if(this.closed)return;
      if(this.host){clearTimeout(this.timer);this.connected=true;this.cb.change(this);}
      else{
        this.id=this.peer.id;
        let c=this.peer.connect('f1race-'+this.code,{reliable:true});
        this.wire(c);c.on('open',()=>this.send(c,{type:'join',name:this.name}));
      }
    });
    this.peer.on('connection',c=>{if(!this.host||this.sim||this.connections.size>=5){c.close();return;}this.wire(c);});
    this.peer.on('error',()=>this.fail('Room unavailable. Check the code or try again.'));
  }
  wire(c){
    this.connections.set(c.peer,c);
    c.on('data',m=>this.message(c,m));
    c.on('close',()=>{
      this.connections.delete(c.peer);
      if(this.closed)return;
      if(this.host){
        this.members=this.members.filter(m=>m.id!==c.peer);delete this.inputs[c.peer];
        if(this.sim&&!this.sim.done)this.sim.cars=this.sim.cars.filter(car=>car.id!==c.peer);
        this.broadcastLobby();this.cb.change(this);
      }else this.fail('The room host disconnected.');
    });
    c.on('error',()=>{if(!this.closed&&!this.host)this.fail('Room connection failed.');});
  }
  send(c,m){if(c?.open){try{c.send(m);}catch(_){}}}
  broadcast(m){for(let c of this.connections.values())this.send(c,m);}
  broadcastLobby(){this.broadcast({type:'lobby',members:this.members,config:this.config});}
  message(c,m){
    if(!m||typeof m!=='object')return;
    if(this.host){
      if(m.type==='join'&&!this.sim&&!this.members.some(x=>x.id===c.peer)){
        if(this.members.length>=6){c.close();return;}
        this.members.push({id:c.peer,name:this.cleanName(m.name),ready:false});
        this.broadcastLobby();this.cb.change(this);
      }else if(m.type==='ready'&&!this.sim){
        let member=this.members.find(x=>x.id===c.peer);if(member)member.ready=!!m.value;
        this.broadcastLobby();this.cb.change(this);
      }else if(m.type==='input'&&this.sim){
        let v=m.value||{};this.inputs[c.peer]={gas:!!v.gas,brake:!!v.brake,tow:!!v.tow,steer:Math.max(-1,Math.min(1,Number(v.steer)||0))};
      }
    }else{
      if(m.type==='lobby'){
        clearTimeout(this.timer);this.members=m.members;this.config=m.config;this.cb.change(this);
      }else if(m.type==='start'){
        this.config=m.config;this.cb.start(m.config,m.entries,this.id);
      }else if(m.type==='snapshot'){
        this.previous=this.latest;this.latest=m.value;this.received=performance.now();
      }
    }
  }
  configure(config){if(!this.host||this.sim)return;this.config=config;this.broadcastLobby();this.cb.change(this);}
  ready(value){
    if(this.host)return;
    for(let c of this.connections.values())this.send(c,{type:'ready',value});
  }
  start(){
    if(!this.host||!this.members.every(m=>m.ready))return;
    let entries=this.members.map(m=>({id:m.id,name:m.name,cpu:false}));
    for(let i=0;i<this.config.cpus;i++)entries.push({id:'cpu'+i,name:'CPU '+(i+1),cpu:true});
    this.broadcast({type:'start',config:this.config,entries});
    this.cb.start(this.config,entries,this.id);
  }
  attach(sim,E,track,cfg){this.sim=sim;this.E=E;this.track=track;this.cfg=cfg;this.acc=0;this.sendAcc=0;}
  update(dt,input){
    this.sendAcc+=dt;
    if(this.host&&this.sim){
      this.inputs[this.id]=input;this.acc+=dt;
      while(this.acc>=1/60){RaceSim.step(this.sim,this.E,this.track,this.cfg,this.inputs,1/60);this.acc-=1/60;}
      let view=RaceSim.snapshot(this.sim);
      if(this.sendAcc>=.07||(view.done&&!this.sentDone)){
        this.sendAcc=0;this.broadcast({type:'snapshot',value:view});if(view.done)this.sentDone=true;
      }
      return view;
    }
    if(this.sendAcc>=.05){this.sendAcc=0;for(let c of this.connections.values())this.send(c,{type:'input',value:input});}
    if(!this.latest)return null;
    if(!this.previous)return this.latest;
    let t=Math.min(1,(performance.now()-this.received)/70),prev=new Map(this.previous.cars.map(c=>[c.id,c]));
    return {...this.latest,cars:this.latest.cars.map(c=>{
      let p=prev.get(c.id);if(!p)return c;
      let a=Math.atan2(Math.sin(c.yaw-p.yaw),Math.cos(c.yaw-p.yaw));
      return {...c,x:p.x+(c.x-p.x)*t,y:p.y+(c.y-p.y)*t,z:p.z+(c.z-p.z)*t,yaw:p.yaw+a*t};
    })};
  }
  fail(message){if(this.closed)return;this.close();this.cb.error(message);}
  close(){
    this.closed=true;clearTimeout(this.timer);
    for(let c of this.connections.values())c.close();
    this.connections.clear();this.peer?.destroy();
  }
}

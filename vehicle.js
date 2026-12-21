/* Component health and arcade vehicle effects. All health values run from 0 to 100. */
const Vehicle = (() => {
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const names=['engine','nose','frontWing','rearWing','leftBody','rightBody'];
  function fresh(){
    return {engine:100,nose:100,frontWing:100,rearWing:100,leftBody:100,rightBody:100,
      tires:[100,100,100,100],suspension:[100,100,100,100]};
  }
  function sync(c){
    let p=c.parts;c.wheels=p.tires.reduce((mask,v,i)=>mask|(v>0&&p.suspension[i]>0?1<<i:0),0);
    c.damage=100-(names.reduce((n,k)=>n+p[k]*2,0)+p.tires.reduce((a,b)=>a+b,0)+p.suspension.reduce((a,b)=>a+b,0))/20;
    c.disabled=p.engine<=0;
  }
  function hit(c,force,zone,side,random){
    if(force<2)return null;
    let p=c.parts,oldWheels=c.wheels,amount=clamp(Math.pow(force/12,1.65)*5,0,110),lost=-1;
    function damage(k,f){p[k]=clamp(p[k]-amount*f,0,100);}
    function wheel(i,f){p.tires[i]=clamp(p.tires[i]-amount*f*.55,0,100);
      p.suspension[i]=clamp(p.suspension[i]-amount*f,0,100);
      if(force>16&&random()<Math.min(.65,(force-12)/65)){p.suspension[i]=0;lost=i;}
    }
    let left=side>0;
    if(zone==='front'){
      damage('frontWing',1.35);damage('nose',1.1);wheel(1,.6);wheel(3,.6);
      if(force>35)damage('engine',.45);
    }else if(zone==='rear'||zone==='engine'){
      damage('rearWing',.85);damage('engine',zone==='engine'?1.5:1.1);wheel(0,.5);wheel(2,.5);
      damage(left?'leftBody':'rightBody',.35);
    }else{
      damage(left?'leftBody':'rightBody',1.3);wheel(left?0:2,1);wheel(left?1:3,1);
      if(force>30)damage('engine',.25);
    }
    let was=c.disabled;sync(c);
    if(lost<0)for(let i=0;i<4;i++)if((oldWheels&(1<<i))&&!(c.wheels&(1<<i))){lost=i;break;}
    let failed=!was&&c.disabled;
    if(failed){c.speed=0;c.burst=1.4;}
    return {lost,failed,strength:clamp(force/42,0,1),zone};
  }
  function repair(c){c.parts=fresh();c.burst=0;sync(c);}
  function performance(c){
    let p=c.parts,missing=4-[0,1,2,3].filter(i=>c.wheels&(1<<i)).length;
    let grip=(p.tires.reduce((a,b)=>a+b,0)+p.suspension.reduce((a,b)=>a+b,0))/800;
    return {max:c.disabled?0:Math.min(55*(.38+.62*p.engine/100),missing>=2?4:missing?9:55),
      power:(.25+.75*p.engine/100),grip:Math.max(.22,grip),missing};
  }
  function classify(c,nx,nz){
    let f=Math.sin(c.yaw)*nx+Math.cos(c.yaw)*nz;
    if(f>.65)return 'front';
    if(f<-.65)return 'engine';
    return 'side';
  }
  function eject(c,force){
    if(c.driver||force<32)return;
    c.driver={x:c.x,y:c.y+1.1,z:c.z,vx:Math.sin(c.yaw)*c.speed*.45+Math.cos(c.yaw)*2,
      vy:4+force*.035,vz:Math.cos(c.yaw)*c.speed*.45-Math.sin(c.yaw)*2,
      yaw:c.yaw,pitch:0,roll:0,age:0,limbs:[{a:0,v:4},{a:0,v:-5}]};
  }
  function updateDriver(c,dt,ground){
    if(!c.driver)return;
    let d=c.driver;d.age+=dt;d.x+=d.vx*dt;d.z+=d.vz*dt;d.vy-=9.81*dt;d.y+=d.vy*dt;
    d.pitch+=dt*4;d.roll+=dt*3;
    for(let l of d.limbs){l.v+=(-Math.sin(l.a)*8-l.v*1.7)*dt;l.a+=l.v*dt;}
    if(d.y<ground+1){d.y=ground+1;d.vy=0;d.vx*=Math.exp(-dt*5);d.vz*=Math.exp(-dt*5);
      d.pitch*=Math.exp(-dt*4);d.roll*=Math.exp(-dt*4);}
    if(d.age>4)c.driver=null;
  }
  return {fresh,sync,hit,repair,performance,classify,eject,updateDriver};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Vehicle;

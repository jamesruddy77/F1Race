/* Small dependency-free WebGL renderer and circuit geometry. */
const Race3D = (() => {
  const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const mul=(a,k)=>a.map(v=>v*k), dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>mul(a,1/(Math.hypot(...a)||1));
  const mix=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const colors=new Map();
  function rgb(hex){if(!colors.has(hex)){let n=parseInt(hex.slice(1),16);colors.set(hex,[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]);}return colors.get(hex);}
  class Mesh {
    constructor(){this.data=[];}
    tri(a,b,c,col){let n=norm(cross(sub(b,a),sub(c,a))), k=rgb(col);for(let p of [a,b,c])this.data.push(...p,...n,...k);}
    smoothTri(points,normals,col){let k=rgb(col);for(let i=0;i<3;i++)this.data.push(...points[i],...normals[i],...k);}
    quad(a,b,c,d,col){this.tri(a,b,c,col);this.tri(a,c,d,col);}
    box(x,y,z,w,h,d,col,yaw=0){
      let co=Math.cos(yaw),si=Math.sin(yaw);
      let p=(a,b,c)=>[x+a*co+c*si,y+b,z-a*si+c*co];
      let v=[p(-w/2,0,-d/2),p(w/2,0,-d/2),p(w/2,h,-d/2),p(-w/2,h,-d/2),
        p(-w/2,0,d/2),p(w/2,0,d/2),p(w/2,h,d/2),p(-w/2,h,d/2)];
      for(let f of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]])this.quad(...f.map(i=>v[i]),col);
    }
    cone(x,y,z,r1,r2,h,col,n=8){
      for(let i=0;i<n;i++){let a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
        let p=[x+Math.cos(a)*r1,y,z+Math.sin(a)*r1],q=[x+Math.cos(b)*r1,y,z+Math.sin(b)*r1];
        let r=[x+Math.cos(b)*r2,y+h,z+Math.sin(b)*r2],s=[x+Math.cos(a)*r2,y+h,z+Math.sin(a)*r2];
        this.quad(p,q,r,s,col);this.tri([x,y+h,z],s,r,col);
      }
    }
    tube(a,b,r,col,n=8){
      let axis=norm(sub(b,a)),v=norm(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),w=cross(axis,v);
      let normal=t=>add(mul(v,Math.cos(t)),mul(w,Math.sin(t))),p=(o,t)=>add(o,mul(normal(t),r));
      for(let i=0;i<n;i++){let t=i*2*Math.PI/n,u=(i+1)*2*Math.PI/n,nt=normal(t),nu=normal(u);
        this.smoothTri([p(a,t),p(a,u),p(b,u)],[nt,nu,nu],col);
        this.smoothTri([p(a,t),p(b,u),p(b,t)],[nt,nu,nt],col);}
    }
    oval(x,y,z,rx,ry,rz,col,n=12,rings=8){
      let p=(a,b)=>[x+rx*Math.cos(a)*Math.cos(b),y+ry*Math.sin(a),z+rz*Math.cos(a)*Math.sin(b)];
      let normal=(a,b)=>norm([Math.cos(a)*Math.cos(b)/rx,Math.sin(a)/ry,Math.cos(a)*Math.sin(b)/rz]);
      for(let j=0;j<rings;j++)for(let i=0;i<n;i++){
        let a=-Math.PI/2+j*Math.PI/rings,b=a+Math.PI/rings,t=i*2*Math.PI/n,u=(i+1)*2*Math.PI/n;
        this.smoothTri([p(a,t),p(a,u),p(b,u)],[normal(a,t),normal(a,u),normal(b,u)],col);
        this.smoothTri([p(a,t),p(b,u),p(b,t)],[normal(a,t),normal(b,u),normal(b,t)],col);
      }
    }
  }
  function circuit(points,smooth=75){
    let out=[], n=points.length;
    if(n<3)return {samples:[],length:0};
    let tension=smooth/100*.5;
    for(let i=0;i<n;i++){
      let p0=points[(i+n-1)%n],p1=points[i],p2=points[(i+1)%n],p3=points[(i+2)%n];
      let steps=Math.max(3,Math.ceil(Math.hypot(p2.x-p1.x,p2.z-p1.z)/1.7));
      for(let j=0;j<steps;j++){
        let t=j/steps,t2=t*t,t3=t2*t;
        let h=k=>(2*t3-3*t2+1)*p1[k]+(t3-2*t2+t)*(p2[k]-p0[k])*tension+(-2*t3+3*t2)*p2[k]+(t3-t2)*(p3[k]-p1[k])*tension;
        out.push({x:h('x'),z:h('z'),y:Math.max(0,h('y')),s:0});
      }
    }
    let length=0;
    for(let i=0;i<out.length;i++){let p=out[i],q=out[(i+1)%out.length];p.s=length;length+=Math.hypot(q.x-p.x,q.z-p.z,q.y-p.y);}
    for(let i=0;i<out.length;i++){let p=out[i],a=out[(i+out.length-1)%out.length],b=out[(i+1)%out.length];let d=norm([b.x-a.x,0,b.z-a.z]);p.dx=d[0];p.dz=d[2];}
    return {samples:out,length};
  }
  function at(track,s){
    let a=track.samples,L=track.length;if(!a.length)return null;
    s=((s%L)+L)%L;let lo=0,hi=a.length-1;
    while(lo<hi){let m=Math.ceil((lo+hi)/2);if(a[m].s<=s)lo=m;else hi=m-1;}
    let p=a[lo],q=a[(lo+1)%a.length],end=lo===a.length-1?L:q.s,t=(s-p.s)/(end-p.s||1);
    let d=norm([mix(p.dx,q.dx,t),0,mix(p.dz,q.dz,t)]);
    return {x:mix(p.x,q.x,t),z:mix(p.z,q.z,t),y:mix(p.y,q.y,t),dx:d[0],dz:d[2],s};
  }
  function nearest(track,x,z){let best=Infinity,hit=null;for(let p of track.samples){let d=(p.x-x)**2+(p.z-z)**2;if(d<best){best=d;hit=p;}}return {p:hit,d:Math.sqrt(best)};}
  function project(track,x,z){
    let a=track.samples,best=Infinity,s=0;
    for(let i=0;i<a.length;i++){
      let p=a[i],q=a[(i+1)%a.length],dx=q.x-p.x,dz=q.z-p.z;
      let t=clamp(((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz||1),0,1);
      let d=(x-p.x-t*dx)**2+(z-p.z-t*dz)**2;
      if(d<best){best=d;s=p.s+t*((i===a.length-1?track.length:q.s)-p.s);}
    }
    return {p:at(track,s),d:Math.sqrt(best)};
  }
  function edge(p,w,h=0){return [p.x+p.dz*w,p.y+h,p.z-p.dx*w];}
  const smoothStep=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  function pitOffset(width,s){
    let blend=smoothStep(s/14)*(1-smoothStep((s-36)/16));
    return -width/2+1.5-6.5*blend;
  }
  function rampLength(r){return clamp(r.height/Math.tan(r.angle*Math.PI/180),1,40);}
  function rampAt(track,ramps,s){
    let best=null;
    for(let r of ramps||[]){
      let d=((s-r.u*track.length)%track.length+track.length)%track.length,len=rampLength(r);
      if(d<=len){
        let height=r.height*d/len;
        if(!best||height>best.height)best={height,angle:Math.atan(r.height/len),remaining:len-d};
      }
    }
    return best;
  }
  const biomes={
    countryside:{ground:'#66865c',patch:['#719165','#607e56'],leaf:'#51774b',hill:'#56735e'},
    forest:{ground:'#526f4e',patch:['#5d7954','#496746'],leaf:'#355e3d',hill:'#45654d'},
    desert:{ground:'#c9a574',patch:['#d3b281','#b99464'],leaf:'#a88b58',hill:'#aa7958'},
    city:{ground:'#737c7e',patch:['#7c8485','#687477'],leaf:'#496e53',hill:'#697c83'},
    snow:{ground:'#c6d4d7',patch:['#d5e0df','#aabfc8'],leaf:'#426b66',hill:'#8aa4b0'},
    future:{ground:'#465968',patch:['#526676','#3b505f'],leaf:'#4d8190',hill:'#506b7e'}
  };
  function staticWorld(track,width,objects,start,checks,biome='countryside',ramps=[]){
    let m=new Mesh(),half=width/2;
    let env=biomes[biome]||biomes.countryside;
    // Tessellation keeps distance fog smooth across the ground.
    for(let x=-600;x<600;x+=25)for(let z=-600;z<600;z+=25)
      m.quad([x,-.7,z],[x+25,-.7,z],[x+25,-.7,z+25],[x,-.7,z+25],env.ground);
    let seed=91431;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
    // Soft field variations and distant scenery.
    for(let i=0;i<440;i++){
      let x=(rand()-.5)*500,z=(rand()-.5)*380,r=1+rand()*5;
      if(nearest(track,x,z).d<half+4)continue;
      m.quad([x-r,-.68,z-r*.5],[x+r,-.68,z-r*.5],[x+r,-.68,z+r*.5],[x-r,-.68,z+r*.5],env.patch[rand()>.5?0:1]);
    }
    if(biome==='city'||biome==='future'){
      for(let x=-245;x<=245;x+=24)for(let z=-205;z<=205;z+=24){
        if(nearest(track,x,z).d<half+23||rand()<.35)continue;
        let w=7+rand()*8,d=7+rand()*8,h=9+rand()*38;
        m.box(x,-.65,z,w,h,d,biome==='future'?'#384e62':'#78848b');
        m.box(x,h-.6,z,w*.73,.9,d*.73,biome==='future'?'#63c5c9':'#596970');
        for(let y=2;y<h-1;y+=3){
          let glass=biome==='future'?'#51b8c6':'#a8c2c9';
          m.quad([x-w*.39,y,z-d/2-.02],[x+w*.39,y,z-d/2-.02],[x+w*.39,y+.65,z-d/2-.02],[x-w*.39,y+.65,z-d/2-.02],glass);
          m.quad([x+w/2+.02,y,z-d*.39],[x+w/2+.02,y,z+d*.39],[x+w/2+.02,y+.65,z+d*.39],[x+w/2+.02,y+.65,z-d*.39],glass);
        }
      }
    }else for(let i=0;i<(biome==='forest'?540:210);i++){
      let x=(rand()-.5)*560,z=(rand()-.5)*430;
      if(nearest(track,x,z).d<half+13)continue;
      if(biome==='desert'){
        let r=2+rand()*8;
        m.cone(x,-.7,z,r,r*.35,2+rand()*7,rand()>.5?'#ad805d':'#ba8e67',7);continue;
      }
      let h=3+rand()*7;
      m.cone(x,-.7,z,.34,.2,h*.42,'#69553d',7);
      let leaf=rand()>.5?env.leaf:(biome==='snow'?'#72958d':env.leaf);
      for(let j=0;j<3;j++)m.cone(x,h*(.15+j*.22)-.7,z,h*(.33-j*.065),.03,h*.47,leaf,8);
      if(biome==='snow')for(let j=0;j<3;j++)m.cone(x,h*(.35+j*.22)-.7,z,h*(.16-j*.03),.02,h*.19,'#e3ebea',8);
      if(biome!=='snow')m.quad([x-h*.4,-.65,z-h*.24],[x+h*.5,-.65,z-h*.24],[x+h*.5,-.65,z+h*.24],[x-h*.4,-.65,z+h*.24],biome==='desert'?'#b69567':'#58754f');
    }
    // Layered hills around the circuit give the horizon a sense of scale.
    for(let layer=0;layer<2;layer++){
      let ring=[],count=72,r=340+layer*125;
      for(let i=0;i<count;i++){
        let a=i*2*Math.PI/count,peak=13+layer*15+rand()*24+Math.sin(a*5+layer)*9;
        ring.push({base:[Math.sin(a)*r,-1,Math.cos(a)*r],top:[Math.sin(a)*(r+12),peak,Math.cos(a)*(r+12)]});
      }
      for(let i=0;i<count;i++){
        let a=ring[i],b=ring[(i+1)%count];
        m.quad(a.base,b.base,b.top,a.top,layer?'#687e82':env.hill);
      }
    }
    if(biome==='snow'||biome==='desert'){
      for(let i=0;i<42;i++){
        let a=i*2*Math.PI/42,r=270+rand()*55,x=Math.sin(a)*r,z=Math.cos(a)*r;
        let base=18+rand()*25,h=18+rand()*34;
        m.cone(x,-1,z,base,base*.11,h,biome==='snow'?'#899eaa':'#ae805e',7);
        if(biome==='snow')m.cone(x,h*.63-1,z,base*.41,base*.1,h*.37,'#e3eceb',7);
      }
    }
    for(let i=0;i<track.samples.length;i++){
      let p=track.samples[i],q=track.samples[(i+1)%track.samples.length];
      m.quad(edge(p,-half,.04),edge(q,-half,.04),edge(q,half,.04),edge(p,half,.04),'#41484e');
      // Rubber deposited along the racing line.
      for(let lane of [-.32,.32]){
        let w=lane*width+Math.sin(p.s*.035)*.3,wn=lane*width+Math.sin(q.s*.035)*.3;
        m.quad(edge(p,w-.15,.055),edge(q,wn-.15,.055),edge(q,wn+.15,.055),edge(p,w+.15,.055),'#3d444a');
      }
      for(let side of [-1,1]){
        let c=Math.floor(p.s/3)%2?'#e4e3d9':'#c94b42';
        let ahead=at(track,p.s+8),turn=Math.abs(p.dx*ahead.dz-p.dz*ahead.dx);
        let runoff=turn>.16?'#b4a17b':env.ground;
        m.quad(edge(p,side*(half+.86),-.02),edge(q,side*(half+.86),-.02),
          edge(q,side*(half+3.12),-.02),edge(p,side*(half+3.12),-.02),runoff);
        m.quad(edge(p,side*half,.08),edge(q,side*half,.08),edge(q,side*(half+.85),.08),edge(p,side*(half+.85),.08),c);
        m.quad(edge(p,side*(half-.23),.065),edge(q,side*(half-.23),.065),edge(q,side*half,.065),edge(p,side*half,.065),'#e6e6dd');
        if(p.y>.3)m.quad(edge(p,side*(half+.85),.04),edge(q,side*(half+.85),.04),edge(q,side*(half+.85),-.7-q.y),edge(p,side*(half+.85),-.7-p.y),'#777b70');
      }
      for(let side of [-1,1]){
        let pitS=((p.s-start*track.length+track.length)%track.length);
        if(side===-1&&pitS<52)continue;
        let w=side*(half+1.05);
        let wall=Math.floor(p.s/12)%5===0?'#347783':'#a9b2ac';
        m.quad(edge(p,w,0),edge(q,w,0),edge(q,w,.78),edge(p,w,.78),wall);
        m.quad(edge(p,w,.78),edge(q,w,.78),edge(q,w+side*.22,.78),edge(p,w+side*.22,.78),'#d1d5ce');
        // Catch fence posts and horizontal rails.
        if(i%3===0)m.tube(edge(p,w,.78),edge(p,w,2.65),.045,'#626f70',5);
        for(let h of [1.35,2.05,2.65])m.tube(edge(p,w,h),edge(q,w,h),.018,'#879594',4);
      }
    }
    // Painted start line.
    for(let row=0;row<2;row++){
      let p=at(track,start*track.length+row*1.1),q=at(track,start*track.length+(row+1)*1.1);
      for(let j=0;j<Math.ceil(width/1.1);j++){
        let a=-half+j*1.1,b=Math.min(half,a+1.1);
        m.quad(edge(p,a,.11),edge(q,a,.11),edge(q,b,.11),edge(p,b,.11),(j+row)%2?'#e9eee9':'#252c32');
      }
    }
    // Separate pit lane with a tapered entry and exit, outer barrier and service garages.
    for(let s=0;s<52;s+=1){
      let a=at(track,start*track.length+s),b=at(track,start*track.length+s+1);
      let u=pitOffset(width,s),v=pitOffset(width,s+1);
      m.quad(edge(a,u-1.9,.13),edge(b,v-1.9,.13),edge(b,v+1.9,.13),edge(a,u+1.9,.13),'#52656a');
      m.quad(edge(a,u-1.9,.16),edge(b,v-1.9,.16),edge(b,v-1.74,.16),edge(a,u-1.74,.16),'#e6e8d5');
      if(s%4<2)m.quad(edge(a,u+1.65,.16),edge(b,v+1.65,.16),edge(b,v+1.82,.16),edge(a,u+1.82,.16),'#e6e8d5');
      m.quad(edge(a,u-2.15,.12),edge(b,v-2.15,.12),edge(b,v-2.15,.85),edge(a,u-2.15,.85),'#a0b3b2');
      if(s>=21&&s<=32&&s%3===0)m.quad(edge(a,u-1.6,.18),edge(a,u+1.6,.18),edge(b,v+1.6,.18),edge(b,v-1.6,.18),'#55aeb0');
    }
    for(let s=17;s<=37;s+=10){
      let p=at(track,start*track.length+s),e=edge(p,-half-10),yaw=Math.atan2(p.dx,p.dz);
      m.box(e[0],p.y-.4,e[2],4,3.8,8,'#40525a',yaw);
      m.box(e[0],p.y+3.4,e[2],4.6,.32,8.6,'#b8c6c3',yaw);
      let f=edge(p,-half-7.9);m.box(f[0],p.y+.1,f[2],.16,2.7,6,'#3d858b',yaw);
    }
    {
      let p=at(track,start*track.length+2),yaw=Math.atan2(p.dx,p.dz),e=edge(p,-half-3.8);
      m.box(e[0],p.y-.4,e[2],.18,3.8,.18,'#708588',yaw);
      m.box(e[0],p.y+2.4,e[2],2.6,1.05,.18,'#256e77',yaw);
      let glyphs=['111101110','111010111','111010010'];
      for(let k=0;k<3;k++)for(let j=0;j<9;j++)if(glyphs[k][j]==='1'){
        let lx=(k-1)*.66+(j%3-1)*.15,lz=-.12,yy=p.y+3.15-Math.floor(j/3)*.22;
        m.box(e[0]+Math.cos(yaw)*lx+Math.sin(yaw)*lz,yy,e[2]-Math.sin(yaw)*lx+Math.cos(yaw)*lz,.13,.18,.04,'#e6f1dd',yaw);
      }
    }
    // Ramp tops and solid side faces share the same profile as the simulation.
    for(let r of ramps){
      let len=rampLength(r),steps=Math.ceil(len);
      for(let i=0;i<steps;i++){
        let a=at(track,r.u*track.length+len*i/steps),b=at(track,r.u*track.length+len*(i+1)/steps);
        let ha=r.height*i/steps+.17,hb=r.height*(i+1)/steps+.17,w=half*.58;
        m.quad(edge(a,-w,ha),edge(b,-w,hb),edge(b,w,hb),edge(a,w,ha),i%3===0?'#e0ad52':'#ad792c');
        for(let side of [-1,1])m.quad(edge(a,side*w,.1),edge(b,side*w,.1),edge(b,side*w,hb),edge(a,side*w,ha),'#8c642e');
      }
      let end=at(track,r.u*track.length+len);
      m.quad(edge(end,-half*.58,.1),edge(end,half*.58,.1),edge(end,half*.58,r.height+.17),edge(end,-half*.58,r.height+.17),'#79572d');
    }
    // Starting grid boxes and distance boards.
    for(let j=0;j<8;j++){
      let p=at(track,start*track.length-5-j*5),lane=(j%2?1:-1)*width*.22;
      for(let w of [-.95,.95]){
        let a=at(track,p.s-1.8),b=at(track,p.s+1.8);
        m.quad(edge(a,lane+w,.09),edge(b,lane+w,.09),edge(b,lane+w+.08,.09),edge(a,lane+w+.08,.09),'#cfd1c5');
      }
      let a=at(track,p.s+1.8),b=at(track,p.s+1.9);
      m.quad(edge(a,lane-.95,.09),edge(a,lane+.95,.09),edge(b,lane+.95,.09),edge(b,lane-.95,.09),'#cfd1c5');
    }
    for(let s=15;s<track.length;s+=32){
      let p=at(track,s),e=edge(p,half+2.35),yaw=Math.atan2(p.dx,p.dz);
      m.box(e[0],p.y+.5,e[2],.12,1.6,.12,'#657377',yaw);
      m.box(e[0],p.y+1.65,e[2],.12,.72,1.5,'#273a45',yaw);
      for(let j=-1;j<=1;j++){
        let q=edge(p,half+2.26);
        m.box(q[0]+p.dx*j*.36,p.y+1.83,q[2]+p.dz*j*.36,.15,.32,.12,'#d9e969',yaw+.35);
      }
    }
    for(let u of checks){
      let p=at(track,u*track.length);if(!p)continue;
      let yaw=Math.atan2(p.dx,p.dz);
      for(let side of [-1,1]){let e=edge(p,side*(half+1.4));m.box(e[0],p.y,e[2],.55,5,.6,'#d6f35a',yaw);}
      m.box(p.x,p.y+4.7,p.z,width+3.4,.65,.75,'#d6f35a',yaw);
    }
    for(let ob of objects){
      let p=at(track,ob.u*track.length);if(!p)continue;
      let col={boost:'#38bfb7',hazard:'#e38c40',slick:'#384858',slow:'#cba44a',gate:'#ed704b',rumble:'#a86448'}[ob.type]||'#e38c40';
      let span=ob.type==='slick'||ob.type==='slow'?5:2,a=at(track,p.s-span),b=at(track,p.s+span);
      m.quad(edge(a,-half*.8,.13),edge(b,-half*.8,.13),edge(b,half*.8,.13),edge(a,half*.8,.13),col);
      let yaw=Math.atan2(p.dx,p.dz);
      if(ob.type==='rumble'||ob.type==='slow'){
        for(let k=-2;k<=2;k++){let q=at(track,p.s+k*.65);m.quad(edge(q,-half*.75,.16),edge(q,half*.75,.16),edge(at(track,q.s+.18),half*.75,.16),edge(at(track,q.s+.18),-half*.75,.16),'#e7d6a6');}
      }else if(ob.type==='slick'){
        for(let j=-1;j<=1;j++){let e=edge(p,j*width*.2,.16);m.box(e[0],e[1],e[2],.08,.01,5,'#6b8790',yaw);}
      }else{
        for(let j=-1;j<=1;j++){let e=edge(p,j*width*.19,.15);m.box(e[0],e[1],e[2],.25,.04,2,'#f2eee0',yaw+.55);}
      }
    }
    // A small grandstand placed away from the circuit.
    let anchor=at(track,track.length*.18);
    if(anchor){
      let e=edge(anchor,half+19),yaw=Math.atan2(anchor.dx,anchor.dz);
      if(nearest(track,e[0],e[2]).d>half+8){
        for(let j=0;j<7;j++){
          let x=e[0]+Math.cos(yaw)*j*1.3,z=e[2]-Math.sin(yaw)*j*1.3;
          m.box(x,-.65,z,1.4,1+j*.7,18,'#69777a',yaw);
          for(let k=-8;k<=8;k+=1.2)m.box(x+Math.sin(yaw)*k,j*.7+.35,z+Math.cos(yaw)*k,.8,.25,.85,j%2?'#348b91':'#dbb755',yaw);
        }
        let x=e[0]+Math.cos(yaw)*4,z=e[2]-Math.sin(yaw)*4;
        m.box(x,6.4,z,10,.35,20,'#a2acaa',yaw);
        for(let k of [-8,8])m.tube([x+Math.sin(yaw)*k,0,z+Math.cos(yaw)*k],[x+Math.sin(yaw)*k,6.4,z+Math.cos(yaw)*k],.15,'#6d7775');
      }
    }
    return m;
  }
  function car(color,wheelMask=15){
    let m=new Mesh(),dark='#20252a',rubber='#181c20',metal='#879298';
    // Local forward is +Z.
    function loft(cx,sections,col){
      let rings=sections.map(([z,w,bot,top])=>[
        [cx-w*.65,bot,z],[cx+w*.65,bot,z],[cx+w,bot+(top-bot)*.32,z],
        [cx+w*.72,top,z],[cx-w*.72,top,z],[cx-w,bot+(top-bot)*.32,z]]);
      for(let j=0;j<rings.length-1;j++)for(let i=0;i<6;i++){
        let k=(i+1)%6;m.quad(rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i],col);
      }
      for(let r of [rings[0],rings.at(-1)])for(let i=1;i<5;i++)m.tri(r[0],r[i],r[i+1],col);
    }
    function tube(a,b,r,col){
      let axis=norm(sub(b,a)),v=norm(cross(axis,Math.abs(axis[1])>.9?[1,0,0]:[0,1,0])),w=cross(axis,v);
      let pt=(p,t)=>add(p,add(mul(v,r*Math.cos(t)),mul(w,r*Math.sin(t))));
      for(let i=0;i<8;i++){let t=i*Math.PI/4,u=(i+1)*Math.PI/4;m.quad(pt(a,t),pt(a,u),pt(b,u),pt(b,t),col);}
    }
    m.box(0,.20,-.15,1.85,.12,4.25,dark);
    loft(0,[[-2,.27,.34,.57],[-1.25,.51,.34,.93],[-.55,.49,.37,1.02],[.25,.40,.39,.88],[1.25,.25,.37,.66],[2.28,.13,.36,.48]],color);
    for(let side of [-1,1]){
      loft(side*.66,[[-1.65,.15,.34,.53],[-.9,.28,.37,.80],[.25,.30,.4,.80],[.72,.16,.40,.63]],color);
      m.box(side*.66,.54,.69,.28,.12,.05,dark);
      tube([side*.34,.42,1.2],[side*1.04,.42,1.35],.055,metal);
      tube([side*.36,.42,-1.13],[side*1.04,.42,-1.38],.055,metal);
      m.box(side*1.06,.33,2.13,.10,.30,.66,color);
      m.box(side*.91,.68,-2.03,.10,.55,.55,color);
    }
    m.box(0,.35,2.10,2.22,.10,.55,dark);
    m.box(0,.48,2.15,1.9,.08,.34,color);
    m.box(0,.48,-2.02,2,.10,.5,dark);
    m.box(0,1.06,-2.03,1.9,.12,.46,color);
    m.box(0,.64,-1.96,.14,.46,.22,dark);
    m.box(0,.91,-.24,.66,.07,.86,dark);
    m.cone(0,1.00,-.36,.27,.22,.28,'#e6e5d9',10);
    m.box(0,1.13,-.15,.43,.10,.09,'#343b40');
    for(let s of [-1,1]){
      tube([s*.39,.89,-.65],[s*.42,1.25,-.30],.046,dark);
      tube([s*.42,1.25,-.30],[0,1.24,.28],.046,dark);
    }
    tube([0,1.24,.28],[0,.84,.48],.045,dark);
    let wi=0;
    for(let x of [-1.03,1.03])for(let z of [-1.38,1.35]){
      if(!(wheelMask&(1<<wi++)))continue;
      // Cylinder wheels along the local X axis.
      let r=.42,w=.38,y=.44,n=12;
      for(let i=0;i<n;i++){
        let a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
        let p=(xx,t,rr)=>[xx,y+Math.cos(t)*rr,z+Math.sin(t)*rr];
        m.quad(p(x-w/2,a,r),p(x+w/2,a,r),p(x+w/2,b,r),p(x-w/2,b,r),rubber);
        for(let xx of [x-w/2,x+w/2]){
          m.tri([xx,y,z],p(xx,a,r),p(xx,b,r),rubber);
          m.tri([xx+(xx>x?.005:-.005),y,z],p(xx+(xx>x?.005:-.005),a,.22),p(xx+(xx>x?.005:-.005),b,.22),metal);
        }
      }
    }
    // Ground contact shadow.
    m.quad([-1.35,.015,-2.4],[1.35,.015,-2.4],[1.35,.015,2.4],[-1.35,.015,2.4],'#29312e');
    return m;
  }
  function podium(){
    let m=new Mesh();
    m.quad([-600,-1.31,-600],[600,-1.31,-600],[600,-1.31,600],[-600,-1.31,600],'#647e76');
    m.box(0,-1.2,0,28,.5,22,'#65756b');
    for(let [x,h,col] of [[-4,1.2,'#83949a'],[0,2,'#d4ad54'],[4,.75,'#a77754']]){
      m.box(x,-.7,0,3.8,h,4,col);
      m.box(x,h-.7,0,3.9,.12,4.1,'#e5e7da');
    }
    for(let x=-12;x<=12;x+=4){
      m.box(x,-.7,-7,3.95,6,.4,Math.abs(x)%8?'#31454e':'#245b62');
      m.box(x,3.1,-6.75,2.8,.18,.08,'#d6f35a');
    }
    return m;
  }
  function driver(color){
    let body=new Mesh(),arm=new Mesh(),dark='#26343c',visor='#223f50';
    body.oval(0,1.11,0,.28,.48,.19,color,18,12);
    body.oval(0,1.73,0,.21,.25,.20,'#e6e4d5',18,12);
    body.oval(0,1.76,.13,.175,.095,.085,visor,16,10);
    for(let s of [-1,1]){
      body.tube([s*.13,.92,0],[s*.15,.46,0],.115,color,12);
      body.tube([s*.15,.46,0],[s*.15,.10,.03],.09,color,12);
      body.box(s*.15,0,.09,.20,.14,.40,dark);
    }
    // Arm mesh starts at the shoulder and can rotate during the celebration.
    arm.tube([0,0,0],[0,-.34,0],.095,color,12);
    arm.tube([0,-.34,0],[0,-.65,0],.075,color,12);
    arm.oval(0,-.69,0,.078,.10,.068,'#e1dfd0');
    return {body,arm};
  }
  function smoke(){
    let m=new Mesh();
    for(let i=0;i<5;i++){
      let a=i*2.4,r=i? .38:0;
      m.oval(Math.cos(a)*r,i*.08,Math.sin(a)*r,.42,.36,.42,i%2?'#6c7375':'#858a89',8,6);
    }
    return m;
  }
  function flash(){
    let m=new Mesh();m.oval(0,0,0,.55,.55,.55,'#ffb746',12,8);
    for(let i=0;i<7;i++){let a=i*2*Math.PI/7;m.oval(Math.sin(a)*.5,.12,Math.cos(a)*.5,.25,.3,.25,'#f17a32',8,6);}
    return m;
  }
  function gate(){
    let m=new Mesh();
    m.box(0,0,0,3.6,.22,.7,'#393f42');
    m.box(0,.22,0,3.3,.82,.45,'#eb7048');
    for(let x=-1.35;x<1.5;x+=.65)m.box(x,.34,-.235,.27,.55,.025,'#f2dc9b',-.12);
    return m;
  }
  function cockpit(){
    let fixed=new Mesh(),wheel=new Mesh(),carbon='#20292e',trim='#4a565b',lime='#d6f35a',glove='#deded2',seam='#57616a';
    // Dashboard and the protective cockpit surround, in camera space.
    fixed.quad([-1.35,-.49,-1.08],[-.65,-.44,-1.12],[.65,-.44,-1.12],[1.35,-.49,-1.08],carbon);
    fixed.quad([-1.35,-.49,-1.08],[1.35,-.49,-1.08],[.9,-1.1,-.38],[-.9,-1.1,-.38],carbon);
    fixed.quad([-1.5,-.65,-1.05],[-.78,-.48,-1.1],[-.46,-.74,-.43],[-1.2,-1,-.35],trim);
    fixed.quad([1.5,-.65,-1.05],[.78,-.48,-1.1],[.46,-.74,-.43],[1.2,-1,-.35],trim);
    for(let side of [-1,1]){
      let arch=[[side*1.22,-.57,-.85],[side*1.20,.18,-1.04],[side*1.08,.40,-1.12],
        [side*.77,.56,-1.18],[side*.39,.63,-1.21],[0,.65,-1.22]];
      for(let i=0;i<arch.length-1;i++)fixed.tube(arch[i],arch[i+1],.031,carbon,12);
      fixed.tube([side*1.08,.415,-1.12],[side*.77,.575,-1.18],.008,trim,8);
      fixed.tube([side*.5,-.46,-1.11],[side*1.18,-.52,-1.08],.012,lime);
    }
    fixed.tube([0,.65,-1.22],[0,.05,-1.48],.012,carbon,10);
    fixed.tube([0,.05,-1.48],[0,-.49,-1.12],.019,carbon,10);
    // Steering assembly is centered at the origin and rotated at render time.
    function rim(t){let c=Math.cos(t),s=Math.sin(t);return [.225*Math.sign(c)*Math.pow(Math.abs(c),.72),.157*Math.sign(s)*Math.pow(Math.abs(s),.72),0];}
    for(let i=0;i<40;i++){
      let a=i*2*Math.PI/40,b=(i+1)*2*Math.PI/40;
      wheel.tube(rim(a),rim(b),.025,i===9||i===10?lime:carbon,8);
    }
    let plate=[[-.145,-.055],[-.11,-.085],[.11,-.085],[.145,-.055],[.145,.045],[.105,.075],[-.105,.075],[-.145,.045]];
    for(let i=0;i<plate.length;i++){
      let a=plate[i],b=plate[(i+1)%plate.length],p=(v,z)=>[v[0],v[1],z];
      wheel.tri([0,0,.038],p(a,.038),p(b,.038),trim);
      wheel.quad(p(a,-.038),p(b,-.038),p(b,.038),p(a,.038),carbon);
    }
    wheel.box(0,-.058,.045,.17,.10,.015,'#10191e');
    wheel.box(0,.015,.056,.12,.012,.008,'#56d8cb');
    for(let s of [-1,1]){
      wheel.tube([s*.11,-.02,0],[s*.21,0,0],.024,trim);
      wheel.oval(s*.13,-.025,.048,.018,.018,.012,s<0?'#e77549':'#58c6c0',10,6);
      // Sleeves, cuffs, palms and articulated fingers follow the wheel.
      wheel.tube([s*.57,-.43,.38],[s*.30,-.15,.09],.082,'#263b46',14);
      wheel.tube([s*.56,-.42,.40],[s*.31,-.15,.14],.009,lime,8);
      wheel.tube([s*.31,-.17,.11],[s*.28,-.10,.055],.061,seam,12);
      wheel.tube([s*.30,-.15,.09],[s*.285,-.115,.06],.064,lime,12);
      wheel.oval(s*.255,-.045,.045,.051,.086,.047,glove,24,14);
      for(let f=0;f<4;f++){
        let y=.025-f*.035;
        wheel.tube([s*.285,y,.055],[s*.225,y+.01,.07],.015,glove,12);
        wheel.oval(s*.225,y+.01,.07,.015,.015,.015,glove,12,8);
        wheel.tube([s*.225,y+.01,.07],[s*.21,y+.01,.015],.014,glove,12);
        wheel.oval(s*.267,y,.087,.016,.010,.006,'#a1aaa6',12,8);
        wheel.tube([s*.248,y+.008,.094],[s*.230,y+.008,.083],.003,seam,8);
      }
      wheel.tube([s*.25,-.08,.085],[s*.19,-.065,.045],.022,glove);
    }
    return {fixed,wheel};
  }
  function perspective(fov,aspect,near,far){let f=1/Math.tan(fov/2),nf=1/(near-far);return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];}
  function look(eye,target,roll=0){
    let z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);
    if(roll){let a=x,b=y,c=Math.cos(roll),s=Math.sin(roll);x=add(mul(a,c),mul(b,s));y=add(mul(b,c),mul(a,-s));}
    return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
  }
  function matmul(a,b){let o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
  function model(x,y,z,yaw){let c=Math.cos(yaw),s=Math.sin(yaw);return [c,0,-s,0,0,1,0,0,s,0,c,0,x,y,z,1];}
  function rollModel(x,y,z,roll){let c=Math.cos(roll),s=Math.sin(roll);return [c,s,0,0,-s,c,0,0,0,0,1,0,x,y,z,1];}
  function poseModel(o){
    let p=o.pitch||0,c=Math.cos(p),s=Math.sin(p);
    let pitch=[1,0,0,0,0,c,-s,0,0,s,c,0,0,0,0,1];
    let roll=rollModel(0,0,0,o.roll||0),m=matmul(model(o.x,o.y,o.z,o.yaw||0),matmul(pitch,roll));
    let scale=o.scale||1;for(let i=0;i<12;i++)m[i]*=scale;return m;
  }
  const identity=Array.from({length:16},(_,i)=>i%5===0?1:0);
  class Renderer{
    constructor(canvas){
      this.canvas=canvas;let gl=canvas.getContext('webgl',{antialias:true,alpha:false});this.gl=gl;
      if(!gl)throw Error('WebGL is unavailable. Enable hardware acceleration in your browser.');
      function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
      function program(v,f){let p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
        if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
      let v=shader(gl.VERTEX_SHADER,`attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor;
        uniform mat4 uVP; uniform mat4 uModel;
        varying vec3 vWorld; varying vec3 vNormal; varying vec3 vBase;
        void main(){vec4 p=uModel*vec4(aPos,1.0);vWorld=p.xyz;
        vNormal=normalize(mat3(uModel)*aNormal);vBase=aColor;gl_Position=uVP*p;}`);
      let f=shader(gl.FRAGMENT_SHADER,`precision highp float; varying vec3 vWorld; varying vec3 vNormal; varying vec3 vBase;
        uniform vec3 uEye; uniform float uCockpit;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
        void main(){vec3 n=normalize(vNormal),view=normalize(uEye-vWorld),sun=normalize(vec3(-.45,.84,.35));
          if(dot(n,view)<0.0)n=-n;
          float dist=length(uEye-vWorld),detail=1.0-smoothstep(12.0,65.0,dist);
          vec3 base=vBase;
          bool road=abs(vBase.r-.255)<.012 && abs(vBase.g-.282)<.012;
          bool grass=vWorld.y<-.62 && n.y>.7 && vBase.g>vBase.r*1.08;
          if(road){float grain=noise(vWorld.xz*12.0)*.6+noise(vWorld.xz*2.3)*.4;
            base*=.90+.18*noise(vWorld.xz*.32)+(.24*(grain-.5))*detail;}
          if(grass){float patches=noise(vWorld.xz*.13)*.6+noise(vWorld.xz*.7)*.4;
            base*=.85+.28*patches+.22*(noise(vWorld.xz*9.0)-.5)*detail;}
          if(uCockpit>.5){
            if(max(base.r,max(base.g,base.b))<.37){
              vec2 weave=vec2(vWorld.x+vWorld.y,vWorld.x-vWorld.y)*290.0;
              float thread=sin(weave.x*3.14159)*sin(weave.y*3.14159);
              base*=1.0+.08*thread;
            }else if(min(base.r,min(base.g,base.b))>.55){
              base*=.96+.08*noise(vWorld.xy*180.0);
            }
          }
          float diffuse=max(dot(n,sun),0.0);
          vec3 lit=base*(.53+.13*max(n.y,0.0)+.42*diffuse);
          float spec=pow(max(dot(n,normalize(sun+view)),0.0),road?24.0:48.0);
          lit+=vec3(1.0,.91,.74)*spec*(road?.065:.10);
          float fog=smoothstep(160.0,650.0,dist);
          gl_FragColor=vec4(mix(lit,vec3(.67,.78,.82),fog),1.0);
        }`);
      let prog=program(v,f);
      let sv=shader(gl.VERTEX_SHADER,`attribute vec2 aPoint; varying vec2 vNdc;
        void main(){vNdc=aPoint;gl_Position=vec4(aPoint,0.999,1.0);}`);
      let sf=shader(gl.FRAGMENT_SHADER,`precision highp float; varying vec2 vNdc;
        uniform vec3 uForward,uRight,uUp; uniform float uAspect,uTan;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
        void main(){vec3 d=normalize(uForward+uRight*vNdc.x*uAspect*uTan+uUp*vNdc.y*uTan);
          vec3 horizon=vec3(.72,.82,.85),zenith=vec3(.23,.48,.68);
          vec3 col=mix(horizon,zenith,pow(max(d.y,0.0),.65));
          vec3 sun=normalize(vec3(-.45,.84,.35));float l=max(dot(d,sun),0.0);
          col+=vec3(1.0,.82,.52)*(.18*pow(l,24.0)+.8*smoothstep(.9991,.9998,l));
          if(d.y>.015){vec2 p=d.xz/max(d.y,.08)*2.2;
            float cloud=noise(p)*.55+noise(p*2.03)*.28+noise(p*4.1)*.17;
            float mask=smoothstep(.56,.79,cloud)*smoothstep(.02,.18,d.y);
            col=mix(col,vec3(.94,.95,.92),mask*.66);}
          gl_FragColor=vec4(col,1.0);}`);
      this.sky=program(sv,sf);this.skyA=gl.getAttribLocation(this.sky,'aPoint');this.skyU={};
      for(let n of ['uForward','uRight','uUp','uAspect','uTan'])this.skyU[n]=gl.getUniformLocation(this.sky,n);
      this.skyBuf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuf);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
      this.prog=prog;gl.useProgram(prog);
      this.attrs=['aPos','aNormal','aColor'].map(n=>gl.getAttribLocation(prog,n));
      this.u={};for(let n of ['uVP','uModel','uEye','uCockpit'])this.u[n]=gl.getUniformLocation(prog,n);
      gl.enable(gl.DEPTH_TEST);gl.clearColor(.67,.78,.82,1);
    }
    upload(mesh){let gl=this.gl,buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.data),gl.STATIC_DRAW);return {buf,count:mesh.data.length/9};}
    dispose(mesh){if(mesh)this.gl.deleteBuffer(mesh.buf);}
    draw(mesh,mat){if(!mesh)return;let gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buf);
      this.attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12);});
      gl.uniformMatrix4fv(this.u.uModel,false,mat);gl.drawArrays(gl.TRIANGLES,0,mesh.count);}
    render(eye,target,world,cars,options={}){
      let gl=this.gl,c=this.canvas,dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(c.clientWidth*dpr)),h=Math.max(1,Math.round(c.clientHeight*dpr));
      if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      let roll=options.roll||0,fov=options.fov||Math.PI/3,forward=norm(sub(target,eye)),right=norm(cross(forward,[0,1,0])),up=cross(right,forward);
      if(roll){let a=right,b=up,c=Math.cos(roll),s=Math.sin(roll);right=add(mul(a,c),mul(b,s));up=add(mul(b,c),mul(a,-s));}
      gl.disable(gl.DEPTH_TEST);gl.useProgram(this.sky);gl.bindBuffer(gl.ARRAY_BUFFER,this.skyBuf);
      gl.enableVertexAttribArray(this.skyA);gl.vertexAttribPointer(this.skyA,2,gl.FLOAT,false,0,0);
      gl.uniform3fv(this.skyU.uForward,forward);gl.uniform3fv(this.skyU.uRight,right);gl.uniform3fv(this.skyU.uUp,up);
      gl.uniform1f(this.skyU.uAspect,w/h);gl.uniform1f(this.skyU.uTan,Math.tan(fov/2));gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disableVertexAttribArray(this.skyA);gl.enable(gl.DEPTH_TEST);gl.useProgram(this.prog);
      let vp=matmul(perspective(fov,w/h,.06,1300),look(eye,target,roll));
      gl.uniformMatrix4fv(this.u.uVP,false,vp);gl.uniform3fv(this.u.uEye,eye);
      gl.uniform1f(this.u.uCockpit,0);
      this.draw(world,identity);for(let car of cars)this.draw(car.mesh,car.pitch!==undefined||car.scale!==undefined||car.yaw!==undefined&&car.roll!==undefined?poseModel(car):car.roll!==undefined?rollModel(car.x,car.y,car.z,car.roll):model(car.x,car.y,car.z,car.yaw||0));
      if(options.cockpit){
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(this.u.uCockpit,1);
        gl.uniformMatrix4fv(this.u.uVP,false,perspective(Math.PI/3,w/h,.03,20));
        gl.uniform3fv(this.u.uEye,[0,0,0]);
        this.draw(options.cockpit.fixed,identity);
        this.draw(options.cockpit.wheel,rollModel(0,-.28,-.86,options.steer||0));
      }
    }
  }
  return {Mesh,circuit,at,nearest,project,edge,staticWorld,car,gate,cockpit,podium,driver,smoke,flash,pitOffset,rampLength,rampAt,biomes,Renderer,clamp,norm};
})();

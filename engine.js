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
  function edge(p,w,h=0){return [p.x+p.dz*w,p.y+h,p.z-p.dx*w];}
  function staticWorld(track,width,objects,start,checks){
    let m=new Mesh(),half=width/2;
    // Tessellation keeps distance fog smooth across the ground.
    for(let x=-600;x<600;x+=25)for(let z=-600;z<600;z+=25)
      m.quad([x,-.7,z],[x+25,-.7,z],[x+25,-.7,z+25],[x,-.7,z+25],'#66865c');
    let seed=91431;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
    // Soft field variations and distant scenery.
    for(let i=0;i<440;i++){
      let x=(rand()-.5)*500,z=(rand()-.5)*380,r=1+rand()*5;
      if(nearest(track,x,z).d<half+4)continue;
      m.quad([x-r,-.68,z-r*.5],[x+r,-.68,z-r*.5],[x+r,-.68,z+r*.5],[x-r,-.68,z+r*.5],rand()>.5?'#719165':'#607e56');
    }
    for(let i=0;i<160;i++){
      let x=(rand()-.5)*560,z=(rand()-.5)*430;
      if(nearest(track,x,z).d<half+13)continue;
      let h=3+rand()*7;m.cone(x,-.7,z,.32,.25,h*.4,'#69553d',6);
      m.cone(x,h*.18-.7,z,h*.35,.2,h*.8,rand()>.5?'#476b45':'#52764b',6);
    }
    for(let i=0;i<track.samples.length;i++){
      let p=track.samples[i],q=track.samples[(i+1)%track.samples.length];
      m.quad(edge(p,-half,.04),edge(q,-half,.04),edge(q,half,.04),edge(p,half,.04),'#41484e');
      for(let side of [-1,1]){
        let c=Math.floor(p.s/3)%2?'#e4e3d9':'#c94b42';
        m.quad(edge(p,side*half,.08),edge(q,side*half,.08),edge(q,side*(half+.85),.08),edge(p,side*(half+.85),.08),c);
        m.quad(edge(p,side*(half-.23),.065),edge(q,side*(half-.23),.065),edge(q,side*half,.065),edge(p,side*half,.065),'#e6e6dd');
        if(p.y>.3)m.quad(edge(p,side*(half+.85),.04),edge(q,side*(half+.85),.04),edge(q,side*(half+.85),-.7-q.y),edge(p,side*(half+.85),-.7-p.y),'#777b70');
      }
      if(Math.floor(p.s/5)%2===0)for(let side of [-1,1]){
        let w=side*(half+3.2);
        m.quad(edge(p,w,.15),edge(q,w,.15),edge(q,w,.95),edge(p,w,.95),'#aeb9b8');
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
    for(let u of checks){
      let p=at(track,u*track.length);if(!p)continue;
      let yaw=Math.atan2(p.dx,p.dz);
      for(let side of [-1,1]){let e=edge(p,side*(half+1.4));m.box(e[0],p.y,e[2],.55,5,.6,'#d6f35a',yaw);}
      m.box(p.x,p.y+4.7,p.z,width+3.4,.65,.75,'#d6f35a',yaw);
    }
    for(let ob of objects){
      let p=at(track,ob.u*track.length);if(!p)continue;
      let col=ob.type==='boost'?'#54dbd1':'#f08b42';
      let a=at(track,p.s-2),b=at(track,p.s+2);
      m.quad(edge(a,-half*.65,.13),edge(b,-half*.65,.13),edge(b,half*.65,.13),edge(a,half*.65,.13),col);
      let yaw=Math.atan2(p.dx,p.dz);
      for(let j=-1;j<=1;j++){let e=edge(p,j*width*.19,.15);m.box(e[0],e[1],e[2],.25,.04,2,'#f2eee0',yaw+.55);}
    }
    // A small grandstand placed away from the circuit.
    let anchor=at(track,track.length*.18);
    if(anchor){
      let e=edge(anchor,half+19),yaw=Math.atan2(anchor.dx,anchor.dz);
      if(nearest(track,e[0],e[2]).d>half+8){
        for(let j=0;j<5;j++)m.box(e[0]+Math.cos(yaw)*j*1.3,-.65,e[2]-Math.sin(yaw)*j*1.3,1.4,1+j*.8,15,'#82939a',yaw);
      }
    }
    return m;
  }
  function car(color){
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
    for(let x of [-1.03,1.03])for(let z of [-1.38,1.35]){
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
  function perspective(fov,aspect,near,far){let f=1/Math.tan(fov/2),nf=1/(near-far);return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0];}
  function look(eye,target){
    let z=norm(sub(eye,target)),x=norm(cross([0,1,0],z)),y=cross(z,x);
    return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1];
  }
  function matmul(a,b){let o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
  function model(x,y,z,yaw){let c=Math.cos(yaw),s=Math.sin(yaw);return [c,0,-s,0,0,1,0,0,s,0,c,0,x,y,z,1];}
  const identity=Array.from({length:16},(_,i)=>i%5===0?1:0);
  class Renderer{
    constructor(canvas){
      this.canvas=canvas;let gl=canvas.getContext('webgl',{antialias:true,alpha:false});this.gl=gl;
      if(!gl)throw Error('WebGL is unavailable. Enable hardware acceleration in your browser.');
      function shader(type,src){let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
      let v=shader(gl.VERTEX_SHADER,`attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor;
        uniform mat4 uVP; uniform mat4 uModel; uniform vec3 uEye;
        varying vec3 vColor; varying float vFog;
        void main(){vec4 p=uModel*vec4(aPos,1.0);vec3 n=normalize(mat3(uModel)*aNormal);
        float light=0.56+0.44*abs(dot(n,normalize(vec3(-0.45,0.86,0.35))));
        vColor=aColor*light;vFog=length(p.xyz-uEye);gl_Position=uVP*p;}`);
      let f=shader(gl.FRAGMENT_SHADER,`precision mediump float; varying vec3 vColor; varying float vFog;
        void main(){float fog=smoothstep(180.0,480.0,vFog);gl_FragColor=vec4(mix(vColor,vec3(0.57,0.70,0.76),fog),1.0);}`);
      let prog=gl.createProgram();gl.attachShader(prog,v);gl.attachShader(prog,f);gl.linkProgram(prog);
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
      this.prog=prog;gl.useProgram(prog);
      this.attrs=['aPos','aNormal','aColor'].map(n=>gl.getAttribLocation(prog,n));
      this.u={};for(let n of ['uVP','uModel','uEye'])this.u[n]=gl.getUniformLocation(prog,n);
      gl.enable(gl.DEPTH_TEST);gl.clearColor(.57,.70,.76,1);
    }
    upload(mesh){let gl=this.gl,buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(mesh.data),gl.STATIC_DRAW);return {buf,count:mesh.data.length/9};}
    dispose(mesh){if(mesh)this.gl.deleteBuffer(mesh.buf);}
    draw(mesh,mat){if(!mesh)return;let gl=this.gl;gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buf);
      this.attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12);});
      gl.uniformMatrix4fv(this.u.uModel,false,mat);gl.drawArrays(gl.TRIANGLES,0,mesh.count);}
    render(eye,target,world,cars){
      let gl=this.gl,c=this.canvas,dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(c.clientWidth*dpr)),h=Math.max(1,Math.round(c.clientHeight*dpr));
      if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.prog);
      let vp=matmul(perspective(Math.PI/3,w/h,.15,1300),look(eye,target));
      gl.uniformMatrix4fv(this.u.uVP,false,vp);gl.uniform3fv(this.u.uEye,eye);
      this.draw(world,identity);for(let car of cars)this.draw(car.mesh,model(car.x,car.y,car.z,car.yaw));
    }
  }
  return {Mesh,circuit,at,nearest,edge,staticWorld,car,Renderer,clamp,norm};
})();

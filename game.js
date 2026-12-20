/* Editor, race simulation and interface. */
(() => {
  const $=id=>document.getElementById(id), E=Race3D, clamp=E.clamp;
  const example=()=>({
    points:[[-53,23],[-59,-13],[-44,-43],[-11,-49],[21,-39],[50,-45],[73,-24],[67,4],[42,17],[48,40],[20,53],[-12,41],[-34,49],[-57,43]].map(([x,z])=>({x,z,y:0})),
    width:12,smooth:75,start:0,checks:[.25,.5,.75],objects:[
      {type:'boost',u:.14},{type:'slick',u:.33},{type:'gate',u:.59},{type:'rumble',u:.77},{type:'slow',u:.89}]
  });
  let data=example(),track=E.circuit(data.points,data.smooth),mode='menu',tool='draw',selected=0;
  let renderer,world,carMeshes=[],cockpit,gateMesh,worldDirty=true,boardDirty=true,dragging=false,raw=[],boardView={};
  let settings={laps:3,difficulty:'Normal',sound:false};
  let player=null,cpus=[],keys=new Set(),lastTime=0,paused=false,finished=false,raceStarted=false,raceTime=0,camY=0,wheelAngle=0,steering=0;
  const pads={
    hazard:['#f08b42','BURST','Click near the track to place a pulse pad that slows cars.'],
    boost:['#54dbd1','BOOST','Click near the track to place a speed boost pad.'],
    slick:['#829cac','SLICK','Click near the track to place a low-grip slick zone.'],
    slow:['#d5b65b','SLOW','Click near the track to place a speed reduction zone.'],
    gate:['#ed704b','GATE','Click near the track to place a moving foam gate.'],
    rumble:['#c58261','RUMBLE','Click near the track to place a bumpy rumble strip.']
  };
  let audio=null,osc=null,gain=null,toastTimer,modalKind='',checkpointManual=false;
  let history=[];
  function remember(){history.push(JSON.stringify({data,checkpointManual}));if(history.length>40)history.shift();}
  const colors=['#d6f35a','#f36c50','#5db9ee','#e8ba59'];
  function notify(msg){$('toast').textContent=msg;$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),2500);}
  function rebuild(){
    track=E.circuit(data.points,data.smooth);
    worldDirty=true;boardDirty=true;
    $('pointCount').textContent=data.points.length+' points';
    $('widthValue').textContent=data.width+' m';$('width').value=data.width;
    $('smoothValue').textContent=data.smooth+'%';$('smooth').value=data.smooth;
    updateHeight();
  }
  function updateHeight(){
    let y=data.points[selected]?.y||0;$('height').value=y;$('heightValue').textContent=Math.round(y)+' m';
  }
  function setMode(next){
    mode=next;document.body.classList.toggle('menu-mode',next==='menu');
    document.body.classList.toggle('immersive-mode',next==='race'||next==='preview');
    $('menu').classList.toggle('hidden',next!=='menu');$('editor').classList.toggle('hidden',next!=='editor');
    $('preview').classList.toggle('hidden',next!=='preview');
    $('instruments').classList.toggle('hidden',next!=='race');
    $('raceHud').classList.toggle('hidden',next!=='race');$('scene').style.display=next==='editor'?'none':'block';
    $('brand').disabled=next==='race';paused=false;keys.clear();boardDirty=true;
    if(next==='editor')requestAnimationFrame(drawBoard);
  }
  function selectTool(t){
    tool=t;document.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('active',b.dataset.tool===t));
    const hints={draw:'Drag to draw a new closed circuit. Release to connect the ends.',height:'Select a control point, then adjust its height below. Raised points create ramps.',start:'Click near the track to move the starting line.',checkpoint:'Click near the track to place a checkpoint arch.'};
    $('hint').textContent=hints[t]||pads[t]?.[2]||'';boardDirty=true;
  }
  function modal(kind,title,body,actions){
    modalKind=kind;$('modalTitle').textContent=title;$('modalBody').replaceChildren();
    if(typeof body==='string'){let p=document.createElement('p');p.textContent=body;$('modalBody').append(p);}else $('modalBody').append(body);
    $('modalActions').replaceChildren();
    actions.forEach(([label,fn,primary])=>{let b=document.createElement('button');b.className=primary?'primary compact':'secondary';b.textContent=label;b.onclick=()=>{closeModal();fn?.();};$('modalActions').append(b);});
    $('modal').classList.remove('hidden');keys.clear();
  }
  function closeModal(){$('modal').classList.add('hidden');modalKind='';keys.clear();}
  function showSettings(){
    let wrap=document.createElement('div');
    function row(label,control){let l=document.createElement('label');l.className='setting-row';l.append(label,control);wrap.append(l);}
    let laps=document.createElement('select');[1,3,5].forEach(n=>laps.add(new Option(n,n)));laps.value=settings.laps;row('Race laps',laps);
    let diff=document.createElement('select');['Easy','Normal','Hard'].forEach(n=>diff.add(new Option(n,n)));diff.value=settings.difficulty;row('CPU difficulty',diff);
    let sound=document.createElement('input');sound.type='checkbox';sound.checked=settings.sound;row('Engine sound',sound);
    modal('settings','Settings',wrap,[['Cancel',()=>{}],['Apply',()=>{settings={laps:+laps.value,difficulty:diff.value,sound:sound.checked};if(!settings.sound)stopAudio();},true]]);
  }
  function initRenderer(){
    try{renderer=new E.Renderer($('scene'));carMeshes=colors.map(c=>renderer.upload(E.car(c)));
      let c=E.cockpit();cockpit={fixed:renderer.upload(c.fixed),wheel:renderer.upload(c.wheel)};gateMesh=renderer.upload(E.gate());}
    catch(err){modal('error','3D unavailable',err.message,[['Close',()=>{}]]);}
  }
  function updateWorld(){
    if(!renderer||!worldDirty)return;
    renderer.dispose(world);
    world=track.length>0?renderer.upload(E.staticWorld(track,data.width,data.objects,data.start,data.checks)):null;
    worldDirty=false;
  }
  function view(){let c=$('board'),r=c.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
    if(!r.width||!r.height)return null;
    if(c.width!==Math.round(r.width*dpr)||c.height!==Math.round(r.height*dpr)){c.width=Math.round(r.width*dpr);c.height=Math.round(r.height*dpr);}
    let scale=Math.min(r.width/220,r.height/155);
    return {w:r.width,h:r.height,scale,cx:r.width/2,cy:r.height/2,dpr,rect:r};
  }
  function screen(p){return [boardView.cx+p.x*boardView.scale,boardView.cy+p.z*boardView.scale];}
  function point(ev){let r=$('board').getBoundingClientRect();return {x:clamp((ev.clientX-r.left-boardView.cx)/boardView.scale,-105,105),z:clamp((ev.clientY-r.top-boardView.cy)/boardView.scale,-72,72),y:0};}
  function drawBoard(){
    if(mode!=='editor')return;
    let v=view();if(!v)return;boardView=v;let ctx=$('board').getContext('2d');
    ctx.setTransform(v.dpr,0,0,v.dpr,0,0);ctx.clearRect(0,0,v.w,v.h);
    ctx.fillStyle='#121c23';ctx.fillRect(0,0,v.w,v.h);
    let grid=10*v.scale;ctx.strokeStyle='#24333c';ctx.lineWidth=1;
    ctx.beginPath();for(let x=v.cx%grid;x<v.w;x+=grid){ctx.moveTo(x,0);ctx.lineTo(x,v.h);}
    for(let y=v.cy%grid;y<v.h;y+=grid){ctx.moveTo(0,y);ctx.lineTo(v.w,y);}ctx.stroke();
    function path(points,color,width,closed=false){
      if(!points.length)return;ctx.beginPath();let [x,y]=screen(points[0]);ctx.moveTo(x,y);
      for(let p of points.slice(1)){[x,y]=screen(p);ctx.lineTo(x,y);}if(closed)ctx.closePath();
      ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    if(dragging&&tool==='draw'){path(raw,'#d6f35a',3);return;}
    if(track.samples.length){
      path(track.samples,'#93a39f',(data.width+1.6)*v.scale,true);
      path(track.samples,'#445058',data.width*v.scale,true);
      ctx.setLineDash([5,8]);path(track.samples,'#68767b',1,true);ctx.setLineDash([]);
      function marker(u,color,label){let p=E.at(track,u*track.length),[x,y]=screen(p),dx=p.dz*data.width*v.scale/2,dy=-p.dx*data.width*v.scale/2;
        ctx.strokeStyle=color;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x-dx,y-dy);ctx.lineTo(x+dx,y+dy);ctx.stroke();
        if(label){ctx.fillStyle=color;ctx.font='bold 10px Segoe UI, sans-serif';ctx.fillText(label,x+dx+5,y+dy-4);}
      }
      data.checks.forEach((u,i)=>marker(u,'#70c7e5','C'+(i+1)));
      data.objects.forEach(o=>marker(o.u,pads[o.type]?.[0]||'#f08b42',pads[o.type]?.[1]||'PAD'));
      marker(data.start,'#f5f4e9','START');
      data.points.forEach((p,i)=>{let [x,y]=screen(p);ctx.beginPath();ctx.arc(x,y,i===selected&&tool==='height'?6:3,0,Math.PI*2);ctx.fillStyle=i===selected&&tool==='height'?'#d6f35a':'#a5b2b4';ctx.fill();
        if(tool==='height'&&p.y>0){ctx.fillStyle='#d6f35a';ctx.font='11px Segoe UI';ctx.fillText(Math.round(p.y)+'m',x+7,y-7);}
      });
    }else{ctx.fillStyle='#82949e';ctx.textAlign='center';ctx.font='15px Segoe UI';ctx.fillText('Draw a closed circuit to get started',v.cx,v.cy);ctx.textAlign='left';}
  }
  function closestControl(p){
    let best=-1,d=Infinity;data.points.forEach((q,i)=>{let n=Math.hypot(q.x-p.x,q.z-p.z);if(n<d){d=n;best=i;}});return d<15?best:-1;
  }
  const board=$('board');
  board.addEventListener('pointerdown',ev=>{
    if(!boardView.scale)return;let p=point(ev);
    if(tool==='draw'){dragging=true;raw=[p];board.setPointerCapture(ev.pointerId);drawBoard();return;}
    if(tool==='height'){let i=closestControl(p);if(i>=0){selected=i;updateHeight();drawBoard();}else notify('Select a visible control point.');return;}
    if(!track.length){notify('Draw a circuit first.');return;}
    let hit=E.nearest(track,p.x,p.z);if(hit.d>data.width/2+8){notify('Place the marker near the track.');return;}
    let u=hit.p.s/track.length;
    if(tool==='checkpoint'&&checkpointManual&&data.checks.length>=40){notify('Checkpoint limit reached.');return;}
    if(pads[tool]&&data.objects.length>=100){notify('Pad limit reached.');return;}
    remember();
    if(tool==='start')data.start=u;
    if(tool==='checkpoint'){if(!checkpointManual){data.checks=[];checkpointManual=true;}data.checks.push(u);}
    if(pads[tool])data.objects.push({type:tool,u});
    worldDirty=true;drawBoard();
  });
  board.addEventListener('pointermove',ev=>{
    if(!dragging)return;let p=point(ev),q=raw[raw.length-1];
    if(Math.hypot(p.x-q.x,p.z-q.z)>2.5){raw.push(p);drawBoard();}
  });
  function endDraw(){
    if(!dragging)return;dragging=false;
    if(raw.length>=6){
      let pts=[raw[0]];for(let p of raw.slice(1))if(Math.hypot(p.x-pts.at(-1).x,p.z-pts.at(-1).z)>=8)pts.push(p);
      if(pts.length>3&&Math.hypot(pts.at(-1).x-pts[0].x,pts.at(-1).z-pts[0].z)<6)pts.pop();
      if(pts.length>=4){remember();data.points=pts;data.start=0;data.checks=[.25,.5,.75];data.objects=[];selected=0;checkpointManual=false;rebuild();}
      else notify('Draw a larger circuit.');
    }else notify('Drag a longer circuit.');
    raw=[];drawBoard();
  }
  board.addEventListener('pointerup',endDraw);board.addEventListener('pointercancel',endDraw);
  document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>selectTool(b.dataset.tool));
  for(let id of ['width','smooth','height']){
    $(id).addEventListener('pointerdown',remember);
    $(id).addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key))remember();});
  }
  $('width').oninput=e=>{data.width=+e.target.value;rebuild();drawBoard();};
  $('smooth').oninput=e=>{data.smooth=+e.target.value;rebuild();drawBoard();};
  $('height').oninput=e=>{if(data.points[selected]){data.points[selected].y=+e.target.value;rebuild();drawBoard();}};
  $('example').onclick=()=>{remember();data=example();selected=0;checkpointManual=false;rebuild();drawBoard();notify('Example circuit loaded.');};
  $('clear').onclick=()=>modal('clear','Clear circuit?','This removes the current layout and placed markers.',[['Cancel',()=>{}],['Clear',()=>{remember();data.points=[];data.checks=[];data.objects=[];data.start=0;selected=0;checkpointManual=false;rebuild();selectTool('draw');drawBoard();},true]]);
  $('undo').onclick=()=>{if(!history.length){notify('No edits to undo.');return;}let previous=JSON.parse(history.pop());data=previous.data;selected=0;checkpointManual=previous.checkpointManual;rebuild();drawBoard();notify('Edit undone.');};
  function save(){
    let blob=new Blob([JSON.stringify({version:1,...data},null,2)],{type:'application/json'});
    let url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='track-builder-circuit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    try{localStorage.setItem('track-builder-circuit',JSON.stringify(data));}catch(_){}
    notify('Circuit saved as JSON.');
  }
  function valid(d){
    if(!d||!Array.isArray(d.points)||d.points.length<4||d.points.length>500)return false;
    if(!d.points.every(p=>p&&['x','z','y'].every(k=>Number.isFinite(p[k]))&&Math.abs(p.x)<=120&&Math.abs(p.z)<=90&&p.y>=0&&p.y<=16))return false;
    return Number.isFinite(d.width)&&d.width>=8&&d.width<=22&&Number.isFinite(d.smooth)&&d.smooth>=0&&d.smooth<=100&&
      Number.isFinite(d.start)&&d.start>=0&&d.start<1&&Array.isArray(d.checks)&&d.checks.length<=40&&d.checks.every(u=>Number.isFinite(u)&&u>=0&&u<1)&&
      Array.isArray(d.objects)&&d.objects.length<=100&&d.objects.every(o=>o&&Object.hasOwn(pads,o.type)&&Number.isFinite(o.u)&&o.u>=0&&o.u<1);
  }
  function loadData(d){if(!valid(d)){notify('Invalid circuit file.');return false;}
    remember();
    data={points:d.points.map(p=>({x:p.x,z:p.z,y:p.y})),width:d.width,smooth:d.smooth,start:d.start,checks:d.checks,objects:d.objects};
    selected=0;checkpointManual=!!data.checks.length;rebuild();setMode('editor');selectTool('draw');drawBoard();notify('Circuit loaded.');return true;
  }
  $('save').onclick=save;
  $('load').onclick=$('loadMenu').onclick=()=>{$('file').value='';$('file').click();};
  $('file').onchange=async e=>{let f=e.target.files[0];if(!f)return;try{loadData(JSON.parse(await f.text()));}catch(_){notify('Could not read the circuit file.');}};
  $('play').onclick=()=>{setMode('editor');selectTool('draw');};
  $('backMenu').onclick=()=>{setMode('menu');};
  $('brand').onclick=()=>{if(mode==='editor')setMode('menu');};
  $('exit').onclick=()=>modal('exit','End session?','Your current circuit stays in this tab until you leave.',[
    ['Cancel',()=>{}],['End session',()=>{
      setMode('ended');$('scene').style.display='none';
      modal('ended','Session ended','Return to the menu to continue designing.',[['Return to menu',()=>setMode('menu'),true]]);
    },true]]);
  $('settings').onclick=$('menuSettings').onclick=()=>{if(mode!=='race')showSettings();};
  // Race simulation follows the sampled circuit for CPU cars and free steering for the player.
  function startRace(){
    if(track.length<65){notify('Draw a longer closed circuit first.');return;}
    if(data.checks.length<1){notify('Place at least one checkpoint first.');return;}
    let s=data.start*track.length-5,p=E.at(track,s);
    player={x:p.x,z:p.z,y:p.y,yaw:Math.atan2(p.dx,p.dz),speed:0,progress:-5,lastS:p.s,checkpoint:0,lap:0,boost:0,slow:0,slick:0,rumble:0,gateCooldown:0};
    cpus=[1,2,3].map((i)=>({progress:-5-i*4,lane:i%2?2.1:-2.1,speed:0,mesh:carMeshes[i],index:i}));
    raceTime=0;finished=false;raceStarted=false;camY=p.y;wheelAngle=0;steering=0;setMode('race');updateWorld();
    $('ready').textContent=matchMedia('(pointer:coarse)').matches?'Press Gas to start':'Press W or ↑ to start';
    $('ready').classList.remove('hidden');$('speed').textContent='0';$('gear').textContent='N';$('position').textContent='P 1 / 4';
    $('lap').textContent='LAP 1 / '+settings.laps;notify('Race started. Use W A S D or arrow keys.');
  }
  $('race').onclick=()=>{
    if(track.length<65){notify('Draw a longer closed circuit first.');return;}
    if(data.checks.length<1){notify('Place at least one checkpoint first.');return;}
    setMode('preview');updateWorld();
  };
  $('previewBack').onclick=()=>setMode('editor');
  $('startRace').onclick=()=>{unlockAudio();startRace();};
  function cpuPose(c){
    let p=E.at(track,data.start*track.length+c.progress),lane=c.lane+Math.sin(raceTime*1.2+c.index)*.32;
    return {x:p.x+p.dz*lane,z:p.z-p.dx*lane,y:p.y+.10,yaw:Math.atan2(p.dx,p.dz),mesh:c.mesh};
  }
  function angle(a){return Math.atan2(Math.sin(a),Math.cos(a));}
  function gateLane(u){return Math.sin(raceTime*1.8+u*20)*(data.width/2-2);}
  function beginDriving(){
    if(!raceStarted){raceStarted=true;$('ready').classList.add('hidden');}
  }
  function updateRace(dt){
    if(!raceStarted)return;
    raceTime+=dt;
    let throttle=keys.has('KeyW')||keys.has('ArrowUp'),brake=keys.has('KeyS')||keys.has('ArrowDown');
    let steer=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    let near=E.nearest(track,player.x,player.z),off=near.d>data.width/2+.6;
    for(let k of ['boost','slow','slick','rumble','gateCooldown'])player[k]=Math.max(0,player[k]-dt);
    steering+=(steer-steering)*Math.min(1,dt*8);wheelAngle+=(-steering*.95-wheelAngle)*Math.min(1,dt*10);
    let max=off?15:player.slow?19:player.boost?66:55;
    player.speed+=((throttle?15:0)-(brake?29:0)-1.1-player.speed*.032-(off?7:0))*dt;
    player.speed=clamp(player.speed,0,max);
    player.yaw=angle(player.yaw-steering*1.95*(player.speed/(player.speed+8))*(1-player.speed*.007)*(player.slick ? .38 : 1)*dt);
    player.x+=Math.sin(player.yaw)*player.speed*dt;player.z+=Math.cos(player.yaw)*player.speed*dt;
    near=E.nearest(track,player.x,player.z);
    let p=near.p;player.y=near.d<=data.width/2+1?p.y+.12:-.65;
    if(near.d<data.width/2+2){
      let delta=p.s-player.lastS;if(delta>track.length/2)delta-=track.length;if(delta<-track.length/2)delta+=track.length;
      if(Math.abs(delta)<Math.max(3,player.speed*dt*2+2))player.progress+=delta;
      player.lastS=p.s;
      let checkOrder=data.checks.map(u=>((u-data.start+1)%1)*track.length).filter(n=>n>1).sort((a,b)=>a-b);
      let lapBase=player.lap*track.length;
      if(player.checkpoint<checkOrder.length&&player.progress>=lapBase+checkOrder[player.checkpoint])player.checkpoint++;
      if(player.progress>=lapBase+track.length&&player.checkpoint===checkOrder.length){
        player.lap++;player.checkpoint=0;
        if(player.lap>=settings.laps){finishRace();return;}
        notify('Lap '+(player.lap+1)+' / '+settings.laps);
      }
      for(let ob of data.objects){
        let o=E.at(track,ob.u*track.length),dist=Math.hypot(o.x-player.x,o.z-player.z);
        if(ob.type==='gate'){
          let lane=(player.x-o.x)*o.dz-(player.z-o.z)*o.dx;
          let along=(player.x-o.x)*o.dx+(player.z-o.z)*o.dz;
          if(Math.abs(along)<2.8&&Math.abs(lane-gateLane(ob.u))<2.5&&!player.gateCooldown){
            player.speed*=.45;player.gateCooldown=1;notify('Moving gate!'); 
          }
        }else if(dist<(['slick','slow'].includes(ob.type)?5:3)){
          if(ob.type==='boost'){if(!player.boost)notify('Boost pad!');player.boost=1.1;}
          else if(ob.type==='slick'){if(!player.slick)notify('Slick zone!');player.slick=1.6;}
          else if(ob.type==='rumble'){if(!player.rumble)notify('Rumble strip!');player.rumble=.5;player.speed*=Math.max(.8,1-dt*1.6);}
          else{if(!player.slow)notify(ob.type==='slow'?'Slow zone!':'Pulse pad!');player.slow=2;}
        }
      }
    }else{
      // Rejoin without awarding distance cut across the infield.
      player.lastS=p.s;
    }
    let base={Easy:25,Normal:31,Hard:37}[settings.difficulty];
    for(let c of cpus){
      let p=E.at(track,data.start*track.length+c.progress),ahead=E.at(track,p.s+9);
      let bend=Math.abs(angle(Math.atan2(ahead.dx,ahead.dz)-Math.atan2(p.dx,p.dz)));
      let target=base*(1-Math.min(.43,bend*.55))*(1+(c.index-2)*.035);
      for(let ob of data.objects){
        let dist=Math.abs((((ob.u*track.length-p.s)+track.length*1.5)%track.length)-track.length/2);
        if(dist<5){
          if(ob.type==='gate'){if(Math.abs(c.lane-gateLane(ob.u))<2.5)target*=.5;}
          else target*=({boost:1.2,slick:.83,rumble:.85,slow:.65,hazard:.65}[ob.type]||1);
        }
      }
      for(let other of cpus){
        if(other!==c&&Math.abs(other.lane-c.lane)<2&&other.progress>c.progress&&other.progress-c.progress<4)target=Math.min(target,other.speed*.95);
      }
      c.speed+=(target-c.speed)*Math.min(1,dt*1.7);c.progress+=c.speed*dt;
      let pose=cpuPose(c),dx=player.x-pose.x,dz=player.z-pose.z,d=Math.hypot(dx,dz);
      if(d<2.1&&Math.abs(player.y-pose.y)<2){
        let nx=d>.01?dx/d:1,nz=d>.01?dz/d:0,push=(2.1-d)*.65;
        player.x+=nx*push;player.z+=nz*push;player.speed*=.83;
      }
    }
    let rank=1+cpus.filter(c=>c.progress>player.progress).length;
    $('lap').textContent='LAP '+Math.min(settings.laps,player.lap+1)+' / '+settings.laps;
    $('position').textContent='P '+rank+' / 4';$('speed').textContent=Math.round(player.speed*3.6);
    $('gear').textContent=player.speed<1?'N':String(Math.min(8,1+Math.floor(player.speed/7)));
  }
  function finishRace(){
    finished=true;paused=true;stopAudio();
    let rank=1+cpus.filter(c=>c.progress>player.progress).length;
    modal('finish','Race complete','Position '+rank+' of 4 · '+raceTime.toFixed(1)+' seconds',[
      ['Track creator',()=>setMode('editor')],['Race again',startRace,true]]);
  }
  function pauseRace(){
    if(mode!=='race'||finished)return;paused=true;stopAudio();
    modal('pause','Race paused','Your circuit and race are paused.',[
      ['Track creator',()=>setMode('editor')],['Restart',startRace],['Resume',()=>{paused=false;lastTime=0;},true]]);
  }
  $('pause').onclick=pauseRace;
  function stopAudio(){if(gain&&audio)gain.gain.setTargetAtTime(0,audio.currentTime,.06);}
  function soundFrame(){
    if(!settings.sound||mode!=='race'||paused){stopAudio();return;}
    if(!audio)return;
    osc.frequency.setTargetAtTime(45+player.speed*2.8,audio.currentTime,.07);
    gain.gain.setTargetAtTime(.025+player.speed*.0005,audio.currentTime,.08);
  }
  function unlockAudio(){
    if(!settings.sound)return;
    try{if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();osc=audio.createOscillator();gain=audio.createGain();osc.type='triangle';gain.gain.value=0;osc.connect(gain);gain.connect(audio.destination);osc.start();}if(audio.state==='suspended')audio.resume();}catch(_){}
  }
  function drawInstruments(){
    if(!player)return;
    let c=$('instruments'),w=c.clientWidth,h=c.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(!w||!h)return;
    if(c.width!==Math.round(w*dpr)||c.height!==Math.round(h*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);}
    let ctx=c.getContext('2d'),scale=h/(2*Math.tan(Math.PI/6)*.805);
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    ctx.translate(w/2,h/2+.288*scale);ctx.rotate(-wheelAngle);
    ctx.fillStyle='#101c20';ctx.fillRect(-.076*scale,-.038*scale,.152*scale,.075*scale);
    ctx.fillStyle='#6ce8ce';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold '+(.037*scale)+'px monospace';
    let gear=player.speed<1?'N':String(Math.min(8,1+Math.floor(player.speed/7)));
    ctx.fillText(gear,-.047*scale,.003*scale);
    ctx.font='bold '+(.026*scale)+'px monospace';ctx.fillText(String(Math.round(player.speed*3.6)).padStart(3,'0'),.026*scale,.004*scale);
    for(let i=0;i<9;i++){
      ctx.fillStyle=i<Math.ceil(player.speed/55*9)?(i>6?'#ff7352':'#b8ef58'):'#34484a';
      ctx.fillRect((-.067+i*.015)*scale,-.031*scale,.010*scale,.006*scale);
    }
  }
  window.addEventListener('keydown',e=>{
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&mode==='race')e.preventDefault();
    if(e.code==='Escape'){
      if(modalKind==='pause'){closeModal();paused=false;lastTime=0;}
      else if(modalKind&&modalKind!=='finish')closeModal();
      else if(mode==='race'&&!modalKind)pauseRace();
      else if(mode==='preview'&&!modalKind)setMode('editor');
      else if(mode==='editor'&&!modalKind)setMode('menu');
      return;
    }
    if(mode==='race'&&!modalKind){
      keys.add(e.code);unlockAudio();
      if(['KeyW','ArrowUp'].includes(e.code))beginDriving();
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  document.querySelectorAll('[data-key]').forEach(b=>{
    let key=b.dataset.key;
    b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);
      if(mode==='race'&&!modalKind){keys.add(key);unlockAudio();if(key==='KeyW')beginDriving();}});
    for(let event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>keys.delete(key));
  });
  window.addEventListener('blur',()=>{keys.clear();if(mode==='race'&&!paused&&!finished)pauseRace();});
  function frame(t){
    let dt=lastTime?Math.min(.05,(t-lastTime)/1000):0;lastTime=t;
    if(mode==='editor'){if(boardDirty){drawBoard();boardDirty=false;}}
    else if(renderer&&track.length){
      updateWorld();let eye,target,cars;
      if(mode==='menu'){
        let p=E.at(track,data.start*track.length+3),yaw=Math.atan2(p.dx,p.dz),s=Math.sin(t*.00035)*.6;
        let x=p.x,z=p.z,ex=x+p.dx*(8+s)+p.dz*5.5,ez=z+p.dz*(8+s)-p.dx*5.5;
        eye=[ex,p.y+3.7,ez];
        let rx=ez-z,rz=-(ex-x),len=Math.hypot(rx,rz)||1;
        target=[x-rx/len*3.1,p.y+.75,z-rz/len*3.1];
        cars=[{x,y:p.y+.11,z,yaw,mesh:carMeshes[0]}];
      }else if(mode==='preview'){
        let xs=data.points.map(p=>p.x),zs=data.points.map(p=>p.z);
        let cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
        let size=Math.max(75,Math.max(...xs)-Math.min(...xs),Math.max(...zs)-Math.min(...zs));
        let orbit=t*.00009,fit=Math.max(1,1.35/(innerWidth/innerHeight));
        eye=[cx+Math.sin(orbit+.55)*size*.75*fit,size*.70*fit,cz+Math.cos(orbit+.55)*size*.75*fit];
        target=[cx,0,cz];let p=E.at(track,data.start*track.length-3);
        cars=[{x:p.x,y:p.y+.11,z:p.z,yaw:Math.atan2(p.dx,p.dz),mesh:carMeshes[0]}];
        for(let ob of data.objects)if(ob.type==='gate'){
          let q=E.at(track,ob.u*track.length);
          cars.push({x:q.x,y:q.y+.14,z:q.z,yaw:Math.atan2(q.dx,q.dz),mesh:gateMesh});
        }
      }else if(mode==='race'&&player){
        if(!paused)updateRace(dt);soundFrame();
        let dx=Math.sin(player.yaw),dz=Math.cos(player.yaw);
        camY+=(player.y-camY)*Math.min(1,dt*5);
        let near=E.nearest(track,player.x,player.z).p,ahead=E.at(track,near.s+7);
        let slope=clamp((ahead.y-near.y)/7,-.22,.22),shake=player.rumble?Math.sin(t*.055)*.018:0;
        let aim=player.yaw-steering*.035;
        eye=[player.x-dx*.30,camY+1.23+shake+Math.sin(t*.012)*Math.min(.009,player.speed*.0002),player.z-dz*.30];
        target=[eye[0]+Math.sin(aim)*10,eye[1]+slope*8-.18,eye[2]+Math.cos(aim)*10];
        cars=cpus.map(cpuPose);
        for(let ob of data.objects)if(ob.type==='gate'){
          let p=E.at(track,ob.u*track.length),lane=gateLane(ob.u);
          cars.push({x:p.x+p.dz*lane,y:p.y+.14,z:p.z-p.dx*lane,yaw:Math.atan2(p.dx,p.dz),mesh:gateMesh});
        }
        if(eye)renderer.render(eye,target,world,cars,{cockpit,steer:wheelAngle,roll:steering*.045+shake});
        drawInstruments();
        requestAnimationFrame(frame);return;
      }
      if(eye)renderer.render(eye,target,world,cars);
    }
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize',()=>{boardDirty=true;});
  try{let saved=JSON.parse(localStorage.getItem('track-builder-circuit'));if(valid(saved)){data=saved;checkpointManual=true;}}catch(_){}
  rebuild();setMode('menu');selectTool('draw');initRenderer();requestAnimationFrame(frame);
})();

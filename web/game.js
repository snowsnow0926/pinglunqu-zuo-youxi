import {newCamera,clamp} from './world.js';
import {buildRenderer} from './renderer.js';
import chronicle from './chronicle.js';

const el=id=>document.getElementById(id), canvas=el('world'), panel=el('panel');
const coarse=matchMedia('(pointer:coarse)'), reduce=matchMedia('(prefers-reduced-motion:reduce)');
const keys=new Set();
const touch={x:0,z:0,up:false,down:false};
let camera,renderer,mode='menu',beforeFilm='menu',filmTime=0;
let dragging=null,joystick=null,last=0,tipTimer=0;
const key=k=>Number(keys.has(k));
const ledger=el('ledger'),read=el('read');
const blocked=()=>panel.open||ledger.open;
el('count').textContent='B 站收录 '+chronicle.entries.length+' 条　·　北京时间';
for(const item of chronicle.entries){
  const row=document.createElement('article');
  for(const [tag,text] of [['h3',item.author],['blockquote',item.text],['footer','v'+item.version+'　'+item.change],['small','生效于 '+item.effective]]){
    const line=document.createElement(tag);
    line.textContent=text;
    row.append(line);
  }
  el('entries').append(row);
}
function openLedger(){
  if(mode!=='play'||blocked()||!camera.nearStone())return;
  release();camera.stop();tip('');
  ledger.showModal();
  el('entries').scrollTop=0;
  if(document.pointerLockElement)document.exitPointerLock();
}
function closeLedger(){
  ledger.close();release();lock();
}
read.onclick=openLedger;
el('leave').onclick=el('back').onclick=closeLedger;
el('turn').onclick=()=>{closeLedger();teleport(4);};
ledger.oncancel=e=>{e.preventDefault();closeLedger();};
function tip(text,duration=2800){
  clearTimeout(tipTimer);
  el('tip').textContent=text;
  el('tip').classList.toggle('show',!!text);
  if(text)tipTimer=setTimeout(()=>tip(''),duration);
}
function release(){
  keys.clear();dragging=null;joystick=null;
  touch.x=touch.z=0;touch.up=touch.down=false;
  el('stick').firstElementChild.style.transform='';
}
function controls(){
  el('down').hidden=!camera.fly;
  el('fly').classList.toggle('active',camera.fly);
  el('fly').setAttribute('aria-pressed',String(camera.fly));
}
function setMode(next){
  release();tip('');
  mode=next;document.body.dataset.mode=next;
  if(next!=='play'&&document.pointerLockElement)document.exitPointerLock();
  if(camera)controls();
}
function spawn(){
  camera.reset();
  if(canvas.clientWidth/canvas.clientHeight<1.25)camera.face(renderer.groups[0],4);
}
function menu(){if(camera)spawn();setMode('menu');}
window.addEventListener('resize',()=>{if(mode==='menu'&&camera)spawn();});
function pause(){
  if(blocked()||mode==='film')return;
  release();tip('');
  if(document.pointerLockElement)document.exitPointerLock();
  el('dialog-title').textContent=mode==='play'?'暂停探索':'操作说明';
  el('resume').textContent=mode==='play'?'继续探索':'知道了';
  panel.showModal();
}
function lock(){
  if(coarse.matches||document.pointerLockElement||!canvas.requestPointerLock)return;
  try{canvas.requestPointerLock()?.catch(()=>{});}catch{/* drag remains available */}
}
function resume(){
  panel.close();
  if(mode==='play')lock();
}
function toggleFlight(){
  camera.toggleFly();controls();
  tip(camera.fly?(coarse.matches?'飞行中，按住升降键调整高度':'飞行中　空格上升 · Q 下降'):'步行模式',1800);
}
function teleport(slot){
  if(slot===1)spawn();else camera.reset(slot);
  controls();
  tip(['','已回到山脊','已到达谷底','空中俯瞰','蔓生之城　·　背向太阳，穿过拱门'][slot],2200);
}
function film(){
  if(!camera)return;
  if(mode==='film'){endFilm();return;}
  beforeFilm=mode;filmTime=0;setMode('film');camera.film(0);
}
function endFilm(){
  if(beforeFilm==='menu')menu();
  else{camera.reset(2);setMode('play');}
}
el('enter').onclick=()=>{
  setMode('play');lock();
  tip(coarse.matches?'左手移动，走近石碑查看评论':'WASD 移动　·　走近石碑按 E　·　4 望向巨城',4300);
};
el('movie').onclick=film;el('stop').onclick=endFilm;
el('pause').onclick=el('help').onclick=pause;
el('close').onclick=el('resume').onclick=resume;
el('homebutton').onclick=()=>{panel.close();menu();};
el('showfilm').onclick=()=>{panel.close();film();};
el('again').onclick=()=>{teleport(1);resume();};
el('city').onclick=()=>{teleport(4);resume();};
panel.addEventListener('click',e=>{
  const r=panel.getBoundingClientRect();
  if(e.target===panel&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))resume();
});
const full=el('full');
if(!document.fullscreenEnabled)full.hidden=true;
full.onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{tip('请使用浏览器菜单切换全屏');}
};
document.addEventListener('fullscreenchange',()=>{
  const on=Boolean(document.fullscreenElement);
  full.querySelector('use').setAttribute('href',on?'#i-small':'#i-full');
  full.title=on?'退出全屏':'全屏';
  full.setAttribute('aria-label',full.title);
});

document.addEventListener('pointerlockchange',()=>{
  const locked=document.pointerLockElement===canvas;
  document.body.classList.toggle('locked',locked);
  if(!locked&&mode==='play'&&!blocked())pause();
});
document.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||!camera)return;
  if(ledger.open&&e.code==='KeyE'&&!e.repeat){e.preventDefault();closeLedger();return;}
  if(blocked())return;
  if(mode==='film'){
    if(e.code==='Escape'||e.code==='KeyC')endFilm();
    return;
  }
  if(mode!=='play')return;
  if(['Space','KeyW','KeyS','KeyD','KeyA','KeyF','KeyC','KeyR','KeyQ','KeyE','ShiftLeft','ShiftRight','Escape','Digit1','Digit2','Digit3','Digit4'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  keys.add(e.code);
  switch(e.code){
    case 'KeyE':openLedger();break;
    case 'Escape':pause();break;
    case 'KeyF':toggleFlight();break;
    case 'KeyC':film();break;
    case 'KeyR':case 'Digit1':teleport(1);break;
    case 'Digit2':teleport(2);break;
    case 'Digit3':teleport(3);break;
    case 'Digit4':teleport(4);break;
    case 'Space':camera.jump();break;
  }
});
document.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',release);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){release();if(mode==='play')pause();}
  last=performance.now();
});
canvas.addEventListener('pointerdown',e=>{
  if(mode!=='play'||blocked()||dragging!==null)return;
  if(e.pointerType==='mouse')lock();
  dragging={id:e.pointerId,x:e.clientX,y:e.clientY};
  canvas.setPointerCapture(e.pointerId);
});
document.addEventListener('mousemove',e=>{
  if(mode==='play'&&!blocked()&&document.pointerLockElement===canvas)
    camera.look(e.movementX*.0022,e.movementY*.0022);
});
canvas.addEventListener('pointermove',e=>{
  if(!dragging||e.pointerId!==dragging.id||document.pointerLockElement)return;
  const scale=e.pointerType==='mouse' ? .0038 : .0047;
  camera.look((e.clientX-dragging.x)*scale,(e.clientY-dragging.y)*scale);
  dragging.x=e.clientX;dragging.y=e.clientY;
});
canvas.addEventListener('lostpointercapture',e=>{if(e.pointerId===dragging?.id)dragging=null;});
const stick=el('stick');
function steer(e){
  if(e.pointerId!==joystick)return;
  const r=stick.getBoundingClientRect();
  let dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2;
  const range=r.width*.31, factor=Math.max(range,Math.hypot(dx,dy));
  touch.x=dx/factor;touch.z=-dy/factor;
  stick.firstElementChild.style.transform='translate('+touch.x*range+'px,'+(-touch.z*range)+'px)';
}
stick.onpointerdown=e=>{
  if(joystick!==null)return;
  joystick=e.pointerId;stick.setPointerCapture(joystick);steer(e);
};
stick.onpointermove=steer;
stick.onlostpointercapture=e=>{
  if(e.pointerId!==joystick)return;
  joystick=null;touch.x=touch.z=0;stick.firstElementChild.style.transform='';
};
el('fly').onclick=toggleFlight;
for(const [button,name] of [[el('jump'),'up'],[el('down'),'down']]){
  button.onpointerdown=e=>{
    button.setPointerCapture(e.pointerId);
    touch[name]=true;
    if(name==='up')camera.jump();
  };
  button.onlostpointercapture=()=>{touch[name]=false;};
}
let improve=null;
function frame(now){
  const dt=clamp((now-last)/1000,0,.1);
  if(mode==='menu'&&now-last<1000/24){requestAnimationFrame(frame);return;}
  last=now;
  if(improve&&mode!=='film'&&!blocked()){
    const before=renderer.height(camera.x,camera.z);
    improve();
    improve=null;
    const after=renderer.height(camera.x,camera.z);
    camera.y=!camera.fly&&Math.abs(camera.y-before-1.73)<.05?after+1.73:Math.max(camera.y,after+(camera.fly ? .93 : 1.73));
    document.body.classList.add('detailed');
  }
  if(!blocked()&&!document.hidden){
    if(mode==='film'){
      filmTime+=dt;camera.film(Math.min(filmTime,15));
      if(filmTime>=15)endFilm();
    }else if(mode==='play'){
      const x=key('KeyD')-key('KeyA')+touch.x,z=key('KeyW')-key('KeyS')+touch.z;
      const lift=Math.max(key('Space'),key('KeyE'),+touch.up)-Math.max(key('KeyQ'),+touch.down);
      const n=Math.max(1,Math.ceil(dt*90));
      for(let i=0;i<n;i++)camera.step(dt/n,x,z,lift,key('ShiftLeft')||key('ShiftRight')||Math.hypot(touch.x,touch.z)>.93);
    }else if(!reduce.matches)camera.time+=dt;
  }
  const near=mode==='play'&&camera.nearStone();
  if(near&&read.hidden)tip('');
  read.hidden=!near||blocked();
  renderer.draw(camera);
  requestAnimationFrame(frame);
}
function fail(err){
  console.error(err);
  document.body.classList.remove('live');
  if(panel.open)panel.close();
  if(ledger.open)ledger.close();
  setMode('menu');
  el('movie').hidden=true;
  el('enter').disabled=false;
  el('enter').querySelector('span').textContent='重新载入';
  el('enter').onclick=()=>location.reload();
  el('status').textContent=err.message==='WEBGL'?'此浏览器未开启 WebGL 2，请开启硬件加速或换用系统浏览器。':
    err.message==='DEFLATE'?'当前浏览器版本较旧，请用新版浏览器打开。':'场景加载中断，请检查网络并重试。';
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail(Error('Context lost'));});
try{
  renderer=await buildRenderer(canvas);
  camera=newCamera(renderer.height,renderer.groups);
  spawn();
  renderer.draw(camera);
  document.body.classList.add('live');
  el('enter').querySelector('span').textContent='进入世界';
  el('enter').disabled=el('movie').disabled=false;
  last=performance.now();requestAnimationFrame(frame);
  if(!navigator.connection?.saveData){
    renderer.refineCity().then(()=>document.body.classList.add('gardens')).catch(()=>{/* The distant city remains traversable. */});
    renderer.refine().then(apply=>{improve=apply;}).catch(()=>{/* The first level stays playable offline. */});
  }
}catch(err){fail(err);}

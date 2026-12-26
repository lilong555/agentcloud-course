import { W,H,clamp } from './geometry.js';

export const touchButtons={
  pause:[1197,66,51], switch:[1114,521,62], reload:[970,554,57], stick:[151,542,81],
};
// The host's 38 CSS-pixel sound button stays the same size as the canvas shrinks.
const inset=canvas=>canvas.clientWidth<450?128:0;
export function controls(canvas,state,sound) {
  const stop=new window.AbortController();
  const listen=(el,name,fn)=>el.addEventListener(name,fn,{signal:stop.signal});
  const pressed=new Set();
  const touchMode=()=>window.matchMedia('(pointer: coarse)').matches;
  let touch=touchMode(),mx=W/2,my=H/2,held=false,inside=false;
  let move,trigger,look,dx=0,dy=0;
  function point(e) {
    const r=canvas.getBoundingClientRect();
    const scale=Math.min(r.width/W,r.height/H);
    return {x:clamp(W/2+(e.clientX-r.left-r.width/2)/scale,0,W),
      y:clamp(H/2+(e.clientY-r.top-r.height/2)/scale,0,H)};
  }
  function clear() {
    held=false;inside=false;move=trigger=look=undefined;
    dx=0;dy=0;pressed.clear();
  }
  function pause() {
    clear();
    if(state.mode==='game')pressed.add('pause');
  }
  listen(canvas,'contextmenu',e=>e.preventDefault());
  listen(canvas,'pointerleave',()=>{inside=false;});
  listen(canvas,'pointerdown',e=>{
    if(state.mode==='done')return;
    sound.unlock();
    const p=point(e);
    touch=e.pointerType==='touch';
    if(state.mode!=='game'){
      if(e.isPrimary&&e.button===0)pressed.add('start');
      return;
    }
    if(e.button===0&&Math.hypot(p.x-1197,p.y-66)<(touch?53:34)){pause();return;}
    if(touch){
      canvas.setPointerCapture(e.pointerId);
      for(const key of ['switch','reload']){
        const [x,y,r]=touchButtons[key];
        if(Math.hypot(x-inset(canvas)-p.x,y-p.y)<=r){pressed.add(key);return;}
      }
      const [sx,sy,sr]=touchButtons.stick;
      if(!move&&Math.hypot(p.x-sx,p.y-sy)<=sr+49){
        move={id:e.pointerId,x:p.x,y:p.y,u:0,v:0};
      }else if(!trigger){
        trigger={id:e.pointerId,x:p.x,y:p.y};
        mx=p.x;my=p.y;pressed.add('shoot');
      }
      return;
    }
    if(e.button===2){
      look={id:e.pointerId,...p};mx=W/2;my=H/2;
      return;
    }
    if(e.button===0){mx=p.x;my=p.y;held=true;inside=true;pressed.add('shoot');}
  });
  listen(canvas,'pointermove',e=>{
    const p=point(e);
    if(move?.id===e.pointerId){
      const x=p.x-move.x,y=p.y-move.y,f=Math.max(95,Math.hypot(x,y));
      move.u=x/f;move.v=y/f;
    } else if(look?.id===e.pointerId){
      dx+=(p.x-look.x)*.0038;dy-=(p.y-look.y)*.0029;
      look.x=p.x;look.y=p.y;
    }else if(trigger?.id===e.pointerId||e.pointerType==='mouse'){
      if(e.pointerType==='mouse')touch=false;
      mx=p.x;my=p.y;
      inside=p.x>0&&p.x<W&&p.y>0&&p.y<H;
    }
  });
  function release(e){
    if(move?.id===e.pointerId)move=undefined;
    if(trigger?.id===e.pointerId){trigger=undefined;inside=false;}
    if(look?.id===e.pointerId)look=undefined;
    if(e.pointerType!=='touch')held=false;
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,release);
  listen(canvas,'keydown',e=>{
    sound.unlock();
    if(e.repeat)return;
    const key=e.key.toLowerCase();
    if(key==='p'||key==='escape'&&!canvas.ownerDocument.fullscreenElement){clear();pressed.add('pause');}
    if(['1','2','q'].includes(key)&&(key==='q'||+key-1!==state.gun))pressed.add('switch');
    if(key==='r')pressed.add('reload');
  });
  listen(canvas,'blur',clear);
  listen(window,'blur',pause);
  listen(canvas.ownerDocument,'visibilitychange',()=>{if(canvas.ownerDocument.hidden)pause();});
  return {
    take(dt,keyboard) {
      const down=k=>keyboard.keysDown.has(k)||keyboard.keysDown.has(k.toUpperCase());
      const horizontal=Number(down('ArrowRight'))-Number(down('ArrowLeft'));
      const vertical=Number(down('ArrowUp'))-Number(down('ArrowDown'));
      const keyFire=down(' ')||keyboard.keysPressed.has(' ');
      if(horizontal||vertical||keyFire){mx=W/2;my=H/2;}
      const overPause=Math.hypot(mx-1197,my-66)<50;
      const steer=(touch?trigger:inside)&&!look&&!overPause;
      const edge=steer?Math.sign(mx-W/2)*clamp((Math.abs(mx-W/2)-W*.37)/(W*.12),0,1):0;
      const tilt=steer?Math.sign(H/2-my)*clamp((Math.abs(my-H/2)-H*.38)/(H*.115),0,1):0;
      const result={touch,move,trigger, inset:inset(canvas), x:mx,y:my,
        start:pressed.has('start')||keyboard.keysPressed.has('Enter'),pause:pressed.has('pause'),
        side:Number(down('d'))-Number(down('a'))+(move?.u||0),
        forward:Number(down('w'))-Number(down('s'))-(move?.v||0),
        turn:dx+dt*(horizontal*1.93+edge*2.15),tilt:dy+dt*(vertical*1.25+tilt*.84),
        reload:pressed.has('reload'),switch:pressed.has('switch'),
        fire:pressed.has('shoot')||held||!!trigger||keyFire,
      };
      if(state.mode!=='game') {held=false;inside=false;}
      pressed.clear();dx=0;dy=0;
      return result;
    },
    dispose(){stop.abort();clear();},
  };
}

// Short, synthesized effects. The platform sound button controls the same master bus.
export function createSound(canvas){
  let audio, master, noise, observer;
  const button=canvas.ownerDocument.getElementById('sound');
  function sync(){
    if(master)master.gain.value=button?.getAttribute('aria-pressed')==='true'?0:.34;
  }
  function unlock(){
    if(!window.AudioContext)return;
    try{
      if(!audio){
        audio=new window.AudioContext();
        master=audio.createGain();master.connect(audio.destination);
        noise=audio.createBuffer(1,audio.sampleRate*.6,audio.sampleRate);
        const pcm=noise.getChannelData(0);
        for(let i=0;i<pcm.length;i++)pcm[i]=Math.random()*2-1;
        sync();
        if(button){
          observer=new window.MutationObserver(sync);
          observer.observe(button,{attributes:true,attributeFilter:['aria-pressed']});
        }
      }
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{ /* Muted browsers still support every action. */ }
  }
  function effect(type,from,to,duration,volume,offset=0) {
    if(!master||!master.gain.value||audio.state!=='running')return;
    const t=audio.currentTime+offset, envelope=audio.createGain();
    let source,filter;
    if(type==='noise'){
      source=audio.createBufferSource();source.buffer=noise;
      filter=audio.createBiquadFilter();filter.type='lowpass';
      filter.frequency.setValueAtTime(from,t);filter.frequency.exponentialRampToValueAtTime(to,t+duration);
      source.connect(filter).connect(envelope);
    }else{
      source=audio.createOscillator();source.type=type;
      source.frequency.setValueAtTime(from,t);source.frequency.exponentialRampToValueAtTime(to,t+duration);
      source.connect(envelope);
    }
    envelope.gain.setValueAtTime(.001,t);
    envelope.gain.exponentialRampToValueAtTime(volume,t+.004);
    envelope.gain.exponentialRampToValueAtTime(.001,t+duration);
    envelope.connect(master);
    source.onended=()=>{source.disconnect();filter?.disconnect();envelope.disconnect();};
    source.start(t);source.stop(t+duration);
  }
  function play(id){
    switch(id){
      case 'pulse':
        effect('noise',7500,290,.16,.68);effect('triangle',275,39,.18,.76);effect('sine',1350,165,.075,.19);break;
      case 'scatter':
        effect('noise',4600,65,.45,.98);effect('triangle',127,24,.3,1.05);effect('noise',6600,850,.07,.5,.21);break;
      case 'burst':
        effect('noise',3800,115,.36,.88);effect('sine',146,25,.29,.86);effect('triangle',1510,2350,.09,.24);break;
      case 'hurt':effect('noise',1350,110,.43,.93);effect('sawtooth',106,57,.19,.36);break;
      case 'enemy':effect('triangle',850,93,.23,.33);effect('noise',1650,75,.27,.43);break;
      case 'click':case 'reload':case 'swap':
        effect('noise',6400,420,.109,.6);effect('square',370,150,.061,.145,.05);break;
      case 'loss':effect('sawtooth',176,36,.7,.27);effect('noise',510,65,.55,.5);break;
      default:effect('triangle',225,1080,.29,.44);effect('noise',3000,250,.25,.28);
    }
  }
  return {unlock,play,dispose(){observer?.disconnect();audio?.close().catch(()=>{});}};
}

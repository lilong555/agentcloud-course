import { camera, W,H, clamp, angle, approach, sub, dot, unit, rand, TAU } from './geometry.js';
import { LIMIT, cover } from './arena.js';

export const arms=[
  { name:'脉冲步枪', short:'AR-7', capacity:26, reload:1.26, delay:.108, damage:29, pellets:1, spread:0 },
  { name:'熔核霰弹', short:'SG-2', capacity:7, reload:1.65, delay:.56, damage:18, pellets:9, spread:.105 },
];

const waves=[
  [['fly',0,-2,1.63],['bot',-3.2,4],['bot',3.6,5.4],['fly',7.2,5.9,3.4]],
  [['bot',0,2.1],['fly',-7.6,4.3,3.2],['fly',8.6,5.7,3.7],['bot',-12.4,7.8],['bot',12.6,8.5]],
  [['heavy',0,1.8],['fly',-7.8,6.8,4.1],['fly',7.4,7.1,3.2],['bot',-12.5,11.3],['bot',12.6,12.2]],
];
export const waveCount=waves.length;
export const total=waves.reduce((n,w)=>n+w.length,0);

export function wallDistance(origin,dir,max=90) {
  const [x,y,z]=origin,[dx,dy,dz]=dir;
  const ix=1/(dx||1e-9),iy=1/(dy||1e-9),iz=1/(dz||1e-9);
  let best=dy<0?Math.min(max,-y*iy):max;
  for(const a of cover) {
    const ax=(a.x0-x)*ix,bx=(a.x1-x)*ix,az=(a.z0-z)*iz,bz=(a.z1-z)*iz;
    const t0=-y*iy,t1=(a.h-y)*iy;
    const lo=Math.max(0,Math.min(ax,bx),Math.min(az,bz),Math.min(t0,t1));
    if(lo>=best)continue;
    if(lo<=Math.min(Math.max(ax,bx),Math.max(az,bz),Math.max(t0,t1)))best=lo;
  }
  return best;
}
function ball(o,d,x,y,z,r) {
  const delta=sub([x,y,z],o), t=dot(delta,d);
  if(t<0)return Infinity;
  const gap=r*r-dot(delta,delta)+t*t;
  return gap<0?Infinity:Math.max(0,t-Math.sqrt(gap));
}

export function targetAt(cam,enemies,px,py,assist=0) {
  const o=[cam.x,cam.y,cam.z],d=cam.ray(px,py);
  const limit=wallDistance(o,d);
  let nearest=limit, enemy, critical=false;
  for(const u of enemies){
    if(u.hp<=0)continue;
    const s=u.scale,drone=u.kind==='fly',x=u.x,y=u.y,z=u.z;
    const r=assist?Math.min(.52,assist*Math.hypot(x-o[0],z-o[2])):0;
    const torso=ball(o,d,x,y,z,(drone?.63:.72)*s+r);
    const head=drone?Infinity:ball(o,d,x,y+.45*s,z,.46*s+r);
    const legs=drone?Infinity:ball(o,d,x,y-.92*s,z,.54*s+r);
    const t=Math.min(torso,head,legs);
    if(t>=nearest)continue;
    const core=ball(o,d,x,y,z,(drone?.25:.26)*s+.23*r);
    critical=core<limit||head<limit;
    nearest=t;enemy=u;
  }
  return {enemy,critical,distance:nearest,dir:d};
}

function displace(entity,dx,dz,radius) {
  let x=clamp(entity.x+dx,-LIMIT+radius,LIMIT-radius);
  let z=clamp(entity.z+dz,-LIMIT+radius,LIMIT-radius);
  for(const a of cover){
    const u=x-clamp(x,a.x0,a.x1),v=z-clamp(z,a.z0,a.z1);
    const dist=u*u+v*v;
    if(dist>=radius*radius)continue;
    if(dist===0){x=entity.x;z=entity.z;continue;}
    const push=radius/Math.sqrt(dist)-1;
    x+=u*push;z+=v*push;
  }
  entity.x=x;entity.z=z;
}

// A clearance grid guides ground units around the same boxes that stop bullets.
function routeField(cx,cz,radius) {
  const side=29, idx=(x,z)=>(z+14)*side+x+14;
  const costs=new Int16Array(side*side).fill(32767);
  const queue=[];
  for(let z=-14;z<=14;z++)for(let x=-14;x<=14;x++){
    if(cover.some(a=>x>a.x0-radius&&x<a.x1+radius&&z>a.z0-radius&&z<a.z1+radius))costs[idx(x,z)]=-1;
    else if(Math.hypot(x-cx,z-cz)<1.65){queue.push([x,z]);costs[idx(x,z)]=0;}
  }
  for(let i=0;i<queue.length;i++){
    const [x,z]=queue[i];
    for(const [a,b] of [[x-1,z],[x+1,z],[x,z-1],[x,z+1]]) {
      if(Math.max(Math.abs(a),Math.abs(b))>14||costs[idx(a,b)]!==32767)continue;
      costs[idx(a,b)]=costs[idx(x,z)]+1;
      queue.push([a,b]);
    }
  }
  return (x,z)=>{
    let bx=cx,bz=cz,best=32767;
    for(let b=Math.round(z)-1;b<=Math.round(z)+1;b++)for(let a=Math.round(x)-1;a<=Math.round(x)+1;a++){
      if(Math.max(Math.abs(a),Math.abs(b))>14)continue;
      const cost=costs[idx(a,b)];
      if(cost<0)continue;
      const rank=cost+.19*Math.hypot(a-x,b-z);
      if(rank<best){best=rank;bx=a;bz=b;}
    }
    return Math.atan2(bx-x,bz-z);
  };
}

export function campaign({waves:count=waveCount,squad=0,troops='mixed'}={}) {
  return Array.from({length:count},(_,i)=>{
    const layout=waves[i===0?0:i===count-1?2:1];
    const positions=[...layout,['fly',-12,10.9],['fly',12.5,12.8]];
    // Keep the first opponent on the aiming line and additional units clear of cover.
    if(layout.length===5)positions[5]=['fly',3.3,3.4,4.9];
    return positions.slice(0,squad||layout.length).map(([unit,x,z,y],slot)=>{
      const kind=troops==='drones'?'fly':troops==='walkers'?'bot':
        count===1&&slot===1?'heavy':unit;
      return [kind,x,z,kind==='fly'?(i===0&&slot===0?1.63:y||3.5):undefined];
    });
  });
}

export function createMission(sdk,sound,reducedMotion=false,options={}) {
  const formations=campaign(options);
  const maxLife=options.armor??100;
  const threat=options.difficulty==='hard'?1.38:options.difficulty==='relaxed'?.65:1;
  const random=rand(855948);
  const player={x:0,y:1.72,z:-10.8,yaw:0,pitch:-.014,vx:0,vz:0,life:maxLife};
  const s={
    maxLife,mission:options.title||'赤砂前哨',sector:options.region==='glacier'?'极地雪谷':options.region==='nocturne'?'夜色基地':'沙海防区',
    waveCount:formations.length,total:formations.reduce((n,group)=>n+group.length,0),troops:options.troops||'mixed',
    mode:'title',player,t:0,time:0,wave:0,transition:0,enemies:[],shots:[],debris:[],items:[],labels:[],
    gun:0,ammo:arms.map(a=>a.capacity),reload:0,swap:0,cool:0,kick:0,flare:0,impact:0,critical:false,hit:0,hitFrom:0,
    score:0,streak:0,streakTime:0,kills:0,fired:0,hits:0,walk:0,run:0,shake:0,px:W/2,py:H/2,bonus:0,
    slow:reducedMotion,touch:false,
  };
  let nextShot=0, field, bigField, cell='',reported=-1;
  const newUnit=(kind,x,z,y,i)=>{
    const scale=kind==='heavy'?1.6:kind==='fly'?.87:.96;
    const max=kind==='heavy'?870:kind==='fly'?58:116;
    return {kind,x,z,y:y||1.665*scale,base:y||1.665*scale,scale,yaw:0,stride:0,step:0,hp:max,max,
      flash:0,shoot:0,charge:0,wait:2.15+i*.69,phase:random()*TAU,side:i%2?1:-1,age:0};
  };
  function startWave(){
    s.wave++;s.transition=0;
    if(s.wave>1){
      player.life=Math.min(maxLife,player.life+28);
      s.ammo=arms.map(a=>a.capacity); s.reload=0;
      sound.play('wave');
    }
    const flip=player.z>0&&s.wave>1?-1:1;
    s.enemies=formations[s.wave-1].map(([kind,x,z,y],i)=>{
      if(s.wave>1&&Math.hypot(player.x-x,player.z-z*flip)<6)z=12;
      const e=newUnit(kind,x,z*flip,y,i);
      e.yaw=Math.atan2(e.x-player.x,e.z-player.z);
      return e;
    });
    if(s.wave>1) {
      const e=s.enemies[0];
      player.yaw=Math.atan2(e.x-player.x,e.z-player.z);
      player.pitch=-.01;
      s.px=W/2;s.py=H/2;
    }
    s.waveStart=s.time;
  }
  function burst(x,y,z,n,color,energy){
    for(let i=0;i<n;i++){
      const life=.19+random()*.42;
      s.debris.push({x,y,z,vx:(random()-.5)*energy,vy:random()*energy*.69,vz:(random()-.5)*energy,life,max:life,color});
    }
    if(s.debris.length>150)s.debris.splice(0,s.debris.length-150);
  }
  function kill(e){
    s.kills++;s.streak=s.streakTime>0?s.streak+1:1;s.streakTime=3.3;
    const value=(e.kind==='heavy'?650:e.kind==='fly'?120:180)+25*(s.streak-1);
    s.score+=value;
    s.labels.push({x:e.x,y:e.y+.65,z:e.z,text:'+'+value,life:.87});
    burst(e.x,e.y,e.z,s.slow?6:30,'#ffe775',9);
    burst(e.x,e.y,e.z,s.slow?4:12,'#ff6744',5);
    s.shake=s.slow?0:.088;
    if(s.kills%3===0&&player.life<maxLife*.9&&!cover.some(a=>e.x>a.x0&&e.x<a.x1&&e.z>a.z0&&e.z<a.z1))
      s.items.push({x:e.x,z:e.z});
    sound.play('burst');
  }
  function damage(b) {
    if(s.hit>.27)return;
    player.life=Math.max(0,player.life-b.damage);
    s.hit=.42; s.hitFrom=Math.atan2(-b.vx,-b.vz);
    s.shake=s.slow?0:.14;
    sound.play('hurt');
    if(!player.life)finish(false);
  }
  function finish(win) {
    if(s.mode==='done')return;
    s.mode='done';s.win=win;
    sound.play(win?'win':'loss');
    sdk.gameOver({outcome:win?'win':'lose',score:s.score});
  }
  function reload(){
    const a=arms[s.gun];
    if(s.reload||s.swap||s.ammo[s.gun]===a.capacity)return;
    s.reload=a.reload;sound.play('reload');
  }
  function fire(){
    const weapon=arms[s.gun];
    if(s.ammo[s.gun]===0){reload();return;}
    const hits=new Map();
    for(let i=0;i<weapon.pellets;i++){
      const a=i*2.3999+s.time*.7,r=weapon.spread*Math.sqrt(i/weapon.pellets)*s.cam.focal;
      const px=s.px+Math.cos(a)*r,py=s.py+Math.sin(a)*r;
      const result=targetAt(s.cam,s.enemies,px,py,i?0:s.touch?.036:.009);
      const {enemy,critical,dir,distance}=result;
      if(!enemy){
        if(distance<32&&i<3)burst(player.x+dir[0]*distance,s.cam.y+dir[1]*distance,player.z+dir[2]*distance,3,'#ffcf87',3);
        continue;
      }
      if(!hits.has(enemy))hits.set(enemy,{amount:0,crit:false});
      const hit=hits.get(enemy);
      const factor=s.gun===1?clamp(1.32-distance*.055,.52,1.16):1;
      hit.amount+=Math.round(weapon.damage*factor*(critical?2:1));hit.crit||=critical;
    }
    s.fired++;s.ammo[s.gun]--;s.cool=!s.gun&&options.rate?1/options.rate:weapon.delay;s.kick=1;s.flare=.074;
    sound.play(s.gun?'scatter':'pulse');
    if(hits.size) {
      s.hits++;s.impact=.16;s.critical=false;
      for(const [e,hit] of hits){
        e.flash=.067;e.hp-=hit.amount;
        s.score+=hit.crit?25:10;
        s.critical||=hit.crit;
        if(e.hp<=0)kill(e);
        else burst(e.x,e.y,e.z,5,'#ffb555',5);
      }
    }
    if(!s.ammo[s.gun])reload();
  }

  function hostileFire(e){
    const heavy=e.kind==='heavy';
    const target=[player.x,1.25,player.z];
    const muzzle=[e.x,e.y,e.z];
    const d=unit(sub(target,muzzle));
    const angles=heavy?[-.17,0,.17]:[0];
    for(const a of angles){
      const v=heavy?10.8:e.kind==='fly'?8.6:9.6;
      s.shots.push({x:e.x,y:e.y,z:e.z,vx:v*(d[0]*Math.cos(a)+d[2]*Math.sin(a)),vy:v*d[1],
        vz:v*(d[2]*Math.cos(a)-d[0]*Math.sin(a)),size:heavy?1.54:1,damage:heavy?19:12,life:4});
    }
    e.shoot=.11;
    e.wait=(heavy?1.43:2.28)+random()*.89;
    if(s.time>nextShot){sound.play('enemy');nextShot=s.time+.16;}
  }
  function enemyStep(e,dt){
    const fly=e.kind==='fly', heavy=e.kind==='heavy';
    const dx=player.x-e.x,dz=player.z-e.z,dist=Math.hypot(dx,dz);
    const clear=wallDistance([e.x,e.y,e.z],[dx,(1.28-e.y),dz],1)>=.999;
    e.flash=Math.max(0,e.flash-dt);e.shoot=Math.max(0,e.shoot-dt);
    e.yaw=Math.atan2(-dx,-dz);e.age+=dt;
    e.wait=Math.max(0,e.wait-dt*threat);
    if(e.charge>0) {
      e.charge-=dt;
      if(e.charge<=0&&clear)hostileFire(e);
    }else if(e.wait<=0&&clear&&dist<21) e.charge=heavy?.94:.72;
    const dir=clear?Math.atan2(dx,dz):(heavy?bigField:field)(e.x,e.z);
    const stride=dist>(heavy?7:fly?8.4:6.3)||!clear?1:dist<3.2?-.76:.07;
    const side=(clear?Math.sin(e.age*1.6+e.phase)*.8:.02)*e.side;
    const deploying=s.wave===1&&fly&&e.base<2.5&&e.age<2.2;
    const pace=(e.charge>0?.16:1)*(fly?2.9:heavy?1.42:1.98)*(e.age<.72||deploying?0:1);
    let vx=(Math.sin(dir)*stride+Math.cos(dir)*side)*pace;
    let vz=(Math.cos(dir)*stride-Math.sin(dir)*side)*pace;
    for(const u of s.enemies){
      if(e===u||u.hp<=0)continue;
      const a=e.x-u.x,b=e.z-u.z,r=Math.hypot(a,b)||1;
      const force=Math.max(0,(e.scale+u.scale)*.91-r)*3.6/r;
      vx+=a*force;vz+=b*force;
    }
    if(fly){
      e.y=e.base+(deploying?.094:.225)*Math.sin(e.age*2.2+e.phase)*Math.min(1,e.age);
      if(e.base<2.6&&!deploying)e.base=Math.min(2.65,e.base+dt*.6);
      e.x=clamp(e.x+vx*dt,-13.8,13.8);
      e.z=clamp(e.z+vz*dt,-13.8,13.8);
    }else{
      displace(e,vx*dt,vz*dt,.59*e.scale);
      const moving=Math.min(1,Math.hypot(vx,vz));
      e.step+=dt*7.8*moving;
      e.stride=Math.sin(e.step)*moving;
      e.y=e.base+.052*Math.abs(e.stride);
    }
  }

  function updateCamera(){
    const shift=s.slow?0:s.run*Math.sin(s.walk*2)*.04;
    const pitch=player.pitch+(s.slow?0:s.kick*(s.gun?.026:.011)+s.shake*Math.sin(s.t*90)*.09);
    s.cam=camera(player.x,player.y+shift,player.z,player.yaw,pitch,710-s.run*29,s.slow?0:s.shake*Math.sin(s.t*61)*.052);
  }
  updateCamera();
  function tick(dt,input){
    if(s.mode!=='pause'&&s.mode!=='done')s.t+=dt;
    s.touch=input.touch;
    if(s.mode==='title'){
      const t=s.slow?0:s.t;
      s.cam=camera(.16*Math.sin(t*.37),1.35,-10.55,.015*Math.sin(t*.28),.084,700);
      if(input.start){
        s.mode='game';s.px=W/2;s.py=H/2;
        startWave();updateCamera();sound.play('start');
      }
      return;
    }
    if(s.mode==='done')return;
    if(input.pause||s.mode==='pause'&&input.start){
      s.mode=s.mode==='pause'?'game':'pause';
      return;
    }
    if(s.mode==='pause')return;
    s.time+=dt;
    for(const key of ['cool','swap','impact','flare','hit','streakTime','bonus','shake'])s[key]=Math.max(0,s[key]-dt);
    s.kick=approach(s.kick,0,16,dt);
    if(input.switch&&s.swap===0){
      s.gun=1-s.gun;s.swap=.28;s.reload=0;s.cool=Math.max(.22,s.cool);
      sound.play('swap');
    }
    if(input.reload||!s.ammo[s.gun])reload();
    if(s.reload>0){
      s.reload=Math.max(0,s.reload-dt);
      if(!s.reload){s.ammo[s.gun]=arms[s.gun].capacity;sound.play('click');}
    }
    s.px=input.x;s.py=input.y;
    player.yaw=angle(player.yaw+input.turn);
    player.pitch=clamp(player.pitch+input.tilt,-.51,.58);
    const sn=Math.sin(player.yaw),cs=Math.cos(player.yaw);
    const norm=5.62/Math.max(1,Math.hypot(input.forward,input.side));
    player.vx=approach(player.vx,(input.forward*sn+input.side*cs)*norm,14,dt);
    player.vz=approach(player.vz,(input.forward*cs-input.side*sn)*norm,14,dt);
    displace(player,player.vx*dt,player.vz*dt,.43);
    for(const e of s.enemies){
      const dx=player.x-e.x,dz=player.z-e.z,d=Math.hypot(dx,dz)||.001,r=.47+.69*e.scale;
      if(d<r)displace(player,dx*(r/d-1),dz*(r/d-1),.43);
    }
    s.run=clamp(Math.hypot(player.vx,player.vz)/5.62,0,1);
    s.walk+=dt*8*s.run;
    updateCamera();
    const key=Math.round(player.x)+':'+Math.round(player.z);
    if(key!==cell) {
      cell=key;field=routeField(player.x,player.z,.7);bigField=routeField(player.x,player.z,1.04);
    }
    if(input.fire&&s.cool<=0&&s.reload<=0&&s.swap<=0&&s.transition<=0)fire();
    s.enemies=s.enemies.filter(e=>e.hp>0);
    if(s.score!==reported&&s.score>0){
      sdk.score(s.score);reported=s.score;s.lastReport=s.time;
    } else if(s.lastReport!==undefined&&s.time-s.lastReport>.21) {
      // The host rate-limits telemetry. Flush the final total after a short burst.
      sdk.score(s.score);s.lastReport=undefined;
    }
    for(const e of s.enemies)enemyStep(e,dt);
    s.shots=s.shots.filter(b=>{
      b.life-=dt;
      if(b.life<=0||wallDistance([b.x,b.y,b.z],[b.vx,b.vy,b.vz],dt)<dt)return false;
      b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
      if(Math.abs(b.x)>15||Math.abs(b.z)>15)return false;
      if(b.y<2&&Math.hypot(b.x-player.x,b.z-player.z)<.52*b.size){
        damage(b);return false;
      }
      return true;
    });
    if(s.mode==='done')return;
    s.debris=s.debris.filter(d=>{
      d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;d.vy-=10*dt;d.life-=dt;
      return d.y>0&&d.life>0;
    });
    s.labels=s.labels.filter(a=>{a.life-=dt;a.y+=dt*1.14;return a.life>0;});
    s.items=s.items.filter(item=>{
      if(Math.hypot(player.x-item.x,player.z-item.z)>1.32||player.life>=maxLife)return true;
      player.life=Math.min(maxLife,player.life+34);
      sound.play('supply');s.bonus=.96;return false;
    });
    if(!s.enemies.length&&!s.transition) {
      s.shots=[];
      if(s.wave===s.waveCount){finish(true);return;}
      s.transition=2.5;
    }
    if(s.transition>0) {
      s.transition=Math.max(0,s.transition-dt);
      if(!s.transition)startWave();
    }
  }
  return {s,tick};
}

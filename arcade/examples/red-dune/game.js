import { W,H,pose,apply } from './src/geometry.js';
import { createMission,arms } from './src/combat.js';
import { makeRenderer } from './src/renderer.js';
import { world,paintSky } from './src/arena.js';
import { createModels } from './src/models.js';
import { controls,createSound } from './src/controls.js';
import { atmosphere,drawHUD,effects } from './src/hud.js';

function weaponPose(s) {
  const t=s.time, jog=s.slow?0:s.run, bob=Math.sin(s.walk)*jog;
  const kick=s.kick*(s.slow?.022:.052);
  const load=s.reload?Math.sin(Math.PI*s.reload/arms[s.gun].reload):0;
  const drop=Math.sin(Math.PI*s.swap/.28);
  const x=.205+.012*bob+.055*load;
  const y=-.287+.006*Math.sin(t*2)+.006*Math.cos(s.walk*2)*jog+kick*.28-.095*load-.29*drop;
  const yaw=-.137+(s.px-W/2)/W*.31-.15*load;
  const pitch=.104+(H/2-s.py)/H*.16+kick*1.8+.17*load;
  return pose(x,y,.181-kick,yaw,pitch,.03*bob-.49*load-.26*drop,.742);
}

export function createGame(sdk) {
  const settings = {"kind":"arena","title":"赤砂前哨","region":"canyon","troops":"mixed","waves":3,"squad":0,"armor":100,"rate":9,"difficulty":"normal"};
  const tuned = { ...settings, ...sdk.tuning };
  const {canvas,ctx}=sdk;
  const renderer=makeRenderer(canvas,tuned.region),sky=paintSky(canvas,tuned.region);
  const scene=world(tuned.region),models=createModels(),sound=createSound(canvas);
  const {s,tick}=createMission(sdk,sound,window.matchMedia('(prefers-reduced-motion: reduce)').matches,tuned);
  const input=controls(canvas,s,sound);
  let last={touch:false},cursor='',redraw=true,lastWidth=0,lastHeight=0;
  s.touch=window.matchMedia('(pointer: coarse)').matches;
  const skyline=[
    {kind:'heavy',x:2.54,y:2.48,z:-4.76,scale:1.49,yaw:.49,stride:.42},
    {kind:'fly',x:.16,y:3.42,z:-3.96,scale:.62,yaw:-.1},
    {kind:'fly',x:7.22,y:4.17,z:-1.52,scale:.56,yaw:.89},
  ];
  if(tuned.troops==='drones')skyline[0]={...skyline[0],kind:'fly',scale:1.95};
  if(tuned.troops==='walkers')for(const unit of skyline){unit.kind='bot';unit.y=unit.scale*1.66;}
  return {
    update(dt,keys){
      last=input.take(dt,keys);
      const before=s.mode;
      tick(dt,last);
      s.hover=last.x>=80&&last.x<=440&&last.y>470&&last.y<560;
      const next=s.mode==='game'?'none':'pointer';
      if(next!==cursor){canvas.style.cursor=next;cursor=next;}
      redraw=s.mode!=='pause'||before!==s.mode;
      renderer.measure(dt);
    },
    render(){
      if(!redraw&&lastWidth===canvas.width&&lastHeight===canvas.height)return;
      lastWidth=canvas.width;lastHeight=canvas.height;
      const title=s.mode==='title';
      const t=title&&!s.slow?s.t:s.time;
      const draw=renderer.begin(s.cam);
      draw.draw(scene);
      if(title){
        if(tuned.troops!=='walkers'){
          skyline[1].y=3.94+.08*Math.sin(t*1.8);
          skyline[2].y=4.17+.105*Math.cos(t*1.6);
        }
        for(const u of skyline)models.unit(draw,u,t);
      }else{
        for(const e of s.enemies)models.unit(draw,e,t);
        for(const f of s.items)models.pickup(draw,f.x,f.z,t);
        for(const b of s.shots)models.bullet(draw,b);
      }
      let muzzle;
      if(!title){
        const matrix=weaponPose(s),f=675;
        draw.foreground(f);models.gun(draw,s.gun,matrix);
        const [x,y,z]=apply(matrix,0,.018,1.066);
        muzzle=[W/2+x*f/z,H/2-y*f/z];
      }
      ctx.save();
      ctx.fillStyle='#183955';ctx.fillRect(0,0,W,H);
      sky(ctx,s.cam);
      draw.finish(ctx);
      atmosphere(ctx);
      if(tuned.region==='glacier'&&!s.slow){
        ctx.fillStyle='#ecfbffc4';
        for(let i=0;i<94;i++){
          const speed=32+(i%17)*5;
          const x=((i*439+Math.sin(i+t*.7)*28+t*16)%1320+1320)%1320-20,y=(i*107+t*speed)%H;
          ctx.fillRect(x,y,1+i%3,2+i%4);
        }
      }
      effects(ctx,s,muzzle,title?skyline:null);
      drawHUD(ctx,s,last);
      ctx.restore();
    },
    dispose(){input.dispose();renderer.dispose();sky.dispose();sound.dispose();canvas.style.cursor='';},
  };
}

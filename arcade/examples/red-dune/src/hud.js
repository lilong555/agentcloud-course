import { W,H,TAU,clamp,angle } from './geometry.js';
import { arms,wallDistance,targetAt } from './combat.js';
import { touchButtons } from './controls.js';

const cream='#fff2d6',blue='#66faf3',yellow='#ffb744',hot='#ff582b',navy='#0d192a',ink='#101c2c';
const textFont='"Noto Sans CJK SC","Microsoft YaHei","PingFang SC",sans-serif';
const tech='Impact,"Arial Black","DejaVu Sans",sans-serif';

function text(c,str,x,y,size,color=cream,weight=800,align='left',font=textFont) {
  c.font=weight+' '+size+'px '+font;c.textBaseline='middle';c.textAlign=align;c.fillStyle=color;
  c.fillText(str,x,y);
}
function poly(c,coords,fill,stroke,line=1){
  c.beginPath();
  for(let i=0;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
  c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=line;c.stroke();}
}
function panel(c,x,y,w,h,color,cut=12,border){
  poly(c,[x+cut,y,x+w,y,x+w,y+h-cut,x+w-cut,y+h,x,y+h,x,y+cut],color,border,2);
}
function disk(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=color;c.fill();
}
function circle(c,x,y,r,color,line=2,start=0,end=TAU){
  c.beginPath();c.arc(x,y,r,start,end);c.lineWidth=line;c.strokeStyle=color;c.stroke();
}
function rect(c,x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
function glow(c,x,y,r,color){
  if(!Number.isFinite(x+y+r)||r<.01)return;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');rect(c,x-r,y-r,r*2,r*2,g);
}
function chevrons(c,x,y,size,color){
  for(let i=0;i<2;i++){
    const u=x+i*.64*size;
    poly(c,[u,y-size*.51,u+size*.35,y-size*.51,u+size*.77,y,u+size*.35,y+size*.51,u,y+size*.51,u+size*.415,y],color);
  }
}
function stripe(c,x,y,w,h,n,color){
  for(let i=0;i<n;i++){
    const u=x+w*1.41*i;
    poly(c,[u,y+h,u+h*.41,y,u+h*.41+w,y,u+w,y+h],color);
  }
}

export function atmosphere(c){
  const vignette=c.createRadialGradient(636,350,230,640,360,790);
  vignette.addColorStop(0,'#15223a00');vignette.addColorStop(.7,'#15122a16');vignette.addColorStop(1,'#060b1a6b');
  rect(c,0,0,W,H,vignette);
}

function unitSignals(c,s,u,title=false){
  const cam=s.cam,[x,y,d]=cam.project(u.x,u.y,u.z),scale=u.scale;
  const dist=Math.hypot(u.x-cam.x,u.y-cam.y,u.z-cam.z);
  const delta=angle(Math.atan2(u.x-cam.x,u.z-cam.z)-cam.yaw);
  if(!title&&(d<=.2||x<16||x>W-16||y<0||y>H)){
    const a=delta>0?1:-1;
    const yy=clamp(H/2+(Math.abs(delta)-1.33)*122,138,545);
    const xx=a>0?W-26:26;
    poly(c,[xx,yy,xx-a*21,yy-13,xx-a*15,yy,xx-a*21,yy+13],u.charge>0?'#ffed5e':'#ff6532','#58212a',2);
    return;
  }
  if(d<.1)return;
  const dir=[(u.x-cam.x)/dist,(u.y-cam.y)/dist,(u.z-cam.z)/dist];
  if(wallDistance([cam.x,cam.y,cam.z],dir,dist)<dist-.38)return;
  const k=cam.focal*scale/d;
  const [ex,ey]=cam.project(u.x-.54*scale*Math.sin(u.yaw),u.y,u.z-.54*scale*Math.cos(u.yaw));
  const flying=u.kind==='fly';
  c.save();c.globalCompositeOperation='lighter';
  glow(c,ex,ey,Math.min(180,k*(u.charge>0?.8:.46)),u.charge>0?'#ff6219ea':'#ff2a1466');
  if(!flying)glow(c,ex,ey-k*.49,Math.min(75,.39*k),'#ff130d50');
  if(u.shoot>0){
    glow(c,ex,ey,1.17*k,'#ff990fba');disk(c,ex,ey,.22*k,'#fff6ba');
  }
  c.restore();
  if(title)return;
  const by=y-k*(flying?.72:1.05)-22;
  if(u.charge>0){
    const t=1-u.charge/(u.kind==='heavy'?.94:.72);
    circle(c,ex,ey,clamp(k*(.73-.3*t),17,72),'#fff09b',3,-Math.PI*.5,TAU*t-Math.PI*.5);
    if(by>13)text(c,'!',x,by-18,27,'#ffe457',950,'center',tech);
  }
  if(by<20)return;
  const width=clamp(k*.92,38,118);
  rect(c,x-width/2-2,by-2,width+4,10,'#2a1921cc');
  rect(c,x-width/2,by,width*u.hp/u.max,6,u.charge>0?'#ffdf53':'#ff5232');
  poly(c,[x-6,by+11,x+6,by+11,x,by+17],'#ff4b21');
}

export function effects(c,s,muzzle,titleUnits){
  if(titleUnits){for(const e of titleUnits)unitSignals(c,s,e,true);return;}
  for(const e of s.enemies)unitSignals(c,s,e);
  for(const b of s.shots){
    const [x,y,z]=s.cam.project(b.x,b.y,b.z);
    if(z<=.1||x<0||x>W||y<0||y>H)continue;
    const dir=[b.x-s.cam.x,b.y-s.cam.y,b.z-s.cam.z];
    if(wallDistance([s.cam.x,s.cam.y,s.cam.z],dir,1)<.995)continue;
    const k=clamp(70*b.size/z,3,34);
    glow(c,x,y,k*3.7,'#ff5d16dc');disk(c,x,y,k,'#ff5530');disk(c,x,y,k*.52,'#fffcb5');
  }
  for(const d of s.debris) {
    const [x,y,z]=s.cam.project(d.x,d.y,d.z);
    if(z<.25)continue;
    const k=clamp(49/z,2,10)*d.life/d.max;
    c.fillStyle=d.color;c.fillRect(x,y,k*1.45,k);
  }
  for(const item of s.items){
    const [x,y,z]=s.cam.project(item.x,1.3,item.z);
    if(z>0&&wallDistance([s.cam.x,s.cam.y,s.cam.z],[item.x-s.cam.x,1.3-s.cam.y,item.z-s.cam.z],1)>=1){
      disk(c,x,y,14,'#003545b0');rect(c,x-8,y-2,16,4,blue);rect(c,x-2,y-8,4,16,blue);
    }
  }
  if(s.flare&&muzzle){
    const [x,y]=muzzle;
    const color=s.gun?yellow:blue;
    c.save();c.globalCompositeOperation='lighter';c.globalAlpha=Math.min(1,s.flare*18);
    glow(c,x,y,s.gun?152:94,color+'cb');
    c.beginPath();c.moveTo(x,y);c.lineTo(s.px,s.py);c.strokeStyle=color;c.lineWidth=s.gun?5:2;c.stroke();
    c.translate(x,y);c.rotate(s.time*30);
    for(let i=0;i<9;i++){
      c.rotate(TAU/9);
      poly(c,[-8,7,6,8,0,(s.gun?58:32)*(i%2?1:1.8)],i%2?cream:color);
    }
    disk(c,0,0,13,'#fff6bc');c.restore();
  }
  for(const l of s.labels){
    const [x,y,z]=s.cam.project(l.x,l.y,l.z);
    if(z>0){c.save();c.globalAlpha=clamp(l.life*3,0,1);c.shadowColor=navy;c.shadowBlur=5;
      text(c,l.text,x,y,31,'#fdf49d',900,'center',tech);c.restore();}
  }
}

function title(c,s) {
  const bg=c.createLinearGradient(0,0,960,0);
  bg.addColorStop(0,'#0d1c2dfc');bg.addColorStop(.28,'#101e32de');bg.addColorStop(.61,'#141c309b');bg.addColorStop(1,'#16152b00');
  rect(c,0,0,W,H,bg);
  const shade=c.createLinearGradient(0,510,0,720);
  shade.addColorStop(0,'#08182a00');shade.addColorStop(1,'#071423f5');
  rect(c,0,510,W,210,shade);
  c.save();c.translate(78,118);
  stripe(c,0,-8,11,24,3,hot);
  text(c,'07  /  '+s.sector,64,3,24,'#ffdc9f',800);
  c.translate(-5,0);c.transform(1,0,-.112,1,18,0);
  const size=Math.min(124,532/Math.max(1,Array.from(s.mission).length));
  text(c,s.mission,4,148,size,'#0c1422',1000);
  text(c,s.mission,2,138,size,'#a43b23',1000);
  const titleInk=c.createLinearGradient(0,68,0,186);
  titleInk.addColorStop(0,'#fffcdd');titleInk.addColorStop(.56,'#ffe7b4');titleInk.addColorStop(1,'#ffb34f');
  text(c,s.mission,0,130,size,titleInk,1000);
  c.restore();
  text(c,s.sector==='沙海防区'?'D U N E    O U T P O S T':s.sector==='极地雪谷'?'P O L A R    W A T C H':'N I G H T    W A T C H',79,345,22,'#ff9552',900,'left',tech);
  rect(c,401,343,146,2,'#ff945382');
  stripe(c,552,337,7,14,3,'#ff9859');
  const objective=s.troops==='drones'?'架无人机':s.troops==='walkers'?'台步行机甲':'台敌机';
  text(c,'击退 '+s.waveCount+' 波进攻，消灭 '+s.total+' '+objective+'。',80,406,28,'#fff1d9',750);
  const hover=s.hover;
  panel(c,80,480,359,82,'#a73d27',18);
  panel(c,80,473,359,81,hover?'#ffda79':'#ffad3d',18);
  text(c,'进入战场',121,511,36,ink,950);
  chevrons(c,336+(hover?8:0),514,28,ink);
  if(!s.touch)text(c,'ENTER',464,515,21,'#f8e4be',750,'left',tech);
  const hints=s.touch?['左侧摇杆移动','按住目标开火','滑到边缘转向']:['WASD  移动','按住左键射击','移到边缘转向','Q  切枪','R  换弹'];
  let x=81;
  for(const a of hints){
    rect(c,x,628,4,25,'#ffa953');text(c,a,x+18,639,22,'#e6e8e1',700);
    x+=c.measureText(a).width+56;
  }
}

function reticle(c,s){
  const x=s.px,y=s.py,k=s.kick*(s.gun?16:6);
  const target=targetAt(s.cam,s.enemies,x,y,s.touch?.036:.009);
  const tone=target.enemy?'#ffcf40':'#faffff';
  c.save();c.translate(x,y);c.shadowBlur=3;c.shadowColor='#102337';
  const r=(s.gun?21:7)+k;
  for(let j=0;j<4;j++){
    c.rotate(Math.PI*.5);
    rect(c,-2,r,4,11,'#102337c9');rect(c,-1,r+1,2.5,9,tone);
  }
  if(s.gun)circle(c,0,0,r-2,tone,1.6);
  disk(c,0,0,3,tone);
  if(s.impact>0){
    c.rotate(Math.PI*.25);
    for(let j=0;j<4;j++){
      c.rotate(Math.PI*.5);
      rect(c,-2,11,4,13,s.critical?'#ff692b':'#fffbe6');
    }
  }
  if(s.reload)circle(c,0,0,28,blue,4,-Math.PI/2,TAU*(1-s.reload/arms[s.gun].reload)-Math.PI/2);
  c.restore();
}

function touch(c,input,s){
  const [sx,sy,radius]=touchButtons.stick;
  const move=input.move??{x:sx,y:sy,u:0,v:0};
  const {x,y,u,v}=move;
  disk(c,x,y,radius,'#0d202e61');circle(c,x,y,radius,'#fff5d4aa',3);
  disk(c,x+u*52,y+v*52,32,'#fff4da95');
  for(const k of ['switch','reload']){
    const [right,y,r]=touchButtons[k],x=right-input.inset;
    disk(c,x,y,r,'#0f2033ba');circle(c,x,y,r,'#feebc7aa',3);
    text(c,k==='switch'?'切枪':'换弹',x,y-2,29,cream,800,'center');
  }
  if(s.time<4&&!input.trigger) {
    panel(c,747,387,240,55,'#102034cb');
    text(c,'按住目标射击',866,413,27,cream,800,'center');
  }
}

function end(c,s) {
  const paused=s.mode==='pause';
  const col=paused?blue:s.win?yellow:'#ff7452';
  rect(c,0,0,W,H,'#060f20bd');
  panel(c,303,112,674,493,'#101e2ef6',28,'#54737c');
  stripe(c,356,169,12,22,3,col);
  text(c,s.sector+'  /  07',417,178,20,cream,800);
  text(c,paused?'战斗暂停':s.win?'前哨守住了':'防线失守',350,257,69,col,950);
  const accuracy=s.fired?Math.round(s.hits/s.fired*100):0;
  const labels=[['击毁',s.kills+' / '+s.total],['得分',s.score],['命中率',accuracy+'%']];
  for(let i=0;i<3;i++){
    const x=362+i*190;
    text(c,labels[i][0],x,348,20,'#b8ccd6',700);
    text(c,String(labels[i][1]),x,393,36,cream,900,'left',tech);
  }
  if(paused)text(c,s.touch?'左手移动，右手瞄准。按住目标开火。':'WASD 移动  ·  鼠标瞄准  ·  Q 切枪  ·  R 换弹',362,453,21,'#c9dbe1',600);
  panel(c,358,493,560,68,col,14);
  text(c,paused?'继续战斗':'再战一局',397,523,32,navy,950);
  chevrons(c,830,527,24,navy);
}

export function drawHUD(c,s,input){
  if(s.mode==='title'){title(c,s);return;}
  if(s.mode==='pause'||s.mode==='done'){end(c,s);return;}
  if(s.hit>0){
    const g=c.createRadialGradient(640,360,151,640,360,715);
    g.addColorStop(.1,'#fa1d1200');g.addColorStop(1,'rgba(255,35,18,'+Math.min(.69,s.hit*1.83)+')');
    rect(c,0,0,W,H,g);
    c.save();c.translate(640,360);c.rotate(s.hitFrom-s.cam.yaw);
    poly(c,[-47,-92,0,-112,47,-92,0,-100],'#ff4c34');c.restore();
  }
  const heavy=s.enemies.find(e=>e.kind==='heavy');
  panel(c,35,34,316,65,'#0c2036db');
  stripe(c,57,54,8,25,3,hot);
  text(c,'第 '+s.wave+' / '+s.waveCount+' 波',107,64,26,cream,850);
  rect(c,239,48,2,36,'#61717e');text(c,'余 '+s.enemies.length,260,64,24,blue,850);
  panel(c,939,34,186,65,'#0c2036db');
  text(c,String(s.score).padStart(5,'0'),1032,66,35,'#ffdb86',900,'center',tech);
  disk(c,1197,66,s.touch?46:31,'#0c2036db');
  for(const i of [-1,1])rect(c,1193+i*8,53,8,25,cream);
  if(heavy){
    panel(c,435,30,410,69,'#151c2ace',8);
    text(c,'重装首领',638,52,22,cream,800,'center');
    rect(c,466,76,348,8,'#542e35');rect(c,466,76,348*heavy.hp/heavy.max,8,'#ff6327');
  }
  if(s.streak>1&&s.streakTime>0&&!s.transition) {
    panel(c,966,111,160,43,'#231c24cb',10);text(c,s.streak+' 连破',1046,129,24,yellow,850,'center');
  }
  if(s.touch)touch(c,input,s);
  panel(c,36,629,275,62,'#0c1b31e8');
  const hp=s.player.life>30?blue:'#ff6342';
  rect(c,53,656,28,8,hp);rect(c,63,646,8,28,hp);
  text(c,String(s.player.life),91,660,30,cream,900,'left',tech);
  for(let i=0;i<10;i++)rect(c,170+i*12,649,9,22,i*s.maxLife/10<s.player.life?hp:'#45566b');
  const weapon=arms[s.gun];
  c.save();c.translate(-input.inset*.63,0);
  panel(c,794,627,306,65,'#0c1b31e8');
  text(c,s.reload?'装填中':weapon.name,817,658,22,s.reload?yellow:cream,800);
  text(c,String(s.ammo[s.gun]).padStart(2,'0'),957,659,36,s.ammo[s.gun]<5?yellow:blue,900,'left',tech);
  text(c,'/ '+weapon.capacity,1019,665,22,'#cad7d9',800,'left',tech);
  c.restore();
  if(s.transition){
    panel(c,378,225,524,138,'#0b1a2ae8',18);
    text(c,'防线稳固',640,269,45,blue,900,'center');
    text(c,'补给中   /   下一波 '+Math.ceil(s.transition)+' 秒',640,324,24,cream,700,'center');
  }else if(s.bonus)text(c,'装甲修复',640,566,28,blue,800,'center');
  else if(s.time<4&&!s.touch){
    panel(c,378,640,350,46,'#0a1929bd',9);text(c,'左键开火  ·  Q 切枪  ·  R 换弹',553,662,21,cream,650,'center');
  }
  reticle(c,s);
}

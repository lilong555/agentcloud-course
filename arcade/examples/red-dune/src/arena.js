import { Mesh, pose, rand, TAU, SAND, SHADOW, ROCK, LIGHT, METAL, DARK, W, H } from './geometry.js';

export const LIMIT = 14.7;
// These solids drive both collision and the visible casings.
export const cover = [
  [-4.8,-4.5,3.1,2.3,1.95], [4.85,-4.0,3.0,2.6,1.95],
  [-9.8,1.1,3.7,2.2,2.4], [9.6,1.8,3.5,2.6,2.4],
  [0.2,6.1,3.8,1.7,1.2], [-5.9,9.4,2.6,2.5,2.05], [6.3,9.1,2.8,2.3,2.05],
  [-10.0,-10.1,2.3,3.1,1.5], [10.25,-9.5,2.4,3.0,1.5],
].map(([x,z,w,d,h])=>({x,z,w,d,h,x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2}));

const steel=0x3c465b, graphite=0x202b3e, bone=0xf2dfbf, rust=0xbc5b35, orange=0xfa7434;
const teal=0x55f9ed, red=0xff532b;
const sides=[-1,1];

function yard(m){
  m.face([[-43,0,-43],[-43,0,43],[43,0,43],[43,0,-43]],0xebaa71,SAND);
  const rng=rand(429);
  for(let i=0;i<480;i++){
    const x=rng()*31-15.5,z=rng()*31-15.5,w=.018+rng()**3*.17;
    m.face([[x,.004,z],[x+w,.004,z+w*.5],[x+w*2,.004,z-.03],[x+.4*w,.004,z-w*.54]],
      [0xd58a58,0xf4c48c,0xba7855,0xd99761][i%4],DARK);
  }
  for(const s of sides){
    m.box(s*6.85,.022,0,.46,.035,30,steel,0,DARK);
    m.box(s*6.85,.043,0,.18,.02,30,graphite,0,DARK);
    for(let i=-7;i<=7;i++) {
      m.box(s*6.85,.056,i*2,.42,.01,.075,0xa4947d,0,DARK);
      m.box(s*2.05,.008,i*2,.08,.01,1.3,0xffdeb0,0,DARK);
    }
    for(let i=-4;i<=4;i++)m.box(s*2.35,.007,i*3.1,.38,.01,.075,0xe9c89b,0,DARK);
  }
  // Landing circles and worn markings in the centre.
  for(const r of [2.3,2.58]){
    for(let i=0;i<36;i++){
      if(i%9===0)continue;
      const a=i*TAU/36;
      m.part(pose(Math.sin(a)*r,.012,Math.cos(a)*r,a),()=>m.box(0,0,0,r*.162,.009,r===2.3?.05:.13,0xffd49c,0,DARK));
    }
  }
  for(const s of sides)m.part(pose(.48*s,.016,0,.46*s),()=>m.box(0,0,0,.17,.008,1.35,0xffd49c,0,DARK));
}

function shadow(m,x,z,w,d,h){
  const a=x-w/2,b=x+w/2,c=z-d/2,e=z+d/2,y=.018;
  const sx=h*.88,sz=h*.45;
  m.face([[a-sx,y,c-sz],[b-sx,y,c-sz],[b,y,c],[b,y,e],[a,y,e],[a-sx,y,e-sz]],0x986059,SHADOW);
  m.box(x,.024,z,w+.2,.012,d+.18,0x724c49,.13,DARK,true);
}

function container(m,b,i){
  const {x,z,w,d,h}=b;
  const shell=i%3===0?0x4b646d:i%3===1?0xd46b39:0xd7b585;
  shadow(m,x,z,w,d,h);
  m.part(pose(x,0,z),()=>{
    m.box(0,h/2,0,w,h,d,graphite,.13,METAL,true);
    m.box(0,h*.525,0,w-.1,h*.74,d+.025,shell,.065);
    m.box(0,h*.52,0,w+.025,h*.735,d-.15,shell,.08,METAL,true);
    m.box(0,h-.068,0,w+.05,.13,d+.05,0xc5b393,.18,METAL,true);
    for(const sign of sides){
      m.part(pose(0,0,sign*(d/2+.028),sign>0?Math.PI:0),()=>{
        m.box(0,h*.53,0,w-.54,h*.55,.05,0x2c3a47,.09);
        m.box(0,h*.54,-.035,w-.67,h*.46,.035,shell,.06);
        for(const t of sides){
          m.box(t*(w/2-.19),h/2,-.01,.21,h-.09,.098,steel,.04);
          m.box(t*(w/2-.19),h-.25,-.068,.135,.19,.04,0xffb448,.02);
          m.part(pose(.38*t,h*.52,-.063,0,0,.63*t),()=>m.box(0,0,0,.085,h*.48,.035,0xffce83));
        }
        m.box(0,h*.53,-.11,.46,.49,.08,graphite,.09);
        m.box(0,h*.53,-.16,.22,.105,.018,teal,0,LIGHT);
        m.box(0,.18,-.075,w-.72,.052,.035,0xdf9d5b);
      });
      for(let n=-2;n<=2;n++)m.box(sign*(w/2+.024),h/2,n*d*.135,.08,h*.71,.075,steel);
      for(const t of sides)m.box(w*.425*t,h/2,sign*d*.46,.19,h+.018,.21,steel,.04);
    }
    for(let j=-2;j<=2;j++)m.box(w*.127*j,h+.01,0,.08,.02,d-.34,0x654e40);
  });
}

function tower(m,x,z,height) {
  m.part(pose(x,0,z),()=>{
    m.tube([0,0,0],[0,height,0],.83,steel,6,METAL,.26);
    for(const s of sides) {
      m.tube([s*2.1,0,0],[0,height-.2,0],.19,0xcd7048,6);
      m.tube([0,height,0],[s*1.8,height+1.36,0],.125,graphite,5);
    }
    for(let j=0;j<5;j++)m.box(0,2+j*1.8,0,2.95-.36*j,.13,.78,steel);
    m.box(0,height,0,1.9,.38,1.1,orange,.1);
    m.box(0,height+.04,-.56,1.28,.12,.08,teal,0,LIGHT);
    m.tube([0,height,0],[0,height+3.4,0],.068,graphite,6);
    m.box(0,height+3.48,0,.14,.3,.14,red,0,LIGHT);
    m.box(0,height+1.3,0,4.7,.18,.45,0xc65437);
    m.box(0,height+1.5,0,3,.07,.18,bone);
  });
}

function wall(m,side) {
  const rng=rand(98+side);
  m.part(pose(0,0,0,side*Math.PI*.5),()=>{
    m.box(0,1,16.25,32.6,2.05,1.5,0x937363);
    m.box(0,2.04,16.2,32.6,.15,1.75,graphite);
    m.box(0,.43,15.46,32,.15,.08,rust);
    m.box(0,1.74,15.41,32,.08,.1,bone);
    for(let i=-7;i<=7;i++) {
      m.box(i*2.1,1.07,15.4,.14,2.16,.32,steel);
      if(!(i%2))m.box(i*2.1,2.25,15.5,.32,.17,.26,teal,.04,LIGHT);
      if(i%3===0) m.box(i*2.1,2.6,15.66,.13,1.2,.18,graphite);
    }
    m.box(0,3.05,15.69,30,.065,.1,steel);
    m.box(0,2.7,15.69,30,.04,.08,steel);
    // Airlock and its illuminated lintel.
    const offset=side===0?0:side===2?3:-2;
    m.part(pose(offset,0,0),()=>{
      m.box(0,2.55,17.1,8.45,5.2,3.72,0xe6bb88,.52);
      m.box(0,2.18,15.24,6.18,4.36,.8,graphite,.43);
      m.box(0,1.94,14.83,5.32,3.92,.18,steel,.25);
      for(let j=0;j<9;j++)m.box(0,.3+j*.43,14.72,4.82,.07,.04,graphite);
      m.box(0,2.25,14.72,.1,3.38,.06,graphite);
      m.box(0,4.1,14.76,3.62,.13,.09,teal,0,LIGHT);
      m.box(0,4.78,15.11,7.8,.28,.31,orange,.08);
      m.box(0,5.24,16.1,8.58,.21,2.45,steel,.06);
      for(const s of sides) {
        m.box(s*3.4,2.32,14.99,.46,4.65,.49,orange,.065);
        m.box(s*2.85,2.31,14.76,.09,2.3,.11,red,0,LIGHT);
        m.box(s*3.34,.45,14.62,1.12,.96,.7,graphite,.15);
        m.box(s*3.33,4.21,14.71,.31,.54,.2,bone);
      }
    });
    for(const s of sides){
      const x=s*10.8,z=18.9,h=4.4+rng()*3.2;
      m.box(x,h/2,z,6.35,h,4.8,rng()>.45?0xdda467:0xc85e3d,.24);
      m.box(x,h-.2,z,6.66,.28,5.1,steel);
      m.box(x,h-1.28,z-2.46,5.38,1.12,.25,graphite);
      for(let j=0;j<5;j++){
        m.box(x-2.07+1.04*j,h-1.28,z-2.61,.94,.88,.11,0x375c6c);
        m.box(x-2.07+1.04*j,h-1.06,z-2.677,.8,.055,.026,0x9ad3c9,0,LIGHT);
      }
      m.box(x,h+.41,z,2.64,.88,2.14,0xbdc4b8);
      for(let j=0;j<4;j++)m.box(x-.95+j*.22,h+.44,z-1.1,.075,.45,.05,steel);
      m.tube([x+s*1.45,h,z],[x+s*1.45,h+3.1,z],.067,graphite);
      m.tube([x+s*1.83,h,z],[x+s*1.83,h+1.77,z],.04,steel);
      for(let i=0;i<3;i++)m.tube([s*(5.3+i*.45),0,16.3],[s*(5.3+i*.45),3.7,16.3],.2,i===1?bone:steel);
    }
    tower(m,-7.3,20.2,10.5);
    for(const k of [0,1]){
      let last;
      for(let i=0;i<=16;i++){
        const t=i/16,pt=[-7.2+t*18,11.5-.65*k-3*t-3.6*Math.sin(Math.PI*t),19.8];
        if(last)m.tube(last,pt,.031,graphite,4);
        last=pt;
      }
    }
    for(const s of sides) {
      const x=5.2*s;
      m.tube([x,1,15.4],[x,5.94,15.4],.043,graphite,5);
      m.box(x,5.89,15.4,.1,.19,.1,red,0,LIGHT);
      m.face([[x,5.71,15.39],[x+1.43*s,5.71,15.4],[x+1.19*s,4.68,15.47],[x,4.51,15.38]],0xf14327,DARK);
      m.box(x+s*.66,5.18,15.32,1.08,.14,.07,0xffd488,0,LIGHT);
    }
  });
}

function canyon(m){
  const rng=rand(9312);
  for(let j=0;j<58;j++){
    const a=TAU*j/58,r=34+rng()*31;
    const x=r*Math.sin(a),z=r*Math.cos(a);
    const size=3.5+rng()*6;
    const h=6.7+Math.pow(rng(),1.5)*19;
    m.part(pose(x,-1,z,a),()=>{
      const shade=j%2===0?0xbc5331:0xa6432d;
      m.tube([0,-1,0],[0,h*.55,0],size*1.35,shade,8,ROCK,size*.83);
      m.tube([0,h*.53,0],[0,h,0],size*.805,0xcb5e36,8,ROCK,size*.59);
      m.tube([0,h-.05,0],[0,h+.6,0],size*.62,0xf79554,8,ROCK,size*.55);
      m.tube([size*.55,0,-1.7],[size*.55,h*.81,-1.7],size*.54,0xb24b30,7,ROCK,size*.31);
    });
  }
}

export function world(){
  const m=new Mesh();
  canyon(m); yard(m);
  for(let i=0;i<4;i++)wall(m,i);
  cover.forEach((b,i)=>container(m,b,i));
  return m.finish();
}

// A cylindrical panorama stays fixed to the world as the player turns.
export function paintSky(canvas) {
  const pano=canvas.ownerDocument.createElement('canvas');
  const width=4608,height=1220;
  pano.width=width;pano.height=height;
  const c=pano.getContext('2d'), r=rand(34671);
  const grad=c.createLinearGradient(0,0,0,850);
  for(const [p,col] of [[0,'#102544'],[.31,'#194c71'],[.52,'#42839b'],[.72,'#f8bd8f'],[.86,'#ffb369'],[1,'#d87953']])grad.addColorStop(p,col);
  c.fillStyle=grad;c.fillRect(0,0,width,height);
  for(let i=0;i<1500;i++){
    const x=r()*width,y=r()*570;
    c.globalAlpha=(1-y/620)*r();c.fillStyle='#fff7cf';c.fillRect(x,y,i%17===0?3:1.4,1.4);
  }
  c.globalAlpha=1;
  function planet(x,y,radius){
    c.save();
    c.translate(x,y);c.rotate(-.33);
    c.beginPath();c.arc(0,0,radius,0,TAU);c.clip();
    const g=c.createLinearGradient(0,-radius,0,radius);
    g.addColorStop(0,'#ffe2ac');g.addColorStop(.33,'#eb9e76');g.addColorStop(.78,'#b76669');g.addColorStop(1,'#82465b');
    c.fillStyle=g;c.fillRect(-radius,-radius,radius*2,radius*2);
    for(let i=0;i<55;i++){
      c.fillStyle=i%3?'#fbc39a40':'#8f5a6733';c.fillRect(-radius,r()*radius*2-radius,2*radius,1+r()*10);
    }
    const shade=c.createRadialGradient(-radius*.7,-radius*.7,0,-radius*.32,-radius*.4,radius*1.26);
    shade.addColorStop(0,'#fff5c673');shade.addColorStop(.79,'#ffe3af00');shade.addColorStop(1,'#91475e63');
    c.fillStyle=shade;c.fillRect(-radius,-radius,radius*2,radius*2);
    c.restore();
    c.save();c.translate(x,y);c.rotate(-.34);
    for(const [d,w,a] of [[1.69,2,.5],[1.63,9,.48],[1.53,4,.48],[1.49,1,.5]]){
      c.beginPath();c.ellipse(0,0,radius*d,radius*d*.15,0,-.94,Math.PI+.91);
      c.strokeStyle='rgba(255,233,188,'+a+')';c.lineWidth=w;c.stroke();
    }
    c.restore();
  }
  planet(width*.5+222,447,126);
  planet(width*.5-1570,457,87);
  for(let i=0;i<58;i++){
    const x=r()*width,y=470+r()*210;
    c.fillStyle=i%2?'#ffddbb60':'#ffce9e70';
    c.beginPath();c.moveTo(x,y);c.lineTo(x+57,y-5);c.lineTo(x+103,y-4);c.lineTo(x+178,y+2);c.lineTo(x-56,y+4);c.fill();
  }
  return (ctx,cam)=>{
    const scale=cam.focal/735, off=W*.5-(.5+cam.yaw/TAU%1)*width*scale;
    const y=H*.5+Math.tan(cam.pitch)*cam.focal-735*scale;
    for(const t of [-1,0,1])ctx.drawImage(pano,off+t*width*scale,y,width*scale+1,height*scale);
  };
}

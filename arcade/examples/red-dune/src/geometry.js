// X points right, Y up, Z into the picture. Matrices store three local axes and an origin.
export const PI = Math.PI;
export const TAU = 2 * PI;
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const approach = (x, goal, speed, dt) => mix(x, goal, 1 - Math.exp(-speed * dt));
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
export const rand = seed => () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
export const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
export const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
export const mul = (a, t) => [a[0]*t, a[1]*t, a[2]*t];
export const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
export function pose(x=0, y=0, z=0, yaw=0, pitch=0, roll=0, scale=1) {
  const s = Math.sin(yaw), c = Math.cos(yaw), v = Math.sin(pitch), u = Math.cos(pitch);
  const cr = Math.cos(roll) * scale, sr = Math.sin(roll) * scale;
  return [
    c*cr-s*v*sr, u*sr, -s*cr-c*v*sr, 0,
    -c*sr-s*v*cr, u*cr, s*sr-c*v*cr, 0,
    s*u*scale, v*scale, c*u*scale, 0, x, y, z, 1,
  ];
}
export const identity = pose();
export function apply(m,x,y,z,w=1) {
  return [m[0]*x+m[4]*y+m[8]*z+m[12]*w, m[1]*x+m[5]*y+m[9]*z+m[13]*w, m[2]*x+m[6]*y+m[10]*z+m[14]*w];
}
export function combine(a,b) {
  return [ ...apply(a,b[0],b[1],b[2],0),0, ...apply(a,b[4],b[5],b[6],0),0,
    ...apply(a,b[8],b[9],b[10],0),0, ...apply(a,b[12],b[13],b[14]),1 ];
}

export const W = 1280, H = 720;
export function camera(x,y,z,yaw,pitch,focal=715,roll=0) {
  const m = pose(x,y,z,yaw,pitch,roll);
  const view = [m[0],m[4],m[8],0,m[1],m[5],m[9],0,m[2],m[6],m[10],0,
    -m[0]*x-m[1]*y-m[2]*z,-m[4]*x-m[5]*y-m[6]*z,-m[8]*x-m[9]*y-m[10]*z,1];
  return { x,y,z,yaw,pitch,focal,view,m,
    project(px,py,pz) {
      const [a,b,d] = apply(view,px,py,pz);
      return [W/2+focal*a/d,H/2-focal*b/d,d];
    },
    ray(px,py) { return unit(apply(m,(px-W/2)/focal,(H/2-py)/focal,1,0)); },
  };
}

export const FLAT = 0, METAL = 1, SAND = 2, LIGHT = 3, ROCK = 4, SHADOW = 5, DARK = 6;
const rgb = c => [(c>>16)/255, (c>>8&255)/255, (c&255)/255];

// Flat faces carry their actual outward normal, including on the bevels.
export class Mesh {
  data = [];
  frame = identity;
  constructor(palette) { this.palette=palette; }
  part(matrix, fn) {
    const previous = this.frame;
    this.frame = combine(previous,matrix);
    fn();
    this.frame = previous;
    return this;
  }
  face(points, color, material=FLAT, interior) {
    const p = points.map(v => apply(this.frame,...v));
    let n = unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
    if (interior && dot(n,sub(p[0],apply(this.frame,...interior)))<0) n = mul(n,-1);
    const values = [...n,...rgb(this.palette?.get(color)??color),material];
    for (let i=2;i<p.length;i++) {
      this.data.push(...p[0],...values,...p[i-1],...values,...p[i],...values);
    }
    return this;
  }
  join(a,b,center,color,material=METAL,cap=true) {
    if (cap) {
      this.face(a,color,material,center);
      this.face(b,color,material,center);
    }
    for (let i=0;i<a.length;i++) {
      const j=(i+1)%a.length;
      this.face([a[i],b[i],b[j],a[j]],color,material,center);
    }
    return this;
  }
  // Bevel a rectangular cross-section in the X/Y or X/Z plane.
  box(x,y,z,w,h,d,color,cut=0,material=METAL,vertical=false) {
    const a=w/2,b=(vertical?d:h)/2,t=(vertical?h:d)/2;
    cut=Math.min(cut,a*.9,b*.9);
    const corners=cut?[[cut-a,-b],[a-cut,-b],[a,cut-b],[a,b-cut],[a-cut,b],[cut-a,b],[-a,b-cut],[-a,cut-b]]
      :[[-a,-b],[a,-b],[a,b],[-a,b]];
    const ring = k=>corners.map(([u,v])=>vertical?[x+u,y+k,z+v]:[x+u,y+v,z+k]);
    return this.join(ring(-t),ring(t),[x,y,z],color,material);
  }
  tube(a,b,r,color,sides=8,material=METAL,r2=r) {
    const axis=unit(sub(b,a));
    const u=unit(cross(axis,Math.abs(axis[1])<.95?[0,1,0]:[1,0,0]));
    const v=cross(axis,u);
    const ring = (center,radius)=>Array.from({length:sides},(_,i)=>{
      const t=(i+.5)*TAU/sides;
      return add(center,add(mul(u,Math.cos(t)*radius),mul(v,Math.sin(t)*radius)));
    });
    return this.join(ring(a,r),ring(b,r2),mul(add(a,b),.5),color,material);
  }
  disk(x,y,z,rx,rz,color,sides=12,material=SHADOW) {
    return this.face(Array.from({length:sides},(_,i)=>[x+rx*Math.sin(i*TAU/sides),y,z+rz*Math.cos(i*TAU/sides)]),color,material);
  }
  finish() {
    this.data = new Float32Array(this.data);
    return this;
  }
}

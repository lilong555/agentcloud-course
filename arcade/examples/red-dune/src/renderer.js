import { W,H,identity,combine,clamp,LIGHT,SAND,ROCK,SHADOW,DARK } from './geometry.js';

const vertex = `
  attribute vec3 vertex, normal, paint;
  attribute float finish;
  uniform mat4 model, view;
  uniform vec2 scale;
  uniform float flash;
  varying vec3 base, world;
  varying float kind, mist;
  void main() {
    vec4 point = model * vec4(vertex,1.);
    world = point.xyz;
    vec3 p = (view * point).xyz;
    vec3 n = normalize(mat3(model) * normal);
    vec3 v = normalize(-(p * mat3(view)));
    vec3 sun = normalize(vec3(.64,.72,.32));
    float diffuse = max(0., dot(n,sun));
    float sky = max(0.,n.y);
    float spec = pow(max(0.,dot(n,normalize(sun+v))),22.);
    float rim = pow(1.-abs(dot(n,v)),3.);
    vec3 light = vec3(.56,.60,.75) + vec3(.56,.43,.26)*diffuse + vec3(.14,.18,.18)*sky;
    vec3 c = paint*light;
    if(finish==1.) {
      c += vec3(.27,.20,.13)*spec + vec3(.21,.21,.20)*rim*(.45+diffuse);
      c += vec3(.12,.05,.025)*max(0., -n.y);
    }
    if(finish==2. || finish==5. || finish==6.) c = paint;
    if(finish==3.) c = paint*1.23;
    if(finish==4.) c *= clamp(.7+world.y*.05,.68,1.);
    base = mix(c, vec3(1.,.90,.70), flash);
    kind=finish;
    mist = smoothstep(12.,89.,length(p))*.84;
    gl_Position=vec4(p.xy*scale,p.z*1.0004-.066,p.z);
  }`;
const fragment = `
  precision highp float;
  uniform vec3 haze;
  varying vec3 base, world;
  varying float kind, mist;
  float hash(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  void main() {
    vec3 c=base;
    if(abs(kind-2.)<.1 || abs(kind-5.)<.1) {
      float n=noise(world.xz*.86);
      float dust=hash(floor(world.xz*24.));
      float longLines=sin(world.z*12.+world.x*1.7+n*4.);
      c*=.92+.12*n+.06*(dust-.5)+.018*longLines;
      vec2 lane=abs(abs(world.xz)-vec2(1.22,4.1));
      if(lane.x<.26 && world.z<12.) c*=.92+.05*step(.44,fract(world.z*3.6));
    } else if(abs(kind-4.)<.1) {
      c*=.94+.105*hash(vec2(floor(world.y*2.+world.x*.07+world.z*.02),.5));
    } else if(abs(kind-1.)<.1) {
      c+=.015*(hash(floor((world.xy+world.z)*72.))-.5);
    }
    gl_FragColor=vec4(mix(c,haze,mist),1.);
  }`;

function hardware(surface,haze) {
  const gl=surface.getContext('webgl',{alpha:true,antialias:true,depth:true,powerPreference:'high-performance',failIfMajorPerformanceCaveat:true});
  if(!gl) return null;
  // Some browsers accept accelerated contexts even for CPU-only GL drivers.
  // Avoid a second software rasterizer and its GPU readback in those sessions.
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  if(info&&/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))){
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  const program=gl.createProgram(), buffers=new Map();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
      const message=gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      gl.deleteProgram(program);
      throw new Error(message);
    }
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.uniform3fv(gl.getUniformLocation(program,'haze'),haze);
  const uniforms=Object.fromEntries(['model','view','scale','flash'].map(x=>[x,gl.getUniformLocation(program,x)]));
  const attribs=['vertex','normal','paint','finish'].map(name=>gl.getAttribLocation(program,name));
  for(const id of attribs) gl.enableVertexAttribArray(id);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0,0,0,0);
  return {
    begin(width,cam) {
      if(surface.width!==width) {
        surface.width=width;
        surface.height=Math.round(width*H/W);
        gl.viewport(0,0,surface.width,surface.height);
      }
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(uniforms.view,false,cam.view);
      gl.uniform2f(uniforms.scale,2*cam.focal/W,2*cam.focal/H);
    },
    foreground(focal) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(uniforms.view,false,identity);
      gl.uniform2f(uniforms.scale,2*focal/W,2*focal/H);
    },
    draw(mesh,matrix=identity,flash=0) {
      let buf=buffers.get(mesh);
      if(!buf) {
        buf=gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER,buf);
        gl.bufferData(gl.ARRAY_BUFFER,mesh.data,gl.STATIC_DRAW);
        buffers.set(mesh,buf);
      } else gl.bindBuffer(gl.ARRAY_BUFFER,buf);
      for(let i=0;i<4;i++) gl.vertexAttribPointer(attribs[i],i===3?1:3,gl.FLOAT,false,40,i*12);
      gl.uniformMatrix4fv(uniforms.model,false,matrix);
      gl.uniform1f(uniforms.flash,flash);
      gl.drawArrays(gl.TRIANGLES,0,mesh.data.length/10);
    },
    finish(ctx) { ctx.drawImage(surface,0,0,W,H); },
    lost:()=>gl.isContextLost(),
    dispose() {
      for(const buffer of buffers.values()) gl.deleteBuffer(buffer);
      buffers.clear();
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

// Fallback for browsers without WebGL. Rasterize the same triangles, clipping
// the near plane before interpolating reciprocal depth in screen space.
function software(element,haze) {
  const width=832, height=468;
  element.width=width; element.height=height;
  const ctx=element.getContext('2d'), image=ctx.createImageData(width,height);
  const pixels=new Uint32Array(image.data.buffer),depth=new Float32Array(width*height);
  const p=new Float64Array(12), clip=new Float64Array(12);
  const near=.034;
  let view,fl;
  function triangle(i,j,k,color) {
    const ax=clip[i],ay=clip[i+1],az=clip[i+2],bx=clip[j],by=clip[j+1],bz=clip[j+2],cx=clip[k],cy=clip[k+1],cz=clip[k+2];
    const minX=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),maxX=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)));
    const minY=Math.max(0,Math.ceil(Math.min(ay,by,cy))),maxY=Math.min(height-1,Math.floor(Math.max(ay,by,cy)));
    if(minX>maxX||minY>maxY)return;
    const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
    if(Math.abs(det)<.001)return;
    const dx=(by-cy)/det,dy=(cx-bx)/det,dx2=(cy-ay)/det,dy2=(ax-cx)/det;
    for(let y=minY;y<=maxY;y++) {
      let a=dx*(minX-cx)+dy*(y-cy),b=dx2*(minX-cx)+dy2*(y-cy),idx=y*width+minX;
      for(let x=minX;x<=maxX;x++,idx++,a+=dx,b+=dx2) {
        if(a<-.00001||b<-.00001||a+b>1.00001) continue;
        const d=cz+(az-cz)*a+(bz-cz)*b;
        if(d>=depth[idx]){depth[idx]=d;pixels[idx]=color;}
      }
    }
  }
  return {
    begin(_,cam) { view=cam.view; fl=cam.focal*width/W; pixels.fill(0); depth.fill(0); },
    foreground(focal) { view=identity; fl=focal*width/W; depth.fill(0); },
    draw(mesh,m=identity,flash=0) {
      const data=mesh.data,b=combine(view,m), invScale=1/Math.hypot(m[0],m[1],m[2]);
      for(let n=0;n<data.length;n+=30){
        for(let i=0;i<3;i++) {
          const t=n+i*10,x=data[t],y=data[t+1],z=data[t+2];
          p[i*3]=b[0]*x+b[4]*y+b[8]*z+b[12];
          p[i*3+1]=b[1]*x+b[5]*y+b[9]*z+b[13];
          p[i*3+2]=b[2]*x+b[6]*y+b[10]*z+b[14];
        }
        if(p[2]<near&&p[5]<near&&p[8]<near) continue;
        let count=0;
        for(let i=0,j=6;i<9;j=i,i+=3) {
          const zi=p[i+2],zj=p[j+2];
          if((zi>=near)!==(zj>=near)) {
            const f=(near-zj)/(zi-zj);
            clip[count++]=width*.5+fl*(p[j]+(p[i]-p[j])*f)/near;
            clip[count++]=height*.5-fl*(p[j+1]+(p[i+1]-p[j+1])*f)/near;
            clip[count++]=1/near;
          }
          if(zi<near)continue;
          clip[count++]=width*.5+fl*p[i]/zi;
          clip[count++]=height*.5-fl*p[i+1]/zi;
          clip[count++]=1/zi;
        }
        if(!count)continue;
        const nx=data[n+3],ny=data[n+4],nz=data[n+5],kind=data[n+9];
        const x=(m[0]*nx+m[4]*ny+m[8]*nz)*invScale;
        const y=(m[1]*nx+m[5]*ny+m[9]*nz)*invScale;
        const z=(m[2]*nx+m[6]*ny+m[10]*nz)*invScale;
        const brightness=Math.max(0,.63*x+.72*y+.32*z);
        const f=kind===LIGHT?1.25:kind===SAND||kind===SHADOW||kind===DARK?1:0;
        let fog=kind===SAND||kind===SHADOW?0:clamp(((p[2]+p[5]+p[8])/3-13)*.014,0,.76);
        if(kind===ROCK)fog=Math.max(fog,.09);
        const a=(1-flash)*(1-fog),b0=flash*(1-fog);
        const r=Math.min(255,255*(data[n+6]*(f||(.56+.56*brightness+.14*Math.max(0,y)))*a+b0+fog*haze[0]));
        const g=Math.min(255,255*(data[n+7]*(f||(.60+.43*brightness+.18*Math.max(0,y)))*a+b0*.9+fog*haze[1]));
        const bl=Math.min(255,255*(data[n+8]*(f||(.75+.26*brightness+.18*Math.max(0,y)))*a+b0*.7+fog*haze[2]));
        const color=0xff000000|(bl<<16)|(g<<8)|r;
        triangle(0,3,6,color);
        if(count===12)triangle(0,6,9,color);
      }
    },
    finish(c) { ctx.putImageData(image,0,0); c.drawImage(element,0,0,W,H); },
    lost:()=>false,dispose() {element.width=element.height=0;},
  };
}

export function makeRenderer(canvas,region) {
  const haze=region==='glacier'?[.72,.93,1]:region==='nocturne'?[.26,.21,.54]:[1,.68,.45];
  const makeSurface=()=>canvas.ownerDocument.createElement('canvas');
  let device;
  try { device=hardware(makeSurface(),haze); }
  catch { /* A browser may expose WebGL but reject its shaders. */ }
  let quality=1;
  let time=0,count=0;
  return {
    begin(cam) {
      if(!device||device.lost()) {device?.dispose();device=software(makeSurface(),haze);}
      const width=Math.round(clamp(canvas.width*quality,640,1536)/16)*16;
      device.begin(width,cam);
      return device;
    },
    measure(dt) {
      if(dt<=0)return;
      time+=dt;count++;
      if(time<1.5)return;
      const fps=count/time;
      if(fps<31) quality=Math.max(.52,quality-.16);
      if(fps>53) quality=Math.min(1,quality+.08);
      count=0;time=0;
    },
    dispose(){device?.dispose();device=null;},
  };
}

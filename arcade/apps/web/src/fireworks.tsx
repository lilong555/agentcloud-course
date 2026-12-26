import { useEffect, useRef } from 'react';

const palettes = [
  ['#fffade', '#ffe88b', '#ff9c60', '#ff7283'],
  ['#efffff', '#6cffe8', '#52c9ff', '#9a83ff'],
  ['#fff8e6', '#ffaad0', '#ff70ad', '#ff915f'],
];

// Each burst is evaluated at absolute time. Repainting after a dropped frame
// preserves launch speed, drag, gravity and expiry without a simulation catch-up.
function animate(canvas: HTMLCanvasElement, large: boolean) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const ctx = context;
  const portrait = canvas.clientWidth < 680;
  const originX = portrait ? .67 : .71;
  const shells = large ? [
    [.03, originX, .21, .155], [.38, .49, .33, .13], [.75, .87, .3, .14],
    [1.14, .59, .22, .155], [1.54, .76, .25, .18],
  ] : [[0, originX + (Math.random() - .5) * .25, .26, .083]];
  const waves = shells.map(([start, x, y, size], shell) => {
    const count = large ? 66 : 21;
    const palette = palettes[shell % 3];
    const sparks = Array.from({ length: count }, (_, i) => {
      const theta = Math.PI * 2 * i / count;
      const velocity = (i % 3 === 0 ? .41 : .85) + Math.random() * .35;
      const angle = theta + (Math.random() - .5) * .038;
      return {
        vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life: 1.03 + Math.random() * .84, hue: palette[i % 4],
        flash: Math.random() * 10,
      };
    });
    return { start, x, y, size, sparks, palette };
  });
  const resize = () => {
    const w = Math.min(1080, canvas.clientWidth);
    canvas.width = w;
    canvas.height = Math.round(w * canvas.clientHeight / Math.max(1, canvas.clientWidth));
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const started = performance.now();
  let frame: number;
  function draw(t: number) {
    const elapsed = (t - started) / 1000;
    const w = canvas.width, h = canvas.height;
    const sky = portrait ? Math.min(h, w * .87) : h;
    ctx.clearRect(0, 0, w, h);
    if (elapsed > (large ? 4 : 2.2)) return;
    const dot = (x: number, y: number, hue: string, a: number, size: number, height = size) => {
      if (a < .04) return;
      ctx.globalAlpha = Math.min(1, a);
      ctx.fillStyle = hue;
      ctx.fillRect(Math.round(x), Math.round(y), size, height);
    };
    for (const wave of waves) {
      const age = elapsed - wave.start;
      if (age < 0 || age > 2.45) continue;
      const flight = large ? .55 : .33;
      const x = w * wave.x, y = sky * wave.y;
      const radius = Math.min(w, sky) * wave.size;
      for (let i = 0; i < 24; i++) {
        const t = (age - i * .009) / flight;
        if (t < 0 || t >= 1) continue;
        dot(x + Math.sin(t * 8) * 3 + (1 - t) * radius * .22, y + (.62 * sky - y) * (1 - t) ** 1.6,
          i < 6 ? '#fff5b7' : '#ffb358', 1 - i / 24, i < 6 ? 3 : 2);
      }
      const since = age - flight;
      if (since < 0) continue;
      const bloom = ctx.createRadialGradient(x, y, 1, x, y, radius * 1.55);
      bloom.addColorStop(0, wave.palette[1]);
      bloom.addColorStop(.63, wave.palette[2] + '72');
      bloom.addColorStop(1, 'transparent');
      ctx.fillStyle = bloom;
      ctx.globalAlpha = .64 * Math.exp(-since * 1.85);
      ctx.fillRect(x - radius * 1.6, y - radius * 1.6, radius * 3.2, radius * 3.2);
      if (large && !portrait) {
        // Short, broken streaks reflect the changing light on the water.
        for (let k = 0; k < 74; k++) {
          const wavelet = wave.sparks[k % wave.sparks.length];
          const dx = wavelet.vx * radius * .27;
          const py = h * (.587 + k * .0031);
          dot(x + dx + Math.sin(t / 210 + k) * 5, py, wavelet.hue,
            (.55 - k / 155) * Math.max(0, 1 - since / 1.5), 3 + k % 13, 1.5);
        }
      }
      for (const spark of wave.sparks) {
        for (let k = 0; k < 10; k++) {
          const dt = since - k * .04;
          if (dt < 0 || dt > spark.life) continue;
          const dist = radius * (1 - Math.exp(-dt * 2.2));
          const px = x + dist * spark.vx + dt * 5;
          const py = y + dist * spark.vy + radius * .34 * dt * dt;
          const fade = (1 - (dt / spark.life) ** 2.4) * (1 - k / 10);
          const flicker = Math.sin(15 * dt + spark.flash);
          if (k === 0) dot(px - 2, py - 2, spark.hue, fade * .24, 7);
          dot(px, py, spark.hue, fade * (flicker > 0 ? 1 : .68), k > 4 ? 1 : 2);
          if (k === 0 && flicker > .82) {
            dot(px - 3, py + 1, spark.hue, fade, 9, 1);
            dot(px + 1, py - 3, spark.hue, fade, 1, 9);
            dot(px, py, '#fff7de', fade, 3);
          }
        }
      }
    }
    ctx.globalAlpha = 1;
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };
}

export function Fireworks({ large }: { large: boolean }) {
  const surface = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!surface.current) return;
    return animate(surface.current, large);
  }, [large]);
  return <canvas ref={surface} className="harbor-fireworks" aria-hidden="true" data-size={large ? 'festival' : 'spark'} />;
}

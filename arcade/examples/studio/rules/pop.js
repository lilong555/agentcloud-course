import { seconds } from './input.js';

export function pop(kit, { object, duration, appearMs, targetScore, pointsPerHit, missCost }) {
  const { W, H, ctx, sprite, burst, setStatus, setScore, end, ring } = kit;
  const radius = Math.min(W * 0.126, H * 0.1);
  const pads = Array.from({ length: 9 }, (_, i) => [
    W * (0.5 + ((i % 3) - 1) * 0.292),
    H * (0.53 + (Math.floor(i / 3) - 1) * 0.238),
  ]);
  let live = 4,
    score = 0,
    left = duration,
    elapsed = 0;
  function hide() {
    live = (live + 1 + Math.floor(Math.random() * 8)) % 9;
    elapsed = 0;
  }
  return {
    update(dt, { pointer: p }) {
      left -= dt;
      elapsed += dt;
      if (left <= 0) return end(false);
      const [x, y] = pads[live];
      if (p.clicked) {
        if (Math.hypot(p.x - x, p.y - y) <= radius) {
          score += pointsPerHit;
          setScore(score, x, y);
          if (score >= targetScore) return end(true);
          hide();
        } else {
          score = Math.max(0, score - missCost);
          setScore(score, p.x, p.y);
          burst(p.x, p.y, '#ff5572');
        }
      }
      if (elapsed * 1000 >= appearMs) hide();
      setStatus(score + ' / ' + targetScore + '    ' + seconds(left));
    },
    draw(t) {
      ctx.save();
      pads.forEach(([x, y], i) => {
        const r = radius * (0.98 + 0.023 * Math.sin(i + t * 3));
        ctx.fillStyle = '#0c1d3866';
        ctx.beginPath();
        ctx.ellipse(x, y + r * 0.14, r, r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = i === live ? '#70cd74' : '#236b65';
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.7, 0, 0.19, Math.PI * 1.94);
        ctx.lineTo(x, y);
        ctx.fill();
        if (i === live) {
          ring(x, y, r, '#fff8ad', 3);
          sprite(object, x, y - r * 0.07, r * (1.39 + 0.09 * Math.sin(t * 10)));
        }
      });
      ctx.restore();
    },
  };
}

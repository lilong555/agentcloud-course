import { seconds } from './input.js';

export function targets(kit, { points, object, duration, order, penalty }) {
  const { W, H, ctx, sprite, label, glow, ring, setScore, setStatus, burst, end } = kit;
  const size = Math.min(W, H) * 0.115;
  const lit = new Set();
  const visible = (i) => order !== 'relay' || i === lit.size;
  let left = duration,
    flash = 0;
  return {
    update(dt, input) {
      left -= dt;
      flash = Math.max(0, flash - dt);
      if (left <= 0) return end(false);
      const p = input.pointer;
      if (p.clicked) {
        let best = size * 0.67,
          index = -1;
        for (const [i, point] of points.entries()) {
          if (!visible(i)) continue;
          const d = Math.hypot(point.x - p.x, point.y - p.y);
          if (d < best) {
            index = i;
            best = d;
          }
        }
        if (index >= 0 && !lit.has(index) && (order === 'any' || index === lit.size)) {
          lit.add(index);
          setScore(lit.size, points[index].x, points[index].y);
          if (lit.size === points.length) return end(true);
        } else {
          flash = 0.28;
          left -= penalty;
          burst(p.x, p.y, '#ff856c', 6);
          if (left <= 0) return end(false);
        }
      }
      setStatus(lit.size + ' / ' + points.length + '   ·   ' + seconds(left));
    },
    draw(t) {
      for (const [i, { x, y }] of points.entries()) {
        if (!visible(i)) continue;
        const active = !lit.has(i) && (order === 'any' || i === lit.size);
        const color = lit.has(i) ? '#73ffdb' : flash ? '#ff9977' : '#ffde76';
        ctx.save();
        if (active || lit.has(i)) {
          glow(x, y, size, color, active ? 0.75 : 0.31);
          if (object === 'beacon') {
            ctx.save();
            ctx.translate(x, y - size * 0.22);
            ctx.rotate(Math.sin(t * 0.91 + i) * 0.29 - 0.17);
            const g = ctx.createLinearGradient(0, 0, size * 2, 0);
            g.addColorStop(0, '#fff78fa8');
            g.addColorStop(1, '#fff69900');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(size * 2, -size * 0.4);
            ctx.lineTo(size * 2, size * 0.4);
            ctx.fill();
            ctx.restore();
          }
        } else ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#102443ad';
        ctx.beginPath();
        ctx.ellipse(x, y + size * 0.38, size * 0.5, size * 0.103, 0, 0, Math.PI * 2);
        ctx.fill();
        sprite(object, x, y, size);
        if (active) {
          ring(x, y, size * (0.61 + 0.036 * Math.sin(t * 5)), color, 3);
          ring(x, y, size * 0.53, '#ffffffa6', 1.5);
        }
        const tagY = y + size * 0.51;
        glow(x, tagY, size * 0.33, '#0d1735', 1);
        label(
          lit.has(i) ? '✓' : String(i + 1),
          x,
          tagY,
          Math.max(14, size * 0.28),
          active || lit.has(i) ? color : '#d0e5fa',
        );
        ctx.restore();
      }
    },
  };
}

import { clamp, move, tap } from './input.js';

export function bricks(kit, { columns, rowsCount, lives, paddle, ballSpeed }) {
  const { W, H, ctx, burst, glow, setScore, setStatus, end } = kit;
  const pitch = (W * 0.9) / columns,
    step = (H * 0.34) / rowsCount;
  const radius = Math.min(Math.min(W, H) * 0.02, pitch * 0.23);
  const half = (W * paddle) / 200,
    deck = H * 0.878,
    wall = H * 0.135;
  const tiles = Array.from({ length: columns * rowsCount }, (_, i) => ({
    x: W * 0.05 + pitch * ((i % columns) + 0.5),
    y: H * 0.18 + step * (Math.floor(i / columns) + 0.5),
    w: pitch * 0.91,
    h: Math.min(H * 0.065, step * 0.84),
    row: Math.floor(i / columns),
    active: true,
  }));
  const speed = (H * ballSpeed) / 100;
  let score = 0,
    hp = lives,
    center = W * 0.5,
    launched = false;
  let x = center,
    y = deck - radius - 1,
    vx = 0,
    vy = 0;
  const trail = [];
  const colors = ['#fa6184', '#ffb044', '#62efd9', '#8d9bff', '#ef79df'];
  function rebound(index) {
    const slope = clamp(index, -1, 1) * 1.07;
    vx = speed * Math.sin(slope);
    vy = -speed * Math.cos(slope);
  }
  return {
    update(dt, input) {
      const p = input.pointer;
      if (p.clicked || p.down) center = p.x;
      center = clamp(center + dt * W * 0.96 * (move(input, 'ArrowRight') - move(input, 'ArrowLeft')), half, W - half);
      setStatus(score + ' / ' + tiles.length + '   ♥ ' + hp);
      if (!launched) {
        x = center;
        y = deck - radius - 1;
        if (!p.clicked && !tap(input, ' ')) return;
        launched = true;
        const gap = pitch * 0.045;
        const offset = columns % 2 === 0 ? Math.max(0, gap - radius * 0.65) : 0;
        const angle = Math.atan2(offset, Math.max(1, y - H * 0.52));
        rebound((center > W * 0.5 ? -1 : 1) * Math.max(0.12, angle / 1.07));
      }
      trail.unshift([x, y]);
      if (trail.length > 10) trail.pop();
      // Small substeps prevent the ball crossing a brick on a slow frame.
      const count = Math.max(1, Math.ceil((speed * dt) / (radius * 0.55)));
      for (let i = 0; i < count; i++) {
        const prevX = x,
          prevY = y;
        x += (vx * dt) / count;
        y += (vy * dt) / count;
        if (x < radius || x > W - radius) {
          x = clamp(x, radius, W - radius);
          vx = -vx;
        }
        if (y < wall + radius) {
          y = wall + radius;
          vy = Math.abs(vy);
        }
        if (vy > 0 && prevY <= deck - radius && y >= deck - radius && Math.abs(x - center) < half + radius) {
          y = deck - radius;
          rebound((x - center) / half);
          burst(x, deck, '#79faff', 4);
        }
        if (y > H + radius) {
          if (--hp === 0) return end(false);
          burst(x, H - 2, '#ff637b');
          launched = false;
          trail.length = 0;
          x = center;
          y = deck - radius - 1;
          return;
        }
        for (const tile of tiles) {
          if (!tile.active) continue;
          const a = tile.w / 2 + radius,
            b = tile.h / 2 + radius;
          if (Math.abs(x - tile.x) > a || Math.abs(y - tile.y) > b) continue;
          if (Math.abs(prevY - tile.y) >= b) {
            vy = -vy;
            y = prevY;
          } else {
            vx = -vx;
            x = prevX;
          }
          tile.active = false;
          setScore(++score, tile.x, tile.y);
          if (score === tiles.length) return end(true);
          break;
        }
      }
    },
    draw() {
      ctx.save();
      for (const tile of tiles) {
        if (!tile.active) continue;
        const { x, y, w, h } = tile;
        ctx.fillStyle = '#13174099';
        ctx.fillRect(x - w / 2, y - h / 2 + 4, w, h);
        ctx.fillStyle = colors[tile.row % colors.length];
        ctx.beginPath();
        ctx.roundRect(x - w / 2, y - h / 2, w, h, h * 0.22);
        ctx.fill();
        ctx.fillStyle = '#fff9';
        ctx.fillRect(x - w * 0.42, y - h * 0.36, w * 0.72, h * 0.14);
      }
      ctx.fillStyle = '#64efd9';
      ctx.beginPath();
      ctx.roundRect(center - half, deck, 2 * half, H * 0.025, H * 0.012);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(center - half * 0.8, deck, half * 1.6, H * 0.006);
      trail.forEach(([a, b], i) => {
        ctx.globalAlpha = (10 - i) * 0.048;
        ctx.beginPath();
        ctx.arc(a, b, radius * (1 - i * 0.07), 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      glow(x, y, radius * 3.6, '#ffbd58');
      ctx.fillStyle = '#fff8c9';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
  };
}

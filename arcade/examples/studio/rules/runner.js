import { clamp, tap } from './input.js';

export function runner(kit, { player, prize, hazard, goal, lives, interval }) {
  const { W, H, ctx, sprite, glow, setScore, setStatus, burst, end } = kit;
  const size = Math.min(W, H) * 0.108,
    x = W * 0.22,
    ground = H * 0.79;
  const obstacles = [];
  let y = ground,
    vy = 0,
    t = 0,
    next = 0.46,
    hp = lives,
    n = 0;
  function add() {
    obstacles.push({ at: next, hit: false, scored: false });
    next += interval;
  }
  function position(o) {
    return x + (o.at - t) * W * 0.53;
  }
  add();
  return {
    update(dt, input) {
      if (y >= ground && (tap(input, ' ') || input.pointer.clicked)) {
        vy = -H * 1.12;
        burst(x, ground + size * 0.38, '#ffdf88', 5);
      }
      t += dt;
      vy += H * 2.46 * dt;
      y = Math.min(ground, y + dt * vy);
      if (y === ground) vy = 0;
      if (next - t < 1.6) add();
      while (obstacles.length && position(obstacles[0]) < -size) obstacles.shift();
      for (const o of obstacles) {
        const a = position(o);
        if (!o.scored && Math.hypot(x - a, y - (ground - H * 0.23)) < size * 0.79) {
          o.scored = true;
          setScore(++n, a, y);
          if (n >= goal) return end(true);
        }
        if (!o.hit && Math.abs(x - a) < size * 0.6 && ground - y < size * 0.63) {
          o.hit = true;
          burst(a, ground, '#ff775d');
          if (--hp <= 0) return end(false);
        }
      }
      setStatus(n + ' / ' + goal + '   ♥ ' + hp);
    },
    draw(time) {
      ctx.save();
      ctx.fillStyle = '#0d2135e8';
      ctx.fillRect(0, ground + size * 0.42, W, H);
      ctx.fillStyle = '#96faac';
      ctx.fillRect(0, ground + size * 0.42, W, 6);
      ctx.fillStyle = '#2e5660';
      for (let i = 0; i <= 16; i++)
        ctx.fillRect((i / 16 - ((t * 0.53) % (1 / 16))) * W, ground + size * 0.6, W * 0.038, 5);
      for (const o of obstacles) {
        const a = position(o),
          b = ground - H * 0.23;
        if (!o.scored) {
          glow(a, b, size * 0.62, '#ffe66c');
          sprite(prize, a, b, size * 0.69, 0.14 * Math.sin(time * 5));
        }
        if (!o.hit) sprite(hazard, a, ground + size * 0.11, size * 0.72);
      }
      ctx.fillStyle = '#0b193873';
      ctx.beginPath();
      ctx.ellipse(x, ground + size * 0.39, size * 0.53, size * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      sprite(player, x, y - Math.abs(Math.sin(time * 13)) * 2, size, clamp(vy / H, -1, 1) * 0.21);
      ctx.restore();
    },
  };
}

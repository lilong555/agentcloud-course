import { clamp, move, seconds } from './input.js';

export function collector(kit, { player, prize, hazard, goal, lives, duration, speed, start, first }) {
  const { W, H, ctx, sprite, glow, setScore, setStatus, burst, end } = kit;
  const size = Math.min(W, H) * 0.09;
  let { x, y } = start,
    left = duration,
    hits = 0,
    safe = 0,
    t = 0,
    hp = lives,
    destination;
  const orbs = [first],
    hazards = [];
  let seed = 112358;
  function place() {
    for (let i = 0; i < 40; i++) {
      seed += 1;
      const o = { x: W * (0.09 + 0.82 * ((0.61803 * seed) % 1)), y: H * (0.19 + 0.65 * ((0.41421 * seed) % 1)) };
      if (Math.hypot(o.x - x, o.y - y) > size * 1.6 && orbs.every((p) => Math.hypot(p.x - o.x, p.y - o.y) > size)) {
        orbs.push(o);
        break;
      }
    }
  }
  for (let i = 1; i < Math.min(5, goal); i++) place();
  for (let i = 0; i < 3; i++) hazards.push({ x: W * (0.16 + 0.34 * i), y: H * (i % 2 ? 0.78 : 0.26), i });
  return {
    get position() {
      return { x, y };
    },
    get pickups() {
      return orbs.slice();
    },
    update(dt, input) {
      t += dt;
      left -= dt;
      safe -= dt;
      if (duration && left <= 0) return end(false);
      const p = input.pointer;
      let dx = move(input, 'ArrowRight') - move(input, 'ArrowLeft');
      let dy = move(input, 'ArrowDown') - move(input, 'ArrowUp');
      if (dx || dy) destination = undefined;
      if (p.clicked || p.down) destination = { x: p.x, y: p.y };
      if (destination) {
        dx = destination.x - x;
        dy = destination.y - y;
      }
      const f = (dt * speed) / Math.max(destination ? Math.max(dt * speed, 0.0001) : 1, Math.hypot(dx, dy));
      x = clamp(x + dx * f, size / 2, W - size / 2);
      y = clamp(y + dy * f, 0.116 * H + size / 2, H - size / 2);
      for (let i = orbs.length - 1; i >= 0; i--) {
        const o = orbs[i];
        if (Math.hypot(o.x - x, o.y - y) > size * 0.72) continue;
        orbs.splice(i, 1);
        setScore(++hits, o.x, o.y);
        if (hits >= goal) return end(true);
        if (orbs.length < goal - hits) place();
      }
      for (const o of hazards) {
        o.x = W * (0.16 + 0.34 * o.i + 0.118 * Math.sin(t * 1.08 + o.i));
        o.y = H * (0.55 + (o.i % 2 ? 0.27 : -0.27) * Math.cos(t * 0.79 + o.i * 0.17));
        if (safe <= 0 && t > 1 && Math.hypot(o.x - x, o.y - y) < size * 0.71) {
          burst(x, y, '#ff628a');
          hp--;
          safe = 1.6;
          if (hp <= 0) return end(false);
        }
      }
      setStatus(hits + ' / ' + goal + '   ♥ ' + hp + (duration ? '   ' + seconds(left) : ''));
    },
    draw(time) {
      for (const o of orbs) {
        glow(o.x, o.y, size * 0.7, '#7effec');
        sprite(prize, o.x, o.y + 3 * Math.sin(time * 2 + o.x), size * 0.75);
      }
      for (const o of hazards) sprite(hazard, o.x, o.y, size, Math.sin(time * 2 + o.i) * 0.18);
      if (ctx && safe > 0) {
        ctx.save();
        ctx.globalAlpha = 0.74 + 0.23 * Math.cos(time * 17);
        glow(x, y, size * 0.9, '#67fbff');
      }
      sprite(player, x, y, size * 1.16);
      if (ctx && safe > 0) ctx.restore();
    },
  };
}

import { clamp, move, seconds } from './input.js';

export function survival(kit, { player, prize, hazard, lives, duration, cadence }) {
  const { W, H, sprite, glow, setScore, setStatus, burst, end } = kit;
  const size = Math.min(W, H) * 0.094;
  let x = W * 0.5,
    y = H * 0.76,
    hp = lives,
    n = 0,
    t = 0,
    safe = 0,
    index = 0,
    next = 0.4;
  let items = [
    { x: W * 0.67, y: H * 0.76, reward: true, rate: 0 },
    { x: W * 0.28, y: H * 0.21, reward: false, rate: 0.19 },
  ];
  return {
    update(dt, input) {
      const p = input.pointer;
      let dx = move(input, 'ArrowRight') - move(input, 'ArrowLeft');
      let dy = move(input, 'ArrowDown') - move(input, 'ArrowUp');
      if (p.down || p.clicked) {
        dx = ((p.x - x) / W) * 4;
        dy = ((p.y - y) / H) * 4;
      }
      const step = (dt * 0.68) / Math.max(1, Math.hypot(dx, dy));
      x = clamp(x + dx * step * W, size / 2, W - size / 2);
      y = clamp(y + dy * step * H, H * 0.112 + size * 0.5, H - size / 2);
      t += dt;
      safe -= dt;
      if (t >= next) {
        index++;
        const reward = index % 4 === 2;
        const a = 0.085 + 0.83 * ((index * 0.618034) % 1);
        items.push({
          // Occasionally start a rock over the current lane. Its trajectory stays
          // straight and visible, so even the far edges require an evasive move.
          x: !reward && index % 5 === 0 ? x : a * W,
          y: -size,
          reward,
          rate: 0.27 + 0.055 * (index % 3) + (0.32 * t) / duration,
        });
        next += cadence * (1 - (0.45 * t) / duration);
      }
      for (const o of items) {
        o.y += dt * H * o.rate;
        if (Math.hypot(x - o.x, y - o.y) > size * 0.69) continue;
        if (o.reward) {
          setScore(++n, o.x, o.y);
          o.used = true;
        } else if (safe <= 0) {
          o.used = true;
          burst(x, y, '#ff7670');
          safe = 1.2;
          if (--hp <= 0) return end(false);
        }
      }
      items = items.filter((o) => !o.used && o.y < H + size);
      setStatus(seconds(duration - t) + '   ♥ ' + hp);
      if (t >= duration) return end(true);
    },
    draw(time) {
      for (const o of items) {
        if (o.reward) glow(o.x, o.y, size * 0.7, '#ffce4e');
        sprite(o.reward ? prize : hazard, o.x, o.y, size * (o.reward ? 0.74 : 1), time * (o.reward ? 0.33 : 1.14));
      }
      if (safe <= 0 || Math.floor(time * 10) % 2 === 0) sprite(player, x, y, size * 1.09);
    },
  };
}

import { clamp, move } from './input.js';

export function shooter(kit, { player, enemy, goal, lives, speed, cadence, motion, rate = 7 }) {
  const { W, H, ctx, sprite, glow, setScore, setStatus, burst, end } = kit;
  const size = Math.min(W * 0.12, H * 0.087);
  const y = H * 0.86;
  let x = W / 2,
    elapsed = 0,
    cool = 0,
    hits = 0,
    missed = 0,
    spawnAt = cadence,
    units = 1;
  let bullets = [],
    enemies = [{ home: W / 2, x: W / 2, y: H * 0.18, phase: 0 }];
  return {
    update(dt, input) {
      elapsed += dt;
      cool -= dt;
      x += W * 0.83 * dt * (move(input, 'ArrowRight') - move(input, 'ArrowLeft'));
      const p = input.pointer;
      if (p.down || p.clicked) x += clamp(p.x - x, -W * dt * 2, W * dt * 2);
      x = clamp(x, size * 0.53, W - size * 0.53);
      if (elapsed >= spawnAt) {
        const lane = 0.12 + 0.76 * ((units * 0.618033989) % 1);
        enemies.push({ home: lane * W, x: lane * W, y: -size * 0.5, phase: units++ });
        spawnAt += cadence;
      }
      if (cool <= 0 && (move(input, ' ') || p.down || p.clicked)) {
        cool = 1 / rate;
        bullets.push({ x, y: y - size * 0.44 });
      }
      const travel = dt * H * 1.71;
      for (const b of bullets) b.y -= travel;
      for (const e of enemies) {
        e.y += dt * speed;
        if (motion === 'sine' && e.phase > 0) e.x = e.home + W * 0.064 * Math.sin(elapsed * 2.1 + e.phase);
        // The bullet and enemy can pass each other between frames on narrow displays.
        const bullet = bullets.find(
          (b) =>
            !b.hit &&
            Math.abs(b.x - e.x) < size * 0.46 &&
            b.y < e.y + size * 0.57 &&
            b.y + travel > e.y - dt * speed - size * 0.57,
        );
        if (bullet) {
          bullet.hit = e.hit = true;
          setScore(++hits, e.x, e.y);
          if (hits >= goal) return end(true);
        } else if (e.y > H + size * 0.2) {
          e.hit = true;
          burst(e.x, H - 6, '#ff536a');
          missed++;
          if (missed >= lives) return end(false);
        }
      }
      bullets = bullets.filter((b) => !b.hit && b.y > -size);
      enemies = enemies.filter((e) => !e.hit);
      setStatus(hits + ' / ' + goal + '    ♥ ' + (lives - missed));
    },
    draw(t) {
      ctx.save();
      for (const b of bullets) {
        glow(b.x, b.y, size * 0.34, '#51faff');
        ctx.fillStyle = '#81ffff';
        ctx.fillRect(b.x - size * 0.044, b.y - size * 0.18, size * 0.088, size * 0.34);
        ctx.fillStyle = '#fff';
        ctx.fillRect(b.x - size * 0.02, b.y - size * 0.2, size * 0.04, size * 0.24);
      }
      for (const e of enemies) {
        glow(e.x, e.y, size * 0.73, '#f3296f', 0.46);
        sprite(enemy, e.x, e.y, size, (enemy === 'fighter' ? Math.PI : 0) + Math.sin(t * 4 + e.phase) * 0.1);
      }
      glow(x, y + size * 0.29, size * (0.55 + 0.06 * Math.cos(t * 19)), '#2acaff', 0.84);
      sprite(player, x, y, size * 1.1);
      ctx.restore();
    },
  };
}

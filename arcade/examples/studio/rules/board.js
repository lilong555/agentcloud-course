import { tap } from './input.js';

export function board(kit, { rows, player, prize, hazard }) {
  const { W, H, ctx, sprite, glow, setScore, setStatus, end } = kit;
  const width = rows[0].length,
    height = rows.length;
  const unit = Math.min((W * 0.88) / width, (H * 0.73) / height);
  const x0 = (W - width * unit) / 2,
    y0 = H * 0.55 - (height * unit) / 2;
  const map = rows.join('').split('');
  const count = map.filter((cell) => cell === '*').length;
  let score = 0,
    pos = map.indexOf('@'),
    jump = 0;
  const x = (i) => x0 + ((i % width) + 0.5) * unit;
  const y = (i) => y0 + (Math.floor(i / width) + 0.5) * unit;
  return {
    update(dt, input) {
      jump = Math.max(0, jump - dt);
      let dx = Number(tap(input, 'ArrowRight')) - Number(tap(input, 'ArrowLeft'));
      let dy = Number(tap(input, 'ArrowDown')) - Number(tap(input, 'ArrowUp'));
      const p = input.pointer;
      if (p.clicked) {
        dx = Math.floor((p.x - x0) / unit) - (pos % width);
        dy = Math.floor((p.y - y0) / unit) - Math.floor(pos / width);
      }
      const next = pos + dy * width + dx;
      if (
        Math.abs(dx) + Math.abs(dy) === 1 &&
        (pos % width) + dx >= 0 &&
        (pos % width) + dx < width &&
        next >= 0 &&
        next < map.length &&
        map[next] !== '#'
      ) {
        pos = next;
        jump = 0.17;
        if (map[pos] === '!') return end(false);
        if (map[pos] === '*') {
          map[pos] = '.';
          setScore(++score, x(pos), y(pos));
          if (score === count) return end(true);
        }
      }
      setStatus(score + ' / ' + count);
    },
    draw(t) {
      ctx.save();
      ctx.fillStyle = '#0b1e36de';
      ctx.beginPath();
      ctx.roundRect(x0 - 7, y0 - 7, width * unit + 14, height * unit + 19, 14);
      ctx.fill();
      for (let i = 0; i < map.length; i++) {
        const a = x(i),
          b = y(i),
          even = ((i % width) + Math.floor(i / width)) % 2 === 0;
        ctx.fillStyle = even ? '#83d49c' : '#67bd93';
        ctx.beginPath();
        ctx.roundRect(a - unit * 0.48, b - unit * 0.48, unit * 0.96, unit * 0.96, unit * 0.09);
        ctx.fill();
        ctx.fillStyle = '#caffe142';
        ctx.fillRect(a - unit * 0.37, b - unit * 0.39, unit * 0.74, unit * 0.038);
        if (map[i] === '*') {
          glow(a, b, unit * 0.42, '#ffea77');
          sprite(prize, a, b + unit * 0.025 * Math.sin(3 * t + i), unit * 0.68);
        }
        if (map[i] === '!') {
          ctx.fillStyle = '#594463';
          ctx.beginPath();
          ctx.ellipse(a, b, unit * 0.4, unit * 0.31, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#281f3f';
          ctx.beginPath();
          ctx.ellipse(a, b, unit * 0.33, unit * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
          if (hazard !== 'pit') sprite(hazard, a, b, unit * 0.62);
        }
        if (map[i] === '#') {
          ctx.fillStyle = '#324960';
          ctx.fillRect(a - unit * 0.44, b - unit * 0.44, unit * 0.88, unit * 0.88);
          ctx.fillStyle = '#7796a8';
          ctx.fillRect(a - unit * 0.4, b - unit * 0.46, unit * 0.8, unit * 0.69);
        }
      }
      sprite(player, x(pos), y(pos) - Math.sin((Math.PI * jump) / 0.17) * unit * 0.17, unit * 0.9);
      ctx.restore();
    },
  };
}

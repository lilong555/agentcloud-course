// Every round replays one more symbol. Only input during the repeat phase counts.
export function memory(kit, { points, sequence, beatMs }) {
  const { W, H, ctx, ring, glow, label, setStatus, setScore, burst, end } = kit;
  const colors = ['#42f5e0', '#ffbb43', '#fe6283', '#b38bff', '#7cdbff', '#b6ef72'];
  const r = Math.min((W * 0.405) / points.length, H * 0.151);
  let round = 1,
    cursor = 0,
    clock = -0.28,
    pressed = -1,
    pulse = 0;
  const beat = beatMs / 1000;
  const listening = () => clock >= round * beat;

  function symbol(i, size) {
    ctx.beginPath();
    if (i === 0) ctx.arc(0, 0, size, 0, Math.PI * 2);
    else {
      const count = [0, 3, 4, 10, 6, 16][i];
      for (let j = 0; j < count; j++) {
        const a = (j * 2 * Math.PI) / count;
        const d = size * (count >= 10 && j % 2 ? 0.52 : 1);
        ctx.lineTo(d * Math.sin(a), -d * Math.cos(a));
      }
      ctx.closePath();
    }
    ctx.stroke();
    ctx.fill();
  }
  return {
    update(dt, input) {
      clock += dt;
      pulse -= dt;
      setStatus('第 ' + round + ' / ' + sequence.length + ' 轮');
      if (!listening()) return;
      const p = input.pointer;
      const hit = points.findIndex(
        ({ x, y }, i) => input.keysPressed.has(String(i + 1)) || (p.clicked && Math.hypot(x - p.x, y - p.y) <= r * 1.2),
      );
      if (hit < 0) return;
      if (hit + 1 !== sequence[cursor]) {
        burst(points[hit].x, points[hit].y, '#ff4c59');
        return end(false);
      }
      pressed = hit;
      pulse = 0.17;
      cursor++;
      if (cursor < round) return;
      setScore(round, points[hit].x, points[hit].y);
      if (round === sequence.length) return end(true);
      round++;
      cursor = 0;
      clock = -0.55;
    },
    draw() {
      const active = listening();
      const index = Math.floor(clock / beat);
      const lit = pulse > 0 ? pressed : !active && index >= 0 && clock / beat - index < 0.72 ? sequence[index] - 1 : -1;
      const scale = Math.min(W, H);
      const message = active ? '轮到你了' : clock < -0.28 ? '正确！' : '记住顺序';
      label(message, W / 2, H * 0.26, scale * 0.057, active ? '#a0ffdb' : '#fff5cf');
      for (const [i, { x, y }] of points.entries()) {
        const on = lit === i;
        const c = colors[i];
        ctx.save();
        ctx.translate(x, y);
        glow(0, 0, r * (on ? 2.3 : 1.4), c, on ? 0.94 : 0.26);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = on ? c : '#080f26df';
        ctx.fill();
        ring(0, 0, r, on ? '#ffffff' : c, Math.max(2, r * (on ? 0.095 : 0.054)));
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, r * 0.08);
        ctx.strokeStyle = on ? '#071831' : c;
        ctx.fillStyle = on ? '#13234b' : c + '35';
        symbol(i, r * (on ? 0.63 : 0.49));
        label(i + 1, 0, r * 1.34, Math.max(12, r * 0.38), c);
        ctx.restore();
      }
      const step = Math.min((W * 0.76) / round, scale * 0.068);
      for (let i = 0; i < round; i++) {
        ctx.fillStyle = i < cursor ? '#89ffdb' : '#a9caff85';
        ctx.beginPath();
        ctx.arc(W / 2 + (i - (round - 1) / 2) * step, H * 0.895, step * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  };
}

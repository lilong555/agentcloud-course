export function lights(kit, { size, moves, initial, object }) {
  const { W, H, ctx, sprite, glow, setScore, setStatus, burst, end } = kit;
  const unit = Math.min(W * 0.88, H * 0.73) / size;
  const x0 = (W - size * unit) / 2,
    y0 = H * 0.55 - (size * unit) / 2;
  const cells = initial.slice(),
    heat = cells.map(() => 0);
  let left = moves;
  return {
    update(dt, { pointer: p }) {
      for (let i = 0; i < heat.length; i++) heat[i] = Math.max(0, heat[i] - dt * 4);
      const x = Math.floor((p.x - x0) / unit),
        y = Math.floor((p.y - y0) / unit);
      if (p.clicked && x >= 0 && x < size && y >= 0 && y < size) {
        const i = x + y * size;
        for (const j of [i, i - 1, i + 1, i - size, i + size]) {
          if (j < 0 || j >= cells.length || Math.abs((j % size) - x) > 1) continue;
          cells[j] = !cells[j];
          heat[j] = 1;
        }
        burst(p.x, p.y, '#ffcd57', 8);
        left--;
        const count = cells.filter(Boolean).length;
        setScore(count);
        if (count === cells.length) return end(true);
        if (!left) return end(false);
      }
      setStatus(left + ' 步');
    },
    draw(t) {
      ctx.save();
      ctx.lineWidth = 2;
      for (let i = 0; i < cells.length; i++) {
        const cx = x0 + unit * ((i % size) + 0.5),
          cy = y0 + unit * (Math.floor(i / size) + 0.5);
        ctx.fillStyle = cells[i] ? '#692446ba' : '#0d1632cf';
        ctx.strokeStyle = cells[i] ? '#ffb55b' : '#819cd06e';
        ctx.beginPath();
        ctx.roundRect(cx - unit * 0.456, cy - unit * 0.456, unit * 0.912, unit * 0.912, unit * 0.15);
        ctx.fill();
        ctx.stroke();
        if (cells[i]) glow(cx, cy, unit * 0.65, '#ffad47', 0.58);
        ctx.globalAlpha = cells[i] ? 1 : 0.29;
        sprite(object, cx, cy, unit * (0.65 + 0.1 * heat[i]), 0.06 * Math.sin(i + 1.8 * t));
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },
  };
}

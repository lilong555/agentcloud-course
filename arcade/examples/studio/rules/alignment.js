import { clamp, tap } from './input.js';

const names = { circle: '圆环', cross: '叉号', moon: '月亮', star: '星星', black: '黑棋', white: '白棋' };

export function alignment(kit, { size, connect, diagonals, firstMark, secondMark }) {
  const { W, H, ctx, sprite, label, setScore, setStatus, end } = kit;
  const unit = Math.min(W * 0.88, H * 0.7) / size;
  const left = (W - unit * size) / 2,
    top = H * 0.53 - (unit * size) / 2;
  const cells = Array(size * size).fill(null);
  const axes = [
    [1, 0],
    [0, 1],
  ];
  if (diagonals) axes.push([1, 1], [1, -1]);
  const center = Math.floor(size / 2);
  let moves = 0,
    x = center,
    y = center,
    cursor = false,
    last = -1,
    pulse = 0,
    tied = false;
  const current = () => (moves % 2 ? secondMark : firstMark);
  const inside = (col, row) => col >= 0 && col < size && row >= 0 && row < size;
  const status = () => setStatus(tied ? '平局 · 点按再来' : '轮到' + names[current()] + '  ·  ' + connect + ' 连');
  status();

  // Count both sides of the last placement, stopping at the edge or another mark.
  function ray(dx, dy) {
    let n = 0;
    for (
      let col = x + dx, row = y + dy;
      inside(col, row) && cells[row * size + col] === cells[last];
      col += dx, row += dy
    )
      n++;
    return n;
  }

  return {
    update(dt, input) {
      pulse = Math.max(0, pulse - dt * 5);
      const p = input.pointer;
      const place = tap(input, ' ') || tap(input, 'Enter');
      // A tied board stays visible until the players start a fresh round.
      if (tied) {
        if (!p.clicked && !place) return;
        cells.fill(null);
        moves = 0;
        last = -1;
        x = y = center;
        cursor = false;
        tied = false;
        setScore(0);
        status();
        return;
      }
      const dx = Number(tap(input, 'ArrowRight')) - Number(tap(input, 'ArrowLeft'));
      const dy = Number(tap(input, 'ArrowDown')) - Number(tap(input, 'ArrowUp'));
      if (dx || dy || place) {
        cursor = true;
        x = clamp(x + dx, 0, size - 1);
        y = clamp(y + dy, 0, size - 1);
      }
      if (p.clicked) {
        const col = Math.floor((p.x - left) / unit),
          row = Math.floor((p.y - top) / unit);
        if (!inside(col, row)) return;
        x = col;
        y = row;
        cursor = false;
      } else if (!place) return;
      const slot = y * size + x;
      if (cells[slot]) return;
      const mark = current();
      cells[slot] = mark;
      last = slot;
      pulse = 1;
      setScore(++moves, left + (x + 0.5) * unit, top + (y + 0.5) * unit);
      if (axes.some(([a, b]) => 1 + ray(a, b) + ray(-a, -b) >= connect)) return end(true, names[mark] + '获胜');
      tied = moves === cells.length;
      status();
    },
    draw(t) {
      ctx.save();
      for (let i = 0; i < cells.length; i++) {
        const cx = left + ((i % size) + 0.5) * unit,
          cy = top + (Math.floor(i / size) + 0.5) * unit;
        const selected = cursor && i === y * size + x;
        const recent = i === last;
        ctx.beginPath();
        ctx.roundRect(cx - 0.464 * unit, cy - 0.464 * unit, 0.928 * unit, 0.928 * unit, 0.14 * unit);
        ctx.fillStyle = selected ? '#2e516df5' : recent ? '#283d62f2' : '#0a172ded';
        ctx.fill();
        ctx.strokeStyle = selected ? '#fff4b1' : recent ? '#77f0ed' : '#b8ddff69';
        ctx.lineWidth = Math.max(1, unit * (selected ? 0.041 : 0.017));
        ctx.stroke();
        if (cells[i]) sprite(cells[i], cx, cy, unit * (0.72 + (recent && t ? 0.13 * pulse : 0)));
      }
      if (tied) label('平局 · 点击或按 Enter 再来', W / 2, H * 0.94, Math.min(W / 19, H / 24), '#fff4b1');
      ctx.restore();
    },
  };
}

import { tap } from './input.js';

export function trail(kit, { columns, rowsCount, stepMs, firstTurn, prize, goal, color }) {
  const { W, H, ctx, glow, sprite, setScore, setStatus, end } = kit;
  const unit = Math.min((W * 0.92) / columns, (H * 0.747) / rowsCount);
  const ox = (W - columns * unit) / 2;
  const oy = H * 0.53 - (rowsCount * unit) / 2;
  const tint = { mint: '#73faba', coral: '#ff967d', sky: '#70d9ff', gold: '#ffe25f' }[color];
  const dirs = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };
  const x = Math.floor(columns / 2),
    y = Math.floor(rowsCount / 2);
  const body = [
    [x, y],
    [x - 1, y],
    [x - 2, y],
  ];
  const centerX = (i) => ox + (i + 0.5) * unit;
  const centerY = (i) => oy + (i + 0.5) * unit;
  let food = [x, y + dirs[firstTurn][1] * 2];
  let heading = dirs.ArrowRight,
    planned = heading,
    moving = false;
  let elapsed = 0,
    score = 0,
    start;
  function turn(dir) {
    if (dir[0] * heading[0] + dir[1] * heading[1] === -1) return;
    planned = dir;
    moving = true;
  }
  function pickItem() {
    const parts = new Set(body.map(([x, y]) => x + columns * y));
    const open = [];
    for (let i = 0; i < columns * rowsCount; i++) if (!parts.has(i)) open.push(i);
    if (!open.length) return;
    const cell = open[Math.floor(Math.random() * open.length)];
    return [cell % columns, Math.floor(cell / columns)];
  }
  function advance() {
    heading = planned;
    const nx = body[0][0] + heading[0],
      ny = body[0][1] + heading[1];
    const eat = nx === food[0] && ny === food[1];
    const self = body.some(([a, b], i) => (eat || i < body.length - 1) && nx === a && ny === b);
    if (self || nx < 0 || nx >= columns || ny < 0 || ny >= rowsCount) {
      end(false);
      return false;
    }
    body.unshift([nx, ny]);
    if (eat) {
      setScore(++score, centerX(nx), centerY(ny));
      food = pickItem();
      if (score >= goal || !food) {
        food = undefined;
        end(true);
        return false;
      }
    } else body.pop();
    return true;
  }
  return {
    update(dt, input) {
      for (const [key, dir] of Object.entries(dirs)) if (tap(input, key)) turn(dir);
      const p = input.pointer;
      if (p.clicked) start = [p.x, p.y];
      if (start && p.down) {
        const dx = p.x - start[0],
          dy = p.y - start[1];
        if (Math.hypot(dx, dy) > Math.min(unit * 0.65, 18)) {
          turn(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
          start = [p.x, p.y];
        }
      }
      if (!p.down) start = undefined;
      if (moving) {
        elapsed += dt * 1000;
        while (elapsed >= stepMs) {
          elapsed -= stepMs;
          if (!advance()) return;
        }
      }
      setStatus(moving ? score + ' / ' + goal : '方向键或滑动开始');
    },
    draw(t) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(unit, unit);
      ctx.fillStyle = '#0c2237eb';
      ctx.strokeStyle = tint;
      ctx.lineWidth = 0.068;
      ctx.beginPath();
      ctx.roundRect(-0.15, -0.15, columns + 0.3, rowsCount + 0.3, 0.32);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#92c5ef10';
      for (let row = 0; row < rowsCount; row++)
        for (let col = row % 2; col < columns; col += 2) ctx.fillRect(col, row, 1, 1);
      for (let i = body.length - 1; i >= 0; i--) {
        const [bx, by] = body[i];
        ctx.fillStyle = i === 0 ? '#f5fff9' : tint;
        ctx.globalAlpha = 1 - (0.46 * i) / body.length;
        ctx.beginPath();
        ctx.roundRect(bx + 0.038, by + 0.038, 0.924, 0.924, i === 0 ? 0.27 : 0.15);
        ctx.fill();
      }
      ctx.translate(body[0][0] + 0.5, body[0][1] + 0.5);
      ctx.rotate(Math.atan2(heading[1], heading[0]));
      ctx.fillStyle = '#10254b';
      for (const sign of [-1, 1]) ctx.fillRect(0.09, 0.2 * sign - 0.08, 0.16, 0.16);
      ctx.restore();
      if (food) {
        const fx = centerX(food[0]),
          fy = centerY(food[1]);
        glow(fx, fy, unit * 1.29, '#ffae47');
        sprite(prize, fx, fy, unit * (0.95 + Math.sin(t * 4) * 0.075));
      }
    },
  };
}

// A new scene belongs to exactly one SDK instance. All coordinates use the design viewport.
import { scenery } from './world.js';
import { brush } from './art.js';

export function scene(sdk, options, make) {
  const { ctx, width: W, height: H } = sdk;
  const { glow, sprite: stamp, ring, label, box } = brush(ctx);
  function sprite(name, x, y, size, rotation) {
    if (name !== 'uploaded') return stamp(name, x, y, size, rotation);
    const image = sdk.images[options.targetId];
    const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale,
      height = image.naturalHeight * scale;
    ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
  }
  const world = scenery(sdk, options.world, options.look, options.artWorld === options.world ? options : {});
  const fields = sdk.tuning || {};
  if (Object.keys(fields).length || options.retuned) {
    const { kind, goal, lives, duration } = options;
    const dynamic = {
      targets:
        (options.order === 'any' ? '任意顺序点击' : options.order === 'relay' ? '追踪下一个目标' : '依次点击目标') +
        ' · 限时 ' +
        duration +
        ' 秒' +
        (options.penalty ? ' · 点错扣 ' + options.penalty + ' 秒' : ''),
      runner: '点击跳跃 · 收集 ' + goal + ' 个 · ' + lives + ' 次机会',
      collector:
        '点击或方向键移动 · ' + (duration ? duration + ' 秒内' : '') + '收集 ' + goal + ' 个 · ' + lives + ' 次机会',
      shooter: '按住拖动开火 · 击落 ' + goal + ' 架 · 漏掉 ' + lives + ' 架结束',
      survival: '移动躲避 · 坚持 ' + duration + ' 秒 · ' + lives + ' 次机会',
      board: '方向键或点按相邻格移动 · 收集 ' + goal + ' 个',
      trail: '滑动或方向键转向 · 收集 ' + goal + ' 个',
      bricks: '点击发球，拖动挡板 · 漏接 ' + lives + ' 次结束',
      pop: duration + ' 秒内得 ' + options.targetScore + ' 分 · 点中 +' + options.pointsPerHit + ' 分',
    };
    options.hint = dynamic[kind] || options.hint;
  }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = Math.min(W / 550, H / 428, 1.45);
  const font = 'system-ui, "Microsoft YaHei", sans-serif';
  let phase = 'title',
    score = 0,
    status = '',
    t = 0,
    pulse = 0,
    lastReport,
    lastSent = -1;
  let sparks = [];
  function burst(x, y, color = world.accent, count = 12) {
    if (calm || !Number.isFinite(x + y)) return;
    for (let i = 0; i < Math.min(36, count); i++) {
      const a = i * 2.4,
        v = 60 + Math.random() * 145;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 27, color, ttl: 0.3 + Math.random() * 0.36 });
    }
    if (sparks.length > 144) sparks = sparks.slice(-144);
  }
  function setScore(value, x, y) {
    if (phase !== 'play' || !Number.isFinite(value) || value === score) return;
    if (value > score) {
      sdk.sfx.play('coin');
      burst(x, y);
    } else sdk.sfx.play('hit');
    score = value;
    pulse = 0.21;
    if (t - lastSent >= 0.17) {
      sdk.score(score);
      lastSent = t;
      lastReport = undefined;
    } else lastReport = score;
  }
  let resultTitle = '';
  function end(won, title) {
    if (phase !== 'play') return;
    if (typeof title === 'string') resultTitle = title.slice(0, 30);
    phase = won === true || won === 'win' ? 'win' : 'lose';
    sdk.sfx.play(phase);
    sdk.gameOver({ outcome: phase, score });
  }
  function setStatus(value) {
    status = String(value ?? '').slice(0, 80);
  }
  const game = make({ W, H, ctx, sprite, glow, ring, label, setScore, setStatus, burst, end });
  const layer =
    game.decorate && options.artWorld === options.world ? sdk.canvas.ownerDocument.createElement('canvas') : null;
  let paint, opacity;
  if (layer) {
    layer.width = W;
    layer.height = H;
    const ctx = layer.getContext('2d');
    paint = { ctx, ...brush(ctx) };
  }

  function decoration() {
    const pen = paint.ctx;
    pen.clearRect(0, 0, W, H);
    pen.save();
    game.decorate(paint, calm ? 0 : t);
    pen.restore();
    // A generated full-screen fill would hide the original scenery. Sample the corners once.
    if (opacity === undefined) {
      const covered = [
        [0, 0],
        [W - 1, 0],
        [0, H - 1],
        [W - 1, H - 1],
      ].filter(([x, y]) => pen.getImageData(x, y, 1, 1).data[3] > 200);
      opacity = covered.length >= 3 && (options.world !== 'plain' || options.look !== 'classic') ? 0.33 : 1;
    }
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  function fit(str, width, size, color, x, y, align = 'center') {
    ctx.font = '850 ' + size + 'px ' + font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y, width);
  }
  // The cover uses the actual level actors. Keep its title, controls and button clear of the artwork.
  function poster({ player, object, prize, enemy, pads, firstMark, secondMark }) {
    const wide = W >= H * 1.26;
    const accent = world.accent;
    const unit = wide ? Math.min(W / 825, H / 400) : Math.min(W / 448, H / 566);
    const x = W * (wide ? 0.294 : 0.5);
    const y = H * (wide ? 0.34 : 0.155);
    const w = W * (wide ? 0.5 : 0.88);
    const scale = Math.min(w / (Array.from(options.title).length + 0.25), unit * 74);
    const clock = calm ? 0 : t;
    const bob = Math.sin(clock * 2.6);
    ctx.save();
    const shade = ctx.createLinearGradient(0, 0, wide ? W : 0, wide ? 0 : H);
    shade.addColorStop(0, '#04082398');
    shade.addColorStop(wide ? 0.51 : 0.35, '#09153661');
    shade.addColorStop(wide ? 0.72 : 0.51, '#0c123300');
    shade.addColorStop(1, wide ? '#0a092014' : '#030924df');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
    const d = wide ? Math.min(W * 0.275, H * 0.54) : Math.min(W * 0.47, H * 0.302);
    ctx.save();
    ctx.translate(W * (wide ? 0.76 : 0.5), H * (wide ? 0.51 : 0.564) + d * 0.018 * bob);
    const main = player || object || prize;
    const side = player && (prize || enemy);
    glow(0, 0, d * 0.98, accent, 0.48);
    if (firstMark && secondMark) {
      ctx.rotate(-0.09);
      for (let i = 0; i < 9; i++) {
        const cx = ((i % 3) - 1) * d * 0.345;
        const cy = (Math.floor(i / 3) - 1) * d * 0.345;
        box(cx - 0.16 * d, cy - 0.16 * d, 0.32 * d, 0.32 * d, 0.053 * d, '#122442ee', '#abdbff75');
        if (i % 4 === 0 || i === 1 || i === 5) sprite(i % 4 === 0 ? firstMark : secondMark, cx, cy, 0.264 * d);
      }
    } else if (pads) {
      const colors = ['#42f5e0', '#ffbb43', '#fe6283', '#b38bff', '#7cdbff', '#b6ef72'];
      for (let i = 0; i < pads; i++) {
        const a = (i / pads) * Math.PI * 2 - Math.PI / 2 + 0.11 * bob;
        const px = Math.cos(a) * d * 0.46,
          py = Math.sin(a) * d * 0.46;
        glow(px, py, d * 0.34, colors[i]);
        ring(px, py, d * 0.143, colors[i], d * 0.034);
        sprite(['star', 'planet', 'gem', 'pearl', 'coin', 'cloud'][i], px, py, d * 0.22, a * 0.08);
      }
    } else if (options.kind === 'bricks') {
      const cw = (d * 1.04) / options.columns,
        rh = (d * 0.44) / options.rowsCount;
      for (let row = 0; row < options.rowsCount; row++)
        for (let col = 0; col < options.columns; col++) {
          const x = (col - options.columns / 2) * cw,
            y = row * rh - d * 0.4;
          box(
            x,
            y,
            cw * 0.92,
            rh * 0.82,
            Math.min(cw, rh) * 0.15,
            ['#ff628a', '#ffcc5d', '#7cffe3', '#8d9bff', '#ef79df'][row % 5],
            '#ffffff99',
          );
          box(x + cw * 0.04, y + rh * 0.07, cw * 0.65, rh * 0.14, rh * 0.05, '#fffa');
        }
      glow(0, d * 0.18, d * 0.32, accent);
      ring(0, d * 0.18, d * 0.067, '#fff', d * 0.059);
      box(-d * 0.32, d * 0.37, d * 0.64, d * 0.086, d * 0.04, accent, '#fff');
    } else if (main) {
      if (main === 'beacon') {
        ctx.save();
        ctx.translate(0, -0.234 * d);
        ctx.rotate(-0.16 + 0.28 * Math.sin(clock));
        for (const sign of [1, -1]) {
          ctx.scale(sign, 1);
          const light = ctx.createLinearGradient(0, 0, 1.7 * d, 0);
          light.addColorStop(0, '#fffde1ed');
          light.addColorStop(1, '#ffca6600');
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(1.7 * d, -0.43 * d);
          ctx.lineTo(1.7 * d, 0.43 * d);
          ctx.fillStyle = light;
          ctx.fill();
        }
        ctx.restore();
      }
      if (main === 'lantern') {
        for (const sign of [-1, 1]) {
          const x = sign * d * 0.56;
          ctx.fillStyle = '#ffcf74ba';
          ctx.fillRect(x - unit, -H, 2 * unit, H - d * 0.17);
          sprite(main, x, -d * 0.15, 0.41 * d, -sign * 0.18 + bob * 0.08);
        }
      }
      if (side) {
        sprite(side, -d * 0.44, -d * 0.37, d * 0.36, -0.3 + 0.08 * bob);
        sprite(side, d * 0.46, d * 0.23, d * 0.26, 0.18 - 0.09 * bob);
      }
      const tilt = main === 'fighter' ? 0.42 : main === 'beacon' ? 0 : -0.1;
      sprite(main, 0, 0, d, tilt + (main === 'beacon' ? 0 : 0.055 * bob));
    }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996;
      const radius = (0.54 + 0.13 * Math.sin(1.2 * i)) * d;
      ctx.fillStyle = '#fff6c3';
      ctx.save();
      ctx.translate(radius * Math.cos(a), radius * Math.sin(a));
      ctx.rotate(0.25 * i);
      ctx.scale(unit, unit);
      const h = 3.8 + 2.8 * Math.sin(clock * 3 + i * 2);
      ctx.fillRect(-0.85, -h, 1.7, h * 2);
      ctx.fillRect(-h, -0.85, h * 2, 1.7);
      ctx.restore();
    }
    ctx.restore();
    ctx.font = '1000 ' + Math.max(scale, unit * 28) + 'px ' + font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#08132c';
    ctx.lineWidth = scale * 0.148;
    ctx.shadowColor = '#09052594';
    ctx.shadowOffsetY = unit * 6;
    ctx.shadowBlur = unit * 11;
    ctx.strokeText(options.title, x, y, w);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const color = ctx.createLinearGradient(0, y - scale / 2, 0, y + scale / 2);
    color.addColorStop(0, '#ffffff');
    color.addColorStop(0.56, '#fffde8');
    color.addColorStop(1, accent);
    ctx.fillStyle = '#285492';
    ctx.fillText(options.title, x, y + unit * 4, w);
    ctx.fillStyle = color;
    ctx.fillText(options.title, x, y, w);
    const note = H * (wide ? 0.527 : 0.298);
    const lines = Array.from(options.hint);
    const split = lines.length > (wide ? 19 : 15) ? Math.ceil(lines.length / 2) : lines.length;
    const hints = [lines.slice(0, split).join(''), lines.slice(split).join('')].filter(Boolean);
    const fs = unit * (wide ? 19 : 22);
    ctx.font = '850 ' + fs + 'px ' + font;
    const tray = Math.min(w, Math.max(...hints.map((s) => ctx.measureText(s).width)) + unit * 39);
    const height = unit * (17 + 26 * hints.length);
    box(x - tray / 2, note - height / 2, tray, height, unit * 15, '#071630e0', '#ceeaff4a');
    hints.forEach((line, i) =>
      fit(line, tray - unit * 24, fs, '#fff8e8', x, note + (i - (hints.length - 1) / 2) * unit * 26),
    );
    const button = H * (wide ? 0.758 : 0.846) + bob * 2 * unit;
    const bw = 253 * unit;
    box(x - bw / 2, button - 23 * unit, bw, 56 * unit, 18 * unit, '#07152f');
    box(x - bw / 2, button - 28 * unit, bw, 56 * unit, 18 * unit, accent, '#fffe');
    fit('点击或按 Enter 开始', bw - 22 * unit, 20 * unit, '#071630', x, button + unit);
    ctx.restore();
  }
  function overlay() {
    const won = phase === 'win';
    const accent = won ? '#ffdf77' : '#ff987c';
    const w = Math.min(540, W / ui - 74);
    const h = 241;
    ctx.save();
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, '#06132422');
    fade.addColorStop(1, '#050a1b88');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(ui, ui);
    ctx.shadowColor = '#060d2985';
    ctx.shadowBlur = 32 * ui;
    box(-w / 2, -h / 2, w, h, 24, '#0c172bf2', '#e1f7ff66');
    ctx.shadowBlur = 0;
    box(-45, -h / 2 - 2, 90, 5, 2, accent);
    const heading = resultTitle || (won ? '挑战成功' : '再试一次');
    const size = Math.min(48, Math.max(25, (w - 58) / Math.max(1, heading.length)));
    fit(heading, w - 52, size, '#f6fbff', 0, -58);
    fit('本局得分   ' + score, w - 54, 23, '#d4e9ff', 0, -1);
    box(-116, 38, 232, 56, 16, '#0006168a');
    box(-116, 34, 232, 55, 16, accent, '#fff7');
    fit('点击或按 Enter 重开', 204, 19, '#08192c', 0, 61);
    ctx.restore();
  }
  function readout() {
    ctx.save();
    ctx.scale(ui, ui);
    const w = W / ui;
    box(15, 13, 129, 40, 14, '#091832df', '#e5fbff55');
    sprite('star', 38, 33, calm ? 23 : 23 + 18 * pulse);
    fit(String(score), 78, 22, '#fffde8', 60, 33, 'left');
    if (status) {
      ctx.font = '850 18px ' + font;
      const width = Math.min(w * 0.56, ctx.measureText(status).width + 33);
      box(w - 15 - width, 13, width, 40, 14, '#091832df', '#e5fbff55');
      fit(status, width - 23, 18, '#f4fbff', w - 15 - width / 2, 33);
    }
    ctx.restore();
  }
  return {
    update(dt, input) {
      t += dt;
      if (phase === 'title') {
        if (input.keysPressed.has('Enter') || input.pointer.clicked) {
          phase = 'play';
          t = 0;
          sdk.sfx.play('jump');
        }
        return;
      }
      if (phase !== 'play') return;
      pulse = Math.max(0, pulse - dt);
      sparks = sparks.filter((p) => {
        p.ttl -= dt;
        p.vy += 255 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        return p.ttl > 0;
      });
      game.update(dt, input);
      if (lastReport !== undefined && t - lastSent >= 0.17 && phase === 'play') {
        sdk.score(lastReport);
        lastSent = t;
        lastReport = undefined;
      }
    },
    render() {
      ctx.save();
      world.paint(calm ? 0 : t);
      if (layer) decoration();
      if (phase === 'play' || (phase === 'title' ? !game.poster : game.decorate)) {
        ctx.save();
        game.draw(calm ? 0 : t);
        ctx.restore();
      }
      for (const p of sparks) {
        ctx.globalAlpha = Math.min(1, p.ttl * 3);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.ttl * 9, p.ttl * 9);
      }
      ctx.globalAlpha = 1;
      if (phase === 'title') poster(game.poster || {});
      else if (phase === 'play') readout();
      else overlay();
      ctx.restore();
    },
    dispose() {
      sparks = [];
      if (layer) layer.width = layer.height = 0;
      world.dispose();
    },
  };
}

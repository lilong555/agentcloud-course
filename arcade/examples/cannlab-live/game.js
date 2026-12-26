// 点亮星港 — Light up the Star Harbor
// 960×600, Enter to start, first lighthouse at (480,300), 1 point per click,
// 30 second countdown, light 5 lighthouses to win.
export function createGame(sdk) {
  const { ctx, width: W, height: H } = sdk;
  const TOTAL = 5, TIME = 30;
  const PAL = {
    night: '#0B132B', deep: '#1C2D5B', mist: '#3A506C',
    teal: '#5BC0BE', gold: '#F4A261', coral: '#E76F51', white: '#FFFFFF'
  };
  let phase = 'start';           // start | play | win | lose
  let score = 0, elapsed = 0, t = 0;
  let target = { x: W / 2, y: H / 2, born: 0 };
  let lit = [];                  // lighthouses already lit (for the skyline)
  let sparks = [], ripples = [], misses = [];
  let flash = 0, shake = 0;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  // ---- scenery (generated once) ----
  const stars = Array.from({ length: 90 }, () => ({
    x: rand(0, W), y: rand(0, H * 0.62), r: rand(0.5, 1.9), tw: rand(0, Math.PI * 2), sp: rand(0.6, 2.2)
  }));
  const hills = Array.from({ length: 14 }, (_, i) => ({
    x: i * (W / 13), h: rand(40, 110), w: rand(60, 130)
  }));
  const boats = Array.from({ length: 3 }, (_, i) => ({
    x: rand(80, W - 80), y: rand(H * 0.78, H * 0.9), s: rand(0.7, 1.2), ph: rand(0, 6)
  }));

  function hud() {
    const left = Math.max(0, Math.ceil(TIME - elapsed));
    sdk.hud.set({
      title: '点亮星港',
      body: `灯塔 ${score}/${TOTAL}  •  剩余 ${left}s`,
      score,
      hint: phase === 'play' ? '点击亮起的灯塔 · 误触不扣分' :
            phase === 'start' ? '按 Enter 开始 · 30 秒内点亮 5 座灯塔' :
            '按 Enter 或点击画面重新开始'
    });
  }

  function start() {
    phase = 'play'; score = 0; elapsed = 0;
    lit = []; sparks = []; ripples = []; misses = [];
    target = { x: W / 2, y: H / 2, born: 0 };   // first lighthouse: dead center
    flash = 0.6; shake = 0;
    sdk.sfx.play('jump'); sdk.sfx.setMusic(true);
    hud();
  }

  function burst(x, y, n = 26) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), v = rand(60, 260);
      sparks.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        life: rand(0.35, 0.8), max: 0.8,
        color: Math.random() < 0.5 ? PAL.gold : (Math.random() < 0.5 ? PAL.coral : PAL.white)
      });
    }
    ripples.push({ x, y, r: 10, life: 0.5 });
  }

  function finish(win) {
    phase = win ? 'win' : 'lose';
    sdk.sfx.setMusic(false);
    sdk.sfx.play(win ? 'win' : 'lose');
    hud();
    sdk.gameOver({ outcome: win ? 'win' : 'lose', score });
  }

  function nextTarget() {
    // random spot, kept away from edges and from the previous target
    let x, y, tries = 0;
    do {
      x = rand(90, W - 90); y = rand(120, H - 130); tries++;
    } while (tries < 30 && Math.hypot(x - target.x, y - target.y) < 180);
    target = { x, y, born: 0 };
  }

  function update(dt, input) {
    t += dt;
    // particles & effects always animate
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 220 * dt;
      if (p.life <= 0) sparks.splice(i, 1);
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i]; r.life -= dt; r.r += 260 * dt;
      if (r.life <= 0) ripples.splice(i, 1);
    }
    for (let i = misses.length - 1; i >= 0; i--) {
      misses[i].life -= dt; if (misses[i].life <= 0) misses.splice(i, 1);
    }
    flash = Math.max(0, flash - dt * 1.6);
    shake = Math.max(0, shake - dt * 30);

    if (phase === 'start') {
      if (input.keysPressed.has('Enter') || input.pointer.clicked) start();
      return;
    }
    if (phase !== 'play') {
      if (input.keysPressed.has('Enter') || input.pointer.clicked) start();
      return;
    }

    elapsed += dt;
    target.born += dt;

    if (input.pointer.clicked) {
      const hit = Math.hypot(input.pointer.x - target.x, input.pointer.y - target.y) <= 46;
      if (hit) {
        score++;
        sdk.score(score);
        sdk.sfx.play('coin');
        burst(target.x, target.y);
        lit.push({ x: target.x, y: target.y });
        flash = 0.5;
        if (score >= TOTAL) { finish(true); return; }
        nextTarget();
      } else {
        // miss: keep progress, gentle feedback
        sdk.sfx.play('hit');
        shake = 5;
        misses.push({ x: input.pointer.x, y: input.pointer.y, life: 0.5 });
      }
    }

    if (elapsed >= TIME) { finish(false); return; }
    hud();
  }

  // ---- drawing helpers ----
  function text(str, x, y, size, color = PAL.white, align = 'center', weight = 700) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  }

  function drawLighthouse(x, y, isTarget, born) {
    ctx.save();
    ctx.translate(x, y);
    const glow = isTarget ? 0.75 + 0.25 * Math.sin(t * 5) : 0.35;
    // golden halo
    if (isTarget) {
      const g = ctx.createRadialGradient(0, -10, 4, 0, -10, 70);
      g.addColorStop(0, `rgba(244,162,97,${0.55 * glow})`);
      g.addColorStop(1, 'rgba(244,162,97,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -10, 70, 0, Math.PI * 2); ctx.fill();
      // pulsing ring
      const rr = 40 + 6 * Math.sin(t * 4);
      ctx.strokeStyle = `rgba(244,162,97,${0.8 * glow})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -6, rr, 0, Math.PI * 2); ctx.stroke();
    }
    // rock base
    ctx.fillStyle = PAL.mist;
    ctx.beginPath();
    ctx.moveTo(-30, 26); ctx.quadraticCurveTo(-18, 12, 0, 14);
    ctx.quadraticCurveTo(20, 12, 30, 26); ctx.closePath(); ctx.fill();
    // tower
    ctx.fillStyle = '#E8E4DA';
    ctx.beginPath();
    ctx.moveTo(-11, 16); ctx.lineTo(-7, -26); ctx.lineTo(7, -26); ctx.lineTo(11, 16);
    ctx.closePath(); ctx.fill();
    // stripes
    ctx.fillStyle = PAL.coral;
    ctx.fillRect(-9.4, -6, 18.8, 7);
    ctx.fillRect(-10.6, 6, 21.2, 7);
    // lamp room
    ctx.fillStyle = PAL.deep;
    ctx.fillRect(-9, -34, 18, 9);
    ctx.fillStyle = isTarget ? PAL.gold : (born > 0 ? PAL.gold : PAL.mist);
    if (isTarget || born > 0) { ctx.shadowColor = PAL.gold; ctx.shadowBlur = 18; }
    ctx.beginPath(); ctx.arc(0, -30, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    // roof
    ctx.fillStyle = PAL.coral;
    ctx.beginPath(); ctx.moveTo(-11, -34); ctx.lineTo(0, -44); ctx.lineTo(11, -34); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawBoat(b) {
    const bob = Math.sin(t * 1.4 + b.ph) * 3;
    ctx.save();
    ctx.translate(b.x, b.y + bob);
    ctx.scale(b.s, b.s);
    ctx.fillStyle = PAL.coral;
    ctx.beginPath();
    ctx.moveTo(-22, 0); ctx.quadraticCurveTo(0, 12, 22, 0);
    ctx.lineTo(16, -6); ctx.lineTo(-16, -6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#E8E4DA'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, -26); ctx.stroke();
    ctx.fillStyle = 'rgba(232,228,218,0.9)';
    ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(14, -10); ctx.lineTo(0, -10); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake, shake));

    // sky
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, PAL.night);
    bg.addColorStop(0.55, PAL.deep);
    bg.addColorStop(0.72, '#24406b');
    bg.addColorStop(1, '#0e2f3f');
    ctx.fillStyle = bg;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    // stars
    for (const s of stars) {
      const a = 0.3 + 0.7 * Math.abs(Math.sin(t * s.sp + s.tw));
      ctx.fillStyle = `rgba(255,255,255,${a * 0.8})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
    // moon
    ctx.fillStyle = 'rgba(255,244,214,0.9)';
    ctx.beginPath(); ctx.arc(W - 120, 90, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.deep;
    ctx.beginPath(); ctx.arc(W - 130, 82, 22, 0, Math.PI * 2); ctx.fill();

    // distant hills / harbor silhouette
    ctx.fillStyle = '#101c3d';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.66);
    for (const h of hills) ctx.lineTo(h.x, H * 0.66 - h.h * 0.5);
    ctx.lineTo(W, H * 0.66); ctx.lineTo(W, H); ctx.lineTo(0, H);
    ctx.closePath(); ctx.fill();

    // sea
    const sea = ctx.createLinearGradient(0, H * 0.66, 0, H);
    sea.addColorStop(0, '#155e63');
    sea.addColorStop(1, '#0b3a4a');
    ctx.fillStyle = sea;
    ctx.fillRect(0, H * 0.66, W, H * 0.34);
    // wave lines
    ctx.strokeStyle = 'rgba(91,192,190,0.35)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 5; row++) {
      const y = H * 0.7 + row * 26;
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 8) {
        const yy = y + Math.sin(x * 0.03 + t * (1.2 + row * 0.2) + row) * 3;
        x === -20 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    for (const b of boats) drawBoat(b);

    // lit lighthouses (memory of progress)
    for (const l of lit) drawLighthouse(l.x, l.y, false, 1);

    // active target
    if (phase === 'play') drawLighthouse(target.x, target.y, true, target.born);

    // ripples
    for (const r of ripples) {
      ctx.strokeStyle = `rgba(244,162,97,${r.life * 1.6})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    // sparks
    for (const p of sparks) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    // miss markers
    for (const m of misses) {
      ctx.strokeStyle = `rgba(231,111,81,${m.life * 2})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m.x, m.y, 14 + (0.5 - m.life) * 30, 0, Math.PI * 2); ctx.stroke();
    }

    // win flash
    if (flash > 0) {
      ctx.fillStyle = `rgba(244,162,97,${flash * 0.25})`;
      ctx.fillRect(0, 0, W, H);
    }

    // HUD on canvas
    if (phase === 'play') {
      text(`灯塔 ${score}/${TOTAL}`, 26, 40, 22, PAL.gold, 'left');
      const left = Math.max(0, Math.ceil(TIME - elapsed));
      text(`${left}s`, W - 26, 40, 24, left <= 5 ? PAL.coral : PAL.white, 'right');
      // time bar
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(26, 52, W - 52, 6);
      ctx.fillStyle = left <= 5 ? PAL.coral : PAL.teal;
      ctx.fillRect(26, 52, (W - 52) * clamp((TIME - elapsed) / TIME, 0, 1), 6);
    }

    // overlays
    if (phase !== 'play') {
      ctx.fillStyle = 'rgba(7,12,30,0.78)';
      ctx.fillRect(0, 0, W, H);
      if (phase === 'start') {
        text('点亮星港', W / 2, H * 0.34, 56, PAL.gold);
        text('夜色海港里，五座灯塔等待被你点亮', W / 2, H * 0.44, 20, '#cfe3ff');
        text('30 秒内点击亮起的灯塔 · 每座得 1 分 · 误触不扣分', W / 2, H * 0.51, 16, '#9fb4d8');
        ctx.fillStyle = PAL.coral;
        ctx.fillRect(W / 2 - 130, H * 0.6, 260, 52);
        text('按 Enter 开始', W / 2, H * 0.6 + 34, 22, PAL.white);
        text('第一座灯塔将出现在画面正中心', W / 2, H * 0.74, 14, '#7f95bd');
      } else {
        const win = phase === 'win';
        text(win ? '星港已被点亮！' : '时间到…', W / 2, H * 0.36, 50, win ? PAL.gold : PAL.coral);
        text(win ? `你在 ${Math.ceil(elapsed)} 秒内点亮了全部 5 座灯塔` : `只点亮了 ${score}/5 座灯塔`, W / 2, H * 0.47, 20, '#cfe3ff');
        ctx.fillStyle = win ? PAL.teal : PAL.mist;
        ctx.fillRect(W / 2 - 150, H * 0.56, 300, 52);
        text('按 Enter 或点击画面 重新开始', W / 2, H * 0.56 + 34, 20, PAL.white);
      }
    }
    ctx.restore();
  }

  hud();
  return {
    update, render,
    dispose() { sdk.sfx.setMusic(false); }
  };
}

// Vector stamps in a 100-unit square. The caller chooses position, diameter and rotation.
export function brush(ctx) {
  const ink = '#101b35',
    ice = '#efffff',
    sky = '#7cfbff',
    gold = '#ffcc54',
    red = '#fb536a';
  const tau = Math.PI * 2;
  function shape(fill, stroke, lw = 3) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  function box(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    shape(fill, stroke, 1.5);
  }
  function oval(x, y, rx, ry, fill, stroke, rotation = 0) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rotation, 0, tau);
    shape(fill, stroke);
  }
  function poly(list, color, stroke) {
    ctx.beginPath();
    for (let i = 0; i < list.length; i += 2) ctx.lineTo(list[i], list[i + 1]);
    ctx.closePath();
    shape(color, stroke);
  }
  function glow(x, y, r, color = sky, alpha = 0.55) {
    if (!(r > 0) || !Number.isFinite(x + y + r)) return;
    ctx.save();
    const style = ctx.createRadialGradient(x, y, 0, x, y, r);
    style.addColorStop(0, color);
    style.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = style;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.restore();
  }
  function ring(x, y, r, color = gold, width = 3) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, tau);
    shape(null, color, width);
    ctx.restore();
  }
  function label(str, x, y, size = 19, color = ice) {
    ctx.save();
    ctx.font = 'bold ' + size + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.5, size * 0.19);
    ctx.strokeStyle = '#07152bcf';
    ctx.strokeText(String(str), x, y);
    ctx.fillStyle = color;
    ctx.fillText(String(str), x, y);
    ctx.restore();
  }
  function star() {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5,
        r = i % 2 ? 25 : 49;
      p.push(r * Math.sin(a), -r * Math.cos(a));
    }
    poly(p, '#ff9d34', '#90462f');
    poly(
      p.map((n) => 0.9 * n),
      '#ffdb58',
    );
    poly([0, -43, 9, -13, 0, 0, -12, -14], '#fff7ac');
    poly([-39, -11, -12, -14, 0, 0], '#fffbc6');
    poly([0, 0, 39, -10, 22, 6, 25, 34], '#ffb234');
  }
  function fighter() {
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.scale(sign, 1);
      glow(16, 31, 28, '#2a8bff', 0.92);
      poly([10, 21, 23, 21, 15, 49], '#38bbff');
      poly([12, 23, 19, 23, 15, 41], '#efffff');
      poly([10, -11, 34, 6, 36, -5, 41, -3, 47, 32, 17, 21], '#7397d9', ink);
      poly([10, -11, 37, 9, 46, 26, 11, 12], ice);
      poly([33, 6, 38, 10, 41, 21, 35, 19], red);
      poly([9, -21, 19, -9, 22, 22, 10, 26], '#415589', ink);
      box(12, -14, 7, 31, 3, '#ff8850');
      box(12, 17, 9, 5, 1, sky);
      ctx.restore();
    }
    poly([0, -49, 10, -22, 13, 11, 7, 25, 0, 32, -7, 25, -13, 11, -10, -22], '#bbdcf7', ink);
    poly([0, -48, 2, 18, -8, 15, -9, -19], ice);
    oval(0, -9, 7, 15, '#128abf', ink);
    oval(-2, -13, 3, 8, sky);
    poly([-5, 15, 5, 15, 0, 23], '#df4659');
  }
  function drone() {
    glow(0, 0, 55, '#ff324d');
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.scale(s, 1);
      poly([11, -11, 39, -32, 47, -25, 41, 19, 26, 29, 24, 13, 10, 9], '#713662', ink);
      poly([24, -14, 39, -29, 43, -23, 38, 9, 31, 16], '#ff6a61');
      poly([32, -17, 39, -23, 36, -6, 31, -3], '#ffdc9a');
      box(29, 15, 8, 16, 3, '#262450', ink);
      box(29, 28, 8, 6, 2, '#ff9e62');
      ctx.restore();
    }
    poly([-25, -9, -12, -29, 12, -29, 25, -9, 20, 13, 0, 29, -20, 13], '#45365c', ink);
    poly([-20, -12, -10, -25, 10, -25, 20, -12, 0, -8], '#d95075');
    oval(0, 0, 16, 15, '#250e30', ink);
    oval(0, 1, 12, 10, red);
    oval(0, 0, 7, 6, '#ffe591');
    oval(-3, -3, 3, 3, ice);
  }
  function beacon() {
    oval(0, 40, 35, 7, '#111e3666');
    poly([-24, 40, -12, -18, 12, -18, 24, 40], '#fff3ce', ink);
    poly([6, -18, 12, -18, 22, 38, 12, 38], '#c3a1a2');
    poly([-15, -7, 15, -7, 18, 7, -18, 7], '#f65f51');
    poly([-20, 20, 20, 20, 23, 33, -23, 33], '#cf4856');
    box(-6, 24, 12, 16, 5, ink);
    box(-4, 0, 8, 9, 3, ink);
    box(-12, -34, 24, 21, 3, gold, ink);
    box(-8, -31, 10, 16, 3, '#ffffcd');
    box(-19, -16, 38, 6, 2, '#30456e', ink);
    poly([-19, -34, 0, -47, 19, -34], red, ink);
    glow(0, -23, 37, '#ffd058', 0.74);
  }
  function pearl(color = '#f5e5ff') {
    glow(0, 0, 50, '#82fbff');
    oval(0, 0, 32, 32, '#80a4da', '#d2f8ff');
    oval(0, -4, 29, 27, color);
    oval(-9, -11, 16, 14, '#fffaff');
    oval(12, 10, 8, 5, '#f6cdff');
    poly([24, -44, 26, -29, 39, -26, 26, -24, 24, -12, 21, -24, 10, -26, 21, -29], ice);
  }
  function coin() {
    oval(0, 2, 35, 39, '#cc6b29', '#904531');
    oval(0, -3, 35, 37, gold);
    oval(0, -3, 26, 28, '#f8a139', '#fff1a1');
    ctx.save();
    ctx.scale(0.48, 0.48);
    star();
    ctx.restore();
  }
  function gem() {
    glow(0, 0, 54, sky);
    poly([-44, -10, -22, -35, 24, -35, 44, -10, 0, 44], '#2485c8', '#bdfeff');
    poly([-44, -10, -22, -35, -13, -10], '#86fcf8');
    poly([-13, -10, 0, -35, 16, -10, 0, 42], '#1deabd');
    poly([-44, -10, -13, -10, 0, 42], '#599dff');
    poly([-22, -35, 0, -35, -13, -10], ice);
    poly([0, -35, 24, -35, 44, -10, 16, -10], '#64cfff');
    poly([16, -10, 44, -10, 0, 42], '#1dbbae');
  }
  function diver() {
    box(-7, -31, 15, 26, 5, gold, ink);
    box(-11, -34, 24, 11, 4, red, ink);
    poly([-28, -5, -45, -21, -46, 18, -28, 11], '#f17242', ink);
    oval(3, 1, 39, 24, '#ee7f29', ink);
    oval(4, -4, 36, 19, '#ffd05b');
    box(-23, -11, 16, 6, 3, '#fff3b0');
    box(-21, 0, 13, 5, 2, '#bc592a');
    oval(15, 0, 17, 17, '#76eeff', ink);
    oval(17, 2, 12, 11, '#157997');
    oval(12, -4, 6, 6, ice);
    oval(22, -2, 2, 3, ice);
    box(-9, 19, 23, 7, 3, '#874348', ink);
  }
  function jelly() {
    glow(0, -6, 49, '#fb71ff');
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 12, 0);
      ctx.bezierCurveTo(i * 15 + 12, 19, i * 11 - 16, 26, i * 12, 41 - 4 * Math.abs(i));
      shape(null, i % 2 ? '#ffb1db' : '#cd6fe8', 6);
    }
    ctx.beginPath();
    ctx.arc(0, -2, 33, Math.PI, 2 * Math.PI);
    ctx.lineTo(33, 4);
    ctx.lineTo(-33, 4);
    ctx.closePath();
    shape('#d158d5', '#ffbdff');
    oval(-11, -22, 13, 5, '#ffbeed', null, -0.53);
    for (let i = -2; i <= 2; i++) oval(i * 13, 3, 7, 6, '#ee89c9');
    for (const i of [-1, 1]) oval(12 * i, -7, 3, 5, ink);
  }
  function planet() {
    oval(0, 0, 33, 33, '#b2528f', ink);
    oval(-3, -6, 29, 25, '#f09685');
    oval(-11, -18, 12, 5, '#ffdaa4', null, -0.41);
    ctx.beginPath();
    ctx.ellipse(0, 0, 49, 12, -0.39, -0.79, Math.PI + 0.8);
    shape(null, '#fbd991', 6);
  }
  function bunny() {
    oval(0, 38, 33, 7, '#08193755');
    for (const i of [-1, 1]) {
      oval(14 * i, -21, 10, 24, ice, ink, i * 0.24);
      oval(15 * i, -24, 4, 14, '#fcabc2', null, i * 0.24);
      oval(13 * i, 29, 13, 8, '#cde4ef', ink);
    }
    oval(0, 17, 21, 18, ice, ink);
    oval(0, 0, 29, 23, '#fff9ef', ink);
    for (const i of [-1, 1]) {
      oval(12 * i, -3, 3.4, 5.1, ink);
      oval(18 * i, 6, 6, 3, '#ffc3bf');
    }
    oval(0, 3, 4, 3, '#e1898f');
    box(-10, 19, 20, 6, 2, '#ff9968');
  }
  function carrot() {
    ctx.rotate(0.58);
    for (const i of [-1, 0, 1]) oval(i * 11, -27, 7, 17, '#59cf71', '#286749', i * 0.61);
    poly([-22, -12, -17, 8, -2, 43, 7, 37, 21, -10, 16, -17, -13, -19], '#ff8734', '#873f2b');
    poly([-15, -12, -6, -13, -5, 23, -12, 5], '#ffcb61');
    for (let i = 0; i < 3; i++) box(-3 + i, -5 + i * 11, 16 - i * 3, 4, 2, '#d15427');
  }
  function asteroid() {
    poly([-45, -10, -25, -39, 0, -46, 34, -32, 44, -4, 29, 33, -1, 46, -35, 29], '#604965', ink);
    poly([-45, -10, -25, -39, 0, -46, 34, -32, 14, -14, -20, 10, -35, 29], '#d99770');
    poly([-23, -24, 3, -39, 25, -22, 31, 5, 4, 32, -22, 23, -35, -1], '#9c7279');
    for (const [x, y, r] of [
      [-12, -10, 12],
      [17, -15, 6],
      [11, 16, 9],
      [-18, 18, 4],
    ]) {
      oval(x, y + 2, r, r * 0.8, '#e5a07f');
      oval(x, y, r, r * 0.8, '#594160');
    }
  }
  function lantern() {
    glow(0, 0, 58, '#ffb024', 0.8);
    box(-3, 25, 6, 23, 3, gold);
    box(-9, 36, 18, 12, 3, '#e85641');
    oval(0, -3, 37, 32, '#f05245', '#702744');
    oval(0, -3, 27, 31, '#fe8e3b', '#cf4035');
    oval(0, -3, 13, 31, '#ffdc68', '#ef6938');
    box(-18, -39, 36, 9, 4, gold, ink);
    box(-18, 26, 36, 9, 4, gold, ink);
    oval(-16, -13, 6, 8, '#fff8d992');
  }
  function apple() {
    poly([-4, -16, -5, -44, 3, -43, 4, -12], '#734028', ink);
    oval(12, -31, 17, 8, '#70e76a', '#215738', -0.56);
    for (const sign of [-1, 1]) oval(12 * sign, 8, 27, 33, '#dc3849', '#821d41', sign * 0.18);
    oval(0, 3, 31, 26, '#fd4a45');
    oval(-17, -7, 10, 5, '#fff6c4', null, -0.67);
  }
  function cloud() {
    oval(0, 9, 46, 18, '#aed4ff', ink);
    oval(3, -8, 25, 23, ice);
    oval(-21, 1, 16, 15, ice);
    oval(25, 4, 18, 13, ice);
    oval(0, 11, 39, 9, ice);
  }
  const shapes = {
    frog() {
      for (const sign of [-1, 1]) {
        oval(29 * sign, 24, 16, 13, '#3aaf61', ink);
        oval(sign * 23, -20, 18, 20, '#65db75', ink);
      }
      oval(0, 6, 41, 30, '#75e978', ink);
      oval(0, 16, 30, 17, '#fff9bc');
      for (const sign of [-1, 1]) {
        oval(22 * sign, -19, 12, 14, ice, ink);
        oval(21 * sign, -18, 7, 9, ink);
        oval(21 * sign - 2, -22, 3, 3, ice);
        oval(28 * sign, 7, 6, 4, '#ff8a71');
      }
      ctx.beginPath();
      ctx.arc(0, 3, 13, 0.3, Math.PI - 0.3);
      shape(null, ink, 3);
    },
    cat() {
      poly([-41, -14, -40, -46, -12, -27, 12, -27, 40, -46, 41, -14, 28, 15, -28, 15], gold, ink);
      oval(0, 4, 42, 35, gold, ink);
      oval(0, 21, 26, 15, ice);
      for (const sign of [-1, 1]) {
        oval(sign * 16, 1, 5, 7, ink);
        oval(sign * 16 - 2, -2, 1.8, 2, ice);
        for (const y of [10, 17]) poly([23 * sign, y, 46 * sign, y + sign * 3, 24 * sign, y + 2], ink);
      }
      oval(0, 12, 5, 3, '#bc5566');
      box(-3, -28, 6, 13, 3, '#ec752c');
    },
    fox() {
      poly([-41, -14, -42, -45, -10, -27, 10, -27, 42, -45, 41, -14, 44, 10, 0, 43, -44, 10], '#fc7b36', ink);
      poly([-42, 1, -18, 6, 0, 26, 18, 6, 42, 1, 41, 10, 0, 41, -41, 10], ice);
      for (const sign of [-1, 1]) {
        poly([sign * 36, -18, sign * 36, -34, sign * 20, -23], ink);
        oval(sign * 16, -1, 4, 6, ink);
      }
      oval(0, 29, 7, 5, ink);
    },
    rocket() {
      poly([-16, 15, -27, 39, -30, 12, -14, -6, 14, -6, 30, 12, 27, 39, 16, 15], red, ink);
      poly([-12, 23, 0, 48, 12, 23], gold, ink);
      poly([-6, 22, 0, 38, 6, 22], ice);
      oval(0, -7, 19, 36, ice, ink);
      poly([-16, -24, -8, -39, 0, -46, 8, -39, 16, -24], red, ink);
      oval(0, -3, 12, 12, sky, ink);
      oval(-4, -6, 4, 4, ice);
    },
    fish() {
      poly([-17, -4, -46, -25, -42, 25, -17, 7], '#ff8a50', ink);
      oval(6, 0, 36, 25, '#ffbd4c', ink);
      oval(-2, 0, 7, 23, ice);
      oval(23, -5, 7, 8, ink);
      oval(24, -8, 2, 3, ice);
      poly([-8, 5, -25, -4, -24, 13], '#f37552', ink);
    },
    heart() {
      ctx.beginPath();
      ctx.moveTo(0, 42);
      ctx.bezierCurveTo(-92, -16, -22, -66, 0, -22);
      ctx.bezierCurveTo(22, -66, 92, -16, 0, 42);
      shape(red, ink, 4);
      oval(-22, -22, 9, 5, '#fff5e5', null, -0.58);
    },
    circle() {
      ring(0, 2, 35, '#923422', 17);
      ring(0, -1, 35, '#ff994b', 13);
      ring(0, -1, 35, '#ffe599', 3);
    },
    cross() {
      ctx.rotate(Math.PI / 4);
      for (let i = 0; i < 2; i++) {
        box(-9, -46, 18, 92, 9, '#27d8eb', '#156093');
        box(-3, -40, 6, 80, 3, '#aeffff');
        ctx.rotate(Math.PI / 2);
      }
    },
    moon() {
      ctx.beginPath();
      ctx.moveTo(13, -44);
      ctx.bezierCurveTo(-59, -46, -59, 50, 9, 43);
      ctx.quadraticCurveTo(33, 40, 42, 16);
      ctx.bezierCurveTo(-2, 36, -21, -21, 13, -44);
      shape('#a3efff', '#4672bb', 4);
    },
    black() {
      oval(0, 0, 40, 40, '#12182d', '#8babc9');
      oval(-13, -17, 13, 7, '#536586');
    },
    white() {
      oval(0, 0, 40, 40, '#e5ecfc', '#97b0d0');
      oval(-13, -17, 13, 7, '#fff');
    },
    apple,
    fighter,
    drone,
    beacon,
    star,
    gem,
    coin,
    pearl,
    submarine: diver,
    jellyfish: jelly,
    planet,
    bunny,
    carrot,
    lantern,
    asteroid,
    cloud,
  };
  function sprite(name, x, y, size = 44, rotation = 0) {
    if (!Number.isFinite(x + y + size + rotation) || size <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(size / 100, size / 100);
    ctx.lineJoin = 'round';
    (Object.hasOwn(shapes, name) ? shapes[name] : gem)();
    ctx.restore();
  }
  return { box, label, ring, glow, sprite };
}

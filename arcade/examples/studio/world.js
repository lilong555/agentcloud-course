// Paint the distant scenery once per game. Live details use elapsed time in the foreground.
const colors = {
  harbor: ['#111940', '#443b85', '#fd9289', '#ffd58a', '#402c64', '#193863', '#6ff8ec'],
  cosmos: ['#070e2c', '#25195b', '#1f487d', '#4c50ae', '#27225c', '#131530', '#6bfcff'],
  meadow: ['#2c8eb8', '#71d8e4', '#ffecaf', '#f8ca72', '#5c9d85', '#205a60', '#ffdb78'],
  reef: ['#33cad0', '#117ba6', '#0f487e', '#162857', '#14416c', '#0b203f', '#76ffe1'],
  city: ['#1a1745', '#783b97', '#ff656b', '#ffbf74', '#442b69', '#151b44', '#6af4ee'],
  dunes: ['#313074', '#b85561', '#ff9056', '#ffd67b', '#ca6455', '#612c4a', '#ffda77'],
  plain: ['#0d152e', '#172844', '#1a2843', '#192440', '#122039', '#111935', '#86ffef'],
};
const tau = 2 * Math.PI;
export function scenery(sdk, theme) {
  const { ctx, canvas, width: w, height: h } = sdk;
  const u = Math.min(w, h);
  const sheet = canvas.ownerDocument.createElement('canvas');
  sheet.width = Math.min(2048, Math.round(w * 1.5));
  sheet.height = Math.min(1440, Math.round(h * 1.5));
  const c = sheet.getContext('2d');
  c.scale(sheet.width / w, sheet.height / h);
  let seed = 48509;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const [top, middle, light, gold, far, near, accent] = colors[theme] ?? colors.plain;
  function rect(x, y, width, height, color) {
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  }
  function gradient(y1, y2, stops) {
    const grad = c.createLinearGradient(0, y1, 0, y2);
    stops.forEach((color, i) => grad.addColorStop(i / (stops.length - 1), color));
    rect(0, y1, w, y2 - y1, grad);
  }
  function oval(x, y, rx, ry, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, tau);
    c.fill();
  }
  function poly(p, color) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fill();
  }
  function lightSpot(x, y, r, color) {
    const grad = c.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color.slice(0, 7) + '00');
    rect(x - r, y - r, r * 2, r * 2, grad);
  }
  function air() {
    for (let i = 0; i < 240; i++) {
      const x = random() * w,
        y = random() * h * (theme === 'cosmos' ? 1 : 0.52);
      const r = i % 9 === 0 ? 1.6 : 0.35 + random() * 0.69;
      oval(x, y, r, r, '#eeffff9f');
      if (i % 17 === 0) {
        rect(x - 3, y - 0.45, 6, 0.9, '#e7ffffad');
        rect(x - 0.45, y - 4, 0.9, 8, '#e7ffffad');
        lightSpot(x, y, u * 0.019, '#c1ceff86');
      }
    }
  }
  function hill(base, height, color, detail = 0) {
    const p = [0, h];
    const count = theme === 'meadow' ? 90 : 28;
    for (let i = 0; i <= count; i++) {
      const x = i / count;
      const ridge = Math.sin(x * 9 + detail * 2) + Math.sin(x * 17 - detail) * 0.36;
      const y =
        base - (ridge * 0.36 + Math.abs(x - 0.5) * 1.4 + random() * (theme === 'meadow' ? 0.08 : 0.46)) * height;
      p.push(w * x, h * y);
    }
    poly([...p, w, h], color);
  }
  function clouds() {
    for (let i = 0; i < 14; i++) {
      const x = random() * w,
        y = (0.08 + 0.45 * random()) * h;
      const r = (0.035 + random() * 0.1) * w;
      const tint = theme === 'meadow' ? '#fffcd7ad' : '#ffb19736';
      oval(x, y, r, u * 0.006, tint);
      oval(x - r * 0.12, y - u * 0.008, r * 0.55, u * (theme === 'meadow' ? 0.02 : 0.012), tint);
    }
  }
  function port(base, tall, silhouette) {
    let x = -2;
    while (x < w) {
      const width = u * (0.021 + 0.068 * random());
      const height = (0.27 + random() ** 2) * tall;
      const y = base - height;
      rect(x, y, width + 1, height + 2, silhouette);
      rect(x, y, width, 2, '#f47f894d');
      rect(x, y + 2, width * 0.22, height - 2, '#e4baf916');
      if (random() > 0.6) {
        rect(x + width * 0.25, y - 8, width * 0.51, 8, silhouette);
        rect(x + width * 0.36, y - 23, 1.5, 19, silhouette);
        oval(x + width * 0.36, y - 23, 1.8, 1.8, '#ff8264');
      }
      for (let a = x + 4; a < x + width - 4; a += 7)
        for (let b = y + 6; b < base - 5; b += 8) {
          if (random() > 0.58) rect(a, b, 3.3, 2.2, random() > 0.22 ? '#ffbd75dd' : '#72f5ed99');
        }
      x += width;
    }
  }
  function coral(x, y, len, tilt, depth, color) {
    const a = x + len * Math.sin(tilt),
      b = y - len * Math.cos(tilt);
    c.lineCap = 'round';
    c.strokeStyle = color;
    c.lineWidth = len * 0.19;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
    if (depth > 0) {
      coral(a, b, len * 0.75, tilt - 0.6 * random(), depth - 1, color);
      coral(a, b, len * 0.67, tilt + 0.83 * random(), depth - 1, color);
    } else oval(a, b, 2, 2, '#ffe5c4b8');
  }
  gradient(0, h, [top, middle, light, gold, near]);
  if (theme === 'reef') {
    for (let i = 0; i < 15; i++) {
      const x = random() * w,
        width = random() * 0.19 * w;
      poly([x, 0, x + width, 0, x + width - u * 0.45, h * 0.9, x - u * 0.57, h * 0.9], '#9affee0b');
    }
    for (let i = 0; i < 95; i++) oval(random() * w, random() * h * 0.07, random() * u * 0.12, u * 0.003, '#c0fff934');
    lightSpot(0.72 * w, 0, u * 0.58, '#cffff595');
    for (let i = 0; i < 13; i++) {
      const x = random() * w,
        y = h * (0.16 + random() * 0.39),
        r = u * (0.004 + random() * 0.014);
      oval(x, y, r * 1.55, r * 0.63, '#0e457e65');
      poly([x - r, y, x - 2.6 * r, y - r, x - 2.4 * r, y + r], '#0e457e65');
    }
    hill(0.86, 0.22, far);
    hill(0.96, 0.18, near, 1);
    for (let i = 0; i < 15; i++)
      coral(
        random() * w,
        h * 1.025,
        (0.025 + random() * 0.057) * u,
        random() - 0.5,
        4,
        ['#197d88', '#d7657e', '#224a79', '#418e9e'][i % 4],
      );
    for (let i = 0; i < 62; i++) {
      const r = u * random() * 0.081;
      oval(random() * w, h + 5, r * 1.26, r * 0.66, '#0a1938');
    }
  } else if (theme === 'cosmos') {
    gradient(0, h, [top, middle, near]);
    for (let i = 0; i < 33; i++) {
      lightSpot(random() * w, random() * h, u * (0.17 + random() * 0.41), i % 3 ? '#197ef824' : '#ce37fc1f');
    }
    air();
    for (let i = 0; i < 190; i++) {
      const x = (i * w) / 190,
        y = h * (0.36 + 0.083 * Math.sin(i * 0.028) + 0.049 * Math.cos(i * 0.053));
      const g = c.createLinearGradient(x, y - h * 0.22, x, y + 2);
      g.addColorStop(0, '#2effbf00');
      g.addColorStop(0.83, '#57eaca42');
      g.addColorStop(1, '#99ffd7ac');
      rect(x, y - h * 0.22, w / 190 + 0.32, h * 0.22, g);
    }
    const r = u * 0.132;
    c.save();
    c.translate(w * 0.82, h * 0.18);
    c.rotate(-0.49);
    lightSpot(0, 0, r * 1.9, '#ff88df73');
    const planet = c.createLinearGradient(0, -r, 0, r);
    planet.addColorStop(0, '#ffdb98');
    planet.addColorStop(0.42, '#ea75ac');
    planet.addColorStop(1, '#5b367c');
    oval(0, 0, r, r, planet);
    c.save();
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.clip();
    for (let i = 0; i < 19; i++) rect(-r, (random() * 2 - 1) * r, r * 2, random() * r * 0.075, '#ffdccc47');
    c.restore();
    for (const n of [1.55, 1.68, 1.73]) {
      c.beginPath();
      c.ellipse(0, 0, r * n, r * 0.24, 0, -0.94, Math.PI + 0.94);
      c.lineWidth = n === 1.55 ? r * 0.072 : 1.4;
      c.strokeStyle = '#e5b7fccc';
      c.stroke();
    }
    c.restore();
  } else if (theme !== 'plain') {
    if (theme !== 'meadow') air();
    const x = w * 0.76,
      y = h * (theme === 'city' ? 0.38 : 0.21);
    const r = u * (theme === 'city' ? 0.135 : 0.081);
    lightSpot(x, y, r * 3, '#ffdc9386');
    oval(x, y, r, r, '#fff6ce');
    if (theme === 'harbor') oval(x + r * 0.33, y - r * 0.27, r * 0.89, r * 0.89, middle);
    if (theme === 'city')
      for (let i = 0; i < 6; i++) rect(x - r, y + r * (0.1 + 0.15 * i), r * 2, 1 + 0.72 * i, '#fa7386');
    clouds();
    hill(0.58, 0.18, far);
    hill(0.64, 0.14, near, 1);
    if (theme === 'meadow') {
      hill(0.74, 0.22, '#7ac26a', 1);
      hill(0.8, 0.13, '#9acf62', 2);
      hill(0.89, 0.15, '#58a95d', 3);
      for (let i = 0; i < 18; i++) {
        const x = random() * w,
          y = h * (0.63 + random() * 0.1),
          r = u * (0.025 + random() * 0.04);
        rect(x - r * 0.08, y - r, r * 0.16, r, '#644953');
        oval(x, y - r * 1.5, r * 0.72, r * 1.13, '#27736a');
        oval(x - r * 0.14, y - r * 1.82, r * 0.57, r * 0.82, '#40a463');
        oval(x - r * 0.29, y - r * 2.13, r * 0.32, r * 0.41, '#91ce57');
      }
      for (let i = 0; i < 200; i++) {
        const px = random() * w,
          py = h * (0.8 + random() * 0.2);
        oval(px, py, 2 + random() * 5, 1.5, '#154e603d');
        if (i % 6 === 0) oval(px, py - 3, 2.8, 2.6, i % 3 ? '#ffd558' : '#fff2ae');
      }
    } else if (theme === 'dunes') {
      for (let i = 0; i < 14; i++) {
        const x = random() * w,
          y = h * (0.26 + random() * 0.32),
          r = u * (0.035 + random() * 0.115);
        poly([x - r, h * 0.68, x - r * 0.5, y, x + r * 0.47, y, x + r, h * 0.68], i % 2 ? '#cc654b' : '#ab4c4c');
        poly([x + r * 0.17, y, x + r * 0.47, y, x + r, h * 0.68, x + r * 0.2, h * 0.68], '#7a3852');
      }
      hill(0.76, 0.13, '#f3965c', 2);
      hill(0.85, 0.15, '#b7554d', 1);
      hill(0.98, 0.15, '#632d49', 3);
    } else {
      port(h * 0.605, u * (theme === 'city' ? 0.24 : 0.064), near);
      gradient(h * 0.61, h, ['#fc958a', '#614789', '#242554', '#101733']);
      for (let i = 0; i < 800; i++) {
        const y = random(),
          x = random();
        rect(
          w * x,
          h * (0.61 + 0.39 * y),
          u * (0.005 + 0.06 * y * random()),
          1 + 1.5 * y,
          Math.abs(x - 0.76) < 0.05 + random() * 0.08 ? '#ffcda661' : '#a273c930',
        );
      }
      if (theme === 'city') {
        port(h * 0.897, u * 0.12, '#111730');
        gradient(h * 0.9, h, ['#392a62', '#101535']);
        for (let i = 0; i < 10; i++) rect(i * w * 0.1, h * 0.954, w * 0.052, 3, '#64f9ed');
      }
    }
  }
  const dots = Array.from({ length: 36 }, () => [random(), random(), random()]);
  const wrap = (v) => v - Math.floor(v);
  return {
    accent,
    paint(t) {
      ctx.drawImage(sheet, 0, 0, w, h);
      if (theme === 'plain') return;
      ctx.save();
      for (const [x, y, r] of dots) {
        if (theme === 'reef') {
          ctx.strokeStyle = '#c3fff87a';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(x * w + Math.sin(t * 1.5 + 13 * y) * 8, wrap(y - t * (0.025 + 0.03 * r)) * h, 1 + r * 5, 0, tau);
          ctx.stroke();
        } else if (theme === 'harbor' || theme === 'city') {
          ctx.fillStyle = '#ffdfaa63';
          ctx.fillRect(w * wrap(x + t * r * 0.027), h * (0.625 + 0.27 * y), 4 + 22 * r, 1.4);
        } else {
          ctx.globalAlpha = 0.43 + 0.33 * Math.cos(12 * x + t * 2.6);
          ctx.fillStyle = theme === 'dunes' ? '#ffd0ac' : '#feffe3';
          ctx.fillRect(w * wrap(x + t * 0.009), h * wrap(y + t * (0.018 + r * 0.048)), 1 + 2 * r, 1 + 3 * r);
        }
      }
      ctx.restore();
    },
    dispose() {
      sheet.width = sheet.height = 0;
    },
  };
}

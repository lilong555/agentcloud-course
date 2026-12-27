// Paint the distant scenery once per game. Live details use elapsed time in the foreground.
const colors = {
  valley: ['#11153c', '#313267', '#773f7e', '#f19390', '#402252', '#1d1a45', '#ffe490'],
  pond: ['#124766', '#186c79', '#3ab29b', '#408e91', '#155a69', '#0e3955', '#ffdf76'],
  harbor: ['#111940', '#443b85', '#fd9289', '#ffd58a', '#402c64', '#193863', '#6ff8ec'],
  sky: ['#345092', '#80cbeb', '#ffe2ae', '#ffd273', '#918bba', '#34457d', '#ffdb70'],
  cosmos: ['#070e2c', '#25195b', '#1f487d', '#4c50ae', '#27225c', '#131530', '#6bfcff'],
  meadow: ['#2c8eb8', '#71d8e4', '#ffecaf', '#f8ca72', '#5c9d85', '#205a60', '#ffdb78'],
  reef: ['#33cad0', '#117ba6', '#0f487e', '#162857', '#14416c', '#0b203f', '#76ffe1'],
  city: ['#1a1745', '#783b97', '#ff656b', '#ffbf74', '#442b69', '#151b44', '#6af4ee'],
  dunes: ['#313074', '#b85561', '#ff9056', '#ffd67b', '#ca6455', '#612c4a', '#ffda77'],
  plain: ['#0d152e', '#172844', '#1a2843', '#192440', '#122039', '#111935', '#86ffef'],
};
const tau = 2 * Math.PI;
export function scenery(sdk, theme, look = 'classic', art = {}) {
  const { ctx, canvas, width: w, height: h } = sdk;
  const u = Math.min(w, h);
  const motifs = new Set(Array.isArray(art.motifs) ? art.motifs : []);
  const sheet = canvas.ownerDocument.createElement('canvas');
  sheet.width = Math.min(2048, Math.round(w * 1.5));
  sheet.height = Math.min(1440, Math.round(h * 1.5));
  const c = sheet.getContext('2d');
  c.scale(sheet.width / w, sheet.height / h);
  let seed = 48509;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const [top, middle, light, gold, far, near, baseAccent] = colors[theme] ?? colors.plain;
  const accent =
    { pixel: '#fcdb62', neon: '#3ff2ff', ink: '#f6cf98', candy: '#ffbedd', facets: '#acffcb' }[look] ?? baseAccent;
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
  if (theme === 'valley') {
    air();
    clouds();
    for (let i = 0; i < 5; i++)
      hill(0.5 + i * 0.14, 0.26 + i * 0.02, ['#81527a', '#653760', '#442859', '#2a1950', '#121435'][i], i);
    for (let i = 0; i < 85; i++) rect(w * random(), h * (0.75 + random() * 0.2), 1 + random() * 3, 2, '#ffd58f83');
  } else if (theme === 'pond') {
    lightSpot(w * 0.38, h * 0.22, u * 0.71, '#a3faff63');
    for (let i = 0; i < 68; i++) {
      const x = random() * w,
        y = random() * h;
      oval(x, y, u * (0.015 + random() * 0.091), 1.4, '#bbffd733');
      if (x > w * 0.126 && x < w * 0.874 && y > h * 0.184 && y < h * 0.852) continue;
      const r = (0.01 + random() * 0.058) * u;
      oval(x, y, r, r * 0.68, i % 2 ? '#3ca872' : '#28775e');
      if (i % 6 === 0) {
        for (let j = 0; j < 6; j++)
          oval(x + r * 0.27 * Math.sin(j), y + r * 0.22 * Math.cos(j), r * 0.13, r * 0.38, '#ffc9df', null, -j);
        oval(x, y, r * 0.16, r * 0.14, '#ffe168');
      }
    }
  } else if (theme === 'reef') {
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
  } else if (theme === 'sky') {
    gradient(0, h, [top, middle, light, '#de8fac']);
    lightSpot(w * 0.73, h * 0.29, u * 0.42, '#fff0bbca');
    oval(w * 0.73, h * 0.29, u * 0.075, u * 0.075, '#fff0ca');
    for (let i = 0; i < 48; i++) {
      const x = w * random(),
        y = h * (0.2 + 0.72 * random()),
        r = u * (0.04 + 0.09 * random());
      oval(x, y, r * 1.9, r * 0.23, '#fff5df53');
      oval(x + r * 0.25, y - r * 0.12, r * 0.86, r * 0.39, '#fff7e055');
    }
    for (const [left, top, scale] of [
      [0.2, 0.41, 0.09],
      [0.76, 0.56, 0.135],
      [0.42, 0.78, 0.105],
    ]) {
      const x = w * left,
        y = h * top,
        r = u * scale;
      poly([x - r, y, x + r, y, x + r * 0.5, y + r * 0.69, x - r * 0.15, y + r * 1.2], far);
      poly([x - r, y, x - r * 0.15, y + r * 1.2, x - r * 0.08, y], near);
      oval(x, y, r, r * 0.22, '#67a996');
      for (let i = 0; i < 5; i++) {
        const px = x + r * (i - 2) * 0.29,
          py = y - r * (0.35 + 0.54 * random());
        poly([px, py, px - r * 0.15, y, px + r * 0.15, y], i % 2 ? '#27737d' : '#438a89');
      }
      rect(x + r * 0.3, y + r * 0.09, r * 0.12, r * 0.73, '#b5fbf590');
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
  if (motifs.has('fence')) {
    for (const f of [0.77, 0.8]) rect(0, h * f, w, u * 0.012, '#8d533d');
    for (let i = 0; i < 21; i++) {
      const x = (i * w) / 20,
        y = h * 0.735;
      rect(x, y, u * 0.019, h * 0.105, '#965f40');
      rect(x, y, u * 0.006, h * 0.105, '#ffe6a290');
    }
  }
  if (motifs.has('moon') && ['plain', 'valley'].includes(theme)) {
    const x = w * 0.75,
      y = h * 0.21,
      r = u * 0.081;
    lightSpot(x, y, r * 2.8, '#ffdb9583');
    oval(x, y, r, r, '#fffad6');
    oval(x + r * 0.35, y - r * 0.25, r * 0.87, r * 0.87, middle);
  }
  if (motifs.has('bamboo')) {
    for (let i = 0; i < 12; i++) {
      c.save();
      c.translate((i % 2 ? w : 0) + (random() - 0.55) * w * 0.36, h);
      c.rotate((random() - 0.5) * 0.38);
      for (let n = 0; n < 12; n++) {
        c.fillStyle = n % 2 ? '#174e54bd' : '#153c50cd';
        c.fillRect(0, -h * 0.097, u * 0.019, h * 0.095);
        c.translate(0, -h * 0.097);
        if (random() > 0.5)
          for (let j = -2; j <= 2; j++) {
            c.save();
            c.rotate(j * 0.38 + (i % 2 ? 1 : -1));
            poly([0, 0, u * 0.017, -u * 0.05, 0, -u * (0.06 + random() * 0.08)], '#0a283dba');
            c.restore();
          }
      }
      c.restore();
    }
  }
  if (motifs.has('orbits')) {
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.ellipse(0.7 * w, 0.35 * h, u * (0.46 + i * 0.11), u * (0.15 + i * 0.045), -0.45, 0, tau);
      c.strokeStyle = '#ffecc465';
      c.lineWidth = 1.5;
      c.stroke();
    }
  }
  if (motifs.has('aurora') && theme !== 'cosmos') {
    for (let i = 0; i < 120; i++) {
      const y = h * (0.31 + 0.065 * Math.cos(i * 0.093) + 0.052 * Math.sin(i * 0.059));
      const g = c.createLinearGradient(0, y - h * 0.26, 0, y);
      g.addColorStop(0, '#a162f200');
      g.addColorStop(0.89, '#70ffcc69');
      g.addColorStop(1, '#a4fff935');
      rect((i * w) / 120, y - h * 0.26, w / 120 + 1, h * 0.26, g);
    }
  }
  const tints = {
    night: ['#0201238a', '#2012474f', '#0c063667'],
    dawn: ['#7f7bfc29', '#ffd3a246', '#f7a6612a'],
    dusk: ['#150d564c', '#ff995c4a', '#441b5a50'],
    day: ['#59e0f122', '#fff2bd20', '#00567b11'],
  };
  if (tints[art.tint]) gradient(0, h, tints[art.tint]);
  // Bake the independent art direction into the scenery once per instance.
  if (look === 'neon') {
    gradient(0, h, ['#23075455', '#97009050', '#02001eca']);
    c.beginPath();
    for (let n = -8; n <= 8; n++) {
      c.moveTo(w * (0.5 + 0.032 * n), h * 0.69);
      c.lineTo(w * (0.5 + 0.15 * n), h);
    }
    for (let n = 0; n < 10; n++) {
      const y = h * (0.69 + 0.31 * (n / 10) ** 2);
      c.moveTo(0, y);
      c.lineTo(w, y);
    }
    c.strokeStyle = '#50ffeb83';
    c.lineWidth = 1.4;
    c.stroke();
    for (let y = 0; y < h; y += 4) rect(0, y, w, 0.8, '#ff9bff29');
  } else if (look === 'candy') {
    gradient(0, h, ['#e664a948', '#ffafb153', '#7728774b']);
    for (let i = 0; i < 34; i++) {
      const x = w * random(),
        y = h * random(),
        d = u * (0.015 + random() * 0.06);
      oval(x, y, d, d, ['#ff88b973', '#c1ffff49', '#ffe65d68'][i % 3]);
      oval(x - d * 0.36, y - d * 0.41, d * 0.23, d * 0.16, '#fff9ee89');
    }
    for (let j = 0; j < 3; j++)
      for (let x = 0; x < w + u * 0.12; x += u * 0.105)
        oval(
          x,
          h * (0.935 + j * 0.043) + random() * u * 0.04,
          u * 0.082,
          u * 0.07,
          ['#ffc4d4ab', '#fff0c8bc', '#ef93c6cc'][j],
        );
  } else if (look === 'ink') {
    gradient(0, h, ['#feeab7aa', '#faf3dc77', '#51504688']);
    oval(w * 0.76, h * 0.24, u * 0.081, u * 0.081, '#b93528e6');
    for (let i = 0; i < 4; i++)
      hill(0.58 + 0.145 * i, 0.21 + i * 0.023, ['#45565941', '#34484a83', '#213634b7', '#162628df'][i], i);
    for (let i = 0; i < 260; i++) rect(w * random(), h * random(), u * 0.012 * random() + 0.2, 1, '#906d4230');
  } else if (look === 'facets') {
    for (let row = 0; row < 4; row++) {
      const unit = w / 8;
      for (let x = -unit * 0.5; x < w; x += unit) {
        const y = h * (0.53 + 0.14 * row + 0.17 * random());
        poly([x, h, x + unit * 0.8, y, x + unit, h], ['#4a99b842', '#55709388', '#21445bca', '#052747ee'][row]);
        poly(
          [x + unit, h, x + unit * 0.8, y, x + unit * 2, h],
          ['#ace79d4a', '#83e7cb71', '#508777c2', '#0e3a43f3'][row],
        );
      }
    }
  } else if (look === 'pixel') {
    const cell = Math.max(3, Math.round(u / 82));
    const low = canvas.ownerDocument.createElement('canvas');
    low.width = Math.round(w / cell);
    low.height = Math.round(h / cell);
    low.getContext('2d').drawImage(sheet, 0, 0, low.width, low.height);
    c.imageSmoothingEnabled = false;
    c.drawImage(low, 0, 0, w, h);
    low.width = low.height = 0;
    for (let i = 0; i < 48; i++)
      rect(Math.floor((random() * w) / cell) * cell, Math.floor((random() * h) / cell) * cell, cell, cell, '#fffabe70');
  }
  const dots = Array.from({ length: 36 }, () => [random(), random(), random()]);
  const wrap = (v) => v - Math.floor(v);
  function accents(t) {
    ctx.save();
    if (motifs.has('windmill')) {
      for (const [px, py, scale] of [
        [0.083, 0.5, 0.102],
        [0.93, 0.42, 0.081],
      ]) {
        ctx.save();
        ctx.translate(w * px, h * py);
        const r = u * scale;
        ctx.fillStyle = '#fff1c5';
        ctx.beginPath();
        ctx.moveTo(-r * 0.14, 0);
        ctx.lineTo(-r * 0.32, r * 2.25);
        ctx.lineTo(r * 0.32, r * 2.25);
        ctx.lineTo(r * 0.14, 0);
        ctx.fill();
        ctx.fillStyle = '#966150';
        ctx.fillRect(-r * 0.08, r * 1.64, r * 0.16, r * 0.61);
        ctx.rotate(t * (0.6 + px * 0.4) + px);
        for (let j = 0; j < 4; j++) {
          ctx.fillStyle = j % 2 ? '#ffb45c' : '#fff4ce';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-r * 0.03, -r);
          ctx.lineTo(r * 0.28, -r * 0.88);
          ctx.lineTo(r * 0.16, -r * 0.36);
          ctx.fill();
          ctx.rotate(Math.PI * 0.5);
        }
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.135, 0, tau);
        ctx.fillStyle = '#6e4755';
        ctx.fill();
        ctx.restore();
      }
    }
    if (motifs.has('sailboat')) {
      ctx.save();
      ctx.translate(w * (wrap(0.22 + t * 0.035) * 1.24 - 0.12), h * 0.76 + Math.sin(t * 2) * 3);
      ctx.scale(u * 0.00165, u * 0.00165);
      ctx.rotate(Math.sin(t * 1.4) * 0.043);
      ctx.fillStyle = '#ffe9ba';
      ctx.fillRect(-2, -64, 3, 66);
      ctx.beginPath();
      ctx.moveTo(4, -61);
      ctx.lineTo(35, -7);
      ctx.lineTo(4, -7);
      ctx.fill();
      ctx.fillStyle = '#ffce7a';
      ctx.beginPath();
      ctx.moveTo(-6, -47);
      ctx.lineTo(-33, -9);
      ctx.lineTo(-6, -6);
      ctx.fill();
      ctx.fillStyle = '#ff7355';
      ctx.beginPath();
      ctx.moveTo(-47, -3);
      ctx.lineTo(48, -3);
      ctx.lineTo(35, 12);
      ctx.lineTo(-38, 12);
      ctx.fill();
      ctx.fillStyle = '#ffe9ba';
      ctx.fillRect(-48, -3, 96, 3);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#ffe7b451';
        ctx.fillRect(-32 - 14 * i + 8 * Math.sin(t * 2 + i), 12 + i * 4, 36, 1.8);
      }
      ctx.restore();
    }
    if (motifs.has('waves')) {
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = '#9bfafa5c';
        for (let i = 0; i <= 70; i++)
          ctx.lineTo((w * i) / 70, h * (0.69 + 0.07 * k + 0.008 * Math.sin(i * 0.62 - k + t * 1.7)));
        ctx.stroke();
      }
    }
    if (motifs.has('koi')) {
      for (let i = 0; i < 7; i++) {
        ctx.save();
        ctx.translate(w * wrap(i * 0.145 + t * 0.043), h * (0.33 + 0.062 * i + 0.04 * Math.sin(i + 1.2 * t)));
        const r = u * (0.016 + 0.003 * (i % 3));
        ctx.fillStyle = '#9be8fa4a';
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.42, 0, 0, tau);
        ctx.moveTo(-r * 0.66, 0);
        ctx.lineTo(-r * 1.52, -r * 0.53);
        ctx.lineTo(-r * 1.52, r * 0.53);
        ctx.fill();
        ctx.restore();
      }
    }
    if (motifs.has('balloons')) {
      for (let j = 0; j < 3; j++) {
        ctx.save();
        ctx.translate(w * wrap(j * 0.39 + 0.08 + t * 0.012), h * (0.25 + j * 0.12 + 0.05 * Math.sin(t * 0.57 + j)));
        const r = u * (0.03 + 0.02 * j);
        ctx.fillStyle = '#d5755eae';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.79, r, 0, 0, tau);
        ctx.fill();
        ctx.fillStyle = '#ffe196';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.36, r, 0, 0, tau);
        ctx.fill();
        ctx.fillStyle = '#774960';
        ctx.fillRect(-r * 0.21, r * 0.99, r * 0.42, r * 0.39);
        ctx.restore();
      }
    }
    for (const [x, y, r] of dots) {
      ctx.globalAlpha = 0.45 + 0.29 * Math.cos(y * 17 + t * 2.2);
      if (motifs.has('fireflies')) {
        ctx.fillStyle = '#ffef87';
        ctx.fillRect(w * x + 12 * Math.sin(t + x * 33), y * h + 9 * Math.cos(t), 2 + r * 3, 2 + r * 3);
      }
      if (motifs.has('rain')) {
        const px = w * wrap(x - t * 0.095),
          py = wrap(y + t * 0.73) * h;
        ctx.strokeStyle = '#c0f3ff89';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 3, py + u * 0.033);
        ctx.stroke();
      }
      if (motifs.has('mist') && r < 0.43) {
        ctx.fillStyle = '#f1ffff32';
        ctx.beginPath();
        ctx.ellipse(w * wrap(x + t * 0.023), y * h, u * 0.244, u * 0.015, 0, 0, tau);
        ctx.fill();
      }
      if (motifs.has('shootingStars') && r < 0.13) {
        const d = wrap(x + t * 0.164),
          px = w * (1 - d),
          py = h * (y * 0.27 + 0.45 * d);
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = '#ffe3c8b8';
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + w * 0.05, py - h * 0.022);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  return {
    accent,
    paint(t) {
      ctx.drawImage(sheet, 0, 0, w, h);
      if (motifs.size) accents(t);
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

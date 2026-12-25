// Particle effects on one full-screen canvas. Positions are viewport pixels.
window.LudoFx = (() => {
  const TAU = Math.PI * 2;
  const MAX = 700;
  const still = () => document.documentElement.hasAttribute('data-calm');
  const palettes = new Map();
  let canvas, ctx, dpr, w, h, unit;
  let parts = [], raf = 0, last = 0;
  let raining = 0, owed = 0, nextShot = 0;

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const easeOut = (t) => 1 - (1 - t) ** 3;

  // ---------- colour ----------

  // The canvas cannot read var() or color-mix(), so the browser resolves them first.
  const css = (color) => {
    canvas.style.color = color;
    return getComputedStyle(canvas).color;
  };

  const DOT = [[0, 1], [.25, .7], [.55, .25], [1, 0]];
  const RING = [[.6, 0], [.8, .35], [.88, 1], [.93, .5], [1, 0]];

  // A soft round picture in one colour. The stops are [distance from the centre, opacity].
  const sprite = (color, stops) => {
    const pic = document.createElement('canvas'), size = 256, half = size / 2;
    pic.width = pic.height = size;
    const g = pic.getContext('2d'), fade = g.createRadialGradient(half, half, 0, half, half, half);
    for (const [at, alpha] of stops) fade.addColorStop(at, `rgb(0 0 0 / ${alpha})`);
    g.fillStyle = fade;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, size, size);
    return pic;
  };

  // tones: nine steps, 0 dark, 4 the colour itself, 8 light, so turning paper can catch the light.
  const palette = (main, dark = `color-mix(in srgb, ${main}, var(--ink) 50%)`, light = `color-mix(in srgb, ${main}, white 65%)`) => {
    const key = main + dark;
    if (!palettes.has(key)) {
      const mix = (a, b, share) => css(`color-mix(in srgb, ${a}, ${b} ${share * 25}%)`);
      const tones = Array.from({ length: 9 }, (_, i) => (i < 4 ? mix(dark, main, i) : mix(main, light, i - 4)));
      palettes.set(key, { tones, dot: sprite(tones[4], DOT), glow: sprite(tones[6], DOT), ring: sprite(tones[4], RING) });
    }
    return palettes.get(key);
  };
  const paperColors = () => [
    ...['red', 'green', 'yellow', 'blue'].map((c) => palette(`var(--${c})`, `var(--${c}-dark)`, `var(--${c}-light)`)),
    palette('var(--glow)', 'var(--yellow-dark)', 'white'),
  ];

  // ---------- drawing ----------

  const place = (x, y, rot, sx, sy = sx) => {
    const c = Math.cos(rot) * dpr, s = Math.sin(rot) * dpr;
    ctx.setTransform(c * sx, s * sx, -s * sy, c * sy, x * dpr, y * dpr);
  };

  const drawSprite = (pic, x, y, rx, ry = rx) => {
    place(x, y, 0, 1);
    ctx.drawImage(pic, -rx, -ry, rx * 2, ry * 2);
  };

  const star = new Path2D();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? .5 : 1, a = i * TAU / 10 - TAU / 4;
    star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  star.closePath();

  const drawFlash = (p, t) => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - t) ** 1.5;
    drawSprite(p.pal.glow, p.x, p.y, p.r * (.5 + .5 * easeOut(t)));
    drawSprite(p.core, p.x, p.y, p.r * .7 * (1 - t));
  };

  const drawRing = (p, t) => {
    const r = p.r * easeOut(t);
    ctx.globalAlpha = (1 - t) ** .8;
    drawSprite(p.pal.ring, p.x, p.y, r);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= .7;
    drawSprite(p.core, p.x, p.y, r * .97);
  };

  const drawSpark = (p, t) => {
    const fade = 1 - t ** 3;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .5 * fade;
    drawSprite(p.pal.glow, p.x, p.y, p.size * 3.5);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade;
    const speed = Math.hypot(p.vx, p.vy);
    place(p.x, p.y, Math.atan2(p.vy, p.vx), p.size * (1 - t * .6));
    ctx.beginPath();
    ctx.arc(0, 0, 1, -TAU / 4, TAU / 4);
    ctx.lineTo(-2 - speed * .045 / unit, 0);
    ctx.fillStyle = p.pal.tones[p.tone];
    ctx.fill();
  };

  const drawStar = (p, t) => {
    const size = p.size * Math.min(1, p.age * 9) * (t > .6 ? 1 - ((t - .6) / .4) ** 2 : 1);
    place(p.x, p.y, p.rot, size);
    ctx.lineJoin = 'round';
    ctx.lineWidth = .5;
    ctx.strokeStyle = p.pal.tones[1];
    ctx.stroke(star);
    ctx.lineWidth = .16;
    ctx.fillStyle = ctx.strokeStyle = p.pal.tones[4];
    ctx.fill(star);
    ctx.stroke(star);
    place(p.x - size * .1, p.y - size * .14, p.rot, size * .52);
    ctx.fillStyle = p.pal.tones[7];
    ctx.fill(star);
  };

  const drawPuff = (p, t) => {
    ctx.globalAlpha = p.alpha * (1 - t) ** 1.5;
    const r = p.size * (.5 + easeOut(t));
    drawSprite(p.pal.dot, p.x, p.y, r, r * .75);
  };

  // A square turning about its own tilted axis: the cosine is both its height and how lit it is.
  const drawSquare = (p) => {
    const phase = p.phase + p.rate * p.age, turn = Math.cos(phase);
    place(p.x + Math.sin(phase / 2) * p.sway, p.y, p.rot, p.size, p.size * (Math.abs(turn) + .05));
    ctx.rotate(p.skew);
    ctx.fillStyle = p.pal.tones[Math.round(4.6 + turn * 3)];
    ctx.fillRect(-.5, -.5 * p.ratio, 1, p.ratio);
  };

  // A curled ribbon: a strip around a turning helix, far side first.
  const drawRibbon = (p) => {
    const phase = p.phase + p.rate * p.age, steps = 18, curl = .62;
    place(p.x + Math.sin(phase / 3) * p.sway, p.y, p.rot, p.size);
    for (const front of [false, true]) {
      for (let i = 0; i < steps; i++) {
        const a = phase + i * curl, depth = Math.cos(a + curl / 2);
        if (depth > 0 !== front) continue;
        const x1 = Math.sin(a) * .55, x2 = Math.sin(a + curl) * .55 + (front ? .04 : -.04), y = (i - steps / 2) * .17;
        ctx.fillStyle = p.pal.tones[Math.round(4.2 + depth * 3)];
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y + .19);
        ctx.lineTo(x2, y + .69);
        ctx.lineTo(x1, y + .5);
        ctx.fill();
      }
    }
  };

  // ---------- loop ----------

  const fit = () => {
    dpr = Math.min(devicePixelRatio, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    unit = Math.min(Math.max(Math.min(w, h) / 850, .6), 1.25);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
  };

  const frame = (now) => {
    const dt = Math.min((now - (last || now)) / 1000, .05);
    last = now;
    fit();
    if (raining > 0) rain(dt);
    parts = parts.filter((p) => (p.age += dt) < p.life && p.y < h + 60);
    for (const p of parts) {
      const keep = Math.exp(-p.drag * dt);
      p.vx *= keep;
      p.vy = p.vy * keep + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      p.draw(p, p.age / p.life);
    }
    raf = parts.length || raining > 0 ? requestAnimationFrame(frame) : 0;
  };

  const wake = () => {
    if (raf) return;
    fit();
    last = 0;
    raf = requestAnimationFrame(frame);
  };

  const add = (p) => {
    if (parts.length < MAX) parts.push({ vx: 0, vy: 0, g: 0, drag: 0, rot: 0, spin: 0, age: 0, ...p });
  };

  // ---------- effects ----------

  const paper = (colors, x, y, vx, vy) => {
    const depth = rnd(.65, 1.25), ribbon = Math.random() < .2, drag = 1.5;
    add({
      x, y, vx, vy, drag, life: 30,
      g: rnd(150, 240) * (.75 + depth / 4) * drag * (.55 + h / 2000),
      pal: pick(colors),
      size: (ribbon ? rnd(10, 14) : rnd(9, 15)) * depth * (.45 + unit * .55),
      ratio: rnd(.5, 1.1),
      skew: rnd(0, TAU),
      rot: ribbon ? rnd(-.7, .7) : rnd(0, TAU),
      spin: ribbon ? rnd(-.5, .5) : rnd(-1.6, 1.6),
      phase: rnd(0, TAU),
      rate: rnd(4, 10) * (Math.random() < .5 ? -1 : 1),
      sway: rnd(8, 24) * unit,
      draw: ribbon ? drawRibbon : drawSquare,
    });
  };

  const rain = (dt) => {
    const colors = paperColors(), amount = Math.min(Math.max(w / 1100, .45), 1.3);
    raining -= dt;
    nextShot -= dt;
    owed += dt * 42 * amount;
    for (; owed >= 1; owed--) paper(colors, rnd(-20, w + 20), -30, rnd(-25, 25), rnd(80, 200));
    if (nextShot > 0) return;
    nextShot = 1.3;
    for (const side of [1, -1]) {
      for (let i = 0; i < 44 * amount; i++) {
        const power = rnd(.3, 1.1);
        paper(colors, side > 0 ? -20 : w + 20, h * rnd(.72, .8), side * w * .85 * power * rnd(.5, 1), -h * 1.75 * power * rnd(.8, 1));
      }
    }
  };

  return {
    mount(el) {
      canvas = el;
      ctx = canvas.getContext('2d');
      Object.assign(canvas.style, { position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' });
    },

    burst(x, y, color) {
      if (still()) return;
      wake();
      const pal = palette(color), white = palette('white');
      add({ x, y, pal, core: white.ring, r: 112 * unit, life: .55, draw: drawRing });
      for (let i = 0; i < 26; i++) {
        const a = (i + rnd(0, 1)) * TAU / 26, v = rnd(190, 620) * unit;
        add({
          x, y, pal, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * unit, g: 520 * unit, drag: 3.2,
          life: rnd(.45, .9), size: rnd(2.2, 4.4) * unit, tone: pick([3, 4, 4, 6]), draw: drawSpark,
        });
      }
      for (let i = 0; i < 9; i++) {
        const a = (i + rnd(.1, .9)) * TAU / 9, v = rnd(170, 360) * unit;
        add({
          x, y, pal, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 170 * unit, g: 780 * unit, drag: 1.5,
          life: rnd(.8, 1.25), size: rnd(6, 12) * unit, rot: rnd(0, TAU), spin: rnd(-7, 7), draw: drawStar,
        });
      }
      add({ x, y, pal, core: white.dot, r: 125 * unit, life: .36, draw: drawFlash });
    },

    dust(x, y) {
      if (still()) return;
      wake();
      // Brown shows on the cream tiles, cream shows on the coloured ones.
      for (const [pal, dy] of [[palette('var(--walnut-light)'), 2], [palette('var(--cream)'), -4]]) {
        for (let i = 0; i < 6; i++) {
          const side = i % 2 ? 1 : -1;
          add({
            x: x + side * rnd(5, 13) * unit, y: y + (dy + rnd(-2, 2)) * unit, pal, alpha: rnd(.5, .8),
            vx: side * rnd(35, 125) * unit, vy: -rnd(4, 40) * unit, drag: 4,
            life: rnd(.35, .55), size: rnd(8, 14) * unit, draw: drawPuff,
          });
        }
      }
    },

    confetti(ms) {
      if (still()) return;
      wake();
      raining = ms / 1000;
      owed = nextShot = 0;
    },

    clear() {
      cancelAnimationFrame(raf);
      raf = raining = 0;
      parts = [];
      canvas.width = canvas.width; // wipes the canvas
    },
  };
})();

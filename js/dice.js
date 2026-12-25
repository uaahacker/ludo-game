(() => {
  'use strict';

  // Each face: the turn that carries the front of the cube onto it. Opposite faces add up to 7.
  const FACE = { 1: '', 2: 'rotateX(90deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 5: 'rotateX(-90deg)', 6: 'rotateY(180deg)' };
  const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const R = 0.17; // edge radius, in cube sides
  const LENGTH = 900;
  const calm = () => document.documentElement.hasAttribute('data-calm');
  const matrix = (transform) => new DOMMatrix(transform);

  // Seen from high above and a little to the side, so the top face is by far the largest
  const pose = (value) => matrix('rotateX(-60deg) rotateY(-27deg) rotateX(90deg)').multiply(matrix(FACE[value]).inverse());

  const cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
  const minus = (a, b) => a.map((n, i) => n - b[i]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const normalise = (v) => v.map((n) => n / Math.hypot(...v));

  // The cube is a closed shell of flat panels that share their corners: 6 faces, 2 strips along each of the
  // 12 edges, 4 triangles on each of the 8 corners. A panel is three points, its origin and the ends of its two
  // sides, with the direction the rounded surface faces at each of them. An inner core hides the hairline joints.
  const PANELS = (() => {
    const list = [];
    for (const [value, turn] of Object.entries(FACE)) {
      const m = matrix(turn), carry = (x, y, z) => { const p = m.transformPoint({ x, y, z }); return [p.x, p.y, p.z]; };
      const square = (f, z) => [[-f, -f], [f, -f], [-f, f]].map(([x, y]) => carry(x, y, z));
      const flat = [0, 0, 0].map(() => carry(0, 0, 1));
      list.push({ kind: 'core', points: square(.43, .445), normals: flat });
      list.push({ kind: 'face', value, points: square(.5 - R, .5), normals: flat });
    }
    const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], XY = [1, 1, 0], YZ = [0, 1, 1], XZ = [1, 0, 1];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const signs = [x, y, z];
      const add = (kind, corners) => {
        const normals = corners.map(([direction, at]) => normalise(direction).map((n, i) => n * at[i]));
        list.push({ kind, normals, points: corners.map(([, at], c) => at.map((sign, i) => sign * (.5 - R) + R * normals[c][i])) });
      };
      for (const triangle of [[XY, YZ, XZ], [X, XY, XZ], [Y, YZ, XY], [Z, XZ, YZ]]) add('corner', triangle.map((d) => [d, signs]));
      // Each strip runs along one axis to the next corner
      [[Y, YZ, Z], [X, XZ, Z], [X, XY, Y]].forEach(([a, middle, b], axis) => {
        if (signs[axis] > 0) return;
        const far = signs.map((n, i) => (i === axis ? -n : n));
        for (const [from, to] of [[a, middle], [middle, b]]) add('strip', [[from, signs], [to, signs], [from, far]]);
      });
    }
    return list.map(({ kind, value, points: [o, p, q], normals: [no, np, nq] }) => {
      let u = minus(p, o), v = minus(q, o);
      if (dot(cross(u, v), no) < 0) [u, v, np, nq] = [v, u, nq, np]; // the front must look outwards
      return { kind, value, o, u, v, w: Math.hypot(...u), h: Math.hypot(...v), normals: [no, np, nq] };
    });
  })();

  // Warm lamp from the top left; ivory in the shade turns plum, a tight highlight makes it glossy
  const LAMP = normalise([-.5, -.6, .78]), GLINT = normalise([-.36, -.08, 1]);
  const ivory = (light) => `rgb(${[[118, 134], [86, 158], [96, 132]].map(([dark, span]) => Math.round(Math.min(255, dark + span * light))).join(' ')})`;
  function brightness(m, [x, y, z]) {
    const p = m.transformPoint({ x, y, z, w: 0 }), n = [p.x, p.y, p.z];
    return .1 + .98 * Math.max(0, dot(n, LAMP)) + .7 * Math.pow(Math.max(0, dot(n, GLINT)), 40);
  }
  // Light changes evenly across a panel, so one linear gradient shades it smoothly.
  // Panels overlap their neighbours by about half a pixel on a 50px cube.
  const FROM = 0.006, OVER = 0.012;
  function shade(m, { w, h, normals }) {
    const [a, b, c] = normals.map((n) => brightness(m, n)), dx = (b - a) / w, dy = (c - a) / h;
    const ends = [-FROM, w + OVER].flatMap((x) => [-FROM, h + OVER].map((y) => a + dx * x + dy * y));
    return `linear-gradient(${Math.atan2(dx, -dy).toFixed(3)}rad, ${ivory(Math.min(...ends))}, ${ivory(Math.max(...ends))})`;
  }

  function mount(el, { onRoll }) {
    el.insertAdjacentHTML('beforeend', `<button type="button" class="ld-dice" aria-disabled="true">
      <i class="ld-dish"></i><i class="ld-call"></i><i class="ld-shadow"></i>
      <span class="ld-jump"><span class="ld-cube">${PANELS.map(({ kind, value }) => `<i class="ld-${kind}">${kind === 'face'
        ? PIPS[value].map((spot) => `<b style="left:${24 + spot % 3 * 26}%;top:${24 + Math.floor(spot / 3) * 26}%"></b>`).join('') : ''}</i>`).join('')}</span></span>
    </button>`);
    const button = el.lastElementChild;
    const cube = button.querySelector('.ld-cube'), jump = button.querySelector('.ld-jump'), shadow = button.querySelector('.ld-shadow');
    const panels = [...cube.children];
    let enabled = false, last = null, resting = pose(6), rolling = [];

    // The maths uses a cube one unit wide; --a scales it
    const size = (n) => `calc(var(--a) * ${n.toFixed(4)})`;
    panels.forEach((panel, i) => {
      const { o, u, v, w, h } = PANELS[i];
      const axes = [...u.map((n) => n / w), 0, ...v.map((n) => n / h), 0, ...normalise(cross(u, v)), 0, 0, 0, 0, 1].map((n) => +n.toFixed(5));
      panel.style.cssText = `width:${size(w + FROM + OVER)};height:${size(h + FROM + OVER)};transform:translate3d(${o.map(size)}) matrix3d(${axes}) translate(${size(-FROM)}, ${size(-FROM)})`;
    });

    const light = (m) => panels.forEach((panel, i) => { panel.style.background = shade(m, PANELS[i]); });
    function rest(m) {
      resting = m;
      cube.style.transform = m;
      light(m);
    }

    function describe() {
      const said = last ? `Last roll: ${last}` : 'Not rolled yet';
      button.setAttribute('aria-label', enabled ? `Roll the dice. ${said}` : `Dice. ${said}`);
      button.setAttribute('aria-disabled', !enabled); // not `disabled`, which would drop keyboard focus on every roll
      button.classList.toggle('on', enabled);
    }

    async function roll(value) {
      rolling.forEach((animation) => animation.finish());
      const before = resting;
      const after = matrix(`rotateZ(${Math.random() * 10 - 5}deg)`).multiply(pose(value));
      if (calm()) {
        rest(after);
        rolling = [cube.animate([{ opacity: 0 }, { opacity: 1 }], 200)];
      } else {
        rolling = tumble(before, after);
        resting = after;
        cube.style.transform = after;
      }
      await Promise.all(rolling.map((animation) => animation.finished));
      if (resting === after) light(after);
      last = value;
      describe();
    }

    function tumble(before, after) {
      // Turns on three axes at once, slowing to nothing at the resting pose
      const side = Math.random() < .5 ? -1 : 1, steps = 24;
      const turns = [-620 - Math.random() * 120, side * (330 + Math.random() * 120), side * 260];
      const poses = Array.from({ length: steps + 1 }, (_, i) => {
        const left = Math.pow(1 - Math.min(1, i / steps / .88), 1.9);
        return i ? matrix(`rotateX(${turns[0] * left}deg) rotateY(${turns[1] * left}deg) rotateZ(${turns[2] * left}deg)`).multiply(after) : before;
      });
      const up = 'cubic-bezier(.15,.6,.5,1)', down = 'cubic-bezier(.5,0,.85,.4)';
      const path = [[0, 0, 0, 1], [.24, -.78, side * .1, 1.14], [.5, 0, side * .13, 1], [.64, -.27, side * .07, 1.04], [.78, 0, side * .02, 1], [.87, -.07, 0, 1], [.95, 0, 0, 1], [1, 0, 0, 1]];
      const legs = (frame) => path.map((leg, i) => ({ ...frame(leg), offset: leg[0], easing: i % 2 ? down : up }));
      const spin = cube.animate(poses.map((pose) => ({ transform: pose.toString() })), LENGTH);

      let lit = 0; // the lamp stays put while the cube turns, so shade it again every other step
      requestAnimationFrame(function relight() {
        if (spin.playState === 'finished') return;
        const step = Math.round(spin.currentTime / LENGTH * steps / 2) * 2;
        if (step !== lit) light(poses[lit = step]);
        requestAnimationFrame(relight);
      });
      return [
        spin,
        jump.animate(legs(([, y, x, s]) => ({ transform: `translate(calc(var(--a) * ${x}), calc(var(--a) * ${y})) scale(${s})` })), LENGTH),
        shadow.animate(legs(([, y, x]) => ({ transform: `translate(calc(var(--a) * ${x - y * .3}), calc(var(--a) * ${-y * .12})) scale(${1 + y * .35})`, opacity: 1 + y * .7 })), LENGTH),
      ];
    }

    function setSeat(seat) { button.dataset.seat = seat; }
    function setEnabled(on) { enabled = on; describe(); }

    button.addEventListener('click', () => {
      if (!enabled) return;
      setEnabled(false); // a second tap must not roll again
      onRoll();
    });

    rest(pose(6));
    describe();
    return { roll, setSeat, setEnabled };
  }

  globalThis.LudoDice = { mount };
})();

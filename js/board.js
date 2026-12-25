(() => {
  'use strict';

  const SEATS = [0, 1, 2, 3];
  const NAMES = ['Red', 'Green', 'Yellow', 'Blue'];
  const HOME = 56;
  const RIM = 0.7; // frame width, in squares; board.css uses the same figure
  const YARD = [[0, 0], [9, 0], [9, 9], [0, 9]];
  const SOCKET = [[1.98, 1.98], [4.02, 1.98], [1.98, 4.02], [4.02, 4.02]];
  const calm = () => document.documentElement.hasAttribute('data-calm');
  let instances = 0;

  // ---------- The board surface: one static SVG, 100 units to a square ----------
  function surface(id) {
    const rules = LudoRules;
    const url = (name) => `url(#${id}${name})`;
    const rect = (x, y, w, h, r, attrs) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" ${attrs}/>`;
    const stops = (list) => list.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('');
    const linear = (name, list, attrs = 'x2="1" y2="1"') => `<linearGradient id="${id}${name}" ${attrs}>${stops(list)}</linearGradient>`;
    const radial = (name, list, attrs = '') => `<radialGradient id="${id}${name}" ${attrs}>${stops(list)}</radialGradient>`;
    // Two layers of noise stretched along the rail: broad bands, then fine pores
    const wood = (name, bands, pores, seed) => `<filter id="${id}${name}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${bands}" numOctaves="3" seed="${seed}"/>
      <feColorMatrix values="0 0 0 0 .16  0 0 0 0 .06  0 0 0 0 .03  1.9 0 0 0 -.66" result="bands"/>
      <feTurbulence type="fractalNoise" baseFrequency="${bands}" numOctaves="2" seed="${seed + 7}"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 .72  0 0 0 0 .44  0 1.5 0 0 -.68" result="light"/>
      <feTurbulence type="fractalNoise" baseFrequency="${pores}" numOctaves="2" seed="${seed + 3}"/>
      <feColorMatrix values="0 0 0 0 .14  0 0 0 0 .05  0 0 0 0 .03  0 0 2.4 0 -1.05" result="pores"/>
      <feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="light"/><feMergeNode in="bands"/><feMergeNode in="pores"/></feMerge></filter>`;
    const gold = url('gold');

    const defs = `<defs>
      ${wood('grain-h', '.0016 .034', '.006 .3', 4)}${wood('grain-v', '.034 .0016', '.3 .006', 9)}
      ${linear('gold', [[0, '#fff3c4'], [.3, '#e8b75c'], [.55, '#a86a22'], [.75, '#f3cf80'], [1, '#8a5518']])}
      ${linear('cream', [[0, '#fffaf0'], [.5, 'var(--cream)'], [1, '#f3e2c4']])}
      ${linear('gloss', [[0, '#fff', .55], [.5, '#fff', .1], [1, '#fff', 0]], 'x2=".25" y2="1"')}
      ${radial('dish', [[0, '#fffdf6'], [.62, 'var(--cream)'], [.86, '#e2caa0'], [1, '#a98457']], 'cx=".56" cy=".6" r=".62"')}
      ${radial('vignette', [[.5, '#2a1030', 0], [1, '#2a1030', .24]], 'cx=".42" cy=".36" r=".85"')}
      ${SEATS.map((s) => `<g data-seat="${s}">
        ${radial('enamel' + s, [[0, 'var(--c-light)'], [.42, 'var(--c)'], [1, 'var(--c-dark)']], 'cx=".3" cy=".22" r="1.02"')}
        ${linear('tile' + s, [[0, 'var(--c-light)'], [.38, 'var(--c)'], [1, 'var(--c-dark)']], 'x2=".7" y2="1.5"')}
        ${radial('well' + s, [[0, 'var(--c)'], [.75, 'var(--c-dark)'], [1, 'var(--c-dark)']], 'cx=".5" cy=".62" r=".75"')}
      </g>`).join('')}
      <g id="${id}bevel">
        <path d="M5 92V12a8 8 0 0 1 8-8h79" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3"/>
        <path d="M95.5 9v78a8 8 0 0 1-8 8H9" fill="none" stroke="#5b3413" stroke-opacity=".34" stroke-width="3"/>
      </g>
    </defs>`;

    // Frame: four mitred rails, the grain follows each rail
    const o = -RIM * 100, e = 1500 - o, rails = [
      ['grain-h', `${o},${o} ${e},${o} 1500,0 0,0`, '#b0683d'], ['grain-v', `${o},${o} 0,0 0,1500 ${o},${e}`, '#a4673f'],
      ['grain-v', `${e},${o} ${e},${e} 1500,1500 1500,0`, '#7d4629'], ['grain-h', `${o},${e} 0,1500 1500,1500 ${e},${e}`, '#8d5230'],
    ];
    const full = e - o;
    const frame = `<clipPath id="${id}rim"><rect x="${o}" y="${o}" width="${full}" height="${full}" rx="62"/></clipPath>
      <g clip-path="${url('rim')}">
        ${rails.map(([grain, points, color], i) => `<clipPath id="${id}rail${i}"><polygon points="${points}"/></clipPath>
          <g clip-path="${url('rail' + i)}"><rect x="${o}" y="${o}" width="${full}" height="${full}" fill="${color}" filter="${url(grain)}"/></g>`).join('')}
        <path d="M${o} ${o}L0 0M${e} ${o}L1500 0M${o} ${e}L0 1500M${e} ${e}L1500 1500" stroke="#2a130b" stroke-opacity=".55" stroke-width="2.5"/>
      </g>
      ${rect(o + 4, o + 4, full - 8, full - 8, 58, 'fill="none" stroke="#ffd9a8" stroke-opacity=".5" stroke-width="6"')}
      ${rect(o + 27, o + 27, full - 54, full - 54, 36, 'fill="none" stroke="#2a130b" stroke-opacity=".6" stroke-width="8"')}
      ${rect(o + 28, o + 28, full - 56, full - 56, 35, `fill="none" stroke="${gold}" stroke-width="4.5"`)}
      ${rect(-14, -14, 1528, 1528, 20, 'fill="#1d0d08"')}
      ${rect(-10, -10, 1520, 1520, 17, `fill="#6b4526" stroke="${gold}" stroke-width="5"`)}
      ${[[o, o], [e, o], [e, e], [o, e]].map(([x, y], i) => `<g transform="translate(${x} ${y}) rotate(${i * 90})">
        <path d="M22 86V60a38 38 0 0 1 38-38h26l-12 20H64a22 22 0 0 0-22 22v10z" fill="${gold}" stroke="#4a2710" stroke-width="2"/>
        <circle cx="42" cy="42" r="6.5" fill="#7a4a17"/><circle cx="41" cy="41" r="4" fill="#ffe9ae"/></g>`).join('')}`;

    const tile = ([c, r], fill = url('cream'), art = '', plain = true) => `<g transform="translate(${c * 100} ${r * 100})">
      ${rect(2.5, 2.5, 95, 95, 10, `fill="${fill}"`)}<use href="#${id}bevel"/>
      ${rect(13, 13, 74, 74, 5, `fill="none" stroke="${plain ? '#c79a5b' : '#fff'}" stroke-opacity="${plain ? .5 : .42}" stroke-width="1.8"`)}${art}</g>`;
    const spikes = (n, R, r) => Array.from({ length: n * 2 }, (_, i) => {
      const a = i * Math.PI / n - Math.PI / 2, d = i % 2 ? r : R;
      return `${(50 + d * Math.cos(a)).toFixed(1)},${(50 + d * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
    // Engraved: a dark lip towards the light, a bright lip away from it
    const engraved = (shape, fill) => `<g stroke-linejoin="round" stroke-width="4">
      <g transform="translate(2.2 2.6)" fill="#fff" stroke="#fff" opacity=".95">${shape}</g>
      <g transform="translate(-1.6 -1.8)" fill="#4a2508" stroke="#4a2508" opacity=".8">${shape}</g>
      <g fill="${fill}" stroke="${fill}" stroke-width="2">${shape}</g></g>`;
    const arrow = (from, to, fill) => {
      const turn = Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI;
      return `<g transform="rotate(${turn} 50 50)">${engraved('<path d="M26 42h22V27l28 23-28 23V58H26z"/>', fill)}</g>`;
    };
    const star = engraved(`<polygon points="${spikes(5, 33, 14.5)}"/>`, gold);
    const starts = SEATS.map((s) => s * 13);
    const cells = rules.TRACK.map((at, i) => {
      if (starts.includes(i)) return '';
      const entry = SEATS.find((s) => String(rules.cell(s, 50)) === String(at));
      if (entry !== undefined) return tile(at, undefined, arrow(at, rules.cell(entry, 51), url('tile' + entry)));
      return tile(at, undefined, rules.SAFE.includes(i) ? star : '');
    }).join('') + SEATS.map((s) => {
      const fill = url('tile' + s);
      const column = [51, 52, 53, 54, 55].map((p) => tile(rules.cell(s, p), fill,
        `<path d="M42 32l18 18-18 18" transform="rotate(${s * 90} 50 50)" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`, false)).join('');
      return tile(rules.cell(s, 0), fill, arrow(rules.cell(s, 0), rules.cell(s, 1), '#fff6e2'), false) + column;
    }).join('');

    const rays = Array.from({ length: 48 }, (_, i) => {
      const a = i * Math.PI / 24, b = a + Math.PI / 48;
      return `M300 300L${300 + 460 * Math.cos(a)} ${300 + 460 * Math.sin(a)}L${300 + 460 * Math.cos(b)} ${300 + 460 * Math.sin(b)}z`;
    }).join('');
    const yards = SEATS.map((s) => {
      const petals = Array.from({ length: 12 }, (_, i) => `<ellipse cx="300" cy="222" rx="30" ry="78" transform="rotate(${i * 30} 300 300)"/>`).join('');
      return `<g transform="translate(${YARD[s][0] * 100} ${YARD[s][1] * 100})">
        <clipPath id="${id}yard${s}">${rect(9, 9, 582, 582, 26, '')}</clipPath>
        ${rect(3, 3, 594, 594, 30, 'fill="#3b1c10"')}
        <g clip-path="${url('yard' + s)}">
          <rect width="600" height="600" fill="${url('enamel' + s)}"/>
          <path d="${rays}" fill="#fff" fill-opacity=".09"/>
          <ellipse cx="190" cy="20" rx="430" ry="170" fill="${url('gloss')}" transform="rotate(-14 190 20)"/>
        </g>
        ${rect(11, 11, 578, 578, 24, 'fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="3"')}
        ${rect(26, 26, 548, 548, 18, `fill="none" stroke="${gold}" stroke-width="5"`)}
        ${rect(82, 84, 440, 440, 74, 'fill="#fff" fill-opacity=".4"')}
        ${rect(80, 80, 440, 440, 74, `fill="${url('well' + s)}" stroke="${gold}" stroke-width="6"`)}
        <g fill="none" stroke="#fff" stroke-opacity=".17" stroke-width="2.5">${petals}</g>
        ${SOCKET.map(([x, y]) => `<g transform="translate(${x * 100} ${y * 100})">
          <circle r="80" fill="#1b0a1c" fill-opacity=".34" cx="4" cy="7"/><circle r="76" fill="${gold}"/>
          <circle r="67" fill="#3b1c10"/><circle r="64" fill="${url('dish')}"/>
          <path d="M-47 -36a60 60 0 0 1 94 0a70 70 0 0 0-94 0z" fill="#3b1c10" fill-opacity=".32"/>
          <circle r="40" fill="none" stroke="var(--c)" data-seat="${s}" stroke-opacity=".55" stroke-width="5"/></g>`).join('')}
      </g>`;
    }).join('');

    // Centre: four cut gems meeting in one point. Facets brighten where they turn to the light at the top left.
    const facet = (points, seat, normal) => {
      const light = Math.cos((normal + seat * 90 - 225) * Math.PI / 180);
      return `<path d="${points}" fill="${light > 0 ? '#fff' : '#14042a'}" fill-opacity="${(Math.abs(light) * (light > 0 ? .5 : .42)).toFixed(2)}"/>`;
    };
    const gems = SEATS.map((s) => `<g data-seat="${s}"><g transform="translate(750 750) rotate(${s * 90}) scale(1.5)">
      <path d="M0 0L-96-96V96z" fill="var(--c)"/>
      ${facet('M-96-96L-80-58V58L-96 96z', s, 180)}${facet('M-96-96L-80-58L-26-5L0 0z', s, 315)}${facet('M-96 96L-80 58L-26 5L0 0z', s, 45)}
      <path d="M-80-58L-26-5V5L-80 58z" fill="var(--c-light)" fill-opacity=".45"/>
      <path d="M-80-58L-60 0L-80 58z" fill="var(--c-dark)" fill-opacity=".5"/><path d="M-80-58L-60 0L-26-5z" fill="#fff" fill-opacity=".34"/>
      <path d="M-96-96L-80-58L-60 0L-80 58L-96 96M-80-58L-26-5V5L-80 58z M-60 0L-26 0" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/></g></g>`).join('');
    const centre = `${rect(601, 601, 298, 298, 6, 'fill="#3b1c10"')}${gems}
      <path d="M606 606L894 894M894 606L606 894" stroke="#4a2710" stroke-width="10"/>
      <path d="M606 606L894 894M894 606L606 894" stroke="${gold}" stroke-width="5.5"/>
      ${rect(604, 604, 292, 292, 6, `fill="none" stroke="${gold}" stroke-width="8"`)}
      <g transform="translate(700 700)">${engraved(`<polygon points="${spikes(8, 38, 22)}"/>`, gold)}<circle cx="50" cy="50" r="14" fill="#fff8e2"/><circle cx="46" cy="45" r="6" fill="#fff"/></g>`;

    return `<svg class="lb-surface" viewBox="${o} ${o} ${full} ${full}" aria-hidden="true">
      ${defs}${frame}${yards}${cells}${centre}${rect(0, 0, 1500, 1500, 0, `fill="${url('vignette')}"`)}</svg>`;
  }

  // ---------- Placement, in squares from the top left of the grid ----------
  const at = ({ x, y, s }) => `translate(${x * 100}%, ${y * 100}%) scale3d(${s}, ${s}, ${s})`;
  const raised = (height) => `translateZ(calc(var(--lb-cell) * ${height})) rotateX(calc(var(--board-tilt) * -1)) scale(.6667)`;

  // n pieces on one square: rows of up to ceil(sqrt(n)), smaller the more there are, back rows showing their faces
  function fan(n, i) {
    if (n === 1) return { dx: 0, dy: 0, s: 1 };
    const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), row = Math.floor(i / cols);
    const inRow = Math.min(cols, n - row * cols);
    return {
      dx: (i % cols - (inRow - 1) / 2) * (cols === 2 ? 0.48 : 0.96 / cols),
      dy: (row - (rows - 1) / 2) * (1.12 / rows),
      s: rows === 1 ? 0.74 : [0.62, 0.5, 0.42][cols - 2],
    };
  }

  // Three along the wide side of the seat's triangle, the fourth near its point
  const NEST = [[1.2, -0.78], [1.2, 0], [1.2, 0.78], [0.6, 0]];
  function homeSpot(seat, piece) {
    const [c, r] = LudoRules.cell(seat, HOME - 1), [out, along] = NEST[piece];
    const ux = Math.sign(7 - c), uy = Math.sign(7 - r); // from the last square towards the centre
    return { x: 7 - ux * out + uy * along, y: 7 - uy * out + ux * along, s: 0.5 };
  }

  function mount(el, { pawn, onPick }) {
    const id = `lb${++instances}-`;
    el.insertAdjacentHTML('beforeend', `<div class="lb-stage"><div class="lb-view"><div class="lb-board">
      ${surface(id)}
      <div class="lb-shadow"></div>
      <div class="lb-side"></div>${['left', 'right'].map((side) => [1, 2, 3, 4, 5].map((i) => `<div class="lb-corner ${side}" style="--i:${i}"></div>`).join('')).join('')}
      <div class="lb-sheen"><i></i></div>
      <div class="lb-grid">
        ${SEATS.map((s) => `<div class="lb-glow" data-seat="${s}" style="left:${YARD[s][0] / 15 * 100}%;top:${YARD[s][1] / 15 * 100}%"></div>`).join('')}
        ${SEATS.map((s) => [0, 1, 2, 3].map((i) => `<button type="button" class="lb-piece" data-seat="${s}" disabled><i class="lb-foot"></i><i class="lb-ring"></i><span class="lb-stand"><img alt="" draggable="false"><b>${i + 1}</b></span></button>`).join('')).join('')}
      </div></div></div></div>`);
    const stage = el.lastElementChild;
    const root = stage.querySelector('.lb-board');
    const glows = [...stage.querySelectorAll('.lb-glow')];
    const pictures = SEATS.map((s) => 'data:image/svg+xml,' + encodeURIComponent(pawn(s)));
    const pieces = [...stage.querySelectorAll('.lb-piece')].map((button, i) => {
      const img = button.querySelector('img');
      const seat = i >> 2;
      img.src = pictures[seat];
      return { button, img, seat, piece: i % 4, stand: img.parentNode, foot: button.firstElementChild, progress: -1, moving: false };
    });
    const find = (seat, piece) => pieces[seat * 4 + piece];

    // ---------- Resting places ----------
    let turn = null; // this seat's pieces stand in front on a shared square
    function layout() {
      const squares = new Map();
      for (const p of pieces) {
        const { seat, piece, progress } = p;
        const where = progress < 0 ? 'in the yard' : progress === HOME ? 'home' : `${HOME - progress} steps from home`;
        p.button.setAttribute('aria-label', `${NAMES[seat]} piece ${piece + 1}, ${where}`);
        if (p.moving || p.button.hidden) continue;
        if (progress < 0) p.spot = { x: YARD[seat][0] + SOCKET[piece][0] - 0.5, y: YARD[seat][1] + SOCKET[piece][1] - 0.5, s: 1 };
        else if (progress === HOME) p.spot = homeSpot(seat, piece);
        else {
          const key = String(LudoRules.cell(seat, progress));
          squares.set(key, [...(squares.get(key) || []), p]);
        }
      }
      for (const group of squares.values()) group.sort((a, b) => (a.seat === turn) - (b.seat === turn)).forEach((p, i) => {
        const [c, r] = LudoRules.cell(p.seat, p.progress), { dx, dy, s } = fan(group.length, i);
        p.spot = { x: c + dx, y: r + dy, s };
      });
      for (const p of pieces) if (!p.moving && p.spot) p.button.style.transform = at(p.spot);
    }

    function snap() {
      root.classList.add('snap');
      layout();
      root.offsetWidth; // apply without the slide
      root.classList.remove('snap');
    }

    // ---------- Travel ----------
    const running = new Set();
    let run = 0; // cancel() raises it; journeys from an earlier run stop at their next await

    function play(target, frames, duration, easing = 'linear') {
      const animation = target.animate(frames, { duration, easing });
      running.add(animation);
      return animation.finished.then(() => running.delete(animation));
    }

    function leap(p, to, ms, height, spin = 0) {
      const from = p.spot, lean = Math.sign(Math.round(to.x - from.x)) * 7;
      const up = 'cubic-bezier(.2,.65,.45,1)', down = 'cubic-bezier(.55,0,.8,.35)';
      p.spot = to;
      p.button.style.transform = at(to);
      const body = spin
        ? [{ transform: 'translateY(-38%) rotate(0) scale(1) translateY(38%)' }, { offset: .5, transform: `translateY(-38%) rotate(${spin / 2}deg) scale(1.35) translateY(38%)` }, { transform: `translateY(-38%) rotate(${spin}deg) scale(1) translateY(38%)` }]
        : [{ transform: 'rotate(0) scale(1.14, .84)' }, { offset: .22, transform: `rotate(${lean}deg) scale(.9, 1.13)` }, { offset: .8, transform: `rotate(${lean / 2}deg) scale(.95, 1.07)` }, { transform: 'rotate(0) scale(1.14, .84)' }];
      return Promise.all([
        play(p.button, [{ transform: at(from) }, { transform: at(to) }], ms, spin ? 'cubic-bezier(.4,.1,.5,1)' : 'cubic-bezier(.35,.1,.65,.9)'),
        play(p.stand, [{ transform: raised(0), easing: up }, { transform: raised(height), easing: down }, { transform: raised(0) }], ms),
        play(p.foot, [{ transform: 'scale(1)', opacity: 1, easing: up }, { transform: 'scale(.62)', opacity: .45, easing: down }, { transform: 'scale(1)', opacity: 1 }], ms),
        play(p.img, body, ms),
      ]);
    }

    const settle = (p) => play(p.img, [{ transform: 'scale(1.16, .8)' }, { transform: 'scale(.94, 1.08)' }, { transform: 'scale(1.03, .97)' }, { transform: 'scale(1)' }], 300, 'ease-out');

    const appear = (p) => { snap(); return play(p.img, [{ opacity: 0 }, { opacity: 1 }], 160); };

    // Shown only with animations off, where a piece just appears on its new square
    function markLast(p) {
      root.querySelector('.last')?.classList.remove('last');
      p?.button.classList.add('last');
    }

    async function move(seat, piece, from, to, onHop) {
      const p = find(seat, piece), mine = run;
      p.progress = to;
      markLast(p);
      if (calm()) {
        await appear(p);
        if (mine === run) onHop?.();
        return;
      }
      p.moving = true;
      p.button.classList.add('moving');
      layout(); // the pieces left behind close up
      const steps = to - Math.max(from, 0);
      const ms = Math.max(128, 182 - steps * 9);
      for (let next = from < 0 ? 0 : from + 1; next <= to; next++) {
        const last = next === to;
        let spot;
        if (last) {
          const start = p.spot;
          p.moving = false;
          layout(); // everyone on the last square makes room
          spot = p.spot;
          p.spot = start;
        } else {
          const [c, r] = LudoRules.cell(seat, next);
          spot = { x: c, y: r, s: 1 };
        }
        if (from < 0) await leap(p, spot, 420, 2.3);
        else if (next === HOME) await leap(p, spot, 380, 1.9);
        else await leap(p, spot, ms, .72);
        if (mine !== run) return;
        onHop?.();
      }
      p.button.classList.remove('moving');
      settle(p);
    }

    async function sendHome(seat, piece) {
      const p = find(seat, piece), mine = run;
      p.progress = -1;
      if (calm()) return appear(p);
      const start = p.spot;
      p.button.classList.add('moving');
      layout();
      const nest = p.spot;
      p.spot = start;
      await leap(p, nest, 700, 3.4, nest.x < start.x ? -720 : 720);
      if (mine !== run) return;
      p.button.classList.remove('moving');
      settle(p);
    }

    function cancel() {
      run++;
      for (const animation of running) animation.finish();
      for (const p of pieces) {
        p.moving = false;
        p.button.classList.remove('moving');
      }
      snap();
    }

    function reset(state) {
      cancel();
      setMovable(null, []);
      setTurn(null);
      for (const p of pieces) {
        p.progress = state.pieces[p.seat][p.piece];
        p.button.hidden = !state.active[p.seat];
      }
      snap();
    }

    // ---------- Turn and picking ----------
    function setTurn(seat) {
      turn = seat;
      markLast(null);
      layout();
      glows.forEach((glow, i) => glow.classList.toggle('on', i === seat));
    }

    function setMovable(seat, list) {
      if (list.length) markLast(null);
      for (const p of pieces) p.button.disabled = !(p.seat === seat && list.includes(p.piece));
    }

    // Distance from a tap to the piece's head and chest on screen. Its feet are left out: they overlap the piece in front.
    function distance(p, x, y) {
      const box = p.img.getBoundingClientRect(), cx = box.x + box.width / 2;
      const nearestY = Math.min(Math.max(y, box.y + box.height * .25), box.y + box.height * .5);
      return Math.hypot(x - cx, y - nearestY);
    }

    // Taps go to the nearest piece, because the see-through corners of one picture cover the next. Keyboard clicks have detail 0.
    stage.addEventListener('click', (e) => {
      const free = pieces.filter((p) => !p.button.disabled);
      let hit = e.detail === 0 && free.find((p) => p.button.contains(e.target));
      if (!hit) {
        const reach = root.getBoundingClientRect().width / (15 + 2 * RIM) * 2.2;
        [hit] = free.map((p) => [p, distance(p, e.clientX, e.clientY)]).filter(([, d]) => d <= reach)
          .sort((a, b) => a[1] - b[1]).map(([p]) => p);
      }
      if (!hit) return;
      setMovable(null, []); // a second tap must not pick again
      onPick(hit.piece);
    });

    const label = (seat, piece) => find(seat, piece).button.getAttribute('aria-label');

    function point(seat, piece) {
      const box = find(seat, piece).button.getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }

    snap();
    return { reset, setTurn, setMovable, move, sendHome, point, label, cancel };
  }

  globalThis.LudoBoard = { mount };
})();

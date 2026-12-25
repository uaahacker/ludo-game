(() => {
  'use strict';

  // Seeded, so the city is the same on every visit
  function random(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const picture = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`;

  // One repeating strip of buildings standing on y = 300
  function skyline({ seed, low, high, wall, edge, lit, share }) {
    const rnd = random(seed), W = 1600;
    let walls = '', edges = '', extras = '';
    const windows = lit.map(() => '');
    for (let x = 0; x < W;) {
      const left = W - x;
      let w = 44 + rnd() * 62;
      if (left - w < 50) w = left;
      const h = low + (high - low) * rnd() ** 1.6, top = 300 - h, shape = rnd();
      const roofs = [[x, top, w]];
      if (shape < .3) roofs.push([x + w * .2, top - 16, w * .6]);
      if (shape < .14) roofs.push([x + w * .34, top - 34, w * .32]);
      for (const [rx, ry, rw] of roofs) {
        walls += `M${rx.toFixed(1)} 300V${ry.toFixed(1)}h${rw.toFixed(1)}V300z`;
        edges += `M${rx.toFixed(1)} ${ry.toFixed(1)}h${rw.toFixed(1)}`;
      }
      const peak = Math.min(...roofs.map((r) => r[1])), middle = x + w / 2;
      if (shape < .14) walls += `M${middle - 2} ${peak}l2 -40l2 40z`;
      else if (shape > .82) { // water tower
        const tx = x + w * .55;
        extras += `<path d="M${tx} ${top - 14}v-20l10-9 10 9v20z" fill="${wall}"/><path d="M${tx + 2} ${top}v-14M${tx + 18} ${top}v-14M${tx + 2} ${top - 2}l16-10" stroke="${wall}" stroke-width="2"/>`;
      } else if (shape > .7) extras += `<path d="M${x + w * .3} ${top}v-26M${x + w * .3 - 6} ${top - 18}h12" stroke="${wall}" stroke-width="2"/>`;
      const columns = Math.floor((w - 10) / 9), gap = (w - columns * 9 + 4) / 2;
      for (let row = top + 9; row < 296; row += 12) for (let c = 0; c < columns; c++) {
        if (rnd() > share) continue;
        windows[Math.floor(rnd() * lit.length)] += `M${(x + gap + c * 9).toFixed(1)} ${row.toFixed(1)}h5v6.5h-5z`;
      }
      x += w;
    }
    return picture(W, 300, `<path d="${walls}" fill="${wall}"/>${extras}<path d="${edges}" stroke="${edge}" stroke-width="1.5"/>${windows.map((d, i) => `<path d="${d}" fill="${lit[i]}"/>`).join('')}`);
  }

  function cloud(seed) {
    const rnd = random(seed);
    const puffs = Array.from({ length: 9 }, (_, i) => {
      const x = 60 + i * 45, middle = 1 - Math.abs(i - 4) / 5;
      return `<ellipse cx="${x}" cy="${96 - middle * 26 - rnd() * 14}" rx="${46 + rnd() * 26}" ry="${14 + middle * 24}"/>`;
    }).join('');
    return `<svg viewBox="0 0 480 140"><defs><linearGradient id="ls-cloud${seed}" x2="0" y2="1"><stop stop-color="#8d4a86"/><stop offset=".55" stop-color="#e0738a"/><stop offset="1" stop-color="#ffb08a"/></linearGradient>
      <mask id="ls-fade${seed}"><rect width="480" height="140" fill="url(#ls-soft${seed})"/></mask><linearGradient id="ls-soft${seed}" x2="0" y2="1"><stop offset=".3" stop-color="#fff"/><stop offset=".82" stop-color="#000"/></linearGradient></defs>
      <g fill="url(#ls-cloud${seed})" mask="url(#ls-fade${seed})">${puffs}</g></svg>`;
  }

  // A sagging wire with warm bulbs; the ends meet the next wire
  function wire(bulbs, sag) {
    const y = (t) => 6 + sag * 4 * t * (1 - t);
    return `<svg viewBox="0 0 400 ${sag + 50}"><path d="M0 6Q200 ${6 + sag * 2} 400 6" fill="none" stroke="#1c1030" stroke-width="2.5"/>
      ${Array.from({ length: bulbs }, (_, i) => {
        const t = (i + .5) / bulbs;
        return `<g transform="translate(${(t * 400).toFixed(1)} ${y(t).toFixed(1)})"><circle cy="17" r="30" fill="url(#ls-halo)"/><path d="M-3.5 0h7v8h-7z" fill="#1c1030"/><path d="M0 7c6 0 8 6 8 11a8 8 0 0 1-16 0c0-5 2-11 8-11z" fill="url(#ls-bulb)"/></g>`;
      }).join('')}</svg>`;
  }

  // Leaves fan out from a pot; the side towards the lamps is lighter
  function plant(seed, { leaves, length, width, spread, pot }) {
    const rnd = random(seed);
    const blades = Array.from({ length: leaves }, (_, i) => {
      const turn = -spread + (2 * spread * i) / (leaves - 1) + rnd() * 12 - 6, size = .7 + rnd() * .4;
      return { turn, l: length * size * (1 - Math.abs(turn) / 260), depth: rnd() };
    }).sort((a, b) => a.depth - b.depth);
    return `<svg viewBox="0 0 200 220">${blades.map(({ turn, l, depth }) => `<g transform="translate(100 160) rotate(${turn.toFixed(1)})">
        <path d="M0 0C${-width} ${-l * .35} ${-width * .8} ${-l * .75} 0 ${-l}C${width * .8} ${-l * .75} ${width} ${-l * .35} 0 0z" fill="${['#16323a', '#1f4a45', '#2d6650'][Math.floor(depth * 3)]}"/>
        <path d="M0 0C${-width} ${-l * .35} ${-width * .8} ${-l * .75} 0 ${-l}C${-width * .3} ${-l * .6} ${-width * .3} ${-l * .3} 0 0z" fill="#ffcf8a" opacity="${(.06 + depth * .16).toFixed(2)}"/></g>`).join('')}
      <path d="M58 152h84l-10 62a8 8 0 0 1-8 6H76a8 8 0 0 1-8-6z" fill="${pot}"/><path d="M52 146h96v14H52z" fill="${pot}"/><path d="M52 146h96v4H52z" fill="#ffd79a" opacity=".5"/>
      <path d="M112 160h28l-9 54a8 8 0 0 1-8 6h-20z" fill="#1a0a2c" opacity=".3"/></svg>`;
  }

  function mount(el) {
    const rnd = random(77);
    const dots = (n, make) => Array.from({ length: n }, make).join('');
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const PLANTS = [
      { leaves: 15, length: 130, width: 15, spread: 74, pot: '#8a4a3c' },
      { leaves: 9, length: 150, width: 24, spread: 58, pot: '#4b3a66' },
      { leaves: 21, length: 92, width: 11, spread: 86, pot: '#a05a3e' },
    ];
    el.classList.add('ls-scene');
    el.innerHTML = `
      <svg width="0" height="0" style="position:absolute"><defs>
        <radialGradient id="ls-halo"><stop stop-color="#ffdf9e" stop-opacity=".85"/><stop offset=".35" stop-color="#ffb75e" stop-opacity=".3"/><stop offset="1" stop-color="#ff9a4a" stop-opacity="0"/></radialGradient>
        <radialGradient id="ls-bulb" cy=".62"><stop stop-color="#fffdf0"/><stop offset=".55" stop-color="#ffe3a0"/><stop offset="1" stop-color="#ffae4a"/></radialGradient>
      </defs></svg>
      <div class="ls-stars">${dots(46, () => `<i style="left:${(rnd() * 100).toFixed(1)}%;top:${(rnd() ** 1.5 * 60).toFixed(1)}%;--s:${(1 + rnd() * 1.6).toFixed(1)}px;--o:${(.35 + rnd() * .6).toFixed(2)}"></i>`)}
        ${dots(6, () => `<i class="twinkle" style="left:${(4 + rnd() * 92).toFixed(1)}%;top:${(rnd() * 40).toFixed(1)}%;--s:3px;--o:1;animation-delay:${(-rnd() * 6).toFixed(1)}s"></i>`)}</div>
      ${[[11, 6, 8, 150], [12, 52, 26, 210], [13, 78, 4, 180]].map(([seed, left, top, time]) => `<div class="ls-cloud" style="left:${left}%;top:${top}%;animation-duration:${time}s">${cloud(seed)}</div>`).join('')}
      <div class="ls-city far"></div><div class="ls-city near"></div>
      <div class="ls-bokeh">${dots(16, () => `<i style="left:${(rnd() * 100).toFixed(1)}%;top:${(20 + rnd() * 74).toFixed(1)}%;--s:${(1.4 + rnd() * 4).toFixed(1)}vmax;--c:${pick(['#ffb45e', '#ffd79a', '#ff8b66', '#d86a9a', '#8d7bff'])};animation-duration:${(9 + rnd() * 9).toFixed(1)}s;animation-delay:${(-rnd() * 18).toFixed(1)}s"></i>`)}</div>
      <div class="ls-wall">${[[3, 0, 1], [11.5, 2, .8], [22, 0, .62], [79, 2, .66], [88, 1, 1], [97, 0, .84]].map(([left, kind, size], i) => `<div class="ls-plant" style="left:${left}%;--size:${size};animation-delay:${-i * 1.7}s">${plant(20 + i, PLANTS[kind])}</div>`).join('')}</div>
      <div class="ls-table"><div class="ls-top"></div></div>
      <div class="ls-warm"></div>
      <div class="ls-lights">${dots(7, (_, i) => `<div style="animation-delay:${-i * 1.3}s">${wire(7, 46 + (i * 17) % 22)}</div>`)}</div>`;
    const city = (name, options) => { el.querySelector(name).style.backgroundImage = skyline(options); };
    city('.far', { seed: 5, low: 70, high: 285, wall: '#7a3f7c', edge: '#c96a88', lit: ['#ffc58a', '#ff9f7a'], share: .16 });
    city('.near', { seed: 21, low: 40, high: 210, wall: '#2b1b52', edge: '#6d3f7e', lit: ['#ffd79a', '#ffbf6b', '#fff0c8', '#9fc4ff'], share: .3 });
  }

  globalThis.LudoScene = { mount };
})();

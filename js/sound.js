// All game sounds, synthesised with Web Audio. Nothing plays before the first tap or key press.
window.LudoSound = (() => {
  const KEY = 'ludo-muted';
  const VOLUME = .9;
  let ctx, dry, wet, master, noise;
  let muted = false, lastTap = 0, step = 0, lastHop = -1;
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }

  const rnd = (a, b) => a + Math.random() * (b - a);
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

  // ---------- output: dry + short shared room -> compressor -> volume ----------

  const roomImpulse = (ac) => {
    const buffer = ac.createBuffer(2, ac.sampleRate * 1.1, ac.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        const left = 1 - i / data.length;
        low += (Math.random() * 2 - 1 - low) * (.12 + .5 * left ** 3); // the tail gets darker, like a real room
        data[i] = low * left ** 4;
      }
    }
    return buffer;
  };

  const build = () => {
    const ac = new AudioContext();
    const squeeze = new DynamicsCompressorNode(ac, { threshold: -15, knee: 12, ratio: 6, attack: .002, release: .16 });
    const room = new ConvolverNode(ac, { buffer: roomImpulse(ac) });
    master = new GainNode(ac, { gain: muted ? 0 : VOLUME });
    dry = new GainNode(ac);
    wet = new GainNode(ac);
    dry.connect(squeeze);
    wet.connect(room).connect(squeeze);
    squeeze.connect(master).connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
    ctx = ac;
  };

  const unlock = () => {
    lastTap = performance.now();
    try {
      if (!ctx) build();
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch { /* no Web Audio here: the game stays silent */ }
  };
  for (const type of ['pointerup', 'click', 'keydown']) addEventListener(type, unlock, true);

  // ---------- building blocks: t = start, dur = seconds until silent, vol = peak, hold = seconds before it fades ----------

  const shape = (source, t, dur, vol, attack, room, hold = attack) => {
    const env = new GainNode(ctx, { gain: 0 });
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(vol, t + attack);
    env.gain.setValueAtTime(vol, t + hold);
    env.gain.exponentialRampToValueAtTime(.0001, t + dur);
    source.connect(env).connect(dry);
    env.connect(new GainNode(ctx, { gain: room })).connect(wet);
  };

  const tone = (f, t, dur, vol, { type = 'sine', to, glide = dur, attack = .003, room = .25, hold } = {}) => {
    const osc = new OscillatorNode(ctx, { type, frequency: f });
    if (to) {
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + glide);
    }
    shape(osc, t, dur, vol, attack, room, hold);
    osc.start(t);
    osc.stop(t + dur);
    return osc;
  };

  const hiss = (f, t, dur, vol, { type = 'bandpass', q = 1, to, attack = .001, room = .2 } = {}) => {
    const src = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
    const filter = new BiquadFilterNode(ctx, { type, frequency: f, Q: q });
    if (to) {
      filter.frequency.setValueAtTime(f, t);
      filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    }
    shape(src.connect(filter), t, dur, vol, attack, room);
    src.start(t, Math.random());
    src.stop(t + dur);
  };

  // ---------- instruments ----------

  const wood = (f, t, vol) => {
    hiss(f * 2.3, t, .03, vol * 1.6, { q: 2.5 });
    tone(f, t, .06, vol, { to: f * .8, attack: .001 });
    tone(f * 2.7, t, .025, vol * .4, { attack: .001 });
  };

  const thump = (t, vol) => {
    tone(170, t, .28, vol, { to: 48, glide: .12, attack: .002, room: .12 });
    hiss(420, t, .07, vol * .8, { type: 'lowpass' });
  };

  // Marimba bars ring at 1 : 4 : 9.9.
  const marimba = (midi, t, vol) => {
    const f = hz(midi);
    tone(f, t, .34, vol);
    tone(f * 4, t, .1, vol * .28);
    tone(f * 9.9, t, .035, vol * .08);
    hiss(1300, t, .018, vol * .5);
  };

  const bell = (midi, t, dur, vol) => {
    const f = hz(midi);
    [[1, 1, 1], [1.003, .5, .9], [2, .32, .6], [3.01, .2, .4], [5.43, .1, .18]]
      .forEach(([ratio, level, length]) => tone(f * ratio, t, dur * length, vol * level, { attack: .002, room: .5 }));
  };

  // Karplus-Strong: a burst of noise going round a short loop becomes a plucked string.
  const pluck = (midi, t, vol) => {
    const rate = ctx.sampleRate, length = Math.round(rate / hz(midi));
    const buffer = ctx.createBuffer(1, rate * .9, rate), data = buffer.getChannelData(0);
    let low = 0;
    for (let i = 0; i < data.length; i++) {
      data[i] = i < length ? (low += (Math.random() * 2 - 1 - low) * .35) : (data[i - length] + (data[i - length - 1] || 0)) * .498;
    }
    const src = new AudioBufferSourceNode(ctx, { buffer });
    shape(src, t, .88, vol, .002, .35);
    src.start(t);
  };

  // Two slightly detuned saws behind a filter that opens on the attack.
  const brass = (midi, t, dur, vol) => {
    const filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 500, Q: .8 });
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.linearRampToValueAtTime(3400, t + .05);
    filter.frequency.exponentialRampToValueAtTime(900, t + dur);
    for (const detune of [-7, 7]) {
      const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: hz(midi), detune });
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur);
    }
    shape(filter, t, dur, vol, .025, .3, dur * .65);
  };

  // ---------- the sounds ----------

  const SOUNDS = {
    click(t) {
      tone(540, t, .07, .16, { to: 330, attack: .002, room: .1 });
      hiss(2400, t, .02, .12, { room: .1 });
    },

    // The knocks fall where the cube in dice.js touches down: .45, .70 and .86 s.
    roll(t) {
      for (let at = 0; at < .38; at += rnd(.034, .058)) wood(rnd(620, 1150), t + at, rnd(.12, .24) * (1 - at));
      wood(430, t + .45, .4);
      tone(150, t + .45, .16, .34, { to: 85 });
      wood(500, t + .7, .24);
      tone(165, t + .7, .1, .16, { to: 100 });
      wood(590, t + .86, .1);
    },

    hop(t) {
      step = lastHop >= 0 && t - lastHop < .7 ? Math.min(step + 1, 7) : 0;
      lastHop = t;
      marimba([67, 69, 72, 74, 76, 79, 81, 84][step], t, .24);
    },

    six(t) {
      bell(83, t, .5, .13);
      bell(88, t + .11, 1.1, .17);
      hiss(7000, t + .11, .45, .05, { type: 'highpass', attack: .02, room: .6 });
      for (let i = 0; i < 5; i++) tone(hz([95, 100, 104, 107, 112][i]), t + .17 + i * .045, .2, .035, { room: .7 });
    },

    // A slide whistle for the flight home, which takes .7 s in board.js, then the landing.
    capture(t) {
      wood(300, t, .4);
      const whistle = tone(480, t + .05, .67, .16, { type: 'triangle', to: 1250, glide: .13, attack: .03, room: .3, hold: .57 });
      whistle.frequency.exponentialRampToValueAtTime(170, t + .7);
      const wobble = new OscillatorNode(ctx, { frequency: 11 });
      wobble.connect(new GainNode(ctx, { gain: 45 })).connect(whistle.detune);
      wobble.start(t);
      wobble.stop(t + .75);
      thump(t + .7, .85);
      wood(240, t + .7, .3);
      thump(t + .86, .22);
    },

    home(t) {
      [72, 76, 79, 84].forEach((midi, i) => bell(midi, t + i * .085, 1.3 + i * .1, .13));
      for (const midi of [60, 67]) tone(hz(midi), t, 1.3, .08, { type: 'triangle', attack: .08, room: .5 });
    },

    turn(t) {
      pluck(67, t, .3);
      pluck(74, t + .085, .34);
    },

    win(t) {
      const chord = (notes, at, dur, vol) => notes.forEach((midi) => brass(midi, t + at, dur, vol));
      [[67, 0], [72, .13], [76, .26]].forEach(([midi, at]) => brass(midi, t + at, .13, .15));
      chord([48, 64, 72, 79], .39, .34, .1);
      chord([53, 69, 77, 81], .78, .15, .1);
      chord([55, 67, 74, 79], .95, .14, .09);
      chord([55, 71, 74, 83], 1.11, .15, .1);
      chord([48, 60, 72, 76, 79, 84], 1.29, 1.05, .1);
      thump(t + .39, .5);
      thump(t + .78, .35);
      for (let i = 0; i < 8; i++) hiss(1800, t + .95 + i * .042, .05, .05 + i * .014, { q: .7 });
      thump(t + 1.29, .7);
      hiss(5200, t + 1.29, 1, .13, { type: 'highpass', room: .5 });
      [84, 88, 91, 96, 100, 103].forEach((midi, i) => bell(midi, t + 1.38 + i * .075, .75, .085));
    },
  };

  return {
    play(name) {
      if (muted || !ctx) return;
      // A stopped clock would save sounds up and let them all go at once when it starts again.
      if (ctx.state !== 'running' && performance.now() - lastTap > 400) return;
      SOUNDS[name](ctx.currentTime + .005);
    },
    get muted() { return muted; },
    set muted(value) {
      muted = value;
      if (ctx) master.gain.value = muted ? 0 : VOLUME;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* storage blocked */ }
    },
  };
})();

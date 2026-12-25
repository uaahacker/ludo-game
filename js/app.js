(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const SEATS = [0, 1, 2, 3];
  const ORDINAL = ['1st', '2nd', '3rd', '4th'];
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const seatColor = (seat) => getComputedStyle(document.documentElement).getPropertyValue('--' + LudoRules.COLORS[seat]).trim();

  let game = null; // the running game; loops belonging to any other object stop themselves

  // ---------- Build the page ----------
  LudoScene.mount($('#scene'));
  LudoFx.mount($('#fx'));

  $('.seats').innerHTML = SEATS.map((seat) => {
    const { name } = LudoPeople.CAST[seat];
    const radios = (group, options, checked) => options.map((o) =>
      `<label><input type="radio" name="${group}${seat}" value="${o}"${o === checked ? ' checked' : ''}><span>${o[0].toUpperCase() + o.slice(1)}</span></label>`).join('');
    return `<fieldset class="seat" data-seat="${seat}">
      <legend class="sr">${LudoRules.COLORS[seat]} player</legend>
      <div class="stand">${LudoPeople.full(seat)}</div>
      <div class="card">
        <input class="name" name="name${seat}" value="${name}" maxlength="12" aria-label="Name" autocomplete="off" spellcheck="false">
        <div class="pick" role="radiogroup" aria-label="Who plays">${radios('kind', ['person', 'bot', 'empty'], seat ? 'bot' : 'person')}</div>
        <div class="pick level" role="radiogroup" aria-label="Bot level">${radios('level', ['easy', 'medium', 'hard'], 'medium')}</div>
      </div>
    </fieldset>`;
  }).join('');

  $('#game').insertAdjacentHTML('beforeend', SEATS.map((seat) => `<div class="player" data-seat="${seat}">
    <div class="portrait">${LudoPeople.bust(seat)}</div>
    <div class="plate"><b></b><small></small><span class="pips" role="img"><i></i><i></i><i></i><i></i></span></div>
  </div>`).join(''));

  const panels = SEATS.map((seat) => $(`.player[data-seat="${seat}"]`));
  const board = LudoBoard.mount($('#board'), { pawn: LudoPeople.pawn, onPick: (piece) => answer('pick', piece) });
  const dice = LudoDice.mount($('#dice'), { onRoll: () => answer('roll') });

  // ---------- Small helpers ----------
  let shownAt = 0;
  function show(screen) {
    shownAt = performance.now();
    for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== screen;
    document.body.dataset.screen = screen;
    $('#open-menu').hidden = screen !== 'game';
  }

  // #say is seen; #news is read out by screen readers. It skips lines like "Kofi is rolling".
  const announce = (text) => { $('#news').textContent = text; };
  function say(text, spoken = text) {
    $('#say').textContent = text;
    if (spoken) announce(spoken);
  }

  // Someone who tabbed to a tool button keeps their place
  function focus(el) {
    if (!document.activeElement.matches('.tool:focus-visible')) el?.focus({ preventScroll: true });
  }
  const pause = async () => { while ($('#menu').open) await wait(150); };

  const moodTimers = [];
  function mood(seat, name, ms) {
    const person = $('.person', panels[seat]);
    clearTimeout(moodTimers[seat]);
    LudoPeople.setMood(person, name);
    if (name !== 'idle') person.dataset.idle = 'rest'; // so a loop started later is never cut short by wakeNext
    if (ms) moodTimers[seat] = setTimeout(() => LudoPeople.setMood(person, game?.state.turn === seat ? 'turn' : 'idle'), ms);
  }

  function rollDie() {
    const byte = new Uint8Array(1);
    do crypto.getRandomValues(byte); while (byte[0] >= 252); // 252 = 42 * 6, keeps every face equally likely
    return byte[0] % 6 + 1;
  }

  function burst(seat, piece) {
    const { x, y } = board.point(seat, piece);
    LudoFx.burst(x, y, seatColor(seat));
  }

  const nameFigure = (root, name, seat) => $('.person', root).setAttribute('aria-label', `${name}, ${LudoRules.COLORS[seat]}`);

  function showPips(state) {
    SEATS.forEach((seat) => {
      const home = state.pieces[seat].filter((p) => p === LudoRules.HOME).length;
      const pips = $('.pips', panels[seat]);
      pips.setAttribute('aria-label', `${home} of 4 home`);
      [...pips.children].forEach((pip, i) => pip.classList.toggle('in', i < home));
    });
  }

  // A person's input is awaited as game.asking = {kind, done}; it is cleared on use, so one tap counts once.
  const ask = (g, kind) => new Promise((done) => { g.asking = { kind, done }; });
  function answer(kind, value) {
    if (game?.asking?.kind !== kind || $('#menu').open) return;
    const { done } = game.asking;
    game.asking = null;
    done(value);
  }

  // ---------- The game ----------
  function readSetup() {
    const form = new FormData($('#setup'));
    return SEATS.map((seat) => ({
      name: form.get('name' + seat).trim() || LudoPeople.CAST[seat].name,
      kind: form.get('kind' + seat),
      level: form.get('level' + seat),
    }));
  }

  function leaveGame() {
    game = null;
    board.cancel();
    LudoFx.clear();
    moodTimers.forEach(clearTimeout);
    $('#menu').close();
  }

  function newGame() {
    leaveGame();
    const seats = readSetup();
    const state = LudoRules.createGame(seats.map((s) => s.kind !== 'empty'));
    game = { seats, state, asking: null };
    SEATS.forEach((seat) => {
      const { name, kind, level } = seats[seat];
      panels[seat].hidden = kind === 'empty';
      $('b', panels[seat]).textContent = name;
      $('small', panels[seat]).textContent = kind === 'bot' ? `Bot, ${level}` : 'Player';
      nameFigure(panels[seat], name, seat);
      mood(seat, 'idle');
    });
    board.reset(state);
    dice.setEnabled(false);
    showPips(state);
    show('game');
    run(game);
  }

  async function run(g) {
    const left = () => g !== game;
    let previous = null;

    while (g.state.phase !== 'over') {
      await pause();
      if (left()) return;

      const seat = g.state.turn;
      const { name, kind, level } = g.seats[seat];
      const bot = kind === 'bot';

      // Whose turn
      if (seat !== previous) {
        if (previous !== null) mood(previous, 'idle');
        $('#game').dataset.turn = seat;
        panels.forEach((panel, i) => panel.classList.toggle('active', i === seat));
        board.setTurn(seat);
        dice.setSeat(seat);
        LudoSound.play('turn');
        mood(seat, 'turn');
        say(bot ? `${name} is rolling` : `${name}, roll the dice`, !bot && `${name}, roll the dice`);
      } else {
        say(bot ? `${name} rolls again` : `${name}, roll again`, !bot && `${name}, roll again`);
      }
      previous = seat;

      // Roll
      if (bot) {
        await wait(700);
        await pause();
      } else {
        dice.setEnabled(true);
        focus($('#dice button'));
        await ask(g, 'roll');
      }
      if (left()) return;
      dice.setEnabled(false);
      const value = rollDie();
      LudoSound.play('roll');
      await dice.roll(value);
      if (left()) return;

      const rolled = LudoRules.roll(g.state, value);
      g.state = rolled.state;
      if (rolled.result !== 'move') {
        const sixes = rolled.result === 'threesixes';
        say(sixes ? `Three sixes! ${name} loses the turn` : `${name} rolled ${value}. No move`);
        mood(seat, sixes ? 'upset' : 'idle');
        await wait(sixes ? 1500 : 900);
        if (left()) return;
        continue;
      }
      if (value === 6) {
        LudoSound.play('six');
        mood(seat, 'cheer', 1300);
      }
      say(`${name} rolled ${value}`, '');

      // Choose a piece
      const moves = LudoRules.legalMoves(g.state);
      let piece = moves[0].piece;
      if (new Set(moves.map((m) => m.from)).size > 1) {
        if (bot) {
          if (value !== 6) mood(seat, 'think');
          await wait(650);
          piece = LudoBot.choose(g.state, level);
        } else {
          say(`${name} rolled ${value}. Pick a piece`);
          board.setMovable(seat, moves.map((m) => m.piece));
          focus($('#board button:enabled'));
          piece = await ask(g, 'pick');
          if ($('#board').contains(document.activeElement)) focus($('#dice button')); // the piece is about to be disabled
        }
      } else {
        await wait(300);
      }
      await pause();
      if (left()) return;
      board.setMovable(seat, []);

      // Move it
      const before = g.state.pieces;
      const move = LudoRules.move(g.state, piece);
      g.state = move.state;
      await board.move(seat, piece, move.from, move.to, () => {
        LudoSound.play('hop');
        const { x, y } = board.point(seat, piece);
        LudoFx.dust(x, y);
      });
      if (left()) return;

      const moved = `${name} rolled ${value}. ${board.label(seat, piece)}.`;
      if (move.captures.length) {
        const victims = [...new Set(move.captures.map((c) => c.seat))];
        const text = `${name} sent ${victims.map((v) => g.seats[v].name).join(' and ')} back!`;
        say(text, `${moved} ${text}`);
        LudoSound.play('capture');
        burst(seat, piece);
        mood(seat, 'cheer', 1800);
        victims.forEach((v) => mood(v, 'upset', 2600));
        await Promise.all(move.captures.map((c) => board.sendHome(c.seat, c.piece, before[c.seat][c.piece])));
        if (left()) return;
      }
      if (move.reachedHome) {
        const place = move.finished && ORDINAL[g.state.ranks.indexOf(seat)];
        const text = place ? `${name} takes ${place} place!` : `${name} got a piece home!`;
        say(text, `${moved} ${text}`);
        if (place) $('small', panels[seat]).textContent = `${place} place`;
        LudoSound.play('home');
        burst(seat, piece);
        mood(seat, 'cheer', 1800);
        showPips(g.state);
        await wait(900);
        if (left()) return;
      }
      if (!move.captures.length && !move.reachedHome) announce(moved);
      if (move.finished && g.state.phase !== 'over' && g.state.ranks.length === 1) {
        await pause();
        if (left()) return;
        showWin(g);
        await ask(g, 'play-on');
        LudoFx.clear();
        show('game');
        focus($('#dice button'));
      }
      if (left()) return;
      await wait(calm ? 1000 : 250); // without the hops, a move needs longer to be noticed
      if (left()) return;
    }
    await pause();
    if (left()) return;
    showWin(g);
  }

  function showWin(g) {
    const { ranks, active, phase } = g.state;
    const over = phase === 'over';
    const progress = (seat) => g.state.pieces[seat].reduce((a, b) => a + b);
    const others = SEATS.filter((seat) => active[seat] && !ranks.includes(seat)).sort((a, b) => progress(b) - progress(a));
    $('#win-title').textContent = `${g.seats[ranks[0]].name} wins!`;
    $('#podium').innerHTML = [...ranks, ...others].map((seat, i) =>
      `<li data-seat="${seat}" data-place="${i + 1}">${LudoPeople.full(seat)}<div class="block"><b></b><span>${i < ranks.length ? ORDINAL[i] : ''}</span></div></li>`).join('');
    [...$('#podium').children].forEach((li, i) => {
      const seat = Number(li.dataset.seat);
      $('b', li).textContent = g.seats[seat].name;
      nameFigure(li, g.seats[seat].name, seat);
      const last = over && i === ranks.length - 1;
      LudoPeople.setMood($('.person', li), i === 0 ? 'dance' : last ? 'upset' : 'cheer');
    });
    $('#play-on').hidden = over;
    $('#again').classList.toggle('quiet', !over);
    show('win');
    $('#win-title').focus({ preventScroll: true });
    LudoSound.play('win');
    LudoFx.confetti(4500);
  }

  function goToSetup() {
    leaveGame();
    show('start');
    $('#play').focus({ preventScroll: true });
  }

  // ---------- Controls ----------
  function updateSetup() {
    const seats = readSetup();
    const count = seats.filter((s) => s.kind !== 'empty').length;
    $('#play').disabled = count < 2;
    $('#need-two').textContent = count < 2 ? 'Choose at least 2 players' : '';
    SEATS.forEach((seat) => { $(`.seat[data-seat="${seat}"]`).dataset.kind = seats[seat].kind; });
  }
  $('#setup').addEventListener('change', (e) => {
    updateSetup();
    if (e.target.type !== 'radio') return;
    LudoSound.play('click');
    const person = $('.person', e.target.closest('.seat'));
    if (e.target.name.startsWith('kind') && e.target.value !== 'empty') {
      LudoPeople.setMood(person, 'cheer');
      setTimeout(() => LudoPeople.setMood(person, 'idle'), 1100);
    }
  });
  $('#setup').addEventListener('submit', (e) => { e.preventDefault(); newGame(); });

  $('#again').onclick = newGame;
  $('#restart').onclick = newGame;
  $('#win-setup').onclick = goToSetup;
  $('#menu-setup').onclick = goToSetup;
  $('#play-on').onclick = () => answer('play-on');
  $('#open-menu').onclick = () => $('#menu').showModal();
  $('#resume').onclick = () => $('#menu').close();
  // Closing gives focus back to the menu button, where Space would open it again
  $('#menu').addEventListener('close', () => {
    if (document.body.dataset.screen === 'game') ($('#board button:enabled') || $('#dice button')).focus({ preventScroll: true });
  });
  $('.tools').addEventListener('mousedown', (e) => e.preventDefault()); // a mouse click leaves the focus where it was

  function showMuted() { $('#mute').setAttribute('aria-pressed', LudoSound.muted); }
  $('#mute').onclick = () => { LudoSound.muted = !LudoSound.muted; showMuted(); };
  showMuted();

  // Animated unless switched off here. The system "reduce motion" setting is not used, because Windows
  // turns it on with its own window effects and the game would then look broken.
  let calm = false;
  try { calm = localStorage.getItem('ludo-calm') === '1'; } catch { /* storage blocked */ }
  function setCalm(value) {
    calm = value;
    document.documentElement.toggleAttribute('data-calm', calm);
    $('#motion').setAttribute('aria-pressed', !calm);
    if (calm) LudoFx.clear();
    try { localStorage.setItem('ludo-calm', calm ? '1' : '0'); } catch { /* storage blocked */ }
  }
  setCalm(calm);
  $('#motion').onclick = () => setCalm(!calm);

  $('#full').hidden = !document.fullscreenEnabled;
  $('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());

  // The second tap of a double tap would land on whatever the new screen shows there. Keyboard clicks have detail 0.
  document.addEventListener('click', (e) => {
    if (e.detail && e.timeStamp - shownAt < 400) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  document.addEventListener('click', (e) => { if (e.target.closest('.big, .tool')) LudoSound.play('click'); });

  document.addEventListener('keydown', (e) => {
    // holding a key must not roll again, or press a button on the next screen
    if (e.repeat && (e.key === ' ' || e.key === 'Enter') && !e.target.closest('input')) return e.preventDefault();
    if (document.body.dataset.screen !== 'game' || $('#menu').open) return;
    if (e.key === ' ' && e.target.closest('.lb-piece')) return e.preventDefault(); // Space only rolls; Enter or a number picks
    if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); answer('roll'); }
    const piece = Number(e.key) - 1;
    if (SEATS.includes(piece) && game.asking?.kind === 'pick'
      && LudoRules.legalMoves(game.state).some((m) => m.piece === piece)) answer('pick', piece);
  });

  // One idle person moves at a time and the others just blink: all of them at once fill a slow phone's main thread
  let round = 0;
  function wakeNext() {
    const idle = panels.filter((panel) => !panel.hidden && $('.person', panel).dataset.mood === 'idle');
    const next = idle[round++ % idle.length];
    panels.forEach((panel) => { $('.person', panel).dataset.idle = panel === next ? 'move' : 'rest'; });
  }
  wakeNext();
  setInterval(wakeNext, 8500); // longer than anyone's idle loops
  setInterval(() => {
    if (!calm && game && !$('#menu').open) LudoPeople.blink($('.person', panels[Math.floor(Math.random() * 4)]));
  }, 1100);

  addEventListener('pageshow', updateSetup); // Back can restore other seat choices
  updateSetup();
  show('start');

  // The first drawing of the board takes about a second. Do it behind the start screen, not when Play is pressed.
  requestAnimationFrame(() => setTimeout(() => {
    if (game) return;
    const screen = $('#game');
    screen.style.cssText = 'opacity: .01; pointer-events: none';
    screen.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      screen.style.cssText = '';
      if (!game) screen.hidden = true;
    }));
  }));
})();

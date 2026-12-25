'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const Rules = require('../js/rules.js');
const Bot = require('../js/bot.js');

const YARD = [-1, -1, -1, -1];
const DONE = [56, 56, 56, 56];

// Seats that are not given pieces are empty chairs.
function position(pieces, { turn = 0, dice = null, sixes = 0, ranks = [] } = {}) {
  return {
    pieces: [0, 1, 2, 3].map(seat => pieces[seat] ?? YARD),
    active: [0, 1, 2, 3].map(seat => seat in pieces),
    turn, dice, sixes, ranks,
    phase: dice ? 'move' : 'roll',
  };
}
const movable = state => Rules.legalMoves(state).map(m => m.piece);

function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function playGame(active, choose, random, onState = () => {}) {
  let state = Rules.createGame(active);
  for (let rolls = 0; state.phase !== 'over'; rolls++) {
    assert.ok(rolls < 20000, 'game does not end');
    state = Rules.roll(state, 1 + Math.floor(random() * 6)).state;
    if (state.phase === 'move') state = Rules.move(state, choose(state)).state;
    onState(state);
  }
  return state;
}

// ---------- Geometry ----------

test('TRACK is the 52 squares of the plan, in order', () => {
  const run = (n, at) => Array.from({ length: n }, (_, i) => at(i));
  assert.deepEqual(Rules.TRACK, [
    ...run(5, i => [1 + i, 6]), ...run(6, i => [6, 5 - i]), [7, 0], ...run(6, i => [8, i]),
    ...run(6, i => [9 + i, 6]), [14, 7], ...run(6, i => [14 - i, 8]), ...run(6, i => [8, 9 + i]),
    [7, 14], ...run(6, i => [6, 14 - i]), ...run(6, i => [5 - i, 8]), [0, 7], [0, 6],
  ]);
});

test('TRACK is a closed loop of 52 unique squares, diagonal only at the four inner corners', () => {
  assert.equal(new Set(Rules.TRACK.map(String)).size, 52);
  const diagonals = [];
  Rules.TRACK.forEach(([c, r], i) => {
    const [c2, r2] = Rules.TRACK[(i + 1) % 52];
    const dc = Math.abs(c2 - c), dr = Math.abs(r2 - r);
    assert.equal(Math.max(dc, dr), 1, `gap after index ${i}`);
    if (dc && dr) diagonals.push(`${c},${r}-${c2},${r2}`);
  });
  assert.deepEqual(diagonals, ['5,6-6,5', '8,5-9,6', '9,8-8,9', '6,9-5,8']);
});

test('start squares, safe squares and home columns match the plan', () => {
  assert.deepEqual(Rules.COLORS, ['red', 'green', 'yellow', 'blue']);
  assert.equal(Rules.HOME, 56);
  assert.deepEqual([...Rules.SAFE], [0, 8, 13, 21, 26, 34, 39, 47]);
  assert.deepEqual([0, 1, 2, 3].map(seat => Rules.cell(seat, 0)), [[1, 6], [8, 1], [13, 8], [6, 13]]);
  assert.deepEqual([0, 1, 2, 3].map(seat => Rules.trackIndex(seat, 0)), [0, 13, 26, 39]);
  const column = seat => [51, 52, 53, 54, 55].map(p => Rules.cell(seat, p));
  assert.deepEqual(column(0), [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]]);
  assert.deepEqual(column(1), [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]]);
  assert.deepEqual(column(2), [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]]);
  assert.deepEqual(column(3), [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]]);
});

test('every seat walks 0..56 without a gap, turns in from its own arm, and ends inside the centre', () => {
  for (let seat = 0; seat < 4; seat++) {
    for (let p = 0; p <= 50; p++) {
      assert.equal(Rules.trackIndex(seat, p), (seat * 13 + p) % 52);
      assert.deepEqual(Rules.cell(seat, p), Rules.TRACK[(seat * 13 + p) % 52]);
    }
    for (const p of [-1, 51, 55, 56]) assert.equal(Rules.trackIndex(seat, p), null);
    for (let p = 50; p < 56; p++) {
      const [c, r] = Rules.cell(seat, p), [c2, r2] = Rules.cell(seat, p + 1);
      assert.equal(Math.abs(c2 - c) + Math.abs(r2 - r), 1, `seat ${seat} step ${p}`);
    }
    assert.ok(Rules.cell(seat, 56).every(v => v >= 6 && v <= 8));
  }
});

// ---------- Setup and turn order ----------

test('createGame: everyone in the yard, first active seat starts, needs two seats', () => {
  assert.deepEqual(Rules.createGame([false, true, false, true]), {
    pieces: [YARD, YARD, YARD, YARD], active: [false, true, false, true],
    turn: 1, dice: null, sixes: 0, phase: 'roll', ranks: [],
  });
  assert.throws(() => Rules.createGame([false, true, false, false]));
  assert.throws(() => Rules.createGame([false, false, false, false]));
});

test('turn passes clockwise and skips empty and finished seats', () => {
  const next = state => Rules.roll(state, 3).state.turn;
  assert.equal(next(Rules.createGame([true, true, true, true])), 1);
  assert.equal(next(Rules.createGame([true, false, false, true])), 3);
  assert.equal(next(position({ 0: YARD, 3: YARD }, { turn: 3 })), 0);
  assert.equal(next(position({ 0: YARD, 1: DONE, 2: YARD }, { ranks: [1] })), 2);
});

// ---------- Legal moves ----------

test('a 6 is needed to leave home and lands on the start square', () => {
  const start = position({ 0: YARD, 2: YARD });
  for (const value of [1, 2, 3, 4, 5]) {
    const { state, result } = Rules.roll(start, value);
    assert.equal(result, 'nomove');
    assert.deepEqual(state, { ...start, turn: 2 });
  }
  const { state, result } = Rules.roll(start, 6);
  assert.equal(result, 'move');
  assert.equal(state.dice, 6);
  assert.deepEqual(Rules.legalMoves(state), [0, 1, 2, 3].map(piece => ({ piece, from: -1, to: 0, captures: [] })));
  assert.equal(Rules.move(state, 2).state.pieces[0][2], 0);
});

test('the centre needs an exact roll', () => {
  const at = dice => movable(position({ 0: [53, 55, 56, 20], 1: YARD }, { dice }));
  assert.deepEqual(at(1), [0, 1, 3]);
  assert.deepEqual(at(3), [0, 3]);
  assert.deepEqual(at(4), [3]);
});

test('with no legal move the turn passes, even on a 6', () => {
  const { state, result } = Rules.roll(position({ 0: [56, 56, 56, 52], 1: YARD }), 6);
  assert.equal(result, 'nomove');
  assert.deepEqual([state.turn, state.phase, state.dice, state.sixes], [1, 'roll', null, 0]);
});

test('there are no legal moves before the roll', () => {
  assert.deepEqual(Rules.legalMoves(position({ 0: [5, 6, 7, 8], 1: YARD })), []);
});

// ---------- Captures ----------

test('a capture sends every opposing piece on the square home, and only those', () => {
  // Index 14 holds green 0 and 2 and yellow 3. Red's own piece there must stay.
  const before = position({ 0: [10, 14, -1, -1], 1: [1, 2, 1, -1], 2: [5, -1, -1, 40] }, { dice: 4 });
  const result = Rules.move(before, 0);
  assert.deepEqual(result.captures, [{ seat: 1, piece: 0 }, { seat: 1, piece: 2 }, { seat: 2, piece: 3 }]);
  assert.deepEqual(result.state.pieces, [[14, 14, -1, -1], [-1, 2, -1, -1], [5, -1, -1, -1], YARD]);
});

test('captures work across the end of the track', () => {
  // Green goes from index 50 to index 1, where yellow stands.
  const result = Rules.move(position({ 1: [37, -1, -1, -1], 2: [27, -1, -1, -1] }, { turn: 1, dice: 3 }), 0);
  assert.deepEqual(result.captures, [{ seat: 2, piece: 0 }]);
});

test('no captures on any of the 8 safe squares', () => {
  for (const index of Rules.SAFE) {
    for (const seat of [0, 1, 2, 3]) {
      const enemy = (seat + 1) % 4;
      const mine = (index - seat * 13 + 52) % 52, theirs = (index - enemy * 13 + 52) % 52;
      if (theirs > 50) continue;
      const dice = mine === 0 ? 6 : 1, from = mine === 0 ? -1 : mine - 1;
      const state = position({ [seat]: [from, 56, 56, 56], [enemy]: [theirs, -1, -1, -1] }, { turn: seat, dice });
      const result = Rules.move(state, 0);
      assert.equal(result.to, mine);
      assert.deepEqual(result.captures, [], `seat ${seat} on index ${index}`);
      assert.equal(result.state.pieces[enemy][0], theirs);
    }
  }
});

test('no captures in home columns or in the centre', () => {
  const enemies = { 1: [53, 54, 2, -1], 2: [53, 56, -1, -1] };
  assert.deepEqual(Rules.move(position({ 0: [49, -1, -1, -1], ...enemies }, { dice: 4 }), 0).captures, []);
  assert.deepEqual(Rules.move(position({ 0: [53, -1, -1, -1], ...enemies }, { dice: 3 }), 0).captures, []);
});

// ---------- Extra rolls ----------

test('a 6, a capture and reaching home each give one more roll; a plain move does not', () => {
  const cases = [
    ['plain', [3, -1, -1, -1], 2, false],
    ['six', [3, -1, -1, -1], 6, true],
    ['capture', [12, -1, -1, -1], 2, true],
    ['home', [54, -1, -1, -1], 2, true],
  ];
  for (const [name, red, dice, extra] of cases) {
    const result = Rules.move(position({ 0: red, 1: [1, -1, -1, -1] }, { dice }), 0);
    assert.equal(result.extraRoll, extra, name);
    assert.deepEqual([result.state.turn, result.state.phase, result.state.dice], [extra ? 0 : 1, 'roll', null], name);
    assert.equal(result.reachedHome, name === 'home');
    assert.equal(result.finished, false);
  }
});

test('a 6 that also captures still gives only one more roll', () => {
  const rolled = Rules.roll(position({ 0: [8, -1, -1, -1], 1: [1, -1, -1, -1] }), 6).state;
  const first = Rules.move(rolled, 0);
  assert.equal(first.captures.length, 1);
  assert.equal(first.extraRoll, true);
  const second = Rules.move(Rules.roll(first.state, 1).state, 0);
  assert.equal(second.extraRoll, false);
  assert.equal(second.state.turn, 1);
});

test('the third 6 in a row is not played and passes the turn', () => {
  let state = position({ 0: [3, -1, -1, -1], 1: YARD });
  state = Rules.move(Rules.roll(state, 6).state, 0).state;
  state = Rules.move(Rules.roll(state, 6).state, 0).state;
  assert.equal(state.turn, 0);
  const third = Rules.roll(state, 6);
  assert.equal(third.result, 'threesixes');
  assert.deepEqual(third.state, { ...state, turn: 1, sixes: 0 });
  assert.equal(third.state.pieces[0][0], 15);
});

test('sixes must be in a row, and do not carry over to the next player', () => {
  // 6, 6, then a capture with a 2 earns another roll: a 6 there is the first of a new row.
  let state = position({ 0: [0, -1, -1, -1], 1: [1, 30, -1, -1] });
  for (const value of [6, 6, 2]) state = Rules.move(Rules.roll(state, value).state, 0).state;
  assert.deepEqual([state.turn, state.sixes, state.pieces[1][0]], [0, 0, -1]);
  assert.equal(Rules.roll(state, 6).result, 'move');

  state = Rules.move(Rules.roll(position({ 0: [0, -1, -1, -1], 1: YARD }), 6).state, 0).state;
  state = Rules.move(Rules.roll(state, 1).state, 0).state;
  assert.deepEqual([state.turn, state.sixes], [1, 0]);
});

// ---------- Finishing ----------

test('finishing ranks the seat and passes the turn without an extra roll', () => {
  for (const dice of [3, 6]) {
    const state = position({ 0: [56, 56, 56 - dice, 56], 1: YARD, 3: YARD }, { dice });
    const result = Rules.move(state, 2);
    assert.deepEqual([result.reachedHome, result.finished, result.extraRoll], [true, true, false]);
    assert.deepEqual([result.state.ranks, result.state.turn, result.state.phase], [[0], 1, 'roll']);
    assert.equal(result.state.sixes, 0);
  }
});

test('the last unfinished seat is ranked last and the game is over', () => {
  const state = position({ 0: DONE, 1: [4, 5, -1, -1], 3: [56, 56, 54, 56] }, { turn: 3, dice: 2, ranks: [0] });
  const { state: end } = Rules.move(state, 2);
  assert.deepEqual([end.ranks, end.phase, end.dice], [[0, 3, 1], 'over', null]);
  assert.throws(() => Rules.roll(end, 3));
  assert.deepEqual(Rules.legalMoves(end), []);
});

// ---------- Misuse ----------

test('illegal calls throw', () => {
  const waiting = position({ 0: [3, -1, -1, 52], 1: YARD });
  const rolled = Rules.roll(waiting, 5).state;
  for (const value of [0, 7, -1, 2.5, NaN, '6', null, undefined]) assert.throws(() => Rules.roll(waiting, value), `roll ${value}`);
  assert.throws(() => Rules.roll(rolled, 5), 'second roll');
  assert.throws(() => Rules.move(waiting, 0), 'move before roll');
  for (const piece of [1, 3, 4, -1, '0', undefined]) assert.throws(() => Rules.move(rolled, piece), `piece ${piece}`);
});

test('nothing mutates its input', () => {
  const inputs = [
    position({ 0: [8, -1, 50, 20], 1: [1, -1, -1, -1] }, { dice: 6 }),
    position({ 0: [56, 56, 56, 54], 1: [1, -1, -1, -1] }, { dice: 2 }),
  ];
  for (const state of inputs) {
    const copy = structuredClone(state);
    for (const { piece } of Rules.legalMoves(state)) Rules.move(state, piece);
    for (const level of ['easy', 'medium', 'hard']) Bot.choose(state, level);
    assert.deepEqual(state, copy);
    const waiting = { ...state, dice: null, phase: 'roll' }, waitingCopy = structuredClone(waiting);
    for (const value of [1, 6]) Rules.roll(waiting, value);
    assert.deepEqual(waiting, waitingCopy);
  }
  const active = [true, true, false, false];
  Rules.createGame(active).active[2] = true;
  assert.deepEqual(active, [true, true, false, false]);
});

// ---------- Whole games ----------

for (const [seats, layouts] of [
  [2, [[true, false, true, false], [true, true, false, false], [false, false, true, true]]],
  [3, [[true, true, true, false], [true, false, true, true]]],
  [4, [[true, true, true, true]]],
]) {
  test(`500 random games with ${seats} seats all end in a sound state`, () => {
    const random = seededRandom(seats);
    for (let game = 0; game < 500; game++) {
      const active = layouts[game % layouts.length];
      const end = playGame(active, state => Bot.choose(state, 'easy', random), random, state => {
        const owner = {};
        state.pieces.forEach((pieces, seat) => pieces.forEach(p => {
          assert.ok(Number.isInteger(p) && p >= -1 && p <= 56);
          const index = Rules.trackIndex(seat, p);
          if (index === null || Rules.SAFE.includes(index)) return;
          assert.equal(owner[index] ?? seat, seat, 'two colours share an unsafe square');
          owner[index] = seat;
        }));
        assert.ok(state.phase === 'over' || (active[state.turn] && !state.ranks.includes(state.turn)));
      });
      assert.deepEqual([...end.ranks].sort(), [0, 1, 2, 3].filter(seat => active[seat]));
      for (const seat of end.ranks.slice(0, -1)) assert.deepEqual(end.pieces[seat], DONE);
      assert.notDeepEqual(end.pieces[end.ranks.at(-1)], DONE);
    }
  });
}

// ---------- Bots ----------

const pick = (level, pieces, dice, options) => Bot.choose(position(pieces, { dice, ...options }), level);

test('easy picks evenly among legal moves only', () => {
  const state = position({ 0: [3, -1, 10, 54], 1: YARD }, { dice: 4 });
  assert.equal(Bot.choose(state, 'easy', () => 0), 0);
  assert.equal(Bot.choose(state, 'easy', () => 0.999), 2);
});

test('medium follows its order: capture, finish, leave yard, reach safety, advance', () => {
  const green = { 1: [1, -1, -1, -1] }; // index 14
  assert.equal(pick('medium', { 0: [50, 8, -1, 2], ...green }, 6), 1, 'capture first');
  assert.equal(pick('medium', { 0: [2, 50, -1, 20], ...green }, 6), 1, 'then finish');
  assert.equal(pick('medium', { 0: [2, 20, -1, 30], ...green }, 6), 2, 'then leave the yard');
  assert.equal(pick('medium', { 0: [51, 45, -1, -1], ...green }, 2), 1, 'going from safe to safe is no gain');
  assert.equal(pick('medium', { 0: [30, 5, 20, -1], ...green }, 3), 1, 'then reach a star');
  assert.equal(pick('medium', { 0: [30, 49, 20, -1], ...green }, 3), 1, 'then reach the home column');
  assert.equal(pick('medium', { 0: [30, 22, 20, -1], ...green }, 2), 0, 'else advance the front piece');
});

test('hard captures, and prefers the victim that loses most', () => {
  assert.equal(pick('hard', { 0: [12, 30, -1, -1], 1: [1, -1, -1, -1] }, 2), 0);
  // Red 0 can hit green on index 15 (2 steps in), red 1 can hit green on index 45 (32 steps in).
  assert.equal(pick('hard', { 0: [12, 42, -1, -1], 1: [2, 32, -1, -1] }, 3), 1);
});

test('hard runs from danger, but not when the chaser turns off before reaching it', () => {
  // Green on index 27 is 3 behind red's 30. Red 10 has nobody behind it.
  assert.equal(pick('hard', { 0: [10, 30, -1, -1], 1: [14, -1, -1, -1] }, 5), 1);
  // Yellow at 49 (index 23) leaves the track after index 24 and can never hit red's 27, so the star is better.
  assert.equal(pick('hard', { 0: [4, 27, -1, -1], 2: [49, -1, -1, -1] }, 4), 0);
});

test('hard heads for a star on a quiet board and is not afraid of its own pieces', () => {
  assert.equal(pick('hard', { 0: [20, 5, -1, -1], 1: YARD }, 3), 1);
  assert.equal(pick('hard', { 0: [17, 23, 6, -1], 1: YARD }, 2), 2);
});

test('hard sees danger across index 51 to 0', () => {
  // Blue on index 50 is 5 behind green's 42 (index 3). Green's 7 is alone.
  assert.equal(pick('hard', { 1: [7, 42, -1, -1], 3: [11, -1, -1, -1] }, 4, { turn: 1 }), 1);
});

test('hard does not step in front of an opponent when it has a quiet move', () => {
  // Red 0 would stop on 20, two in front of green on index 18. Red 1 moves with nobody near.
  assert.equal(pick('hard', { 0: [17, 9, -1, -1], 1: [5, -1, -1, -1] }, 3), 1);
});

test('hard keeps a piece on its star while chasers wait behind it, medium does not', () => {
  // Red 0 is on the star at 34; two greens stand on index 32 and 33.
  const pieces = { 0: [34, 14, -1, -1], 1: [20, 19, -1, -1] };
  assert.equal(pick('medium', pieces, 2), 0);
  assert.equal(pick('hard', pieces, 2), 1);
});

test('hard takes a piece home and leaves the yard on a quiet board', () => {
  assert.equal(pick('hard', { 0: [20, 53, -1, -1], 1: YARD }, 3), 1);
  assert.equal(pick('hard', { 0: [20, -1, 30, -1], 1: YARD }, 6), 1);
});

test('every level only ever picks legal pieces with 2, 3 and 4 seats', () => {
  const random = seededRandom(7);
  for (const level of ['easy', 'medium', 'hard']) {
    for (const active of [[true, false, true, false], [true, true, false, true], [true, true, true, true]]) {
      for (let game = 0; game < 20; game++) playGame(active, state => Bot.choose(state, level, random), random);
    }
  }
});

function winRate(level, opponent, games, seed) {
  const random = seededRandom(seed);
  let wins = 0;
  for (let game = 0; game < games; game++) {
    const seat = game % 2 ? 2 : 0; // alternate who starts
    const end = playGame([true, false, true, false], state => Bot.choose(state, state.turn === seat ? level : opponent, random), random);
    if (end.ranks[0] === seat) wins++;
  }
  return wins / games;
}

test('hard beats easy in over 60% of 400 two-seat games', t => {
  const rate = winRate('hard', 'easy', 400, 1);
  t.diagnostic(`hard v easy ${(rate * 100).toFixed(1)}%`);
  assert.ok(rate > 0.6, `won ${rate}`);
});

test('the levels are in order: medium beats easy, hard beats medium', t => {
  const medium = winRate('medium', 'easy', 2000, 2), hard = winRate('hard', 'medium', 2000, 3);
  t.diagnostic(`medium v easy ${(medium * 100).toFixed(1)}%, hard v medium ${(hard * 100).toFixed(1)}%`);
  assert.ok(medium > 0.55, `medium won ${medium}`);
  assert.ok(hard > 0.52, `hard won ${hard}`);
});

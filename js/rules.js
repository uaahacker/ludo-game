(() => {
  'use strict';

  const COLORS = ['red', 'green', 'yellow', 'blue'];
  const SEATS = [0, 1, 2, 3];
  const LAST_TRACK = 50;
  const HOME = 56;
  const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

  // The board is the red quarter turned three times around the centre square (7,7).
  const RED_QUARTER = [
    [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0],
  ];
  const rotate = ([c, r], quarters) => (quarters ? rotate([14 - r, c], quarters - 1) : [c, r]);
  const TRACK = SEATS.flatMap(seat => RED_QUARTER.map(square => rotate(square, seat)));

  const trackIndex = (seat, progress) =>
    progress < 0 || progress > LAST_TRACK ? null : (seat * 13 + progress) % 52;

  const cell = (seat, progress) =>
    progress > LAST_TRACK ? rotate([progress - LAST_TRACK, 7], seat) : TRACK[trackIndex(seat, progress)];

  function createGame(active) {
    const seats = SEATS.map(seat => Boolean(active[seat]));
    if (seats.filter(Boolean).length < 2) throw new Error('Ludo needs at least 2 seats');
    return {
      pieces: SEATS.map(() => [-1, -1, -1, -1]),
      active: seats,
      turn: seats.indexOf(true),
      dice: null,
      sixes: 0,
      phase: 'roll',
      ranks: [],
    };
  }

  function capturesAt(state, index) {
    if (index === null || SAFE.includes(index)) return [];
    return SEATS.filter(seat => seat !== state.turn).flatMap(seat =>
      SEATS.filter(piece => trackIndex(seat, state.pieces[seat][piece]) === index).map(piece => ({ seat, piece })));
  }

  function legalMoves(state) {
    const { turn, dice } = state;
    if (dice === null) return [];
    return state.pieces[turn].flatMap((from, piece) => {
      if (from === -1 ? dice !== 6 : from + dice > HOME) return [];
      const to = from === -1 ? 0 : from + dice;
      return [{ piece, from, to, captures: capturesAt(state, trackIndex(turn, to)) }];
    });
  }

  const unfinished = ({ active, ranks }) => SEATS.filter(seat => active[seat] && !ranks.includes(seat));

  function passTurn(state) {
    const waiting = unfinished(state);
    const turn = waiting.find(seat => seat > state.turn) ?? waiting[0];
    return { ...state, turn, dice: null, sixes: 0, phase: 'roll' };
  }

  function roll(state, value) {
    if (state.phase !== 'roll') throw new Error(`Cannot roll in phase "${state.phase}"`);
    if (![1, 2, 3, 4, 5, 6].includes(value)) throw new RangeError(`Not a dice value: ${value}`);
    const sixes = value === 6 ? state.sixes + 1 : 0;
    if (sixes === 3) return { state: passTurn(state), result: 'threesixes' };
    const rolled = { ...state, dice: value, sixes, phase: 'move' };
    return legalMoves(rolled).length
      ? { state: rolled, result: 'move' }
      : { state: passTurn(state), result: 'nomove' };
  }

  function move(state, piece) {
    const legal = legalMoves(state).find(m => m.piece === piece);
    if (!legal) throw new Error(`Illegal move: piece ${piece}`);
    const { from, to, captures } = legal;
    const { turn, dice } = state;

    const pieces = state.pieces.map(seatPieces => [...seatPieces]);
    pieces[turn][piece] = to;
    for (const captured of captures) pieces[captured.seat][captured.piece] = -1;

    const reachedHome = to === HOME;
    const finished = pieces[turn].every(p => p === HOME);
    const extraRoll = !finished && (dice === 6 || captures.length > 0 || reachedHome);

    let next = { ...state, pieces, dice: null, phase: 'roll' };
    if (finished) next.ranks = [...state.ranks, turn];
    const left = unfinished(next);
    if (left.length === 1) next = { ...next, ranks: [...next.ranks, left[0]], sixes: 0, phase: 'over' };
    else if (!extraRoll) next = passTurn(next);

    return { state: next, from, to, captures, reachedHome, finished, extraRoll };
  }

  const LudoRules = { COLORS, HOME, SAFE, TRACK, createGame, cell, trackIndex, legalMoves, roll, move };
  globalThis.LudoRules = LudoRules;
  if (typeof module !== 'undefined') module.exports = LudoRules;
})();

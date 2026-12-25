(() => {
  'use strict';

  const Rules = typeof require === 'function' ? require('./rules.js') : globalThis.LudoRules;

  // Hard's weights, in squares of progress.
  const LEAVE_YARD = 20; // what a piece on its start square is worth over one in the yard
  const SHELTER = 4;
  const EXTRA_ROLL = 6;

  const best = (moves, score) => moves.reduce((a, b) => (score(b) > score(a) ? b : a));

  const isSafe = (seat, progress) => {
    const index = Rules.trackIndex(seat, progress);
    return index === null || Rules.SAFE.includes(index);
  };

  function mediumRank(seat, { from, to, captures }) {
    if (captures.length) return 4;
    if (to === Rules.HOME) return 3;
    if (from === -1) return 2;
    return isSafe(seat, to) && !isSafe(seat, from) ? 1 : 0;
  }

  // Chance that one of the opposing pieces 1-6 squares behind hits this one before its next turn.
  function danger(state, seat, progress) {
    if (isSafe(seat, progress)) return 0;
    const index = Rules.trackIndex(seat, progress);
    const chasers = state.pieces.flatMap((pieces, other) => (other === seat ? [] : pieces.filter(p => {
      const from = Rules.trackIndex(other, p);
      if (from === null) return false;
      const distance = (index - from + 52) % 52;
      return distance >= 1 && distance <= 6 && Rules.trackIndex(other, p + distance) !== null;
    })));
    return 1 - (5 / 6) ** chasers.length;
  }

  const worth = progress => (progress === -1 ? 0 : LEAVE_YARD + progress);

  // Scores the whole seat after the move, so danger removed counts as much as danger added.
  function hardScore(state, { piece, captures }) {
    const seat = state.turn;
    const { state: after, extraRoll } = Rules.move(state, piece);
    const captured = captures.reduce((sum, c) => sum + worth(state.pieces[c.seat][c.piece]), 0);
    return after.pieces[seat].reduce((sum, p) => {
      const shelter = p !== -1 && isSafe(seat, p) ? SHELTER : 0;
      return sum + worth(p) * (1 - danger(after, seat, p)) + shelter;
    }, captured + (extraRoll ? EXTRA_ROLL : 0));
  }

  const LEVELS = {
    easy: (state, moves, rng) => moves[Math.floor(rng() * moves.length)],
    medium: (state, moves) => best(moves, m => mediumRank(state.turn, m) * 100 + m.to),
    hard: (state, moves) => best(moves, m => hardScore(state, m)),
  };

  const choose = (state, level, rng = Math.random) => LEVELS[level](state, Rules.legalMoves(state), rng).piece;

  globalThis.LudoBot = { choose };
  if (typeof module !== 'undefined') module.exports = globalThis.LudoBot;
})();

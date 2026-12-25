# Ludo

A good-looking Ludo game to play with people in the same room, or against bots. Four illustrated, animated characters, one per colour. 2 to 4 seats, each a person or a bot (easy, medium, hard). Friends share one device.

## Play

Open `index.html` in Chrome. That is all. It works offline, nothing to install, no accounts, no tracking.

## Rules

- A 6 is needed to leave home. The piece lands on its start square.
- A 6, a capture, or bringing a piece home gives one more roll (never more than one per move).
- Three 6s in a row: the third is not played and the turn passes.
- Landing on a square with opposing pieces sends them all home, unless it is one of the 8 safe squares (4 starts, 4 stars).
- No blockades: pieces of one colour can share a square, and others can pass.
- The centre needs an exact roll.
- The first player with all 4 pieces home wins. Play can continue for the other places.

## Built with

Plain HTML, CSS 3D, SVG characters and canvas particles. No libraries, no build step.

## Tests

Rules tests live in `test/rules.test.js` and run with Node.

## Docs

- `docs/ludo-design.md`: design decisions and rules
- `docs/ludo-plan.md`: build plan

Built by Djangix.

# Ludo Implementation Plan

> Built by parallel agents (Tasks 1-4), then integrated in the main session (Task 5), then reviewed by fresh agents (Task 6). The folder is not a git repo, so there are no commit steps.

**Goal:** A beautiful same-device Ludo game with four animated people, bots, and phone + desktop layouts, opened from `index.html`.

**Architecture:** Pure rules and bot modules with no DOM. Separate visual modules (people, board, dice, effects, sound), each with a small API. `app.js` owns the screens and the turn loop and is the only file that knows about all of them.

**Tech stack:** HTML, CSS 3D, SVG, one canvas for particles, Web Audio. No libraries, no build step.

**Spec:** `docs/ludo-design.md`

## Global constraints
- Works from `file://`: classic `<script>` tags only, no ES modules, no fetch, no network, no external fonts or images.
- Each JS file is one IIFE that sets one global. `rules.js` and `bot.js` also set `module.exports` for Node.
- Seats: `0 red` top-left, `1 green` top-right, `2 yellow` bottom-right, `3 blue` bottom-left. Play runs clockwise 0,1,2,3.
- Colours, fonts and light come from the variables in `css/base.css`. Do not invent others for shared UI.
- Animate only `transform` and `opacity` in loops. No animated `filter`, `width`, `top`, `left`.
- With `data-calm` on `<html>` (the in-game Animations switch), looping and travel animation stops or becomes a short fade; promises still resolve.
- SVG ids (gradients, clips) are unique per rendered instance.

## Art direction
**Four friends around a table on a rooftop at dusk.** Indigo-to-coral sky, city windows, warm string lights. The board is a real object: thick walnut frame, cream inlaid tiles, coloured enamel yards, tilted towards the viewer, lit from the top left by warm light. People are modern illustrated cartoon characters with real shading, not flat icons and not emoji.

| Seat | Name | Look |
|---|---|---|
| 0 red | Zara | big curly dark hair, brown skin, gold hoops, red bomber jacket |
| 1 green | Kofi | short locs, dark skin, round glasses, trimmed beard, green hoodie |
| 2 yellow | Mei | black hair in two buns, light skin, freckles, mustard knit sweater |
| 3 blue | Leo | swept auburn hair, light tan skin, headphones round neck, blue denim jacket |

## Geometry (15 x 15 grid, `[col,row]`, 0-based)
- Track, 52 squares, index 0 = red start: `(1..5,6) (6,5..0) (7,0) (8,0..5) (9..14,6) (14,7) (14..9,8) (8,9..14) (7,14) (6,14..9) (5..0,8) (0,7) (0,6)`.
- Seat start index = `seat * 13`. Safe indexes: `0 8 13 21 26 34 39 47`.
- Piece progress: `-1` in yard, `0..50` on track (`(seat*13 + progress) % 52`), `51..55` home column, `56` home.
- Home columns: red `(1..5,7)`, green `(7,1..5)`, yellow `(13..9,7)`, blue `(7,13..9)`.
- Yards are the 6x6 corners.

## Review focus
1. Restart or menu pressed mid-animation: the old game must not keep moving pieces in the new one.
2. Double-tap or key-repeat on the dice or a piece: exactly one roll, exactly one move.
3. Several pieces on one square (own on own, or mixed on a safe square): all visible, each can be picked.
4. Phone tap targets: a 24px square still has to be easy to hit.
5. Window resized or phone rotated mid-game: board and pieces stay aligned.

---

### Task 1: Rules and bots
**Files:** `js/rules.js`, `js/bot.js`, `test/rules.test.js` (`node --test test/rules.test.js`)

**Produces**
```
LudoRules.COLORS, .HOME = 56, .SAFE, .TRACK = [[c,r]...52]
LudoRules.createGame(active: boolean[4]) -> state        // throws if fewer than 2 active; first active seat starts
state = { pieces:number[4][4], active:boolean[4], turn, dice:null|1..6, sixes, phase:'roll'|'move'|'over', ranks:seat[] }
LudoRules.cell(seat, progress) -> [c,r]                  // progress 0..56
LudoRules.trackIndex(seat, progress) -> 0..51 | null
LudoRules.legalMoves(state) -> [{piece, from, to, captures:[{seat,piece}]}]
LudoRules.roll(state, value) -> {state, result:'move'|'nomove'|'threesixes'}
LudoRules.move(state, piece) -> {state, from, to, captures, reachedHome, finished, extraRoll}
LudoBot.choose(state, level:'easy'|'medium'|'hard', rng=Math.random) -> piece
```
- Pure: inputs are never mutated. `roll` outside phase `roll`, a value outside 1..6, and an illegal `move` all throw.
- `nomove` and `threesixes` already pass the turn. Turn order skips empty and finished seats.
- Finishing all four pieces adds the seat to `ranks` and passes the turn (no extra roll). When one unfinished seat is left it is appended to `ranks` and phase is `over`.
- easy = random. medium = capture, finish, leave yard, reach safety, else advance. hard = scores each move by capture value, danger before and after (opposing pieces 1-6 behind), safety, and progress.

**Tests:** 6 needed to leave; exact roll home; capture sends all opposing pieces home; none on safe squares; none in home columns; extra roll on 6, capture, home, and only one; third six passes; nomove passes; ranks and `over`; finished seats skipped; no mutation; illegal calls throw; 500 full random games of 2, 3 and 4 seats all end; hard beats easy in over 60% of 400 two-seat games with alternating seats.

### Task 2: People
**Files:** `js/people.js`, `css/people.css`

**Produces**
```
LudoPeople.CAST = [{id,name}, ...4]
LudoPeople.full(seat)  -> SVG string, viewBox 0 0 320 560, feet at y=545
LudoPeople.bust(seat)  -> same drawing, viewBox cropped to head and shoulders, 320 x 300
LudoPeople.pawn(seat)  -> small bobble-head figure on a round coloured base, viewBox 0 0 100 150, base centre (50,138); presentation attributes only, so it works as a data-URI <img>
LudoPeople.setMood(svgEl, mood)   // idle | turn | think | cheer | upset | dance
```
- `setMood` sets `data-mood` on the root `<svg class="person">`; CSS drives everything. Brows, eyes, mouth, head, arms and body all change between moods.
- Idle breathes and blinks, each seat on a different rhythm.

### Task 3: Board, dice and rooftop
**Files:** `js/board.js`, `js/dice.js`, `css/board.css`, `js/scene.js`

**Produces**
```
LudoScene.mount(el)                                   // rooftop background, fills el
const board = LudoBoard.mount(el, {pawn:(seat)=>svgString, onPick:(piece)=>void})
board.reset(state)                                    // snap all pieces; hide inactive seats' pieces
board.setTurn(seat|null)                              // highlights that yard
board.setMovable(seat, pieces[])                      // [] clears; tap nearest movable piece within 1.5 squares also picks
board.move(seat, piece, from, to, onHop) -> Promise   // hops square by square; from -1 jumps to start
board.sendHome(seat, piece, from) -> Promise          // flies back along an arc to the yard
board.point(seat, piece) -> {x,y}                     // viewport pixels, for effects
board.cancel()                                        // finish all running animation now; promises resolve
const dice = LudoDice.mount(el, {onRoll:()=>void})    // renders a <button> with a CSS 3D cube
dice.roll(value) -> Promise ; dice.setSeat(seat) ; dice.setEnabled(bool)
```
- Board size comes from its container (square, `min(width, height)`); pieces are placed in % or `cqw`, so resize needs no JS.
- Pieces stand upright on the tilted board and cast a contact shadow. Pieces sharing a square fan out and shrink.
- Pieces are `<button>`s with a spoken label; only movable ones are enabled.

### Task 4: Effects and sound
**Files:** `js/fx.js`, `js/sound.js`

**Produces**
```
LudoFx.mount(canvas) ; LudoFx.burst(x, y, color) ; LudoFx.dust(x, y) ; LudoFx.confetti(ms) ; LudoFx.clear()
LudoSound.play('click'|'roll'|'hop'|'six'|'capture'|'home'|'turn'|'win') ; LudoSound.muted (get/set, remembered)
```
- The canvas loop stops when there are no particles. Sound is made with Web Audio and starts on the first tap. Blocked storage or missing audio must not throw.

### Task 5: Screens and turn loop
**Files:** `index.html`, `css/style.css`, `js/app.js`

- Start, game and win screens as in the spec. Mute, full screen and menu buttons always reachable.
- One async turn loop per game with a game id; every `await` is followed by an "is this still my game" check. `board.cancel()` on leaving.
- Dice values from `crypto.getRandomValues` with rejection sampling.
- Keyboard: Space or Enter rolls, 1-4 picks a piece. A live region announces turns, rolls and captures.
- Names are limited to 12 characters and written with `textContent`.

**Check:** a scripted all-bot game reaches the win screen in real Chrome with no console errors at 1440x900 and 390x844; screenshots of every screen at both sizes.

### Task 6: Review
Fresh reviewers: rules and turn flow, layout and touch, accessibility and motion, looks. Each finding is checked before it is fixed.

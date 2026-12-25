# Ludo: design

**Why:** a good-looking Ludo game to play for fun with people in the same room, or against bots.

## Goals
- Fills the screen in Chrome on a computer, and fits a phone screen.
- Four illustrated people, one per colour, fully animated.
- 2-4 seats, each a person or a bot (easy, medium, hard). Friends share one device.
- Opens by double-clicking `index.html`. Works offline, nothing to install.

## Not included
Online play, accounts, chat, coins, leaderboards.

## Would count as a failure
- Looks like a flat school project.
- Characters that are only decoration and never react to the game.
- A turn that gets stuck, or a rule that is applied wrongly.

## Approaches
| Way | Trade-off |
|---|---|
| **CSS 3D + SVG characters + canvas particles (picked)** | Sharp at any size, no library, works from a plain file. The 3D is staged, not a free camera. |
| WebGL with Three.js | True 3D, but a large library, and good human models need outside files. |
| One flat canvas | Simple to draw, but blurry when scaled, not accessible, and every animation is written by hand. |

The user handed over the "how"; CSS 3D + SVG is Claude's call.

## Rules
- A 6 is needed to leave home. The piece lands on its start square.
- A 6, a capture, or bringing a piece home gives one more roll (never more than one per move).
- Three 6s in a row: the third is not played and the turn passes.
- Landing on a square with opposing pieces sends them all home, unless it is one of the 8 safe squares (4 starts, 4 stars).
- No blockades: pieces of one colour can share a square, and others can pass.
- The centre needs an exact roll.
- The first player with all 4 pieces home wins. Play can continue for the other places.
- With no legal move the turn passes. With one legal move it is played automatically.

Extra roll for bringing a piece home, no blockades, and continuing for other places are Claude's calls.

## Screens
1. **Start:** the four characters around the title, a seat card each (Person / Bot / Empty, name, bot level), Play button.
2. **Game:** desktop has the board in the centre with players at the corners. Phone has the board at full width, two players above and two below, and a large dice button.
3. **Win:** podium, dancing winner, confetti, Play again / New setup.

Mute button and a restart/menu button are always reachable.

## Characters
Blink and breathe when idle (during a game the waiting players take turns moving, because four at once made slow phones stutter); look excited on their turn; cheer on a 6; upset when captured; dance on a win. Board pieces are small versions of the same people.

## Quality bar
- Keyboard and screen-reader usable; an in-game switch turns animation off. It is on by default even if the system asks for less motion, because the user asked for a fully animated game and Windows had that setting off on their PC.
- Pieces are told apart by more than colour (each person looks different).
- The rules have an automated test.

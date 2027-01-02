# Mini-games in Herdr ASCII

Small games to play while agents work, in the ASCII skin. Short answer: **yes, it
works.** A mod can take keys and mouse presses, run timers, draw grids of text
boxes, animate natively and save JSON under `~/.config/herdr-app/data/`. Two games
are built: **Reaction Time** and **Sequence Memory** (`mods/ascii/games/games.js`).

Note: `Prompts/game ideas.md`, which the request pointed to, is empty. This document
works from the request alone (Human Benchmark style games, addictive games, records,
a "new record" animation, ascii-magic.com for art ideas).

## What the mod API allows

Taken from `herdr.d.ts`, `gpui-kit.d.ts` and `AGENTS.md`:

| Need | How | Limit |
|---|---|---|
| Keyboard | `cx.focus_handle()` + `.track_focus(h).on_key_down(e => e.key)` | Only while the window has focus. Herdr's own bindings (ctrl-shift-…) are taken first |
| Mouse | `.on_mouse_down("left", e => …)`, `e.position` / `e.local_position` | Fine for clicks on cells. No pointer lock. `on_window_mouse_move` exists for drags |
| Timers | `cx.timer.after(ms)`, `cx.timer.every(ms)`, `await cx.sleep(ms)` in `cx.spawn` | No `setTimeout`. Each `cx.notify()` redraws the **whole window**, so game loops must stay slow |
| Clock | `performance.now()` if present, else `Date.now()` | See timing below |
| Animation | `.frames([...], ms)` (text flipbook, ≥16 ms), `.loop("opacity"/"left"/"top"/"width"/"height")`, `.transition`, `.spring` | Native, no script cost. Only those 5 properties, no color tweening |
| Drawing | Nested `div`s with `bg`, `border`, text; `absolute()` + `left/top` for sprites | No canvas, no pixels. A "screen" is rows of text or a grid of boxes |
| Saving | `readTextFile` / `writeTextFile(path, text, expected)` (atomic, refuses stale), `localStorage`, `shared()` | `writeTextFile` only under `~/.config/herdr-app` |
| Sound | `playSound("done" \| "blocked" \| "<file>.mp3")` | MP3 files only, no synthesis, no volume |
| Agents | `agents()` (status `working` / `blocked` / `done` / `idle`), re-renders on change | Live, no polling needed |
| Where | `openOverlay({ kind: "window" \| "dialog" \| "popup" })`, `tab.new {mod}`, `pane.split {mod}` | A `window` floats over the layout and can be dragged; it is not closed by Esc unless the mod does it |

### Timing precision

- A key or mouse event reaches the script, the script changes state, then
  `cx.notify()` asks for a frame. A change shows **on the next frame**: up to
  ~16 ms late at 60 Hz (~7 ms at 144 Hz).
- Reaction Time starts its clock when the timer fires, before the green frame is on
  screen, so scores read up to one frame slower than the truth. Human Benchmark has
  the same kind of offset in a browser. Fine for personal records, not for
  comparing with other machines.
- Input uses `on_mouse_down`, not `on_click`: a click waits for the release
  (~60-100 ms more).
- Timers run on the foreground executor; a busy window (many agents redrawing) can
  delay a `cx.timer.after` by a few ms. That only shifts the random wait, not the
  measurement.
- Rule from `AGENTS.md`: animate with `.frames` / `.loop`, never with a fast
  `timer.every(…notify)`. So **real-time action games at 30-60 fps are out**: each
  tick would redraw all of Herdr. Turn-based or slow-tick (≥150 ms) games are in.

## Feasibility, game by game

Human Benchmark's tests, then other ideas.

| Game | Verdict | Notes |
|---|---|---|
| Reaction Time | **Works** (built) | Big box, wait random 1.5-4.5 s, turns green, hit it. ±1 frame |
| Sequence Memory | **Works** (built) | 3x3 grid flashes a growing sequence, repeat it. Keys 1-9 or clicks |
| Chimp Test | Works | Numbers on a grid, hide after the first click, click in order. Pure turn-based |
| Number Memory | Works | Show N digits for ~(1 + N·0.5) s, then type. Needs a text field (`InputState`) or digit keys |
| Verbal Memory | Works | "Seen / New" per word. Needs a word list bundled as a `.js` array (a few KB) |
| Visual Memory | Works | Grid lights K squares, then click them. Grid grows with level (3x3 → 7x7) |
| Typing | Works with caveats | Read `key_char` per key, compare to the text, WPM from the clock. Dead keys and IME may not reach `on_key_down` |
| Aim Trainer | Works with caveats | Target box placed `absolute()` at random `left/top`, time 30 hits. Needs the window big enough; mouse only |
| 2048 | Works | Arrow keys, 4x4 grid. Classic "one more go". `.transition("left"/"top")` could slide tiles |
| Minesweeper | Works | Click / right-click cells. Timer record per size |
| Snake | Works with caveats | One step per 120-150 ms = one window redraw per step. OK for a short game, costs battery |
| Wordle-like | Works | 5-letter guesses, colored boxes, needs a word list |
| Tetris / Breakout / anything 60 fps | **Not feasible** | Needs a fast loop: every frame would redraw the whole window (AGENTS.md forbids it), no canvas |
| Games with synthesized sound | Not feasible | Only MP3 playback |

## Records

Stored in `<appHome>/data/ascii/games.json` (`~/.config/herdr-app/data/ascii/`), a
plain file so a person can read, back up or reset it:

```json
{
  "version": 1,
  "games": {
    "reaction": { "best": 187, "plays": 42, "history": [{ "at": 1766080000000, "score": 214 }] },
    "sequence": { "best": 11,  "plays": 9,  "history": [{ "at": 1766080100000, "score": 8 }] }
  }
}
```

- `best`: the record. Each game says if lower (`ms`) or higher (`lvl`, points) is
  better (`GAMES` in `records.js`).
- `history`: last 50 plays, newest last, for "avg of 5", streaks or a sparkline later.
- `plays`: total count, kept past the history cap.
- The **first** play sets the record without a celebration (nothing to beat). A tie
  is not a record.
- Writes use `writeTextFile(…, expected)`. If another Herdr window wrote in between,
  the write is refused; the mod re-reads, merges (better best, max plays, union of
  histories) and writes once more.
- `records.js` has no Herdr imports, so `node --test tests/` tests it.

Not stored in `shared()` because every `setShared` re-renders every mod.

## "New record" animation

When a play beats the record, the play area turns into this for 2.6 s (any key or
click skips it):

```
   *   .   +   .   *   .   +        <- .frames(), sparks shift every 140 ms
          .-------.
         (|  #1   |)                <- trophy, accent color
          '.     .'
            )   (
          .'     '.
         [_________]
       * NEW RECORD *               <- .frames(), stars blink every 200 ms
     180 ms   (was 210 ms)          <- .loop("opacity") pulse
       .   +   .   *   .            <- sparks, opposite phase
```

All motion is native (`.frames`, `.loop`): no timer drives it, only one
`timer.after` to end it. Ideas from ascii-magic.com's "Fireworks", "Star
Milestone" and "Task Done Confetti" pieces; the art here is our own.

**`ascii.animations`** (shared flag, the same one the picker toggle is meant to
set): when `false`, the sparks and stars stay on their first frame and the score
does not pulse. The same flag stills the blocked-agent marker in the games window.

A possible extra: `playSound("done")`, or a short MP3 under the mod, when
`settings().sounds.enabled`. Left out of the prototype.

## How games open

- **`ctrl-shift-g`** (`"ascii.games"` in `keys.json`) opens a floating `window`
  (460x380, `key: "ascii-games"`: it remembers where it was dropped). Drag it by
  its title line. `Esc` or `[x]` closes it.
- Proposed next: a `[ Play ^⇧G ]` button in the status bar or a toggle at the top
  right next to `[ Files] [ Changes]`. Not added, to stay out of the files the
  graphics work is changing.

```
+-- games ---------------------------------------- [x]+
[*Reaction Time] [ Sequence Memory]          best 187 ms
[!] Claude Code in herdr-ascii needs you         [ go ]
+-----------------------------------------------------+
|                                                     |
|                  ... wait for green ...             |
|                                                     |
+-----------------------------------------------------+
plays 42   avg(5) 231 ms   last 214 ms
space/click: play   tab: next game   esc: close
```

```
+-- games ---------------------------------------- [x]+
[ Reaction Time] [*Sequence Memory]          best lvl 11
        level 5  -- your turn: 2/5 --
          [ 1 ]   [ 2 ]   [###]
          [ 4 ]   [ 5 ]   [ 6 ]
          [ 7 ]   [ 8 ]   [ 9 ]
plays 9   avg(5) lvl 8   last lvl 7
1-9 / click cells   space: start   tab: next game
```

## Reacting to agents

Built:

- The window reads `agents()`. When an agent **becomes** `blocked` during a timed
  phase (waiting for green, showing or entering a sequence), the game pauses: a
  record is never lost to an interruption. It says who: "paused: Claude Code needs
  you".
- A red line `[!] <agent> in <space> needs you [ go ]` stays while any agent is
  blocked; clicking it focuses that agent's pane (`pane.focus`).

Possible later:

- Close or shrink the window automatically when an agent is blocked (setting).
- "Play until done": open the games with an agent picked; when it turns `done`,
  show "your agent finished" over the game and offer to jump there.
- Rounds sized to waits: a 30 s game while a quick task runs, a longer one for a
  long task (`working_since` on tabs).
- Records per space in the status bar: `best 187 ms`.

## Testing

```
node --test tests/                       # records logic (8 tests)
herdr-app check ascii/mods/ascii         # the mod loads
```

`herdr-app check` builds only the initial render, and the mod's main view has no
role in a check. To check the games view itself, copy the mod to a temp folder with a
`main.js` that is `import Games from "./games.js"; export default Games;` and run the check there.

# Herdr ASCII

An ASCII layout for [Herdr](https://herdr.dev): sidebar, tabs, pane headers and
status bar drawn with plain `+ - | [ ]` characters, plus a look picker
(`ctrl-shift-s`): five skins (ASCII, TUI, DOS, CRT, Rogue), five palettes
(Teal, Gothic, Dungeon, Forest, CRT) each in dark and light, and an animations
switch. On [Omarchy](https://omarchy.org) it follows the active theme by itself;
you can also pick any installed Omarchy theme, or copy one and edit your own. Each space in the sidebar shows its windows as program icons that
breathe, blink or twinkle with their agent's state. See
[`ascii/PALETTES.md`](ascii/PALETTES.md).

## Images

`ctrl-shift-i`, the `[ Images]` button, or ctrl-click on a picture's or a PDF's path in
a terminal: the folder on the left, the picture on the right, driven like
[yazi](https://yazi-rs.github.io). `j`/`k` move, `h`/`l` leave or enter a folder, `J`/`K`
turn pages, `+`/`-`/`0` zoom (or ctrl-wheel; drag to move around), `o` opens it in your
usual program. It opens in the folder the space is named after: its
first terminal's repository, else that terminal's folder. The folder refreshes by itself. Only this computer's files.

PNG, JPEG, GIF and WebP are drawn by Herdr itself. The rest needs a program, asked for by
name when it's missing:

| Files | Program |
|---|---|
| size of every picture; HEIC, AVIF, JXL, TIFF, PSD, XCF, EXR, RAW, ICO, TGA...; big or turned JPEG and PNG | ImageMagick |
| PDF, AI | poppler |
| SVG, SVGZ | librsvg |
| EPS, PS | Ghostscript |
| moving PNG and AVIF, GIF too big to play as it is | FFmpeg |
| moving SVG (SMIL and CSS) | Chrome or Chromium, Node.js, FFmpeg |

A moving SVG shows still at first, then moves once filmed (2 to 3 seconds for a short loop;
up to 12 seconds of animation; kept for next time). Its scripts don't run and it gets no
network. Animations follow the look picker's switch, and Herdr pauses them while its window
isn't focused. Prepared pictures stay in `data/ascii-viewer/` for 3 days.

## Test

```sh
python3 check.py                    # every skin x palette x mode: colours, contrast, glyphs
herdr-app check ascii/mods/ascii    # the mod loads
python3 tests/shots.py --launch     # opt-in: 50 screenshots from a throwaway window
node --test tests/*.test.mjs        # pure logic, and the Images decoders on real files (skipped when not installed)
bash tests/sync.test.sh             # sync.sh against a throwaway HERDR_APP_HOME
bash tests/check-roles.sh           # every part of the mod renders (needs herdr-app)
```

GitHub Actions (`.github/workflows/ci.yml`) runs `check.py`, `node --test` and
`tests/sync.test.sh` on every push and pull request, and checks the branch name
against the rule in CLAUDE.md. The runner has no Herdr app, so `herdr-app check`
and `tests/check-roles.sh` stay local: run them before pushing.

## Install

Copy the `ascii/` folder's `layouts/`, `themes/` and `mods/` into
`~/.config/herdr-app/`, merge `ascii/keys.json` into your `keys.json`, then
switch layouts with `ctrl-shift-l`. Or give an agent this repo and let it follow
[`ascii/RECIPE.md`](ascii/RECIPE.md).

Developing: edit here, then run `./sync.sh` (Herdr doesn't follow symlinks). It
runs `check.py`, copies `layouts/`, `themes/` and the mods into
`~/.config/herdr-app` (or `HERDR_APP_HOME`), replacing each of our mods whole,
merges `ascii/keys.json` into your `keys.json` (backup in `keys.json.bak`), then
runs `herdr-app check` on each mod. It stops before copying anything when a
check or your `keys.json` is broken, and ends with `sync done` or
`x sync failed: <why>`. Tests: `sh tests/sync.test.sh`.

## Real Claude limits in the Usage panel (optional)

Claude Code writes its 5-hour / weekly limits nowhere on disk; it only hands
them to a statusLine. `ascii/tools/statusline-usage.mjs` is a statusLine that
saves them (atomically, no network) to
`~/.claude/herdr-usagebar/claude-limits-latest.json`, which the Usage panel
reads, and prints `[Opus] ctx 8% | 5h 24% (2h 14m) | 7d 41%`. Add it yourself
to `~/.claude/settings.json` (needs `node`; use this repo's absolute path):

```json
{
  "statusLine": {
    "type": "command",
    "command": "node /path/to/herdr-ascii/ascii/tools/statusline-usage.mjs"
  }
}
```

Already have a status line? Chain to it: it gets the same stdin and its output
is shown instead: `"command": "node /path/to/herdr-ascii/ascii/tools/statusline-usage.mjs -- ~/.claude/statusline.sh"`
(or set `HERDR_STATUSLINE_CHAIN`). Claude Code passes `rate_limits` only to
Pro / Max / Ultra subscribers, after a session's first reply. The panel shows
the real figures for 30 minutes after the last reading, then falls back to its
labelled estimate. Don't add `refreshInterval` for this: a re-run passes the
same old figures and would make them look fresh.

The panel's dollar figures are estimates at API list price (table and its date
in `ascii/mods/ascii/usage/prices.js`), never a bill: subscriptions aren't billed per token.

## License

MIT

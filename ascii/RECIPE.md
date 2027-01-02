# Herdr ASCII

Herdr's usual window (sidebar, tabs, framed panes, status bar) redrawn in plain
7-bit ASCII: `[ 1:fish ]` tabs, `+-- name -- ~/dir ----+` pane headers, `== spaces ==`
rules, and agent statuses as `[|]` spinners. A near-black theme with one teal
accent. A look picker under the sidebar's `[ Theme ^⇧S ]` button switches the
theme (follow Omarchy, any Omarchy theme, the palettes Teal, Gothic, Dungeon,
Forest and CRT, or one's own), the skin (ASCII, TUI, DOS, CRT, Rogue),
dark/light/auto, and animations. Every space shows
its windows as small program icons. Skins, palettes and icons: `PALETTES.md`.
Below, the ASCII skin with the Teal palette.

![Herdr ASCII](preview.png)

## What you see

Left to right, top to bottom. All text, but in the Git environment and Usage (the
terminal's `font_family`, fixed-width), is the layout's `ui_font`
(JetBrainsMono Nerd Font, falling back to JetBrains Mono); chrome text is 13px,
pane headers and the status bar 12px.

- **Sidebar, 268px.**
  - Brand block, 46px: Herdr's own `workspace-chrome` (logo, search, collapse).
  - `[ Theme ^⇧S ]` in accent `#1dc7b5`.
  - `== spaces ====[+]`: rule in dim, `[+]` makes a space. One row per space:
    `[*]` (accent) or `[ ]`, name, `(branch)` in dim (110px max), the space's
    status marker. Under it, indented 30px, the space's windows as icons in tab
    order then pane order (`{C} {C} : <+> $_` = two Claude panes in tab 1, Gemini and
    a shell in tab 2; tabs split by the skin's `sep` in `border`); past what fits,
    `+N` in dim. The active row (both lines) has background `selected` `#13304a`.
    Under the icons, when the space has a token budget, a third line (11px, same
    indent): the budget bar in the skin's glyphs (`[#####...]`, TUI `▕███▌    ▏`,
    DOS `██▓░░░`, CRT `<===--->`, Rogue `[$$....]`, 6-16 cells by width), the
    percent, and `6.2M/10M day` (or `wk`) in dim. Fill and percent in `done`
    under the first warning threshold, `blocked` past it, `removed` (ansi1) at
    100%, where the bar blinks (opacity 0.25-1, 0.7s; still with Animations off).
    Click: the budgets popup.
  - `== agents (N) ====(o)`: one row per agent: status marker, program icon, program name,
    space name (dim, hidden when grouped), pin toggle `[ ]` / `[^]` (accent).
    In "Grouped by space" mode each group has a `- space name` subheading.
  - A bare `====` rule, then `[ Settings ]` (`[ Settings * ]` when an update waits)
    and `[ + Machine ]` (dim).
- **Rail** (sidebar under 160px): centered column of `[~]` theme, `===`,
  `[+]`, `[n]` per space (status color if any, else accent when active, dim
  otherwise; active gets the `selected` background), `===`, one icon per agent
  (15px, status colour and animation as below),
  `>>` expand, `===`, `[#]` settings (`[*]` with an update), `[+]` machine.
- **Tab bar, 32px**, `chrome` background, bottom border: `[ 1:Claude Code [|] ]`
  per tab (active in accent, others muted; unnamed tabs show their agent's or
  first pane's program name; ` Z` when zoomed), then `[+]` (dim). Right side:
  `[ Files]` `[ Changes]` `[ Git tree]` `[ Usage]` `[ Images]`, `[*Files]` when that panel is open.
- **Panes**: gap 4, radius 0, 1px `border`, focused pane 1px accent, framed even
  when alone. 24px header: `+--` program icon, name `--` folder (dim, `~` for home), a `-` fill
  to the edge, status marker, `[|]` split right, `[-]` split down, `[Z]` zoom,
  `[x]` close, `+`. Corners and fill are accent on the focused pane, dim otherwise.
- **Side panel**, 368px, hidden by default: Herdr's `files` and `changes` in a stack
  (`[ Files]` opens it; Herdr's `changes` is reached from `diff & commit` in the Git environment).
- **Big panels: the Git environment (`[ Changes]` and `[ Git tree]` open it in
  that mode) and Usage.** Each opens either as a full-window
  overlay (dialog, no frame, 100% x 100%) or as a tab of its own named
  `Git` / `Usage` whose only pane is the mod. The header's
  `[overlay|tab]` switch picks the way for all three (`ascii.panelMode`) and
  moves the open panel over. All of them, Images too, have the theme's illustrated scene behind
  them, the very same picture, and at the far right of the bottom line a button with the key and
  how much of it shows (`v scenery soft`). `v` or a click: full, soft 60%, faint 30%,
  hidden. The look picker's slider takes any value. One setting, `ascii.scenery`, in percent
  (`scene/scenery.js`): a veil of ground over the scene, so text only gets easier to read.
  Beside it `V panels`, the same for everything over the scene (`ascii.panels`): less than full
  is harder to read, by choice; the two buttons stay as they are, to come back. At faint or
  less (`ALONE`, 30 %) the scene is what one looks at: all of it in full colour. Under the
  panels it is the same picture, calm where text lies and lit where nothing does.
  Left of the two, `c scene 1 2`: which of the theme's scenes it is, for a theme that has
  several. `c` or a click: the next; a click on a number: that one. Kept for each theme, by name
  (`ascii.scene.picks`). Tokyo Night has the bay (`scene/scenes/tokyo-bay.js`) and the
  window, somebody at the sill and a cat or not (`scene/scenes/tokyo-window.js`; Cat in the look
  picker, `ascii.cat`). Those at the window are layers (`build.js`): nothing that moves outside
  comes before them.
- A scene for a theme: a file in `scene/scenes/`, a line under the theme's slug in `SCENES`
  (`scene/index.js`), in the order of the numbers. The key, the button, the pictures drawn
  ahead and the tests follow. Compose it for the whole panel, and put its landmark around three
  quarters of the width, in the upper part: that is where the panels leave it in the clear.
- Buttons, and only they, are written in `action` (PALETTES.md); the choice in use among several
  is in the text colour, or filled with `action`.
  - **The Git environment** (`git/`, design in `docs/design/git-environment.md`):
    text 12, theme colours only (the skin changes nothing but the scene), 1px frames of glass
    (`base/inks.js`) over an illustrated scene that fills the panel and goes with the theme. One per space, always the same
    places (`base/layout.js`):
    - **Head**, two lines: folder, branch `→ upstream ↑n ↓n`, HEAD and its age;
      `1 Changes` `2 Git tree`, counts (in conflict, staged, modified, untracked,
      stashes), and on the right what is in progress (`CONFLICTS 1 +1`, `REBASE
      2/5`...; most urgent first, a click lists all).
    - **List** on the left. *Git tree*: "uncommitted: n files" when there are any,
      then one 20px row per commit: exact graph (one lane per line still open,
      14px, closer when there are many), names (HEAD's branch filled, branches,
      `◆ tags`, remotes, stashes; 1 or 2, then `+n`), message, author, age, hash.
      A merge and HEAD are hollow, a root is square. *Changes*: conflicts, staged,
      unstaged, untracked; a file in two states has two rows.
    - **Clear zone** (top right, 42% wide) and **detail** under it: the commit's
      message, hash, author, parents and files, or the file's diff. `enlarge` or
      Enter gives the diff the clear zone too.
    - Under 880x340 of room the detail opens on demand over the clear zone; under
      700x220 there is no clear zone and it opens under the list.
    - **Scene** (`scene/`, one file each in `scenes/`): `tokyo-night` for that theme and
      the custom ones made from it, `ridges` (mountains in mist) for all others.
      `tokyo-night` is drawn in characters, by the skin: the same tower, moon, clouds and city
      in printable ASCII, in box drawing and braille (TUI), in blocks and 16 colours (DOS), on a
      phosphor tube (CRT) or in map symbols (Rogue). The same things happen in every skin at the
      same moment (wind in the clouds, lights up the tower, a meteor, a climber and a beast...),
      each played with its characters and at its pace, by whole characters. `ridges` is
      the same in every skin and moves, under the frames too, whatever is open; still with
      Animations off.
      Text stays at 4.5:1 or more. Its pictures are written to `mods/ascii-scene/` (made again when
      missing; safe to delete).
    - **Keys** (`base/keys.js`: one table runs them, writes `?` and the bottom line;
      a key has one meaning everywhere). Move `j k ↑ ↓ PgUp PgDn g G`; history `h`
      HEAD, `n N` branch tips, `u U` pushes, `< >` parent and child, `p` which
      parent a merge is compared with, `a` all branches; `1 2` mode, Enter deeper,
      Tab list / detail, Esc back (diff, detail, list, closed); `b t s + /`
      branches, tags, stashes, merges, search; `c` the theme's next scene, `v` scenery, `V` panels, `y` copy, `r` refresh, `?` help.
    - Mode, selection and scroll are kept per space while Herdr runs.
  - **Usage** (only local files, see Built from), in the Git environment's places: limits, tokens
    and spaces in the list's, agents and models in the detail's, or all in one frame when there is
    no room for two: `== subscriptions & limits ==`
    with the program icon (`svg`/`image` of Herdr's icon, else a letter):
    Claude Code plan from `~/.claude.json` (`organizationType`, tier), 5h/7d
    `[####....] 42% used  resets 2h 14m  real · statusLine, 3m ago` while the
    statusLine cache is under 30 min old (`limitsView`, `LIMITS_FRESH_MS`), and a
    `$` row for a gateway spend limit; older, the same rows dimmed as `last known,
    2h ago (stale)`; none, a line pointing at `ascii/tools/statusline-usage.mjs`.
    Without fresh real figures, an **estimate**: the
    current 5h block (ccusage rule: starts on the hour of the first reply after
    the last block ended) as `% of peak` of your busiest block in the logs.
    Codex plan and its 5h/7d windows from its newest `token_count`. Every other
    agent Herdr knows (`knownAgents()`) with its icon and "no local usage reader yet".
    Then `== tokens & est. cost ==` today / 7d / 30d, each `12.4M ~$8.31`, a 14-day
    sparkline ` .:-=+*#%@`, the split (in, out, cache read, cache write), and a
    note: `$ = est. (API list price, <asOf>): your max plan is a subscription: not
    billed per token` (API accounts: "not a bill; your actual charges are in the
    Claude Console"), plus tokens of models with no price ("price unknown", not
    in the $). Never "billed": no local file holds a billed amount.
    `== by space (7d) ==` with bars and `~$`;
    `== agents in herdr ==` one row per agent: status marker, icon, program,
    space / tab, its live Claude session name, tokens, `~$` and context (`ctx 84k`),
    `~` when several sessions share the folder; `== by model (7d) ==` with `~$`
    or "~price unknown".
- **Status bar, 24px**, top border: `-- This computer | main | 2 agents 1 working | 1 needs you ----- 05:18 | skin: ascii | ^⇧P commands --`.
- **Theme `ascii`** (= `ascii-dark`, Teal): background `#0c0d0e`, text `#c5c8c6`, chrome `#0c0d0e`,
  border `#4a4f55`, muted `#979ca1`, dim `#636a71`, accent/working `#1dc7b5`,
  blocked `#e5c07b`, done `#98c379`, selected `#13304a`, selection `#1f3b3a`;
  ANSI colors from Atom One Dark. Every palette sets all of Herdr's panel colours.

## How it behaves

- **Agent status markers** (sidebar, rail, tabs, pane headers):
  working `[|]` `[/]` `[-]` `[\]` every 120ms in `working`; blocked `[!]` in
  `blocked`, opacity pulsing 0.4 to 1 over 1000ms; done `[+]` in `done`;
  idle `[ ]` dim. Tabs and spaces show their most urgent status. Plain shells
  show nothing. Other skins swap the glyphs and brackets (`PALETTES.md`).
- **Program icons** (space strips, agents, rail, pane headers): the glyph says
  which program (`{C}` Claude, `<+>` Gemini, `$_` bash, `><>` fish, `:wq` nvim...;
  TUI and CRT draw Herdr's svg icons), the colour says its state. Working breathes
  (opacity 0.35-1, 1.2s), blocked blinks (0.15-1, 0.5s), done twinkles (`*C*` for
  a beat every ~2s), idle is muted, plain programs dim.
- **Animations off** (picker switch, shared `ascii.animations: false`): spinners
  show their first frame, nothing pulses, blinks or twinkles.
- **Look picker**: `[ Theme ^⇧S ]`, `[~]`, the status bar's `skin:` or
  `ctrl-shift-s` opens it at a fixed spot under the button (x 8, y 52), 600 wide
  and at most 85% of the window high, opaque popover with a 1px accent border.
  Pressing again closes it; only one is ever open. Two pages, `[*Theme ]` and
  `[ Look ]` (a click, or `l` / `t`: Herdr keeps Tab for itself).
- **Theme page**: three mode buttons (`Follow Omarchy`, `Manual`, `Custom Herdr`),
  then one full-width 50px card per theme under a rule per kind: `omarchy`,
  `omarchy, yours`, `herdr ascii`, `herdr, yours`. A card is painted in its own
  theme: radio, name, kind, ten swatches, an agent in each state, and on the right
  a 4-row ASCII scene under a gradient that is solid behind the text. `[+]` creates
  a theme from this one; `[e]` edit and `[x]` delete (asks `Delete? [yes] [no]`)
  are only on `herdr, yours`. Last, a full-width `+ Add Custom Theme`: pick a blank
  palette or the theme to start from. Keys: Up/Down, Enter applies, `c` copy,
  `n` new, `e` edit, Delete, Esc steps back then closes. Picking a card switches to
  Manual (or Custom for one's own). When another theme comes up, its card scrolls
  into view.
- **Theme editor** (in the same popup): name, 14 colours, a saturation/value square
  and hue bar to drag, a HEX field, `[copy]`, `[undo all]`, `Made from` (the theme it
  was copied from: kept with it, editable, `none` for a blank start), and a small Herdr
  drawn in the theme. Saved 250ms after the last change; live on screen when it is the
  theme in use. A colour too close to its background is shown adjusted, and says so.

  ![Theme page](theme-panel.png) ![Theme editor](theme-editor.png)
- **Look page**: `skin` (cursor `>`, radio, name, sample characters, three icons as
  that skin draws them) and `options` (`Mode` with `dark` `light` `auto (system)`,
  for the herdr ascii palettes; `Animations` with a switch; `Scenery` and `Panels` with a slider each,
  how much of the scene shows behind the big panels; `Budgets`, Enter opens the budgets
  popup). Left/Right change Mode, the switch or the slider (by 10); Space applies and stays
  open; Enter applies a skin and closes; Esc closes; a click applies and stays.
- **Following Omarchy** (the default): Herdr takes Omarchy's active theme at launch
  and changes with it, with no button. The same three modes are in Herdr's
  Settings > Look, as the layout option `theme_mode`. Manual and Custom each keep
  their own pick and ignore Omarchy. When a theme can't be read or is gone, the
  last one stays on screen.
- **Animations switch**: ON is a filled accent track with an `accent_foreground`
  knob on the right and `on` in accent; OFF is greyed: faint dim track, dim
  knob on the left, `off` in dim. Both palettes' variants are contrast-checked
  so ON never reads like OFF.
- **Palette and mode**: a palette runs `app.theme` with its dark and its light
  file, so both halves of the layout's theme follow it; the mode writes Herdr's
  `appearance` (`"dark"`, `"light"`, or removes it for auto) into
  `settings.json`, which every layout follows.
- **Token budgets**: each space on this computer can have a budget of tokens per
  period (off until set: no bar, no warning; tokens as the Usage panel counts
  them, cache reads included). The look picker's last row `Budgets  off · set one
  per space or a default  ⏎ edit` (once set: `10M/day · warn 80/100%`),
  or a click on any bar, opens the 420x400 budgets popup at the picker's spot
  (toggles; one at a time): `Period` (`daily` / `weekly`: local midnight, weeks
  from Monday), `Default` (`[-] off [+]` tok/day; `off` = 0, the default), `Warn at`
  (presets 80/100, 50/80/100, 75/90/100, 90/100, 100), then one row per space:
  its amount (`=10M` = the default's amount), a mini bar, used and percent. ↑↓ move, ←→
  step along 0, 100k, 250k ... 1M, 2M, 5M, 10M, 20M ... 5B (or switch period /
  preset), typing `2.5m`, `750k`, `12` (= 12M) then ⏎ sets it, ⌫ clears the
  typing or puts a space back on the default, Esc closes. On close it rescans.
  When a space reaches a threshold, Herdr's toast says so once per threshold per
  period (`web: 80% of token budget` / `web: token budget used up`, warning /
  error level; click selects the space).
- **Sort agents**: `(o)` opens a 230x96 popup at the pointer, same box:
  `(*) Priority` (pinned, then blocked > done > working > idle, then most recent)
  or `( ) Grouped by space`. Saved; `alt-up` / `alt-down` follow the order shown.
- **Sidebar clicks**: space selects it; agent focuses its pane, right-click peeks;
  `[^]` pins; `>>` restores the last width.
- **Tabs**: click selects, double-click renames, middle-click closes, right-click
  opens Herdr's tab menu, wheel moves between tabs. `[+]` opens `ascii-new-menu`.
- **Pane header**: click focuses the pane; the buttons split, zoom, close it.
- **Status bar** shows `skin: <skin> | <theme name>` (`<palette>-<dark|light>` for the herdr ascii palettes); clock refreshes when the minute changes; `^⇧P commands` opens
  the palette (shows the real binding).

## Built from

- `layouts/ascii.json`: root `row` (theme `ascii`, fonts as above, 1px divider):
  `sidebar` column [`brand` block: `workspace-chrome`; `spaces` block:
  `ascii` with `{ role: "sidebar" }`], `work` column [`tabs`: `ascii`
  `{ role: "tabs" }`; `work-body` row [`main`: `{ tab: "active" }` with pane
  header mod `ascii`; `panel` column, hidden, `panel-body` stack of `files` and
  `changes`]; `status`: `ascii` `{ role: "status" }`].
- `mods/ascii/` is one mod. `main.js` picks a part by `props().role`, else
  `pane` when `props().pane` is set (pane headers), and copies that part's
  methods onto itself. Folders go from the bottom up, and a file only imports from its own
  folder or one below it (`tests/modules.test.mjs` fails otherwise):
  `base/` (pure: colours, tables, sizes, keys), `ui/` (look, drawing, panels), `themes/`,
  `scene/`, then side by side `usage/`, `git/`, `view/` (Images), `games/`, then `picker/` (the look
  picker and its theme page), `bar/` (sidebar, tabs, status, pane headers, sort menu).
- `base/art.js` holds the tables as strict JSON between `ART_BEGIN`/`ART_END` (skins, palettes,
  icons; `check.py` reads the same block). `ui/look.js` holds the state (`skin`, `palette`, `mode`,
  `isLight`, `animations` and what sets them), `ui/settings.js` changes `settings.json` (one
  change at a time, it rejects when it could not save), `ui/draw.js` the roles (`PALETTE_ROLES`,
  `rolesFor(theme())` for other mods) and what every part is drawn with (`marker`, `toggle`,
  `btn`, `fill`, `popupBox`, `chord`, `alpha`, `fade`), `ui/icons.js` programs as icons.
- Themes: `base/themecolors.js` (pure: reading `colors.toml`, filling in missing colours,
  contrast, the Herdr theme), (the rest in `themes/`) `themefallback.js` (known palettes of a few official
  themes, only for when theirs can't be read), `omarchy.js` (where Omarchy keeps
  things, one `find` that lists it), `customthemes.js` (one's own, in
  `data/ascii/themes.json`: `{ id, name, colors, sourceTheme? }`, the last one a library
  id such as `official:nord`, never guessed from a name or colours), `themelib.js` (all of them, cached by file date),
  `themesync.js` (watches, decides what to show): all node-tested through an `io`
  object. `themes.js` joins them to Herdr; `picker/themepanel.js` and
  `picker/themeeditor.js` draw. One theme is shown at a time and the last one asked for wins;
  one that could not be shown is tried again.
  The `tabs` part starts and stops the sync. Shared keys: `ascii.theme`
  (`{ manual, custom }` ids), `ascii.theme.shown`, `ascii.theme.rev`. Omarchy 4:
  active theme in `~/.local/state/omarchy/current/` (`theme.name`, `theme/`),
  official in `$OMARCHY_PATH/themes` or `/usr/share/omarchy/themes`, the person's in
  `~/.config/omarchy/themes`; older paths are tried too. These are only ever read.
- Budgets (`usage/`): `budgets.js` (pure, node-tested: periods, config parsing, the usage
  snapshot, rows, levels, warnings, `barParts`), `budgetstate.js` (scan, shared
  state, `notify`, the sidebar's `budgetLine`), `budgetpanel.js`
  (role `budgets`). Shared keys: `ascii.budgets` (config: `{ period, amount,
  thresholds: [percent], spaces: { <id>: { amount?, period? } } }`),
  `ascii.budgets.usage` (last scan: tokens per space today and this week),
  `ascii.budgets.warned` (`{ <id>: { start, at } }`, what was announced). It counts
  from the shared reading, 3s after start then every 2 minutes while the window is visible,
  never under `herdr-app check`; skipped when no budget is set.
- One reading of the logs for Usage and the budgets: `usage/readings.js`. Herdr keeps 8 MiB of
  a program's output and a week of logs is often more, so Node reads them (`usage/scan.mjs`,
  same commands, same parsing) and sends back only the totals (`usage/digest.js`): adding up
  a month inside `render` takes long enough for Herdr to interrupt it. Without Node: fewer days, and
  `partial` when even two don't fit. Spaces on another machine are left out.
- Big panels: `scene/scenery.js` (the scene behind them, its buttons), `ui/panels.js` (the one
  place that opens, closes and toggles panels and popups, and says whether a person can see one:
  `inSight`; a panel out of sight runs no program), `ui/panelframe.js` (their frame in the skin's
  characters), `usage/usage.js` (role `usage`), and pure, node-testable `usage/usagedata.js`.
  Herdr keeps shared values when it stops but never an overlay, so an overlay's id counts only
  once this run has seen it (`opened`, `closed`).
  - Images (role `viewer`, `ctrl-shift-i`, `link.js` for ctrl-clicks on paths):
    `view/viewer.js` (list, picture, keys; every selection raises `turn`, and work that
    comes back for an older one is dropped), `view/decode.js` (runs the decoders, keeps
    their pictures), and pure, node-tested `view/formats.js` (extension -> command),
    `view/folder.js`, `view/fit.js`, `view/timeline.mjs`. `view/svgfilm.mjs` runs in Node,
    outside Herdr: it films a moving SVG with headless Chrome into an animated WebP.
    `image()` only reads inside Herdr's home, so originals are linked into
    `data/ascii-viewer/`. Herdr plays GIF and WebP by itself, but only in a focused
    window; it shows APNG still. `cx.notify()` throws inside `render`, and is lost in a task
    spawned from it: react to shared state from a timer. There is no `Intl`.
  - Git environment (role `git`): `git/environment.js` (the view: selection, focus,
    keys), `git/{head,tree,changes,detail,boxes}.js` and `ui/frame.js` (drawing), and pure,
    node-tested `base/{layout,keys,inks}.js`, `git/rows.js`, `git/read.js` (what we ask git and
    how its answers read), `git/graph.js` (exact lanes, no cap). `git/repo.js` loads,
    watches and caches a repository. Shared key `ascii.git`:
    `{ <space id>: { mode, cwd } }`.
  - Scenes: `scene/stage.js` (the nested view and its clock), `scene/store.js` (files), and pure,
    node-tested `scene/{kit,build,index}.js` and `scene/scenes/*.js`. To add one: a file
    there, a line in `scene/index.js`; the contract is at the top of `scene/build.js`.
    A scene with `letters: true` names materials, never characters: `scene/cells.js` reads
    3x6 samples a cell, `scene/profiles.js` has each skin choose the character and its colour.
    Pictures are made by `node scene/draw.mjs`, over ten times faster than Herdr's engine;
    without Node, `scene/store.js` makes them in Herdr. `scene/ahead.js`, in the tab bar, has
    them ready before the panel opens, for every theme of the library.
    `scene/motion.js` moves it: one score, and for each skin how it plays it. A new scene
    only names its `places`.
    Characters are drawn as outlines from `scene/glyphs.js`, made by
    `uvx --from fonttools python ascii/tools/scene-glyphs.py` (JetBrains Mono, OFL): add one
    to `SET` there before using it.
    The theme cards show the same scene, small and still (`cards()` in `scene/store.js`).
    A picture is drawn once however many ask for it (`ready()`).
    When a scene draws differently, raise `VERSION` in `store.js`: pictures on disk are
    kept until their key changes.
  - Git only reads (`--no-optional-locks -c core.fsmonitor=false ...`), on the
    space's machine, 15s timeout. One look: `rev-parse`, `status`, `diff --numstat`
    twice, `for-each-ref`, `stash list`, `show -s HEAD`, and a `grep` of the
    operation in progress; `log` only when a ref, a stash or HEAD changed: 300
    commits, then 1000 at a time near the end of the list, up to 20 000. When
    `watchFolder` sees a change (at most every 1.5s), else every 15s, only while
    shown. Details and diffs are read 80 ms after the last move, and kept.
  - Usage: `find ~/.claude/projects -name '*.jsonl' -mtime -30 -exec grep
    -HnoE <fields> {} +` (only model, message id, request id, the four usage
    counters, timestamp, cwd, session id: never message text), de-duplicated by
    message id + request id; a week instead when that's over 7.5 MiB (exec keeps
    8). `~/.claude/sessions/*.json` (live sessions: id, cwd, name, status),
    `grep` of the plan keys in `~/.claude.json` (never the e-mail),
    `~/.claude/herdr-usagebar/claude-limits-latest.json` if a statusLine writes
    it (herdr-agent-usage's format), `~/.codex/sessions/**/rollout-*.jsonl`
    (`total_token_usage`, `rate_limits`, `plan_type`, `cwd`, `model`). On open and every 60s.
    From `message.usage` also `cache_creation.ephemeral_5m/1h_input_tokens`,
    `speed`, `inference_geo` (for prices). Cost: `prices.js` (pure): `PRICES`
    (`asOf`, `sources`, per model input / w5m / w1h / read / output, Haiku 5.5's
    over-100k prices, fast-mode prices, 1.1x US-only), `normalizeModel` (dated,
    Bedrock, Vertex, `[1m]` ids), `costOf(record)`; writes with no 5m/1h split
    are priced as 5m. `add()` puts `usd` and `unpriced` in every total;
    `spaceTotals({claude, codex, spaces, since, now})` is the pure per-space
    tokens + USD for budgets.
  - statusLine: `ascii/tools/statusline-usage.mjs` (node, outside the mod): stdin
    `rate_limits.five_hour|seven_day {used_percentage, resets_at (epoch s)}` and
    `spend_limit` -> `statusLineLimits()` -> the usagebar cache (`fiveHour`,
    `sevenDay`, `spendLimit`, `fetchedAtMs`, `source`), written to a temp file
    then renamed; a window missing from stdin keeps its last value until its
    reset. No `rate_limits` (API key, before the first reply): file untouched.
    Prints its own line, or the output of `-- <cmd>` / `$HERDR_STATUSLINE_CHAIN`.
    Sessions map to spaces by folder (a session folder inside, or just above,
    one of the space's pane folders).
- `mods/ascii-new-menu/`: a `mod.clone` of Herdr's `new-menu` whose only change
  is the root: 75%-opaque popover background and a 1px accent border, opened
  with `frame: "none"`.
- `themes/<palette>-dark.json` and `-light.json` for ascii, gothic, dungeon,
  forest, crt; `themes/ascii.json` (the layout's own, a copy of ascii-dark). The
  layout's root theme is `{ "light": "ascii-light", "dark": "ascii" }`.
  `themes/ascii-live-dark.json` and `-light.json` are written while running: the
  Omarchy or custom theme on screen, rewritten in place so only colours change. `keys.json`: `{"layout:ascii": {"ctrl-shift-s": "ascii.picker", "ctrl-shift-i": "ascii.viewer", ...}}`,
  delivered to the sidebar copy through `nextCommand()`; so is
  `herdr-app do ascii.look.<skin>.<palette>.<dark|light|auto>.<on|off>` (any part
  may be empty), which `tests/shots.py` uses.
- Herdr API: `spaces`, `agents`, `panes`, `layout`, `theme`, `themes`, `keys`,
  `settings` (`dark`), `appHome`, `readTextFile`/`writeTextFile` (settings.json's
  `appearance` and `theme_mode`, `data/ascii/themes.json`, `themes/ascii-live-*.json`),
  `watchFolder` (Omarchy's folders, while the window is open), `layoutOptions`, `updates`, `shared`/`setShared` (`ascii.skin`,
  `ascii.palette`, `ascii.mode`, `ascii.animations`, `ascii.picker`,
  `ascii.agentSort`, Herdr's `sidebar.width`, `workspace.panels`),
  `setAgentOrder`, `openOverlay`/`closeOverlay`, `nextCommand`. Commands:
  `space.new|select`, `tab.select|rename|close`, `pane.focus|split|zoom|close`,
  `terminal.peek|pin`, `layout.show|hide|select|resize`, `app.theme|settings|palette`,
  `mod.open` (`machine-add`), `tab.new {mod}`. Programs (the Images panel's decoders apart, listed in README.md): only `git`, `find` and
  `grep`, locally or on the space's machine; files read only under the home
  folder (`readTextFile`), or by `sh` for Omarchy's `colors.toml`; files written:
  `settings.json` (`appearance`, `theme_mode`), `data/ascii-viewer/` (Images, 3 days), `data/ascii/themes.json` and
  `themes/ascii-live-*.json`, all in Herdr's own folder. No network.

## Watch out

- A mod can't import from another mod's folder: everything shared lives in one
  mod with roles.
- `.child(null)` throws: return `div()` for "nothing".
- `.frames([...])` needs a first `.child(...)` or it draws empty.
- Theme colors may already carry alpha (`selected` is `#ffffff17` in some
  themes): cut to 7 characters before adding your own.
- `openOverlay` with no `at` opens at the pointer, even from a key; and every
  call opens another popup, so keep the id and toggle.
- Herdr doesn't see edits made through symlinks into `~/.config/herdr-app`: copy.
- The picker's fixed spot assumes the sidebar on the left under a 46px brand block.
- Long lines (`-` fills) are a 400-character string clipped by `overflow_hidden`.
- The ASCII skin never uses Nerd Font glyphs, so it looks the same without one.
- `app.theme {name}` only sets the half of the layout's theme matching that
  theme's lightness: a light palette shows only when the appearance is light,
  hence the mode writing `appearance` to settings.json.
- Name a local helper differently from an import (`btn`, `palette`): a local
  `const` with the same name shadows it and the part stops rendering.
- With Animations off, don't add `.frames()`/`.loop()` at all (a static child),
  so nothing ticks.
- `find ... -exec grep {} +` exits 1 when nothing matched: read stdout anyway.
- Claude Code writes no subscription limit locally. The 5h figure is an
  estimate against your own peak, labelled so; real percentages need a
  statusLine that saves `rate_limits` (ours: `ascii/tools/statusline-usage.mjs`;
  any tool writing the usagebar cache works). The cache's age is the last
  statusLine *run*, and Claude Code re-runs it on events that carry the same
  old figures, so don't add `refreshInterval` for it. The mod never edits
  `~/.claude/settings.json`: the person adds the statusLine.
- Prices: update `prices.js` from platform.claude.com/docs/en/about-claude/pricing
  and change `asOf`; the panel prints that date. A model not in the table is
  "price unknown", never guessed (Codex / OpenAI models included).
- Budgets count Codex sessions whole (its log has cumulative totals): a session
  running across midnight lands in the day of its last token event. Spaces on
  another machine get no bar (their logs aren't local). Past 7.5 MiB of grep
  output the count is low and the label gets a `+`.
- A virtual list's rows can't have `on_click`: the row throws and the list is empty.
  Use `on_item_click(key)` on the list. `herdr-app check` doesn't catch it.
- `scroll_to_item(i, "top")` only scrolls as far as it takes to show the row; to put
  a row first, ask for the last one that should be visible (`scrollTo`).
- Tab and Escape never reach `on_key_down` in an overlay: bind them with
  `cx.bind_keys` in a `key_context` of your own and use `on_action`.
- A long history is many objects: with one set of empty lists per commit, garbage
  collection paused 114 ms on 12 000 commits and Herdr dropped the frame
  (`interrupted`). Rows share them instead (19 ms at worst).
- A render has 50 ms, then Herdr drops it (`interrupted`) and a popup opens on the error.
  The Theme page took 42 with its 29 cards, so a busy computer was enough: it draws the cards
  on screen and keeps the palettes it made (`picker/themepanel.js`, `themes/themes.js`; under 10 ms).
- `herdr-app check` loads no props: `tests/check-roles.sh` checks every role
  from a copy, with the fixtures plugged into the panels through `demo()`.

- `.bg()` takes colours only. A gradient is painted: `fade()` in `ui/draw.js`
  (`globalThis.window.paint_path` with a `Background.linear_gradient`).
- `line_height(12)` is twelve times the text size; pixels are `"12px"`.
- `watchFolder` answers once: start the next watch before reading the files, or a
  change in between is lost.
- In a text field Esc is Herdr's `overlay.close`: handle it with `on_action`.

## Done when

- `herdr-app check mods/ascii` and `mods/ascii-new-menu` pass; `layout.switch {name: "ascii"}` shows no "could not be rendered" box anywhere.
- A working agent spins `[|]` in the sidebar, its tab and its pane header.
- `python3 check.py` prints `ok (50 skin x palette x mode combinations)`.
- Changing Omarchy's theme recolours an open window within a second in Follow, and
  does nothing in Manual or Custom; a theme of one's own is still there after a restart.
- `ctrl-shift-s` opens the picker under `[ Theme ^⇧S ]`; pressing it three times leaves exactly one overlay (`herdr-app status`).
- Enter on ASCII closes the picker; Esc leaves the skin unchanged.
- `python3 tests/shots.py --launch` saves 50 screenshots with no `errors` in any.
- A space with Claude, Claude, Gemini, bash shows four icons in that order; a blocked one blinks.
- Animations off: no icon or marker moves; the switch is greyed in dark and light.
- Collapsing the sidebar (the brand block's collapse button) shows the rail with the active `[n]` highlighted; `>>` brings it back.
- `[+]` by spaces makes a space; `(o)` switches the agents list between priority and grouped.
- `[ Files]` opens the side panel and turns into `[*Files]`.
- `[ Git tree]` opens a full-window overlay (or a `Git tree` tab with
  `[overlay|tab]` on tab), pressing it again closes it; never two overlays.
- A space past 80% of its budget turns its bar `blocked` and toasts once; past
  100% the bar blinks red and toasts once more; a new day starts clean.
- `node --test tests/` passes and `sh tests/check-roles.sh` prints `ok` for every role.

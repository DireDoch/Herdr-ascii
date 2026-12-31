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

Left to right, top to bottom. All text is the layout's `ui_font`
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
  `[ Files]` `[ Changes]` `[ Git tree]` `[ Usage]`, `[*Files]` when that panel is open.
- **Panes**: gap 4, radius 0, 1px `border`, focused pane 1px accent, framed even
  when alone. 24px header: `+--` program icon, name `--` folder (dim, `~` for home), a `-` fill
  to the edge, status marker, `[|]` split right, `[-]` split down, `[Z]` zoom,
  `[x]` close, `+`. Corners and fill are accent on the focused pane, dim otherwise.
- **Side panel**, 368px, hidden by default: Herdr's `files` and `changes` in a stack
  (`[ Files]` opens it; Herdr's `changes` is reached from the Changes panel's `[diff & commit]`).
- **Big panels: Changes, Git tree, Usage.** Each opens either as a full-window
  overlay (dialog, no frame, 100% x 100%) or as a tab of its own named
  `Changes` / `Git tree` / `Usage` whose only pane is the mod. The header's
  `[overlay|tab]` switch picks the way for all three (`ascii.panelMode`) and
  moves the open panel over. Each panel, top to bottom, text 13, 10px padding,
  1px `border`:
  - A 7-row ASCII **scene** for the palette (`scenes.js`): `dungeon` (default,
    top-down rooms: `#` walls, `.` floor, `,` moss, `+` doors, `=` chest, `o`
    pot, `>` stairs, `~` pool, wall torches), `church` (gothic: arches, rose
    window and lancets in stained-glass colours, pillars, candles with purple
    flames, pews), `forest` (pines, fireflies, grass, dirt with `$` ore),
    `crt` (scanlines, glyph rain, `C:\HERDR> _` with a blinking cursor),
    plus `surface` and `cavern`. Palette ids `gothic`, `dungeon`, `forest`,
    `crt` (and `*-dark` / `*-light`, same scene, the theme does the colours);
    other ids are matched by words, else `dungeon`. Flames, fireflies, rain and
    the cursor animate with native `frames` (and a flame opacity `loop`);
    with `ascii.animations` false they stay on frame 0.
  - Header `+-- title -- ~/repo (branch ^ahead v behind) ------ [..] [r] [overlay|tab] [x] +`.
  - **Changes**: `== staged (n) ==` (`done`), `== unstaged ==` (`blocked`),
    `== untracked ==` (`muted`), `== conflicts ==` (`ansi1`); one 20px row per file:
    code (`M A D R ?`), dim folder + name, `<- old` for renames, `+n` `-n`, and a
    20-cell `++++---` bar scaled to the biggest file. Footer: files, `+add -del`,
    upstream ahead/behind. `[diff & commit]` opens Herdr's own `changes` mod in
    an 80% dialog (diff view and commit box).
  - **Git tree**: `git log --graph --date-order --decorate --all` (400 commits),
    every graph line kept as git drew it, lanes coloured per column like
    Mermaid's gitGraph (accent, ansi5, ansi3, ansi2, ansi4, ...). Per commit row:
    a 2-char Terraria **depth gutter** (`""` surface for the newest, `::` dirt,
    `##` stone, `%%` cavern, `~~` lava for the oldest fifth), the graph with the
    commit drawn as `@` HEAD (accent), `+` merge door (ansi5), `>` root stairs,
    `$` tagged, `o` else; short hash (dim); `<- p1 p2` parents for merges (all
    commits with `[x] parents`); refs as `@main` (HEAD), `[branch]`, `{origin/x}`,
    `<tag>` (3 shown, then `+n`); subject; author's first name; age (`3d`).
    Click or Enter: a 420px detail column with the hash, subject, body, author
    and date, clickable parents, and the commit's `--stat` (`--numstat`, merges
    against the first parent) with 14-cell bars. A legend line explains the
    glyphs; a key line under it lists every key.
  - **Git tree minimap**, above the list (which stays): Mermaid gitGraph style,
    one row per lane, commits left (oldest) to right (newest). Lane 0 is HEAD's
    first-parent line; each branch tip walks its first parents to where it
    forked and takes the lowest lane free over that span (6 lanes at most, the
    rest share the last). Lane labels (14 chars, lane colour) on the left; click
    one to jump to that lane's newest tip. Glyphs: `@` HEAD, `$` tag, `^` pushed
    (a remote-tracking ref points there), `+` merge, `o` / `O` (2-5) / `#` (6+)
    commits in a cell, `-` the branch line, `\` fork, `/` merge back, `X` both,
    `.` unexplored history (not loaded yet). Under the lanes a ruler: `=` (and
    the `selected` background on every row) is what the list shows, `*` the
    selection. Zoom: **overview** (`o`, fits the whole history: 2 chars a
    commit when it fits, else one cell a bucket of commits, `1:50` under the
    labels) and **zoom** (`z`, 2 chars a commit, follows the selection).
    A nav line above it: `[overview o] [zoom z] [latest g] [HEAD h]`, `tips n/N:`
    the branch tips as chips, `pushes u/U:` the remote-tracking refs as chips,
    and `[400/12345 more m]` while history is left to load.
    Left of the map a 4-char **mine shaft** through the strata (`""` `::` `##`
    `%%` `~~`) with the `@-` **miner** at the selection's depth in the whole
    history; he swings his pick (`@/ @- @\`, native `frames`) for 0.7 s after a move.
    Right of it the **event box**: on a merge a door (`ansi5`), on a tag a chest
    (`loot`), both on a tagged merge; each opens on arrival (4 native frames
    at 160 ms for one cycle, then a single timer swaps in the open sprite); a caption
    (`door: merge of 2`, `chest: <v1.0>`, `depth: stone 120/2400`). With
    `ascii.animations` false: no `frames`, no timer, the open sprites.
  - **Git tree keys** (`gitkeys.js`: one table runs them and writes the `?`
    help, and a test checks that no key has two actions). Only while the panel
    has focus; anything with ctrl/alt/cmd held goes on to Herdr, whose own
    bindings (`keys.json`) are all ctrl/alt/F-keys, so no bare key clashes.
    - Move: `k` / Up newer, `j` / Down older; PgUp / PgDn a screen; `g` / Home
      latest; `G` / End oldest (loads the rest, up to 20 000); `h` HEAD; `n` /
      `N` (or `]` / `[`) next / previous branch tip; `u` / `U` (or `}` / `{`)
      next / previous push (a commit a remote-tracking ref points at); `<` first
      parent, `>` nearest child.
    - Map: `o` overview; `z` overview <-> zoom; `c` centre map and list on the
      selection; Left / Right one map cell; `m` load 1000 more. Mouse: click
      jumps (centred; loads that far in unexplored history), drag scrubs, the
      wheel steps a cell (down = older); the box follows the list's scroll.
    - Show: Enter opens the details; `d` shows / hides them; `b` branches, `t`
      tags, `+` merge commits, `/` search (hash prefix, or every word in message
      + author; loaded commits only); `a` all branches; `p` parent hashes; `?`
      the help; `r` refresh; Esc closes the panel.
    - In a box (`b` `t` `+` `/` `?`) every key goes to the box: typing filters,
      Up / Down choose, Enter jumps there, Esc closes the box only.
    - Asked-for keys already taken, so moved: parent / child `[` `]` (already
      branch tips) -> `<` `>`; merges `m` (already "load more") -> `+`; closing
      the details with Esc (already "close the panel") -> `d`.
  - **Usage** (only local files, see Built from): `== subscriptions & limits ==`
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
  for the herdr ascii palettes; `Animations` with a switch; `Budgets`, Enter opens
  the budgets popup). Left/Right change Mode or the switch; Space applies and stays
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
  methods onto itself: `sidebar.js`, `tabs.js`, `pane.js`, `status.js`,
  `picker.js` (role `picker`), `sort.js` (role `sort`). `art.js` holds the
  tables as strict JSON between `ART_BEGIN`/`ART_END` (skins, palettes, icons;
  `check.py` reads the same block). `skins.js` holds the state (`skin`,
  `palette`, `mode`, `isLight`, `animations`, `applySkin`, `applyPalette`,
  `setMode`, `setAnimations`, `applyLook`), the roles (`PALETTE_ROLES`,
  `rolesFor(theme())` for other mods) and the drawing helpers (`marker`, `icon`,
  `iconStrip`, `spaceWindows`, `toggle`, `btn`, `fill`, `popupBox`, `openPicker`,
  `chord`, `alpha`).
- Themes: `themecolors.js` (pure: reading `colors.toml`, filling in missing colours,
  contrast, the Herdr theme), `themefallback.js` (known palettes of a few official
  themes, only for when theirs can't be read), `omarchy.js` (where Omarchy keeps
  things, one `find` that lists it), `customthemes.js` (one's own, in
  `data/ascii/themes.json`: `{ id, name, colors, sourceTheme? }`, the last one a library
  id such as `official:nord`, never guessed from a name or colours), `themelib.js` (all of them, cached by file date),
  `themesync.js` (watches, decides what to show): all node-tested through an `io`
  object. `themes.js` joins them to Herdr; `themepanel.js` and `themeeditor.js` draw.
  The `tabs` part starts and stops the sync. Shared keys: `ascii.theme`
  (`{ manual, custom }` ids), `ascii.theme.shown`, `ascii.theme.rev`. Omarchy 4:
  active theme in `~/.local/state/omarchy/current/` (`theme.name`, `theme/`),
  official in `$OMARCHY_PATH/themes` or `/usr/share/omarchy/themes`, the person's in
  `~/.config/omarchy/themes`; older paths are tried too. These are only ever read.
- Budgets: `budgets.js` (pure, node-tested: periods, config parsing, the usage
  snapshot, rows, levels, warnings, `barParts`), `budgetstate.js` (scan, shared
  state, `notify`, the sidebar's `budgetLine`, `openBudgets`), `budgetpanel.js`
  (role `budgets`). Shared keys: `ascii.budgets` (config: `{ period, amount,
  thresholds: [percent], spaces: { <id>: { amount?, period? } } }`),
  `ascii.budgets.usage` (last scan: tokens per space today and this week),
  `ascii.budgets.warned` (`{ <id>: { start, at } }`, what was announced). The
  scan is the Usage panel's `find ... -mtime -2` (`-8` when a budget is weekly)
  `| grep`, 3s after start then every 2 minutes while the window is visible,
  one at a time across copies, never under `herdr-app check`; skipped when no
  budget is set.
- Big panels: `panels.js` (scene painter, `ink(role)` colours, header,
  toggles, overlay/tab opening, `location()`), `gitpanel.js` (role `git`,
  `props.mode` `changes` | `tree`), `usage.js` (role `usage`), and pure,
  node-testable `gitdata.js`, `gitmap.js` (minimap, navigation, miner), `usagedata.js`, `scenes.js`. Colours go through
  `ink(role)`: semantic roles (`bold`, `secondary`, `added`, `staged`, `head`,
  `tag`, ...) and scene roles (`wall`, `flame`, `glass1`, `moss`, ...). It takes the
  palette roles from `rolesFor(theme())` in `skins.js` first, else Herdr theme
  names. Palette id: `palette().id` from `skins.js`.
  - `git/read.js` (what we ask git and how its answers read: history, status, files of
    a commit against a chosen parent, diffs, branches, tags, stashes, operation in
    progress) and `git/graph.js` (exact lanes, no cap) are pure and tested against real
    repositories in `tests/git-*.test.mjs`. The panels only use part of `read.js` so far;
    the single Git environment (`docs/design/git-environment.md`) will use all of it.
  - Git: `git --no-optional-locks -c core.fsmonitor=false ...` (never writes
    `.git`): `rev-parse --show-toplevel --absolute-git-dir`, `status
    --porcelain=v1 -z --branch --untracked-files=all`, `diff [--cached]
    --numstat -z`, `remote`, `log --graph ... --format=%x1f%H%x1f%P%x1f%D...`,
    `show --numstat --diff-merges=first-parent`, `rev-list --count [--all|HEAD]`
    (the overview's size; again only when the newest commit or `all` changed,
    or after a minute). `log -n` starts at 400 and grows by 1000 (`m`), or to
    a jumped-to commit plus 200, capped at 20 000. In the active space's focused
    pane folder, on its machine (`exec {on}`), 10s timeout each. Refreshes on
    open, when `watchFolder` sees the repo (Changes) or the git dir (tree)
    change (at most every 1.5s), and every 15s, never while the window is inactive.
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
  Omarchy or custom theme on screen, rewritten in place so only colours change. `keys.json`: `{"layout:ascii": {"ctrl-shift-s": "ascii.picker"}}`,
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
  `mod.open` (`machine-add`), `tab.new {mod}`. Programs: only `git`, `find` and
  `grep`, locally or on the space's machine; files read only under the home
  folder (`readTextFile`), or by `sh` for Omarchy's `colors.toml`; files written:
  `settings.json` (`appearance`, `theme_mode`), `data/ascii/themes.json` and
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
- Scenes are measured in characters: the panel turns its width (`on_size_change`,
  divided by `settings().zoom`) into columns at 7.8px a character (13px mono).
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
- The minimap's lane / ruler / viewport logic is pure (`gitmap.js`, tested in
  `tests/gitmap.test.mjs` against `tests/fixtures/git-log-remotes.txt`). The
  panel reads the list's scroll through a `VirtualListScrollHandle` every 250 ms
  (idle while the window is hidden or unfocused)
  (`offset()` is only readable from a timer or a handler) and maps clicks with
  `local_position / bounds` times the map's character count, so zoom never
  breaks it. A one-shot animation is native `frames` for one cycle plus one
  timer to end it (AGENTS.md: animate natively, timers are for data); `frames`
  run on a shared clock, so the door may start a frame or two in.
- `herdr-app check` loads no props: `tests/check-roles.sh` checks every role
  from a copy, with the fixtures plugged into the panels through `demo()`.

- `.bg()` takes colours only. A gradient is painted: `fade()` in `skins.js`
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

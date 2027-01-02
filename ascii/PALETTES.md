# Palettes, skins and icons

This page is about Herdr ASCII's own palettes. Omarchy's themes and one's own are
read or made at run time, held to the readability floor in `themecolors.js`, and
described in `RECIPE.md`.

A **look** is three independent choices, all in the `ctrl-shift-s` picker:

- **skin**: the characters (frames, rules, brackets, spinner, icon set). `art.js` → `skins`.
- **palette**: the colours, each with a dark and a light theme file
  (`themes/<id>-dark.json`, `themes/<id>-light.json`). `art.js` → `palettes`.
- **mode**: `dark`, `light` or `auto` (the system's), written as Herdr's `appearance`
  in `settings.json`. Picking a palette sets *both* halves of the layout's theme, so the
  mode alone decides which one shows.

Every combination works: 5 skins × 5 palettes × 2 modes = 50, all checked by
`python3 check.py` and photographed by `tests/shots.py`.

## Semantic roles

One meaning per colour, the same in every palette, so a mod written against the roles
follows every palette and both modes. Mods read them with `rolesFor(theme())` from
`mods/ascii/ui/draw.js` (`PALETTE_ROLES` there holds these descriptions).

| role | Herdr colour | used for |
|---|---|---|
| action | made by `actionOf(theme())` | what can be pressed, and nothing else: buttons, switches, sliders. Not in the theme files: it is the hue furthest from all the theme writes with, readable (4.5:1) everywhere, so custom and Omarchy themes have one too |
| bold | `accent` | the one loud colour: current item, focused pane frame |
| onBold | `accent_foreground` | text drawn on a bold fill |
| text | `foreground` | names, values, anything you read |
| secondary | `muted` | unfocused names, counts, labels, idle agents' icons |
| dim | `dim` | rules, hints, plain programs' icons, disabled |
| line | `border` | frames, dividers, separators in icon strips |
| strong | `input` | a stronger line (fields, hover frames) |
| bg | `background` | terminals |
| chrome | `chrome` | sidebar, tab bar, status bar |
| surface | `surface` / `popover` / `raised` | cards and popups, a step off chrome |
| selected | `selected` | the active row's fill |
| hover | `hover` | a row under the pointer |
| working | `working` | an agent busy: spinner, breathing icon |
| blocked | `blocked` | an agent needs you: blinking icon, pulsing marker |
| done | `done` | finished while you weren't looking: twinkling icon |
| idle | `idle` | an agent waiting quietly |
| added / removed / modified | `ansi2` / `ansi1` / `ansi3` | git additions, deletions, changes; success, error, warning |
| info / special / cyan | `ansi4` / `ansi5` / `ansi6` | links and remote refs; tags and merges; paths and hashes |
| lanes | accent, ansi4, ansi5, ansi2, ansi3, ansi6, ansi1 | git graph lanes, in that order |

## The palettes

- **Teal** (`ascii`): the original near-black with one teal accent; light is warm paper
  with deep teal. Blocked amber, done green (Atom One colours).
- **Gothic** (`gothic`): cathedral at night. Violet-black stone, candle **gold** as bold,
  violet for working, blood red for blocked, pale moss for done. Light: grey-lilac stone
  with deep **violet** as bold and old gold for working.
- **Dungeon** (`dungeon`): the pixel dungeon. Black floor, grey stone text, **electric
  blue walls** as lines, **torch orange** as bold, blue working, red potion blocked,
  moss done. Light: chalk stone, same blue walls, burnt orange.
- **Forest** (`forest`): Terraria surface. Dark loam with **grass green** bold,
  sky blue working, lava orange blocked, gold done. Light: pale sky background,
  deep leaf green, cobalt working, ochre done.
- **CRT** (`crt`): retro screens. Dark is a green **phosphor** tube (amber alarm for
  blocked); light is **DOS** grey with navy text, Borland blue bold, teal working.

Values (the rest of each file — canvas, surface, popover, raised, hover, input,
accent_foreground, solid, idle, unknown, 16 ANSI — is in the JSON):

| theme | bg | text | chrome | selected | line | secondary | dim | bold | working | blocked | done |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `ascii-dark` | `#0c0d0e` | `#c5c8c6` | `#0c0d0e` | `#13304a` | `#4a4f55` | `#979ca1` | `#636a71` | `#1dc7b5` | `#1dc7b5` | `#e5c07b` | `#98c379` |
| `ascii-light` | `#f5f2eb` | `#1d2124` | `#ece8df` | `#cde6e1` | `#b5ae9f` | `#4d5459` | `#8a8477` | `#08665e` | `#0a7a70` | `#8f5d00` | `#3c7420` |
| `gothic-dark` | `#120e18` | `#e4dcea` | `#0e0b13` | `#33224d` | `#4a3d5c` | `#b3a6c4` | `#75688a` | `#e3b341` | `#b48cff` | `#ec5f74` | `#8fd6a0` |
| `gothic-light` | `#f4f1f6` | `#1e1628` | `#ebe6ef` | `#e2d4f2` | `#bcb0c8` | `#4f4360` | `#8c8198` | `#5b2a9a` | `#7a5800` | `#a8203a` | `#2c6e3a` |
| `dungeon-dark` | `#0b0b0d` | `#d7d4cf` | `#08080a` | `#1d2b45` | `#1f6fd1` | `#a29d95` | `#66625c` | `#ff8c2e` | `#3fa0ff` | `#f0544f` | `#7fc95c` |
| `dungeon-light` | `#ecebe7` | `#1c1b1a` | `#e2e0db` | `#cfdcf2` | `#3a78c8` | `#4a4743` | `#8a8680` | `#963f00` | `#1a5fb0` | `#b02420` | `#3d7420` |
| `forest-dark` | `#11160f` | `#e2e8d4` | `#0d110b` | `#22402a` | `#4f5a3c` | `#adb894` | `#6f7a5c` | `#7ed957` | `#6f8cff` | `#ff6a3d` | `#f2cd5c` |
| `forest-light` | `#eef3fb` | `#1b2414` | `#e3eaf5` | `#d2e6c6` | `#9aa88c` | `#45503a` | `#858f78` | `#286a0f` | `#2c48c8` | `#b8361a` | `#7a5a00` |
| `crt-dark` | `#050b07` | `#9df5ae` | `#040906` | `#103a1d` | `#1f5a30` | `#62c47a` | `#3a7d4b` | `#3dff7f` | `#3dff7f` | `#ffc23d` | `#b8ffe0` |
| `crt-light` | `#e9e9e2` | `#000066` | `#d4d4cc` | `#a8d8d8` | `#808080` | `#33336e` | `#7a7a8a` | `#0000aa` | `#00707a` | `#aa0000` | `#006400` |

## Contrast thresholds

`tests/check_art.py` measures every theme with the WCAG 2.x contrast formula:

| what | pair | minimum |
|---|---|---|
| body text | foreground on background, chrome, surface, popover | 7.0 (AAA) |
| active row | foreground on selected | 4.5 (AA) |
| secondary text | muted on chrome and background | 4.5 (AA) |
| bold text | accent on chrome and background | 4.5 (AA) |
| ink on bold | accent_foreground on accent, solid_foreground on solid | 4.5 |
| status glyphs | working, blocked, done on chrome | 3.0 (AA large / UI) |
| dim | dim on chrome | 2.0, and below muted |
| lines | border on chrome | 1.4 |
| toggle | contrast(accent) − contrast(dim), both on chrome | 1.5 (ON never reads as OFF) |
| program output | ansi1..ansi6 on background | 3.0 |
| hierarchy | contrast(foreground) > contrast(muted) > contrast(dim) | — |
| status hues | working, blocked, done pairwise RGB distance | 60 |

It also checks that the dark file is dark and the light file light, that every
Herdr panel colour is set (nothing left to derivation), and that
`themes/ascii.json` (the layout's own theme) equals `ascii-dark.json`.

## Skins

| skin | frame | rule | buttons | marker (working → blocked, done, idle) | icons | budget bar (55%) | home palette |
|---|---|---|---|---|---|---|---|
| ASCII | `+--` `+` | `=` | `[ x ]` | `[\|]` `[/]` `[-]` `[\]` → `[!]` `[+]` `[ ]` | 7-bit glyphs `{C}` | `[####....]` | Teal |
| TUI | `╭──` `╮` | `─` | `‹ x ›` | braille `⠋⠙⠹…` → `◆` `✓` `○` | Herdr's icons (colour) | `▕████▍   ▏` (eighths) | Gothic |
| DOS | `╔══` `╗` | `═` | `[ x ]` | `[░]` `[▒]` `[▓]` `[█]` → `[‼]` `[√]` `[·]` | CP437 glyphs `☼ ♦ »` | `████▒░░░` (shades) | CRT |
| CRT | `.--` `.` | `~` | `< x >` | `<.>` `<o>` `<O>` `<0>` → `<!>` `<*>` `<.>` | Herdr's icons as one-colour masks | `<====---->` | CRT |
| Rogue | `+--` `+` | `#` | `[ x ]` | a walking `@..` `.@.` `..@` → `.!.` `.$.` `...` | roguelike letters `C G $` | `[$$$$....]` | Dungeon |

The budget bar is the skin's `bar`: `l` `r` brackets (one cell or none), `full`
and `empty` cells, and `parts`, partial cells from least to most filled (`[]`:
whole cells, rounded). It is only full at 100%. Fill in `done`, `blocked` past
a warning threshold, `removed` at 100%; brackets and track in `dim`.

"Home palette" is only a suggestion shown in this table; skin and palette are chosen separately.

## Icons

`art.js` → `icons` maps Herdr's program keys (`program.key`, from its programs table)
to a glyph in each text set: `ascii` (1-3 characters, 7-bit), `cp437` (one character
from the DOS code page look), `rogue` (one letter). Shells are keyed by name
(`shell:fish` is `><>`). Unknown programs fall back to their name's first letters
(`<B>` for an agent, `bu` for a program) or a dot.

| program | ascii | cp437 | rogue | | program | ascii | cp437 | rogue |
|---|---|---|---|---|---|---|---|---|
| claude | `{C}` | ☼ | C | | qwen | `<W>` | φ | W |
| codex | `<X>` | ◙ | X | | agent | `<?>` | ☺ | ? |
| gemini | `<+>` | ♦ | G | | shell | `$_` | » | $ |
| opencode | `<O>` | ○ | O | | shell:bash | `$_` | » | $ |
| cursor | `<^>` | ► | ^ | | shell:zsh | `%_` | » | % |
| copilot | `<@>` | ☻ | c | | shell:fish | `><>` | ≈ | ~ |
| amp | `<&>` | ‼ | & | | shell:nu | `>_` | » | > |
| pi | `<p>` | π | p | | nvim | `:wq` | √ | v |
| goose | `<G>` | Γ | g | | vim | `:q!` | √ | v |
| grok | `</>` | Σ | / | | hx | `:hx` | ╪ | h |
| antigravity | `<A>` | ▲ | A | | emacs | `M-x` | § | e |
| crush | `<%>` | ♥ | % | | nano | `^X` | ¬ | n |
| dsh-tui | `<D>` | δ | D | | git | `-o-` | ↨ | Y |
| hermes | `<H>` | Φ | H | | lazygit | `-o-` | ↨ | Y |
| kimi | `<K>` | ♪ | K | | gh | `gh` | ↨ | Y |
| kiro | `<k>` | Θ | k | | ssh | `~>` | ↔ | ~ |
| omp | `<o>` | ε | o | | htop | `%%` | ■ | # |
| pig | `<8>` | ö | P | | docker | `[=]` | ▄ | = |
| qoder | `<Q>` | Ω | Q | | python | `py` | ⌠ | s |
| command-code | `<:>` | ¶ | : | | node | `js` | ± | j |
| mastracode | `<M>` | µ | M | | tmux | `#[` | ╬ | # |
| muse | `<m>` | ♫ | m | | make | `mk` | ♠ | m |
| prime-agent | `<'>` | τ | ' | | cargo | `rs` | ⌂ | r |
| ollama | `<L>` | ∩ | L | | program | `..` | • | . |
| aider | `<a>` | α | a | | mod | `[]` | ◘ | ] |

Svg skins (TUI, CRT) draw Herdr's own icon (`program.icon`): one-colour icons
(`tint`) take the status colour; full-colour pictures keep their colours and show the
status as a 2px underline. CRT draws every icon as a mask, so it stays monochrome.
A program without an icon uses the skin's `glyphs` text set.

## Icon states and animation

Colour carries the state, the glyph carries the program:

| state | colour | animation (Animations on) | Animations off |
|---|---|---|---|
| working | working | breathes: opacity 0.35 ↔ 1 every 1.2s | still, working colour |
| blocked | blocked | blinks: opacity 0.15 ↔ 1 every 0.5s, linear | still, blocked colour |
| done | done | twinkles: every ~2s `{C}` becomes `*C*` for a beat (pictures: a `✓` badge twinkles) | still |
| idle | muted | — | — |
| no status (shell, editor) | dim | — | — |

Status markers follow the same switch: with Animations off the spinner shows its first
frame and the blocked marker stops pulsing.

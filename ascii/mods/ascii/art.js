// The art tables: skins (characters), palettes (colours) and program icons.
// Everything between ART_BEGIN and ART_END is strict JSON: check.py reads it
// with json.loads, so no comments, no trailing commas, double quotes only.
// Documented in ascii/PALETTES.md. Add a skin, palette or icon here; mods don't change.
//
// Skin fields: h v tl tr (pane frame), rule (section rules), sep (between tabs in a
// space's icon strip), l r (button brackets), ml mr (around a status marker),
// spin (working frames, one every ms), blocked done idle (marker glyphs), spark (done twinkle),
// radio check pin ([on, off] pairs), bar (budget bar: l r brackets, full empty cells,
// parts = partial cells least to most filled, [] for whole cells only), icons: which icon set ("ascii", "cp437",
// "rogue" = text glyphs; "svg" = Herdr's icons; "svg-mono" = Herdr's icons as
// one-colour masks) and glyphs (the text set an svg skin falls back to).
export const ART = // ART_BEGIN
{
  "skins": [
    {
      "id": "ascii", "ms": 120, "name": "ASCII", "ready": true, "palette": "ascii", "icons": "ascii", "glyphs": "ascii",
      "h": "-", "v": "|", "tl": "+", "tr": "+", "rule": "=", "sep": ":", "l": "[", "r": "]", "ml": "[", "mr": "]",
      "spin": ["|", "/", "-", "\\"], "blocked": "!", "done": "+", "idle": " ", "spark": "*",
      "radio": ["(*)", "( )"], "check": ["[*]", "[ ]"], "pin": ["[^]", "[ ]"],
      "bar": { "l": "[", "r": "]", "full": "#", "empty": ".", "parts": [] },
      "sample": "+--[|]--+"
    },
    {
      "id": "tui", "ms": 80, "name": "TUI", "ready": true, "palette": "gothic", "icons": "svg", "glyphs": "cp437",
      "h": "─", "v": "│", "tl": "╭", "tr": "╮", "rule": "─", "sep": "·", "l": "‹", "r": "›", "ml": "", "mr": "",
      "spin": ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"], "blocked": "◆", "done": "✓", "idle": "○", "spark": "✦",
      "radio": ["◉", "○"], "check": ["●", "○"], "pin": ["▲", "△"],
      "bar": { "l": "▕", "r": "▏", "full": "█", "empty": " ", "parts": ["▏", "▎", "▍", "▌", "▋", "▊", "▉"] },
      "sample": "╭─╮ ⠋⠙⠹ ✓"
    },
    {
      "id": "dos", "ms": 140, "name": "DOS", "ready": true, "palette": "crt", "icons": "cp437", "glyphs": "cp437",
      "h": "═", "v": "║", "tl": "╔", "tr": "╗", "rule": "═", "sep": "│", "l": "[", "r": "]", "ml": "[", "mr": "]",
      "spin": ["░", "▒", "▓", "█", "▓", "▒"], "blocked": "‼", "done": "√", "idle": "·", "spark": "☼",
      "radio": ["(•)", "( )"], "check": ["[■]", "[ ]"], "pin": ["[↑]", "[ ]"],
      "bar": { "l": "", "r": "", "full": "█", "empty": "░", "parts": ["▒", "▓"] },
      "sample": "╔═╗ ░▒▓ ☼♦"
    },
    {
      "id": "crt", "ms": 160, "name": "CRT", "ready": true, "palette": "crt", "icons": "svg-mono", "glyphs": "ascii",
      "h": "-", "v": ":", "tl": ".", "tr": ".", "rule": "~", "sep": ":", "l": "<", "r": ">", "ml": "<", "mr": ">",
      "spin": [".", "o", "O", "0", "O", "o"], "blocked": "!", "done": "*", "idle": ".", "spark": "+",
      "radio": ["<*>", "< >"], "check": ["<*>", "< >"], "pin": ["<^>", "< >"],
      "bar": { "l": "<", "r": ">", "full": "=", "empty": "-", "parts": [] },
      "sample": ".-<oO0>-. ~~"
    },
    {
      "id": "rogue", "ms": 220, "name": "Rogue", "ready": true, "palette": "dungeon", "icons": "rogue", "glyphs": "rogue",
      "h": "-", "v": "|", "tl": "+", "tr": "+", "rule": "#", "sep": ".", "l": "[", "r": "]", "ml": "", "mr": "",
      "spin": ["@..", ".@.", "..@", ".@."], "blocked": ".!.", "done": ".$.", "idle": "...", "spark": ".*.",
      "radio": ["(@)", "(.)"], "check": ["[@]", "[.]"], "pin": ["[^]", "[.]"],
      "bar": { "l": "[", "r": "]", "full": "$", "empty": ".", "parts": [] },
      "sample": "#.@..$.!.#"
    }
  ],
  "palettes": [
    { "id": "ascii", "name": "Teal", "dark": "ascii-dark", "light": "ascii-light" },
    { "id": "gothic", "name": "Gothic", "dark": "gothic-dark", "light": "gothic-light" },
    { "id": "dungeon", "name": "Dungeon", "dark": "dungeon-dark", "light": "dungeon-light" },
    { "id": "forest", "name": "Forest", "dark": "forest-dark", "light": "forest-light" },
    { "id": "crt", "name": "CRT", "dark": "crt-dark", "light": "crt-light" }
  ],
  "glyphsets": ["ascii", "cp437", "rogue"],
  "icons": {
    "claude":       { "ascii": "{C}", "cp437": "☼", "rogue": "C" },
    "codex":        { "ascii": "<X>", "cp437": "◙", "rogue": "X" },
    "gemini":       { "ascii": "<+>", "cp437": "♦", "rogue": "G" },
    "opencode":     { "ascii": "<O>", "cp437": "○", "rogue": "O" },
    "cursor":       { "ascii": "<^>", "cp437": "►", "rogue": "^" },
    "copilot":      { "ascii": "<@>", "cp437": "☻", "rogue": "c" },
    "amp":          { "ascii": "<&>", "cp437": "‼", "rogue": "&" },
    "pi":           { "ascii": "<p>", "cp437": "π", "rogue": "p" },
    "goose":        { "ascii": "<G>", "cp437": "Γ", "rogue": "g" },
    "grok":         { "ascii": "</>", "cp437": "Σ", "rogue": "/" },
    "antigravity":  { "ascii": "<A>", "cp437": "▲", "rogue": "A" },
    "crush":        { "ascii": "<%>", "cp437": "♥", "rogue": "%" },
    "dsh-tui":      { "ascii": "<D>", "cp437": "δ", "rogue": "D" },
    "hermes":       { "ascii": "<H>", "cp437": "Φ", "rogue": "H" },
    "kimi":         { "ascii": "<K>", "cp437": "♪", "rogue": "K" },
    "kiro":         { "ascii": "<k>", "cp437": "Θ", "rogue": "k" },
    "omp":          { "ascii": "<o>", "cp437": "ε", "rogue": "o" },
    "pig":          { "ascii": "<8>", "cp437": "ö", "rogue": "P" },
    "qoder":        { "ascii": "<Q>", "cp437": "Ω", "rogue": "Q" },
    "command-code": { "ascii": "<:>", "cp437": "¶", "rogue": ":" },
    "mastracode":   { "ascii": "<M>", "cp437": "µ", "rogue": "M" },
    "muse":         { "ascii": "<m>", "cp437": "♫", "rogue": "m" },
    "prime-agent":  { "ascii": "<'>", "cp437": "τ", "rogue": "'" },
    "ollama":       { "ascii": "<L>", "cp437": "∩", "rogue": "L" },
    "aider":        { "ascii": "<a>", "cp437": "α", "rogue": "a" },
    "qwen":         { "ascii": "<W>", "cp437": "φ", "rogue": "W" },
    "agent":        { "ascii": "<?>", "cp437": "☺", "rogue": "?" },
    "shell":        { "ascii": "$_", "cp437": "»", "rogue": "$" },
    "shell:bash":   { "ascii": "$_", "cp437": "»", "rogue": "$" },
    "shell:zsh":    { "ascii": "%_", "cp437": "»", "rogue": "%" },
    "shell:fish":   { "ascii": "><>", "cp437": "≈", "rogue": "~" },
    "shell:nu":     { "ascii": ">_", "cp437": "»", "rogue": ">" },
    "nvim":         { "ascii": ":wq", "cp437": "√", "rogue": "v" },
    "vim":          { "ascii": ":q!", "cp437": "√", "rogue": "v" },
    "hx":           { "ascii": ":hx", "cp437": "╪", "rogue": "h" },
    "emacs":        { "ascii": "M-x", "cp437": "§", "rogue": "e" },
    "nano":         { "ascii": "^X", "cp437": "¬", "rogue": "n" },
    "git":          { "ascii": "-o-", "cp437": "↨", "rogue": "Y" },
    "lazygit":      { "ascii": "-o-", "cp437": "↨", "rogue": "Y" },
    "gh":           { "ascii": "gh", "cp437": "↨", "rogue": "Y" },
    "ssh":          { "ascii": "~>", "cp437": "↔", "rogue": "~" },
    "htop":         { "ascii": "%%", "cp437": "■", "rogue": "#" },
    "docker":       { "ascii": "[=]", "cp437": "▄", "rogue": "=" },
    "python":       { "ascii": "py", "cp437": "⌠", "rogue": "s" },
    "node":         { "ascii": "js", "cp437": "±", "rogue": "j" },
    "tmux":         { "ascii": "#[", "cp437": "╬", "rogue": "#" },
    "make":         { "ascii": "mk", "cp437": "♠", "rogue": "m" },
    "cargo":        { "ascii": "rs", "cp437": "⌂", "rogue": "r" },
    "program":      { "ascii": "..", "cp437": "•", "rogue": "." },
    "mod":          { "ascii": "[]", "cp437": "◘", "rogue": "]" }
  }
}
; // ART_END

export const SKINS = ART.skins;
export const PALETTES = ART.palettes;
export const ICONS = ART.icons;

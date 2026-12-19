// Procedural ASCII backdrops for the side panels (Changes, Git tree, Usage):
// one small scene per colour palette, drawn in 7-bit ASCII so every skin can
// show it. Pure (no herdr imports): tests/ render every scene under node.
//
// A scene is a grid of cells { ch, role, anim? }: `role` names a colour the
// panel picks from the theme (see ROLE_INK in panels.js), `anim` is a list of
// frames for a cell that flickers (torches, fireflies, a cursor). With
// animations off the panel draws frame 0.

// Small seeded RNG so a scene is the same every render (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);

function grid(cols, rows, ch = " ", role = "sky") {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ ch, role })));
}
const put = (g, x, y, ch, role, anim) => { if (g[y] && g[y][x]) g[y][x] = anim ? { ch, role, anim } : { ch, role }; };
const text = (g, x, y, s, role) => { for (let i = 0; i < s.length; i++) if (s[i] !== "\0") put(g, x + i, y, s[i], role); };

// Flames: a torch flickers through these; the purple ones are the same shapes.
const FLAME = ["^", "*", "'", "^", "*", "\""];
const EMBER = [".", ":", "."];

// Top-down roguelike dungeon (pixel-dungeon style): stone rooms joined by
// corridors, tiled floors, doors, a chest, pots, stairs down, a pool, moss,
// and wall torches that flicker.
function dungeon(cols, rows, r) {
  const g = grid(cols, rows, " ", "dark");
  let x = 0, i = 0;
  while (x < cols) {
    const w = 10 + Math.floor(r() * 8), top = i % 2 ? 1 : 0, bottom = rows - 1 - (i % 2 ? 0 : 1);
    for (let yy = top; yy <= bottom; yy++) for (let xx = x; xx < Math.min(cols, x + w); xx++) {
      const edge = yy === top || yy === bottom || xx === x || xx === x + w - 1;
      put(g, xx, yy, edge ? "#" : r() < 0.08 ? "," : ".", edge ? "wall" : r() < 0.12 ? "moss" : "floor");
    }
    // Things in the room.
    const inside = (dx, dy) => [x + 1 + Math.floor(dx * (w - 2)), top + 1 + Math.floor(dy * (bottom - top - 1))];
    const items = [[">", "text"], ["=", "loot"], ["o", "wood"], ["~", "water"]];
    const [ch, role] = items[i % items.length];
    const [ix, iy] = inside(r(), r());
    put(g, ix, iy, ch, role);
    if (ch === "~") put(g, ix + 1, iy, "~", "water");
    // A torch on the top wall, a door on the right wall.
    put(g, x + Math.floor(w / 2), top, FLAME[0], "flame", FLAME);
    const door = top + 1 + Math.floor((bottom - top - 1) / 2);
    if (x + w < cols) put(g, x + w - 1, door, "+", "wood");
    // Corridor to the next room.
    for (let k = 0; k < 3 && x + w + k < cols; k++) { put(g, x + w + k, door - 1, "#", "wall"); put(g, x + w + k, door, ".", "floor"); put(g, x + w + k, door + 1, "#", "wall"); }
    x += w + 3; i++;
  }
  return g;
}

// Gothic nave: pointed arches, a rose window of stained glass, pillars,
// candles with purple flames, and pews.
function church(cols, rows, r) {
  const g = grid(cols, rows, " ", "dark");
  const mid = Math.floor(cols / 2);
  // Vaulted ceiling: a run of pointed arches.
  for (let x = 0; x < cols; x++) put(g, x, 0, x % 8 === 0 ? "^" : x % 8 < 4 ? "/" : "\\", "wall");
  // Pillars every 12 columns, none in front of the altar.
  for (let x = 2; x < cols; x += 12) if (Math.abs(x - mid) > 8) for (let y = 1; y < rows - 1; y++) text(g, x, y, y === 1 ? "/\\" : "||", "wall2");
  // Lancet windows between pillars, glass colours alternate.
  for (let x = 8; x < cols - 2; x += 12) {
    if (Math.abs(x - mid) < 8) continue;
    const role = ["glass1", "glass2", "glass3"][Math.floor(x / 12) % 3];
    text(g, x - 1, 1, "/\\", "wall");
    for (let y = 2; y < rows - 2; y++) text(g, x - 1, y, "::", role);
  }
  // Rose window in the middle.
  const rose = [" .-*-. ", "(*:+:*)", " '-*-' "];
  rose.forEach((s, i) => [...s].forEach((c, j) => put(g, mid - 3 + j, 1 + i, c, c === "*" || c === "+" ? "glass1" : c === ":" ? "glass2" : "glass3")));
  // Candles on the altar step, purple flames.
  for (const dx of [-6, -4, 4, 6]) {
    put(g, mid + dx, rows - 3, FLAME[(dx + 9) % FLAME.length], "flame", FLAME.slice((dx + 9) % 3).concat(FLAME.slice(0, (dx + 9) % 3)));
    put(g, mid + dx, rows - 2, "|", "wax");
  }
  // Pews.
  for (let x = 0; x < cols; x++) put(g, x, rows - 1, Math.abs(x - mid) < 3 ? "." : x % 6 === 5 ? " " : "=", Math.abs(x - mid) < 3 ? "floor" : "wood");
  return g;
}

// Night forest: layered pine tops, trunks, grass and blinking fireflies.
function forest(cols, rows, r) {
  const g = grid(cols, rows, " ", "sky");
  for (let x = 0; x < cols; x++) if (r() < 0.05) put(g, x, 0, ".", "star");
  for (let x = 1; x < cols - 2; x += 5 + Math.floor(r() * 4)) {
    const h = 2 + Math.floor(r() * (rows - 5)), top = rows - 3 - h;
    for (let y = 0; y < h; y++) text(g, x - Math.min(y, 2), top + y, y === 0 ? "\0\0^" : "/" + " ".repeat(Math.min(y, 2) * 2 - 1) + "\\", "leaf");
    put(g, x, rows - 3, "|", "wood");
  }
  for (let x = 0; x < cols; x++) put(g, x, rows - 2, r() < 0.3 ? "\"" : r() < 0.5 ? "," : "_", "grass");
  // Below the grass, Terraria-style: dirt, ore, a cave mouth.
  for (let x = 0; x < cols; x++) put(g, x, rows - 1, r() < 0.05 ? "$" : r() < 0.15 ? " " : r() < 0.5 ? ":" : ".", r() < 0.05 ? "ore" : "dirt");
  for (let i = 0; i < Math.max(2, cols / 14); i++) {
    const x = Math.floor(r() * cols), y = 1 + Math.floor(r() * (rows - 3));
    if (g[y][x].ch === " ") put(g, x, y, ".", "glow", i % 2 ? [".", "*", ".", " "] : [" ", ".", "*", "."]);
  }
  return g;
}

// CRT: scanlines, a prompt with a blinking cursor, falling glyph rain.
function crt(cols, rows, r) {
  const g = grid(cols, rows, " ", "dark");
  for (let y = 0; y < rows; y += 2) for (let x = 0; x < cols; x++) put(g, x, y, "-", "scan");
  for (let x = 3; x < cols; x += 7 + Math.floor(r() * 5)) {
    const glyphs = "01<>{}[]/\\=+*";
    const frames = Array.from({ length: 6 }, () => glyphs[Math.floor(r() * glyphs.length)]);
    put(g, x, Math.floor(r() * (rows - 2)), frames[0], "glow", frames);
  }
  const py = (rows - 1) % 2 ? rows - 1 : rows - 2; // a row between scanlines
  text(g, 2, py, "C:\\HERDR> ", "text");
  put(g, 12, py, "_", "glow", ["_", " "]);
  return g;
}

// Terraria-like surface: sky, clouds, hills, grass, dirt with ore.
function surface(cols, rows, r) {
  const g = grid(cols, rows, " ", "sky");
  for (let x = 2; x < cols - 8; x += 18 + Math.floor(r() * 10)) text(g, x, 0, " .--. ", "cloud"), text(g, x - 1, 1, "(____)", "cloud");
  let h = rows - 3;
  for (let x = 0; x < cols; x++) {
    if (r() < 0.25) h = Math.max(rows - 4, Math.min(rows - 2, h + (r() < 0.5 ? -1 : 1)));
    put(g, x, h, r() < 0.2 ? "*" : "\"", "grass");
    for (let y = h + 1; y < rows; y++) put(g, x, y, r() < 0.06 ? "$" : r() < 0.4 ? ":" : ".", r() < 0.06 ? "ore" : "dirt");
  }
  return g;
}

// Crystal cavern: stalactites, glowing crystals, a pool.
function cavern(cols, rows, r) {
  const g = grid(cols, rows, " ", "dark");
  for (let x = 0; x < cols; x++) {
    put(g, x, 0, "#", "wall");
    if (r() < 0.3) put(g, x, 1, "V", "wall2");
    if (r() < 0.12) put(g, x, 2, "v", "wall2");
    put(g, x, rows - 1, x > cols * 0.6 && x < cols * 0.85 ? "~" : "#", x > cols * 0.6 && x < cols * 0.85 ? "water" : "wall");
  }
  for (let i = 0; i < cols / 10; i++) {
    const x = Math.floor(r() * cols);
    put(g, x, rows - 2, "A", "glass2", ["A", "A", "a", "A"]);
  }
  return g;
}

export const SCENES = { dungeon, church, forest, crt, surface, cavern };

// Palette id -> scene. Unknown ids are matched by name, then fall back to the dungeon.
const BY_ID = { ascii: "dungeon", dungeon: "dungeon", gothic: "church", crt: "crt", dos: "crt", tui: "surface", forest: "forest", terraria: "forest" };
const BY_WORD = [
  [/goth|noir|vamp|cathedral|church|crypt|purple|dracula/, "church"],
  [/forest|moss|green|jungle|nord|everforest|kanagawa/, "forest"],
  [/crt|amber|phosphor|matrix|retro|term/, "crt"],
  [/dos|cave|crystal|ice|ocean|blue|tokyo/, "cavern"],
  [/light|day|sand|desert|sun|latte|solar|terraria|gruvbox/, "surface"],
];
export function sceneFor(paletteId) {
  // "gothic-dark" / "gothic-light": the same scene, the theme does the colours.
  const id = String(paletteId ?? "").toLowerCase().replace(/[-_ ]?(dark|light)$/, "");
  if (BY_ID[id]) return BY_ID[id];
  for (const [re, name] of BY_WORD) if (re.test(id)) return name;
  return "dungeon";
}

// Draw a scene: rows of runs { text, role, anim? } ready to paint. Cells
// with the same role merge into one run; an animated cell is its own run.
export function drawScene(name, cols, rows = 7, seed = 1) {
  const make = SCENES[name] ?? SCENES.dungeon;
  const g = make(Math.max(8, cols), Math.max(4, rows), rng(hash(name) ^ seed));
  return g.map((row) => {
    const runs = [];
    for (const c of row) {
      const last = runs[runs.length - 1];
      if (!c.anim && last && !last.anim && last.role === c.role) last.text += c.ch;
      else runs.push(c.anim ? { text: c.ch, role: c.role, anim: c.anim } : { text: c.ch, role: c.role });
    }
    return runs;
  });
}

// Depth texture for the git tree's left gutter (Terraria strata): newest
// commits sit on the surface, the oldest down by the lava.
export const STRATA_TEXTURE = {
  surface: { ch: "\"", role: "grass" },
  dirt: { ch: ":", role: "dirt" },
  stone: { ch: "#", role: "wall" },
  cavern: { ch: "%", role: "wall2" },
  underworld: { ch: "~", role: "lava" },
};

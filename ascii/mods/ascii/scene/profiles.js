// How each skin draws a scene: one rule a material, none of them about a given scene. A new
// scene needs nothing here, a new skin needs only its own entry. Pure, node-tested.
//
//   cell(c, t, out)  c: what a cell holds (cells.js). t: { ink(colour of the scene, strength),
//                    shade(hex, strength), paper(as ink, finer), p }; strength goes from the ground (0) to the
//                    colour (1). Writes out.ch, out.fg, out.bg; left alone, the cell is empty.
//   colors(p)        optional: -> (hex) => hex, for a skin with few colours
//   finish(ink, w, h) optional: what goes over the characters, where they are seen sharp
import { M, EDGE, ramp, matcher, halftone, bayer, hash, braille } from "./cells.js";
import { clamp } from "./kit.js";

const lit = (c, t, k = 1, least = 0.16) => t.ink(c.ink, least + c.lum * k);
const faint = (c, t, k) => t.paper(c.tint, Math.min(0.42, c.light * k)); // paper, tinted by what the cell holds
const bright = (c, k = 0.3) => c.lums.map((v) => (v > k ? 1 : 0)), edged = (c) => Math.max(...c.lums) > 0.3; // the lit edge of who stands in the dark
const body = (c) => c.lum * Math.min(1, c.cover * 1.3); // a cloud's rim thins out

// ---- ASCII: letters by weight, strokes by direction. 7-bit only.
const MOON = ramp(".:-=+oO08@"), CLOUD = ramp(".:oO8", true), WINDOWS = ["#", "=", "H", ":", "-"];
const beam = matcher("/\\|-=X+"), rim = matcher("/\\()_-'\".,"), eave = matcher("/\\_=-"), outline = matcher("/\\|-_()'.");
const CORNER = { [EDGE.left]: "|", [EDGE.right]: "|", [EDGE.top]: "_", [EDGE.topLeft]: ".", [EDGE.topRight]: "." };
function ascii(c, t, out) {
  out.bg = faint(c, t, 0.3); out.fg = lit(c, t, 1, 0.22);
  switch (c.mat) {
    case M.eye: out.ch = c.part ? "-" : "o"; out.fg = t.ink(c.ink, 1); out.bg = null; break;
    case M.zzz: out.ch = c.part ? "Z" : "z"; out.fg = t.ink(c.ink, c.lum); out.bg = null; break;
    case M.smoke: out.ch = c.lum > 0.5 ? "~" : "'"; out.fg = lit(c, t, 1, 0); break;
    case M.figure: case M.room: out.bg = null; out.fg = null; if (edged(c)) { out.ch = outline(bright(c)); out.fg = lit(c, t, 0.7, 0.3); } else if (c.mat === M.room && c.lum > 0.03) { out.ch = c.part === 1 ? "|" : ":"; out.fg = t.ink(c.ink, c.lum); } break;
    case M.beam: out.ch = c.part === 9 ? "|" : beam(c.zones); break;
    case M.deck: out.ch = c.lum > 0.8 ? "#" : "="; break;
    case M.star: out.ch = c.lum > 0.8 ? "*" : c.lum > 0.5 ? "+" : "."; out.fg = lit(c, t, 0.9, 0.1); break;
    case M.moon: out.ch = c.cover < 0.8 ? rim(c.zones) : halftone(MOON, c.lum, c.x, c.y); out.fg = lit(c, t, 0.85, 0.3); break;
    case M.cloud: out.ch = halftone(CLOUD, body(c) * 1.15, c.x, c.y); out.fg = lit(c, t, 1.1, 0.25); break;
    case M.edge: out.ch = CORNER[c.part]; out.fg = lit(c, t, c.depth === 1 ? 0.8 : 1.3, 0.08); break;
    case M.window: out.ch = c.depth === 1 ? (c.part & 1 ? ":" : ".") : WINDOWS[c.part]; break;
    case M.lamp: out.ch = "o"; break;
    case M.roof: out.ch = c.part ? eave(c.zones) : "="; break;
    case M.leaf: if (c.lum > 0.085) { out.ch = c.lum > 0.17 ? "&%8@"[hash(c.x, c.y, 2) * 4 | 0] : "%"; out.fg = lit(c, t, 1, 0.03); } break;
    case M.ground: out.ch = "_"; out.fg = lit(c, t, 1, 0.05); break;
    case M.water: out.ch = c.lum > 0.5 ? "=" : c.lum > 0.24 ? "~" : hash(c.x, c.y, 6) > 0.75 ? "-" : " "; out.fg = lit(c, t, 1, 0.1); break;
    case M.sign: out.ch = "%#H8"[c.y % 4]; out.fg = lit(c, t, 1, 0.1); break;
    case M.sky: if (c.lum > 0.16 && bayer(c.x, c.y) < (c.lum - 0.14) * 1.6) { out.ch = "."; out.fg = lit(c, t, 1.2, 0.05); }
  }
}

// ---- TUI: box drawing for what is built, braille halftone for what is round.
const strut = matcher("╱╲╳│─┼┃━"), gable = matcher("╱╲─━"), PANES = ["▪", "═", "□", "▪", "─"];
const BOX = { [EDGE.left]: "│", [EDGE.right]: "│", [EDGE.top]: "─", [EDGE.topLeft]: "┌", [EDGE.topRight]: "┐" };
const ROWS4 = [0, 2, 3, 5]; // the samples a cell's four rows of dots are read from
function dotted(c, gain) {
  let bits = 0;
  for (let k = 0; k < 8; k++) { const v = c.lums[ROWS4[k >> 1] * 3 + (k & 1) * 2]; if (v && v * gain > bayer(c.x * 2 + (k & 1), c.y * 4 + (k >> 1))) bits |= 1 << k; }
  return braille(bits);
}
function tui(c, t, out) {
  out.bg = faint(c, t, 0.24); out.fg = lit(c, t, 1, 0.24);
  switch (c.mat) {
    case M.eye: out.ch = c.part ? "─" : "◆"; out.fg = t.ink(c.ink, 1); out.bg = null; break;
    case M.zzz: out.ch = c.part ? "Z" : "z"; out.fg = t.ink(c.ink, c.lum); out.bg = null; break;
    case M.smoke: out.ch = dotted(c, 1.2); out.fg = lit(c, t, 0.6, 0.2); break;
    case M.figure: case M.room: out.bg = null; out.fg = null; if (edged(c)) { out.ch = dotted({ ...c, lums: bright(c) }, 1); out.fg = lit(c, t, 0.7, 0.35); } else if (c.mat === M.room && c.lum > 0.03) { out.ch = c.part === 1 ? "│" : "·"; out.fg = t.ink(c.ink, c.lum); } break;
    case M.beam: out.ch = c.part === 9 ? "┃" : strut(c.zones); break;
    case M.deck: out.ch = c.lum > 0.8 ? "▪" : "━"; out.bg = t.ink(c.ink, 0.3); break;
    case M.star: out.ch = c.lum > 0.8 ? "◆" : "·"; out.fg = lit(c, t, 0.9, 0.15); break;
    case M.moon: out.ch = dotted(c, 1.05); out.fg = lit(c, t, 0.7, 0.45); break;
    case M.cloud: out.ch = dotted(c, 1); out.fg = lit(c, t, 1, 0.35); break;
    case M.edge: out.ch = BOX[c.part]; out.fg = lit(c, t, c.depth === 1 ? 0.9 : 1.5, 0.1); break;
    case M.window: out.ch = c.depth === 1 ? "▫" : PANES[c.part]; break;
    case M.lamp: out.ch = "◆"; break;
    case M.roof: out.ch = c.part ? gable(c.zones) : "━"; break;
    case M.leaf: if (c.lum > 0.085) { out.ch = c.lum > 0.17 ? "▴" : "△"; out.fg = lit(c, t, 1, 0.03); } break;
    case M.ground: out.ch = "─"; out.fg = lit(c, t, 1, 0.1); break;
    case M.water: out.ch = c.lum > 0.3 ? "━" : c.lum > 0.16 ? "─" : hash(c.x, c.y, 6) > 0.75 ? "·" : " "; out.fg = lit(c, t, 1, 0.1); break;
    case M.sign: out.ch = "▪═▪□"[c.y % 4]; out.fg = lit(c, t, 1, 0.1); out.bg = t.ink(c.ink, 0.25); break;
    case M.sky: if (c.x % 4 === 0 && c.y % 2 === 0 && c.lum > 0.1) { out.ch = "·"; out.fg = lit(c, t, 0.9, 0.05); }
  }
}

// ---- DOS: solid blocks and shades, sixteen colours and not one more.
const SHADES = [" ", "░", "▒", "▓", "█"], block = matcher("█▀▄▌▐/\\X"), chunk = matcher("█▀▄▌▐"), PIX = ["■", "▀", "▄", "■", "▄"];
function dos(c, t, out) {
  const { p } = t, wall = t.shade(p.blue, c.depth === 1 ? 0.3 : 0.16);
  switch (c.mat) {
    case M.eye: out.ch = c.part ? "▄" : "■"; out.fg = t.ink(c.ink, 1); out.bg = null; break;
    case M.zzz: out.ch = c.part ? "Z" : "z"; out.fg = t.ink(c.ink, c.lum); out.bg = null; break;
    case M.smoke: out.ch = c.lum > 0.5 ? "▒" : "░"; out.fg = lit(c, t, 0.8, 0.2); break;
    case M.figure: case M.room: out.bg = null; out.fg = null; if (edged(c)) { out.ch = chunk(bright(c)); out.fg = lit(c, t, 0.7, 0.35); } else if (c.mat === M.room && c.lum > 0.03) { out.ch = c.part === 1 ? "▌" : "░"; out.fg = t.shade(p.blue, 0.16); } break;
    case M.beam: out.ch = c.part === 9 ? "▌" : block(c.zones); out.fg = lit(c, t, 1, 0.2); break;
    case M.deck: out.ch = c.lum > 0.8 ? "■" : "▀"; out.fg = c.lum > 0.8 ? t.shade(p.yellow, 1) : lit(c, t, 1, 0.3); out.bg = t.shade(p.orange, 0.45); break;
    case M.star: out.ch = c.lum > 0.75 ? "+" : "·"; out.fg = lit(c, t, 1, 0.2); break;
    case M.moon: if (c.cover < 0.8) out.ch = chunk(c.zones); else { out.ch = halftone(SHADES, c.lum, c.x, c.y); out.bg = t.ink(c.ink, 0.5); } out.fg = t.ink(c.ink, 1); break;
    case M.cloud: out.ch = halftone(SHADES, body(c) * 0.95, c.x, c.y); out.fg = lit(c, t, 0.9, 0.35); break;
    case M.edge: out.bg = wall; out.ch = c.part === EDGE.left ? "▌" : c.part === EDGE.right ? "▐" : "▀"; out.fg = lit(c, t, 1.3, 0.1); break;
    case M.window: out.bg = wall; out.ch = c.depth === 1 ? "·" : PIX[c.part]; out.fg = lit(c, t, 1.1, 0.2); break;
    case M.wall: out.bg = wall; break;
    case M.lamp: out.ch = "■"; out.fg = lit(c, t, 1); break;
    case M.roof: out.ch = c.part ? chunk(c.zones) : "▄"; out.fg = lit(c, t, 0.9, 0.1); break;
    case M.leaf: out.ch = c.lum > 0.17 ? "▒" : "░"; out.fg = c.lum > 0.17 ? t.shade(p.green, 0.3) : t.shade(p.blue, 0.16); break;
    case M.ground: out.ch = "▄"; out.fg = t.shade(p.blue, 0.16); break;
    case M.water: out.ch = c.lum > 0.5 ? "▀" : c.lum > 0.26 ? "▒" : c.lum > 0.12 ? "░" : " "; out.fg = lit(c, t, 0.9, 0.15); out.bg = t.shade(p.blue, 0.16); break;
    case M.sign: out.ch = "█▓█▀"[c.y % 4]; out.fg = lit(c, t, 1, 0.1); break;
    case M.sky: out.ch = halftone(SHADES, clamp((c.lum - 0.1) * 1.1), c.x, c.y); out.fg = t.ink(c.ink, 0.34);
  }
}
const parts = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function sixteen(p) {
  const dim = (c, k) => `#${parts(c).map((v, i) => Math.round(parts(p.darker_background)[i] * (1 - k) + v * k).toString(16).padStart(2, "0")).join("")}`;
  const all = [p.darker_background, p.blue, p.cyan, p.green, p.magenta, p.red, p.orange, p.yellow, p.foreground, p.bright_foreground, dim(p.blue, 0.16), dim(p.blue, 0.3), dim(p.blue, 0.55), dim(p.magenta, 0.3), dim(p.magenta, 0.55), dim(p.orange, 0.45)].map((c) => [c, parts(c)]);
  return (hex) => { const v = parts(hex); let win = all[0][0], least = Infinity; for (const [c, q] of all) { const d = (v[0] - q[0]) ** 2 * 0.9 + (v[1] - q[1]) ** 2 * 1.3 + (v[2] - q[2]) ** 2 * 0.8; if (d < least) { least = d; win = c; } } return win; };
}

// ---- CRT: one phosphor; only what burns (the tower, warm windows, lamps, signs) keeps its colour.
const TUBE = ramp("·•○◉●"), HAZE = ramp("·•○◉", true), wire = matcher("/\\|-=X+"), DOTS = ["▪", "-", "•", "▪", "="];
const warm = (hex) => { const [r, , b] = parts(hex); return r > b + 20; };
function crt(c, t, out) {
  const ink = t.color(c.ink), hot = (c.mat === M.beam || c.mat === M.deck || c.mat === M.lamp || c.mat === M.window || c.mat === M.water) && warm(ink), on = (k, least) => t.shade(hot ? ink : t.p.cyan, least + c.lum * k);
  out.fg = on(0.9, 0.2);
  switch (c.mat) {
    case M.eye: out.ch = c.part ? "-" : "●"; out.fg = t.ink(c.ink, 1); out.bg = null; break;
    case M.zzz: out.ch = c.part ? "Z" : "z"; out.fg = t.ink(c.ink, c.lum); out.bg = null; break;
    case M.smoke: out.ch = c.lum > 0.5 ? "•" : "·"; out.fg = on(0.7, 0.1); break;
    case M.figure: case M.room: out.bg = null; out.fg = null; if (edged(c)) { out.ch = wire(bright(c)); out.fg = t.shade(warm(ink) ? ink : t.p.cyan, 0.35 + c.lum * 0.65); } else if (c.mat === M.room && c.lum > 0.03) { out.ch = "·"; out.fg = on(1, 0.02); } break;
    case M.beam: out.ch = c.part === 9 ? "|" : wire(c.zones); break;
    case M.deck: out.ch = c.lum > 0.8 ? "●" : "="; break;
    case M.star: out.ch = c.lum > 0.8 ? "•" : "·"; out.fg = on(0.9, 0.1); break;
    case M.moon: out.ch = halftone(TUBE, c.lum * Math.min(1, c.cover * 1.15), c.x, c.y); out.fg = on(0.85, 0.28); break;
    case M.cloud: out.ch = halftone(HAZE, body(c) * 1.15, c.x, c.y); out.fg = on(1.1, 0.3); break;
    case M.edge: if (c.part === EDGE.right) { out.fg = null; break; } out.ch = c.part === EDGE.left ? ":" : "-"; out.fg = on(c.depth === 1 ? 0.7 : 1.3, c.depth === 1 ? 0.2 : 0.34); break;
    case M.window: out.ch = c.depth === 1 ? "·" : DOTS[c.part]; out.fg = on(0.8, c.depth === 1 ? 0.25 : 0.42); break;
    case M.lamp: out.ch = "●"; out.fg = on(1, 0); break;
    case M.roof: out.ch = c.part ? wire(c.zones) : "="; out.fg = on(1, 0.3); break;
    case M.leaf: if (c.lum > 0.085) { out.ch = c.lum > 0.17 ? ":" : "·"; out.fg = on(0.9, 0.02); } break;
    case M.ground: out.ch = "-"; out.fg = on(1, 0.05); break;
    case M.water: out.ch = c.lum > 0.5 ? "=" : c.lum > 0.2 ? "-" : hash(c.x, c.y, 6) > 0.75 ? "·" : " "; out.fg = on(0.8, 0.15); break;
    case M.sign: out.ch = "●"; out.fg = t.shade(ink, 1); break;
    case M.sky: if (c.lum > 0.15 && bayer(c.x, c.y) < (c.lum - 0.12) * 1.6) { out.ch = "·"; out.fg = on(1, 0.03); }
  }
}
// The glow is the same ink again, blurred: nothing is written twice.
const tube = (ink, w, h) => `<filter id="far" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation="1.6"/></filter><filter id="close" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation=".45"/></filter><pattern id="scan" width="6" height="1.5" patternUnits="userSpaceOnUse"><rect y=".95" width="6" height=".55" fill="#000000" opacity=".4"/></pattern>${ink}<use href="#ink" filter="url(#far)" opacity=".7"/><use href="#ink" filter="url(#close)" opacity=".7"/><rect width="${w}" height="${h}" fill="url(#scan)"/>`;

// ---- Rogue: a map, not a drawing. One symbol a thing, flat colours, and room around them.
function rogue(c, t, out) {
  const h = hash(c.x, c.y, 4), flat = (k) => t.ink(c.ink, k);
  switch (c.mat) {
    case M.eye: out.ch = c.part ? "-" : "*"; out.fg = t.ink(c.ink, 1); out.bg = null; break;
    case M.zzz: out.ch = c.part ? "Z" : "z"; out.fg = t.ink(c.ink, c.lum); out.bg = null; break;
    case M.smoke: out.ch = "'"; out.fg = flat(0.6); break;
    case M.figure: case M.room: if (edged(c)) { out.ch = c.mat === M.room ? "#" : c.part ? "f" : "@"; out.fg = flat(0.8); } break;
    case M.beam: out.ch = c.part === 9 ? "!" : c.part === 1 ? "x" : c.part === 2 ? "=" : "#"; out.fg = flat(c.part === 1 ? 0.6 : 1); break;
    case M.deck: out.ch = c.lum > 0.8 ? "+" : "="; out.fg = flat(1); break;
    case M.star: out.ch = c.lum > 0.5 ? "*" : "'"; out.fg = flat(0.35 + c.lum * 0.6); break;
    case M.moon: if (c.cover > 0.45) { const k = clamp(Math.floor(c.lum * 3 + bayer(c.x, c.y) - 0.5), 0, 2); out.ch = ",oO"[k]; out.fg = flat([0.45, 0.7, 1][k]); } break;
    case M.cloud: { const k = Math.min(2, Math.floor(body(c) * 3.4 + bayer(c.x, c.y) - 0.7)); if (k >= 0) { out.ch = "'~%"[k]; out.fg = flat([0.3, 0.55, 0.9][k]); } break; }
    // Far off: only where the roofs run. Near: walls, seen from one side so that two houses don't make one.
    case M.edge: if (c.part === EDGE.right || (c.depth === 1 && c.part === EDGE.left)) break; out.ch = c.depth === 1 ? "-" : "#"; out.fg = flat([0, 0.4, 0.5, 0.8][c.depth]); break;
    case M.window: if (c.depth === 1) break; out.ch = h > 0.97 ? "$" : c.part === 1 || c.part === 4 ? "=" : "."; out.fg = flat(c.depth === 2 ? 0.75 : 1); break;
    case M.lamp: out.ch = c.part === 1 ? "!" : h > 0.6 ? "@" : "i"; out.fg = flat(1); break;
    case M.roof: out.ch = "^"; out.fg = flat(0.9); break;
    case M.leaf: if (c.lum > 0.17) { out.ch = h > 0.5 ? "&" : "T"; out.fg = t.shade(t.p.green, 0.5); } else if (h > 0.82) { out.ch = "\""; out.fg = t.shade(t.p.green, 0.25); } break;
    case M.water: if (c.lum > 0.14 || h > 0.8) { out.ch = "~"; out.fg = flat(0.25 + c.lum * 0.7); } break;
    case M.sign: out.ch = "$"; out.fg = flat(1); break;
    case M.ground: if (h > 0.5) { out.ch = h > 0.9 ? "," : "."; out.fg = flat(0.3); }
  }
}

export const PROFILES = {
  ascii: { id: "ascii", cell: ascii }, tui: { id: "tui", cell: tui }, dos: { id: "dos", cell: dos, colors: sixteen },
  crt: { id: "crt", cell: crt, finish: tube }, rogue: { id: "rogue", cell: rogue },
};
export const profileFor = (skin) => (Object.hasOwn(PROFILES, skin ?? "") ? PROFILES[skin] : PROFILES.ascii);

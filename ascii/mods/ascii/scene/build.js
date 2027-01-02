// A scene at one size and in one palette -> what stage.js puts on screen: a still picture
// (base) and small sprites, each a sheet of steps stacked in one SVG. Pure, node-tested.
//
// A scene is { id, pose, compose({ w, h, clear, p }) }, all in cells, and answers
//   subject   { x, y, w, h }: what must be seen whole, inside `clear`
//   paint     function*(g): the still picture; it yields often, so nothing waits for it
//   sprites   { name: { w, h, steps?, soft?, draw(g, step) } }; soft: nothing but glow, kept
//             at a quarter of its size
//   actors    [{ sprite, x, y, period, step?(t), alpha?(t), dx?(t), dy?(t), every? }], back to
//             front; t is the beat (8 a second). They repeat after `period` beats, and
//             change every `every` beats: SLOW unless said, 1 for what goes fast.
// A scene that says `letters` is drawn with characters instead, by the skin (cells.js,
// profiles.js), and moves as the skin does (motion.js): compose({ cols, rows, clear }), in
// cells of 1 x 2, answers subject, paint(samples, p) and the places things happen at. It has
// no actors: plan.moves(t) says what lies over the picture at a beat.
// Such a scene may have layers, which lie over all that moves: { x, y, w, h (cells), steps, rest,
// paint*(samples, p, step), at(t) -> step or null }. rest: its step where nothing moves.
// p: the theme's palette under Omarchy's names. No colour of its own, only mixes of those.
// The scene fills the panel and moves all over it: frames are glass. clear: where none of
// them lies while nothing is enlarged.
import { grid, body, svg } from "./kit.js";
import { canvas, cells, read, picture, calm, SW, SH } from "./cells.js";
import { profileFor } from "./profiles.js";
import { MOTIONS, motionFor, common } from "./motion.js";
import { GAP } from "../base/layout.js";
import { SCENERY } from "../base/inks.js";

// Slow things move every other beat: half the redraws, and nobody can tell.
export const SLOW = 2, BEAT = 125, CELL = 4, MOST = 42000;

// The cell grows on a big panel, so a scene costs about the same everywhere.
export const cellFor = ({ width, height }) => Math.max(CELL, Math.ceil(Math.sqrt((width * height) / MOST) * 2) / 2);

// A character's width, in px: small enough to draw with, large enough to be read.
export const LETTER = 4, MOST_LETTERS = 21000;
export const letterFor = ({ width, height }) => Math.max(LETTER, Math.ceil(Math.sqrt((width * height) / 2 / MOST_LETTERS) * 2) / 2);

// size: the panel's, in px. rects: base/layout.js's for that size, with nothing enlarged.
export function plan(scene, size, rects, p, skin) {
  if (scene.letters) return letters(scene, size, rects, p, skin);
  const cell = cellFor(size), w = Math.ceil(size.width / cell), h = Math.ceil(size.height / cell);
  const { view } = rects;
  const inCells = (r) => { const x = Math.ceil(r.x / cell), y = Math.ceil(r.y / cell); return { x, y, w: Math.floor((r.x + r.w) / cell) - x, h: Math.floor((r.y + r.h) / cell) - y }; };
  const x = view.x - GAP, y = view.y - GAP; // with the gaps around it, to the pixel
  const clip = { x: x / cell, y: y / cell, w: (size.width - x) / cell, h: (view.h + 2 * GAP) / cell };
  const parts = scene.compose({ w, h, clear: inCells(view), p });
  return { scene, cell, w, h, clip, p, pose: scene.pose, ...parts };
}

// The same, in letters. Its unit is the sample, so everything after this holds for both.
function letters(scene, size, { view }, p, skin) {
  const wide = letterFor(size), high = wide * 2, cols = Math.ceil(size.width / wide), rows = Math.ceil(size.height / high), cell = wide / SW;
  const x = Math.ceil(view.x / wide), y = Math.ceil(view.y / high), clear = { x, y, w: Math.floor((view.x + view.w) / wide) - x, h: Math.floor((view.y + view.h) / high) - y };
  const left = view.x - GAP, top = view.y - GAP, clip = { x: left / cell, y: top / cell, w: (size.width - left) / cell, h: (view.h + 2 * GAP) / cell };
  const profile = profileFor(skin), parts = scene.compose({ cols, rows, clear }), x0 = Math.ceil(left / wide), y0 = Math.ceil(top / high);
  const open = { x: x0, y: y0, w: Math.floor(size.width / wide) - x0, h: Math.floor((top + view.h + 2 * GAP) / high) - y0 };
  const motion = motionFor(profile.id, { p, cols, rows, places: parts.places, view: open });
  const layers = Object.entries(parts.layers ?? {});
  // Seen alone, all of it is in the clear. Else a layer is calm, and what of it stands in the
  // clear is laid over that: dx, dy say where the whole would be.
  const alone = left <= 0 && top <= 0 && view.h + 2 * GAP >= size.height, seen = new Map(layers.map(([pic, l]) => {
    const whole = { pic, x: l.x, y: l.y, w: l.w, h: l.h, quiet: 0, dx: 0, dy: 0, a: 1 }, part = common(l, open);
    if (alone) return [pic, [whole]];
    return [pic, [{ ...whole, quiet: l.steps }, ...(part.w && part.h ? [{ ...whole, ...part, dx: l.x - part.x, dy: l.y - part.y }] : [])]];
  }));
  const over = (t) => layers.flatMap(([pic, l]) => { const step = l.at(t); return step === null ? [] : seen.get(pic).map(({ quiet, ...i }) => ({ ...i, step: step + quiet })); });
  return { scene, cell, w: cols * SW, h: rows * SH, cols, rows, clip, pose: 0, p, profile, actors: [], ...parts, wide, high, moves: (t) => [...motion.at(t), ...over(t)],
    // Each in two tones, one under the other: as it is, and calm for where text may lie over it.
    sprites: { alt: { w: clip.w, h: clip.h, again: true }, ...Object.fromEntries(Object.entries(motion.sprites).map(([name, s]) => [name, { w: s.w * SW, h: s.h * SH, steps: s.steps.length * 2, cells: s }])), ...Object.fromEntries(layers.map(([name, l]) => [name, { w: l.w * SW, h: l.h * SH, steps: l.steps * (alone ? 1 : 2), layer: l }])) } };
}
// A layer's steps, one under the other: only the cells it has something in, and nothing shows
// through those.
function* layered(l, p, profile) {
  const list = [], ground = p.darker_background;
  for (let step = 0; step < l.steps; step++) {
    const s = canvas(l.w, l.h, l.x, l.y), full = new Set();
    yield* l.paint(s, p, step);
    const seen = yield* read(s, profile, p), drawn = new Map(seen.list.map((c) => [c[1] * l.w + c[0], c]));
    yield* cells(s, (c) => { if (c.mat) full.add(c.y * l.w + c.x); });
    for (const i of full) { const [x, y, ch, fg, bg] = drawn.get(i) ?? [i % l.w, Math.floor(i / l.w), " ", null, null]; list.push([x, y + step * l.h, ch, fg, bg ?? ground]); }
    yield;
  }
  return { ground, list, cols: l.w, rows: l.h * l.steps };
}
// What lies under text is kept calm; what stands in the clear has all its light.
function* typed(plan, still) {
  const { p, cols, rows, profile, clip: o } = plan, s = canvas(cols, rows);
  yield* plan.paint(s, p);
  if (still) for (const l of Object.values(plan.layers ?? {})) if (l.rest !== null) yield* l.paint(s, p, l.rest);
  const alt = still ? null : MOTIONS[profile.id].alt, seen = yield* read(s, profile, p, alt), x = Math.floor(o.x / SW), y = Math.floor(o.y / SH);
  const tone = calm(p.darker_background, p.foreground, SCENERY), part = { x, y, w: Math.ceil((o.x + o.w) / SW) - x, h: Math.ceil((o.y + o.h) / SH) - y }, sheets = {};
  const back = yield* picture(seen, profile, { tone, rich: false });
  const front = yield* picture(seen, profile, { part });
  if (!still) {
    sheets.alt = svg(o, plan.cell, yield* picture(seen.alt ?? seen, profile, { part }));
    const few = profile.colors?.(p) ?? ((c) => c);
    for (const [name, { cells: c, layer, w, h, steps }] of Object.entries(plan.sprites)) {
      if (layer) {
        const all = yield* layered(layer, p, profile), high = layer.h * layer.steps;
        if (steps > layer.steps) { all.list.push(...all.list.map(([x, y, ch, fg, bg]) => [x, y + high, ch, fg && tone(fg), tone(bg)])); all.rows *= 2; }
        sheets[name] = svg({ x: 0, y: 0, w, h: h * steps }, plan.cell, yield* picture(all, profile, { bare: true, rich: false })); continue;
      }
      if (!c) continue;
      const list = [0, 1].flatMap((quiet) => c.steps.flatMap((one, i) => one.map(([cx, cy, ch, fg, bg]) => { const on = (hex) => hex && (quiet ? tone(few(hex)) : few(hex)); return [cx, cy + (i + quiet * c.steps.length) * c.h, ch, on(fg), on(bg) ?? null]; })));
      sheets[name] = svg({ x: 0, y: 0, w, h: h * steps }, plan.cell, yield* picture({ ground: p.darker_background, list, cols: c.w, rows: c.h * steps }, profile, { rich: false, bare: true }));
    }
  }
  return { back: svg({ x: 0, y: 0, w: plan.w, h: plan.h }, plan.cell * BACK, back), front: svg(o, plan.cell, front), sheets };
}

// What an actor looks like at a beat.
export function look(a, plan, t) {
  const sprite = plan.sprites[a.sprite], at = t - (t % (a.every ?? SLOW)), u = at % a.period;
  return { step: a.step ? a.step(u) % (sprite.steps ?? 1) : 0, alpha: a.alpha ? Math.round(a.alpha(u) * 20) / 20 : 1, x: a.x + (a.dx?.(u) ?? 0), y: a.y + (a.dy?.(u) ?? 0) };
}

// What moves at beat t: items of motion.js for a scene in letters, else its actors' looks.
export const looks = (plan, t) => (plan.moves ? plan.moves(t ?? 0) : plan.actors.map((a) => look(a, plan, t ?? plan.pose)));

function* steps(sprite) {
  const all = [];
  for (let s = 0; s < (sprite.steps ?? 1); s++) { const g = grid(sprite.w, sprite.h); sprite.draw(g, s); all.push(yield* body(g)); yield; }
  return all;
}
// Ids of gradients are unique in a grid only.
const own = (text, tag) => text.replace(/id="([wg]\d+)"/g, `id="$1${tag}"`).replace(/url\(#([wg]\d+)\)/g, `url(#$1${tag})`);

// -> { back, front, sheets: { name: text } }. The picture comes twice: whole but small, for
// what is seen through the frames (soft, it also leaves text alone), and sharp in the clear. Herdr
// keeps the memory of a picture it no longer shows, so a large sharp one costs at every
// change of theme. still: the actors are part of the picture, as they are
// at the scene's pose, and there is no sheet at all.
const BACK = 0.4;
export const SOFT = 0.25;
export function* build(plan, { still = false } = {}) {
  if (plan.scene.letters) return yield* typed(plan, still);
  const { w, h, cell, clip: o } = plan, g = grid(w, h), drawn = {}, sheets = {};
  yield* plan.paint(g);
  let base = yield* body(g);
  for (const [name, sprite] of Object.entries(plan.sprites)) {
    drawn[name] = yield* steps(sprite);
    const clip = (inner, k) => `<svg y="${k * sprite.h}" width="${sprite.w}" height="${sprite.h}" overflow="hidden">${own(inner, `s${k}`)}</svg>`;
    if (!still) sheets[name] = svg({ x: 0, y: 0, w: sprite.w, h: sprite.h * drawn[name].length }, cell * (sprite.soft ? SOFT : 1), drawn[name].map(clip).join(""));
  }
  if (still) {
    plan.actors.forEach((a, i) => {
      const s = look(a, plan, plan.pose), sprite = plan.sprites[a.sprite];
      if (s.alpha > 0) base += `<svg x="${s.x}" y="${s.y}" width="${sprite.w}" height="${sprite.h}" overflow="hidden"><g opacity="${s.alpha}">${own(drawn[a.sprite][s.step], `a${i}`)}</g></svg>`;
    });
  }
  // As for letters: what lies under text is kept calm.
  const tone = calm(plan.p.background, plan.p.foreground, SCENERY);
  return { back: svg({ x: 0, y: 0, w, h }, cell * BACK, base.replace(/#[0-9a-f]{6}\b/g, tone)), front: svg(o, cell, base), sheets };
}

// A scene at one size and in one palette -> what stage.js puts on screen: a still picture
// (base) and small sprites, each a sheet of steps stacked in one SVG. Pure, node-tested.
//
// A scene is { id, pose, compose({ w, h, clear, open, p, still }) }, all in cells, and answers
//   subject   { x, y, w, h }, inside `clear`
//   paint     function*(g): the still picture; it yields often, so nothing waits for it
//   sprites   { name: { w, h, steps?, draw(g, step) } }
//   actors    [{ sprite, x, y, period, step?(t), alpha?(t), dx?(t), dy?(t), every? }], back to
//             front; t is the beat (8 a second). They repeat after `period` beats, and
//             change every `every` beats: SLOW unless said, 1 for what goes fast.
// p: the theme's palette under Omarchy's names. No colour of its own, only mixes of those.
// open: where no frame ever covers the scene. Nothing moves outside it.
import { grid, body, svg } from "./kit.js";

// Slow things move every other beat: half the redraws, and nobody can tell.
export const SLOW = 2, BEAT = 125, CELL = 4, MOST = 42000;

// The cell grows on a big panel, so a scene costs about the same everywhere.
export const cellFor = ({ width, height }) => Math.max(CELL, Math.ceil(Math.sqrt((width * height) / MOST) * 2) / 2);

// size: the panel's, in px. rects: env/layout.js's for that size, with nothing enlarged.
export function plan(scene, size, rects, p) {
  const cell = cellFor(size), w = Math.ceil(size.width / cell), h = Math.ceil(size.height / cell);
  const { clear, list, head, detail } = rects;
  const inCells = (r) => { const x = Math.ceil(r.x / cell), y = Math.ceil(r.y / cell); return { x, y, w: Math.floor((r.x + r.w) / cell) - x, h: Math.floor((r.y + r.h) / cell) - y }; };
  const x = list.x + list.w, y = head.y + head.h, bottom = detail ? detail.y : rects.keys.y;
  const open = inCells({ x, y, w: size.width - x, h: bottom - y });
  const clip = { x: x / cell, y: y / cell, w: (size.width - x) / cell, h: (bottom - y) / cell }; // open, to the pixel
  const parts = scene.compose({ w, h, clear: inCells(clear), open, p });
  return { scene, cell, w, h, open, clip, pose: scene.pose, ...parts };
}

// What an actor looks like at a beat.
export function look(a, plan, t) {
  const sprite = plan.sprites[a.sprite], at = t - (t % (a.every ?? SLOW)), u = at % a.period;
  return { step: a.step ? a.step(u) % (sprite.steps ?? 1) : 0, alpha: a.alpha ? Math.round(a.alpha(u) * 20) / 20 : 1, x: a.x + (a.dx?.(u) ?? 0), y: a.y + (a.dy?.(u) ?? 0) };
}

function* steps(sprite) {
  const all = [];
  for (let s = 0; s < (sprite.steps ?? 1); s++) { const g = grid(sprite.w, sprite.h); sprite.draw(g, s); all.push(yield* body(g)); yield; }
  return all;
}
// Ids of gradients are unique in a grid only.
const own = (text, tag) => text.replace(/id="([wg]\d+)"/g, `id="$1${tag}"`).replace(/url\(#([wg]\d+)\)/g, `url(#$1${tag})`);

// -> { back, front, sheets: { name: text } }. The picture comes twice: whole but small, for
// what is seen through the frames and between them, and sharp where it is in the open. Herdr
// keeps the memory of a picture it no longer shows, so a large sharp one costs at every
// change of theme. still: the actors are part of the picture, as they are
// at the scene's pose, and there is no sheet at all.
const BACK = 0.4;
export function* build(plan, { still = false } = {}) {
  const { w, h, cell, clip: o } = plan, g = grid(w, h), drawn = {}, sheets = {};
  yield* plan.paint(g);
  let base = yield* body(g);
  for (const [name, sprite] of Object.entries(plan.sprites)) {
    drawn[name] = yield* steps(sprite);
    const clip = (inner, k) => `<svg y="${k * sprite.h}" width="${sprite.w}" height="${sprite.h}" overflow="hidden">${own(inner, `s${k}`)}</svg>`;
    if (!still) sheets[name] = svg({ x: 0, y: 0, w: sprite.w, h: sprite.h * drawn[name].length }, cell, drawn[name].map(clip).join(""));
  }
  if (still) {
    base += `<svg x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" viewBox="${o.x} ${o.y} ${o.w} ${o.h}" overflow="hidden">`;
    plan.actors.forEach((a, i) => {
      const s = look(a, plan, plan.pose), sprite = plan.sprites[a.sprite];
      if (s.alpha > 0) base += `<svg x="${s.x}" y="${s.y}" width="${sprite.w}" height="${sprite.h}" overflow="hidden"><g opacity="${s.alpha}">${own(drawn[a.sprite][s.step], `a${i}`)}</g></svg>`;
    });
    base += "</svg>";
  }
  return { back: svg({ x: 0, y: 0, w, h }, cell * BACK, base), front: svg(o, cell, base), sheets };
}

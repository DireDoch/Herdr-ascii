// The scene on screen: a view of its own under the Git environment, so a beat redraws this
// and never the dashboard. It asks `feed()` what to show: null when nobody can see it, else
// { scene, size, rects, palette, skin, still }.
//
// Pictures are made by Node (draw.mjs), or here a few milliseconds at a time where there is
// none, and written next to the mod (writing inside it would reload it), in one of a few
// folders, the one left alone the longest. The scene on screen stays until the next one is
// ready under it. Once a scene in letters is up, its other skins are drawn too: what was on
// screen before comes back in the very frame that asks for it. Herdr keeps the memory of
// every picture it has read, so a folder for each skin and one more is also what costs the
// least. See docs/design/animation-benchmark.md.
import { View, div, image } from "gpui-kit";
import { appHome, exec, readTextFile, writeTextFile } from "herdr";
import { BEAT, plan, look, build } from "./build.js";
import { PROFILES } from "./profiles.js";
import { picked } from "../skins.js";

const FOLDER = "mods/ascii-scene", SETS = ["a", "b", "c", "d", "e", "f"], VERSION = 4; // VERSION: up when kit.js or a scene draws differently
const SLICE = 7, REST = 5, SETTLE = 350, LOAD = 450, DEAD = 2500, NODE = 2500; // ms: work, pause, how long a new size must hold, and for Herdr to read pictures

// Shared by every copy of the view: one clock, and what is on screen. on, next: { key, plan,
// still, set }; next is already drawn, under `on`. job: the preparation under way. A view that
// closes takes its work with it, without a word: a job not heard of for DEAD ms is over.
// used: the folders, the last one shown or drawn at the end. made: key -> what has been on
// screen and whose pictures are still there. drawing: since when Node writes, 0 if it doesn't.
const now = { on: null, next: null, job: null, beat: null, rev: 0, used: [...SETS], made: new Map(), drawing: 0 };

const textHash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const keyOf = (f) => [VERSION, f.scene.id, Math.round(f.size.width), Math.round(f.size.height), textHash(JSON.stringify(f.palette)), f.scene.letters ? f.skin : f.still ? "still" : "live"].join(" ");
const sameSize = (f) => now.on && now.on.width === f.size.width && now.on.height === f.size.height;
const pathOf = (name) => `${appHome()}/${FOLDER}/${name}`;

async function put(name, text) {
  for (let tries = 0; ; tries++) {
    const old = await readTextFile(pathOf(name));
    if (old === text) return;
    try { return await writeTextFile(pathOf(name), text, old); } catch (e) { if (tries > 1) throw e; }
  }
}

const touch = (set) => { now.used = [...now.used.filter((s) => s !== set), set]; };
// The folder to draw in next; what it held is gone.
function take() {
  const set = now.used.find((s) => s !== now.on?.set && s !== now.next?.set);
  touch(set);
  for (const [key, e] of now.made) if (e.set === set) now.made.delete(key);
  return set;
}
const held = async () => new Map((await Promise.all(SETS.map(async (s) => [await readTextFile(pathOf(`${s}/key.txt`)), s]))).filter(([key]) => key));
// One Node at a time: two could write the same folder. -> was it drawn?
async function draw(cx, f, jobs) {
  while (Date.now() - now.drawing < NODE) await cx.sleep(20);
  now.drawing = Date.now();
  const ask = { folder: pathOf(""), scene: f.scene.id, size: f.size, rects: f.rects, palette: f.palette, still: f.still, jobs };
  try { return (await exec("node", [`${appHome()}/mods/ascii/scene/draw.mjs`, JSON.stringify(ask)], { timeout: NODE })).code === 0; } catch { return false; } finally { now.drawing = 0; }
}

export default class Stage extends View {
  init({ feed }, cx) {
    this.feed = feed; this.seen = null; this.asked = null; this.since = 0; this.failed = null;
    cx.timer.every(BEAT, (cx) => this.tick(cx));
    cx.spawn(async (cx) => { for (;;) { await picked(); if (this.gone) return; this.tick(cx, true); } });
  }
  close() { this.gone = true; if (now.job?.view === this) { now.job = null; now.next = null; } }

  // Seen before: back at once.
  recall(f, key) {
    const old = now.made.get(key);
    if (!old || now.on === old) return;
    now.on = old; now.next = null; now.job = null; now.beat ??= old.plan.pose; now.rev++;
    this.looks = old.still ? [] : old.plan.actors.map((a) => look(a, old.plan, now.beat));
    touch(old.set);
  }

  // extra: between two beats, because the look just changed.
  tick(cx, extra = false) {
    const f = this.feed(extra);
    if (!f) return;
    const key = keyOf(f);
    this.recall(f, key);
    if (key !== this.asked) { this.asked = key; this.since = Date.now(); }
    if (key !== now.on?.key && key !== this.failed && !(now.job && Date.now() - now.job.at < DEAD) && Date.now() - this.since >= (now.on && !sameSize(f) ? SETTLE : 0)) this.prepare(cx, key, f);
    if (now.on && !f.still && !extra) now.beat++;
    this.size = f.size;
    this.looks = now.on && !now.on.still ? now.on.plan.actors.map((a) => look(a, now.on.plan, now.beat)) : [];
    const seen = `${now.rev} ${f.size.width} ${f.size.height} ${this.looks.map((l) => `${l.alpha},${l.step},${l.alpha ? l.x : 0},${l.alpha ? l.y : 0}`).join(" ")}`;
    if (seen !== this.seen) { this.seen = seen; cx.notify(); }
  }

  // If it can't be made, plain ground.
  prepare(cx, key, f) {
    const job = (now.job = { view: this, at: Date.now() }), mine = () => now.job === job && Boolean((job.at = Date.now())), wanted = () => mine() && this.asked === key;
    now.next = null;
    cx.spawn(async (cx) => {
      try {
        const next = plan(f.scene, f.size, f.rects, f.palette, f.skin), names = f.still ? [] : Object.keys(next.sprites);
        let set = (await held()).get(key);
        if (!mine()) return;
        if (!set) {
          set = take();
          const quick = await draw(cx, f, [{ set, key, skin: f.skin }]);
          if (!mine()) return;
          if (!quick && !(await this.slowly(cx, next, names, f, key, set, mine, wanted))) return;
        }
        if (!mine()) return;
        next.files = Object.fromEntries(names.map((n, i) => [n, `${FOLDER}/${set}/${i}.svg`]));
        touch(set);
        now.next = { key, plan: next, still: f.still, set, width: f.size.width, height: f.size.height }; now.rev++;
        await cx.sleep(LOAD);
        if (!mine()) return;
        now.beat ??= next.pose;
        now.on = now.next; now.next = null; now.rev++;
        now.made.set(key, now.on);
        if (f.scene.letters) await this.ahead(cx, f, mine);
      } catch (e) {
        if (!mine()) return;
        this.failed = key; now.on = now.next = null; now.rev++;
        console.warn(`scene ${f.scene.id}: ${e?.message ?? e}`);
      } finally { if (mine()) now.job = null; }
    });
  }

  // The other skins, before they are asked for.
  async ahead(cx, f, mine) {
    const there = await held(), missing = Object.keys(PROFILES).map((skin) => ({ skin, key: keyOf({ ...f, skin }) })).filter((j) => !there.has(j.key));
    if (!mine() || !missing.length) return;
    for (const [key, set] of there) if (Object.keys(PROFILES).some((skin) => keyOf({ ...f, skin }) === key)) touch(set); // not those
    await draw(cx, f, missing.map((j) => ({ ...j, set: take() })));
  }

  // Without Node.
  async slowly(cx, next, names, f, key, set, mine, wanted) {
    const work = build(next, { still: f.still });
    let s, start = Date.now();
    while (!(s = work.next()).done) if (Date.now() - start > SLICE) { await cx.sleep(REST); if (!wanted()) return false; start = Date.now(); }
    const files = [["back", s.value.back], ["front", s.value.front], ...names.map((n, i) => [i, s.value.sheets[n]])];
    await exec("mkdir", ["-p", pathOf(set)]);
    if (!wanted()) return false;
    await put(`${set}/key.txt`, "");
    for (const [name, text] of files) { if (!mine()) return false; await put(`${set}/${name}.svg`, text); }
    if (!mine()) return false;
    await put(`${set}/key.txt`, key);
    return mine();
  }

  // Stretched to cover the panel while the scene of its new size is on its way.
  // only: one of its two pictures.
  picture({ plan: p, still, set }, looks, only = null) {
    const k = this.size ? Math.max(this.size.width / (p.w * p.cell), this.size.height / (p.h * p.cell), 1) : 1;
    const cell = p.cell * (k > 1.02 ? k : 1), c = p.clip;
    const actor = (a, l) => {
      const s = p.sprites[a.sprite], w = s.w * cell, h = s.h * cell, x = l.x * cell, y = l.y * cell, file = p.files[a.sprite];
      if (!s.steps) return image(file).absolute().left(x).top(y).w(w).h(h).opacity(l.alpha);
      return div().absolute().left(x).top(y).w(w).h(h).overflow_hidden().opacity(l.alpha).child(image(file).absolute().left(0).top(-l.step * h).w(w).h(h * s.steps));
    };
    return div().absolute().inset_0().overflow_hidden()
      .children(only === "front" ? [] : [image(`${FOLDER}/${set}/back.svg`).absolute().left(0).top(0).w(p.w * cell).h(p.h * cell)])
      .children(only === "back" ? [] : [image(`${FOLDER}/${set}/front.svg`).absolute().left(c.x * cell).top(c.y * cell).w(c.w * cell).h(c.h * cell)])
      .children(still ? [] : p.actors.flatMap((a, i) => (looks[i]?.alpha > 0 ? [actor(a, looks[i])] : [])));
  }

  render() {
    // The sharp part of what doesn't move goes over the old scene: it shows the moment Herdr
    // has read it. The rest waits under it.
    const { on, next } = now, over = on && next && !next.plan.actors.length;
    const moving = on && this.looks?.length === on.plan.actors.length ? this.looks : [];
    return div().absolute().inset_0().overflow_hidden()
      .children(next ? [this.picture(next, next.plan.actors.map((a) => look(a, next.plan, now.beat ?? next.plan.pose)), over ? "back" : null)] : [])
      .children(on ? [this.picture(on, moving)] : [])
      .children(over ? [this.picture(next, [], "front")] : []);
  }
}

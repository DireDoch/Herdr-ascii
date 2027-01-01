// The scene on screen: a view of its own under the Git environment, so a beat redraws this
// and never the dashboard. It asks `feed()` what to show: null when nobody can see it, else
// { scene, size, rects, palette, skin, still }.
//
// Pictures are prepared off render, a few milliseconds at a time, then written next to the
// mod (writing inside it would reload it), in one of a few folders, the one left alone the
// longest: the scene on screen stays until the next one is ready under it, and going back to
// a skin, a theme or a size finds its pictures made. Herdr keeps the memory of every picture
// it has read, so a folder for each skin and one more is also what costs the least. See docs/design/animation-benchmark.md.
import { View, div, image } from "gpui-kit";
import { appHome, exec, readTextFile, writeTextFile } from "herdr";
import { BEAT, plan, look, build } from "./build.js";

const FOLDER = "mods/ascii-scene", SETS = ["a", "b", "c", "d", "e", "f"], VERSION = 4; // VERSION: up when kit.js or a scene draws differently
const SLICE = 7, REST = 5, SETTLE = 350, LOAD = 450, DEAD = 2500; // ms: work, pause, how long a new size must hold, and for Herdr to read pictures

// Shared by every copy of the view: one clock, and what is on screen. on, next: { key, plan,
// still, set }; next is already drawn, under `on`. job: the preparation under way. A view that
// closes takes its work with it, without a word: a job not heard of for DEAD ms is over.
// used: the folders, the last one shown at the end.
const now = { on: null, next: null, job: null, beat: null, rev: 0, used: [...SETS] };

const textHash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const keyOf = (f) => [VERSION, f.scene.id, Math.round(f.size.width), Math.round(f.size.height), textHash(JSON.stringify(f.palette)), f.scene.letters ? f.skin : f.still ? "still" : "live"].join(" ");
const pathOf = (name) => `${appHome()}/${FOLDER}/${name}`;

async function put(name, text) {
  for (let tries = 0; ; tries++) {
    const old = await readTextFile(pathOf(name));
    if (old === text) return;
    try { return await writeTextFile(pathOf(name), text, old); } catch (e) { if (tries > 1) throw e; }
  }
}

export default class Stage extends View {
  init({ feed }, cx) {
    this.feed = feed; this.seen = null; this.asked = null; this.since = 0; this.failed = null;
    cx.timer.every(BEAT, (cx) => this.tick(cx));
  }
  close() { this.gone = true; if (now.job?.view === this) { now.job = null; now.next = null; } }

  tick(cx) {
    const f = this.feed();
    if (!f) return;
    const key = keyOf(f);
    if (key !== this.asked) { this.asked = key; this.since = Date.now(); }
    if (key !== now.on?.key && key !== this.failed && !(now.job && Date.now() - now.job.at < DEAD) && Date.now() - this.since >= (now.on ? SETTLE : 0)) this.prepare(cx, key, f);
    if (now.on && !f.still) now.beat++;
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
        let set = null;
        for (const s of SETS) if (!set && (await readTextFile(pathOf(`${s}/key.txt`))) === key && (await readTextFile(pathOf(`${s}/front.svg`)))) set = s;
        if (!set) {
          set = now.used.find((s) => s !== now.on?.set);
          const work = build(next, { still: f.still });
          let s, start = Date.now();
          while (!(s = work.next()).done) if (Date.now() - start > SLICE) { await cx.sleep(REST); if (!wanted()) return; start = Date.now(); }
          const files = [["back", s.value.back], ["front", s.value.front], ...names.map((n, i) => [i, s.value.sheets[n]])];
          await exec("mkdir", ["-p", pathOf(set)]);
          if (!wanted()) return;
          await put(`${set}/key.txt`, "");
          for (const [name, text] of files) { if (!mine()) return; await put(`${set}/${name}.svg`, text); }
          if (!mine()) return;
          await put(`${set}/key.txt`, key);
        }
        if (!mine()) return;
        next.files = Object.fromEntries(names.map((n, i) => [n, `${FOLDER}/${set}/${i}.svg`]));
        now.used = [...now.used.filter((s) => s !== set), set];
        now.next = { key, plan: next, still: f.still, set }; now.rev++;
        await cx.sleep(LOAD);
        if (!mine()) return;
        now.beat ??= next.pose;
        now.on = now.next; now.next = null; now.rev++;
      } catch (e) {
        if (!mine()) return;
        this.failed = key; now.on = now.next = null; now.rev++;
        console.warn(`scene ${f.scene.id}: ${e?.message ?? e}`);
      } finally { if (mine()) now.job = null; }
    });
  }

  // Stretched to cover the panel while the scene of its new size is on its way.
  picture({ plan: p, still, set }, looks) {
    const k = this.size ? Math.max(this.size.width / (p.w * p.cell), this.size.height / (p.h * p.cell), 1) : 1;
    const cell = p.cell * (k > 1.02 ? k : 1), c = p.clip;
    const actor = (a, l) => {
      const s = p.sprites[a.sprite], w = s.w * cell, h = s.h * cell, x = l.x * cell, y = l.y * cell, file = p.files[a.sprite];
      if (!s.steps) return image(file).absolute().left(x).top(y).w(w).h(h).opacity(l.alpha);
      return div().absolute().left(x).top(y).w(w).h(h).overflow_hidden().opacity(l.alpha).child(image(file).absolute().left(0).top(-l.step * h).w(w).h(h * s.steps));
    };
    return div().absolute().inset_0().overflow_hidden()
      .child(image(`${FOLDER}/${set}/back.svg`).absolute().left(0).top(0).w(p.w * cell).h(p.h * cell))
      .child(image(`${FOLDER}/${set}/front.svg`).absolute().left(c.x * cell).top(c.y * cell).w(c.w * cell).h(c.h * cell))
      .children(still ? [] : p.actors.flatMap((a, i) => (looks[i]?.alpha > 0 ? [actor(a, looks[i])] : [])));
  }

  render() {
    const { on, next } = now, moving = on && this.looks?.length === on.plan.actors.length ? this.looks : [];
    return div().absolute().inset_0().overflow_hidden()
      .children(next ? [this.picture(next, next.plan.actors.map((a) => look(a, next.plan, now.beat ?? next.plan.pose)))] : [])
      .children(on ? [this.picture(on, moving)] : []);
  }
}

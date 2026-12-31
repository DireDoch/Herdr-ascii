// The scene on screen: a view of its own under the Git environment, so a beat redraws this
// and never the dashboard. It asks `feed()` what to show: null when nobody can see it, else
// { scene, size, rects, palette, still, covered }.
//
// Pictures are prepared off render, a few milliseconds at a time, then written next to the
// mod (writing inside it would reload it) under the same names for every scene, so Herdr
// replaces them instead of piling them up. See docs/design/animation-benchmark.md.
import { View, div, image } from "gpui-kit";
import { appHome, exec, readTextFile, writeTextFile } from "herdr";
import { BEAT, plan, look, build } from "./build.js";

const FOLDER = "mods/ascii-scene", VERSION = 2; // VERSION: up when kit.js or a scene draws differently
const SLICE = 7, REST = 5, SETTLE = 350; // ms: work, pause, and how long a new size must hold

// Shared by every copy of the view: one set of pictures, one clock. Only the one in sight
// works on them.
const now = { key: null, plan: null, still: false, busy: false, beat: null, rev: 0 };

const textHash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const keyOf = (f) => [VERSION, f.scene.id, Math.round(f.size.width), Math.round(f.size.height), textHash(JSON.stringify(f.palette)), f.still ? "still" : "live"].join(" ");

async function put(name, text) {
  const path = `${appHome()}/${FOLDER}/${name}`;
  for (let tries = 0; ; tries++) {
    const old = await readTextFile(path);
    if (old === text) return;
    try { return await writeTextFile(path, text, old); } catch (e) { if (tries > 1) throw e; }
  }
}

export default class Stage extends View {
  init({ feed }, cx) {
    this.feed = feed; this.seen = null; this.asked = null; this.since = 0; this.failed = null;
    cx.timer.every(BEAT, (cx) => this.tick(cx));
  }
  close() { this.gone = true; }

  tick(cx) {
    const f = this.feed();
    if (!f) return;
    const key = keyOf(f);
    if (key !== this.asked) { this.asked = key; this.since = Date.now(); }
    if (key !== now.key && key !== this.failed && !now.busy && Date.now() - this.since >= (now.key ? SETTLE : 0)) this.prepare(cx, key, f);
    if (now.plan && !now.still && !f.covered && now.key === key) now.beat++;
    this.looks = now.plan && !now.still ? now.plan.actors.map((a) => look(a, now.plan, now.beat)) : [];
    const seen = `${now.rev} ${this.looks.map((l) => `${l.alpha},${l.step},${l.alpha ? l.x : 0},${l.alpha ? l.y : 0}`).join(" ")}`;
    if (seen !== this.seen) { this.seen = seen; cx.notify(); }
  }

  // The old scene stays until the new one is ready; if it can't be made, plain ground.
  prepare(cx, key, f) {
    now.busy = true;
    const wanted = () => !this.gone && this.asked === key;
    cx.spawn(async (cx) => {
      try {
        const next = plan(f.scene, f.size, f.rects, f.palette), names = f.still ? [] : Object.keys(next.sprites);
        next.files = Object.fromEntries(names.map((n, i) => [n, `${FOLDER}/${i}.svg`]));
        const there = async (name) => await readTextFile(`${appHome()}/${FOLDER}/${name}`);
        if ((await there("key.txt")) !== key || !(await there("front.svg"))) {
          const work = build(next, { still: f.still });
          let s, start = Date.now();
          while (!(s = work.next()).done) if (Date.now() - start > SLICE) { await cx.sleep(REST); if (!wanted()) return; start = Date.now(); }
          await exec("mkdir", ["-p", `${appHome()}/${FOLDER}`]);
          if (!wanted()) return;
          now.plan = null; now.rev++; // nothing moves over a picture that is being replaced
          await put("key.txt", "");
          await put("back.svg", s.value.back); await put("front.svg", s.value.front);
          for (const [i, n] of names.entries()) await put(`${i}.svg`, s.value.sheets[n]);
          await put("key.txt", key);
          await cx.sleep(250); // Herdr sees the files change
        }
        now.beat ??= next.pose;
        Object.assign(now, { key, plan: next, still: f.still }); now.rev++;
      } catch (e) {
        this.failed = key; Object.assign(now, { key: null, plan: null }); now.rev++;
        console.warn(`scene ${f.scene.id}: ${e?.message ?? e}`);
      } finally { now.busy = false; }
    });
  }

  render() {
    const p = now.plan ?? this.last;
    this.last = p;
    if (!p || this.failed === this.asked) return div();
    const { cell, clip: open } = p, looks = now.plan ? this.looks ?? [] : [];
    const actor = (a, l) => {
      const s = p.sprites[a.sprite], w = s.w * cell, h = s.h * cell, x = (l.x - open.x) * cell, y = (l.y - open.y) * cell, file = p.files[a.sprite];
      if (!s.steps) return image(file).absolute().left(x).top(y).w(w).h(h).opacity(l.alpha);
      return div().absolute().left(x).top(y).w(w).h(h).overflow_hidden().opacity(l.alpha).child(image(file).absolute().left(0).top(-l.step * h).w(w).h(h * s.steps));
    };
    return div().absolute().inset_0().overflow_hidden()
      .child(image(`${FOLDER}/back.svg`).absolute().left(0).top(0).w(p.w * cell).h(p.h * cell))
      .child(div().absolute().left(open.x * cell).top(open.y * cell).w(open.w * cell).h(open.h * cell).overflow_hidden()
        .child(image(`${FOLDER}/front.svg`).absolute().inset_0().size_full())
        .children(looks.length === p.actors.length ? p.actors.flatMap((a, i) => (looks[i].alpha > 0 ? [actor(a, looks[i])] : [])) : []));
  }
}

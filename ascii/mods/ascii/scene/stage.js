// The scene on screen: a view of its own under a big panel (scene/scenery.js), so a beat redraws this
// and never the panel. It asks `feed()` what to show: null when nobody can see it, else
// { scene, size, rects, palette, skin, still, veil, hidden } (store.js, wanted). veil: a colour
// laid over the scene, or nothing; hidden: nothing drawn, and the clock waits.
//
// A picture Herdr already has (ahead.js, or seen before) is there in the very frame that asks
// for it. Else the scene on screen stays until the next one is ready under it. Herdr keeps the
// memory of every picture it has read: see docs/design/animation-benchmark.md.
import { View, div, image } from "gpui-kit";
import { BEAT, looks } from "./build.js";
import { picks } from "../ui/look.js";
import { keyOf, inMemory, ready, keepSize, back, front } from "./store.js";

const SETTLE = 350, DEAD = 1500; // ms: how long a new size must hold; a view without a sign of life

// Shared by every copy of the view: one clock, and what is on screen. on, next: entries of
// store.js; next is already drawn, under `on`. job: the preparation under way. A view that
// closes takes its work with it, without a word: one that hasn't beaten for DEAD ms is gone.
const now = { on: null, next: null, job: null, beat: null, moved: 0, rev: 0 };
const fits = (e, f) => e && e.width === f.size.width && e.height === f.size.height;

export default class Stage extends View {
  init({ feed }, cx) {
    this.feed = feed; this.seen = null; this.asked = null; this.since = 0; this.failed = null;
    // Halfway between two beats: a look just picked, pictures just ready. A redraw asked for
    // from a task is lost (Herdr 0.1.21, measured), from a timer it comes; and each timer costs.
    let half = false;
    cx.timer.every(BEAT / 2, (cx) => {
      half = !half;
      if (now.job?.view === this) now.job.at = Date.now();
      if (!half) this.tick(cx);
      else if (this.picks !== picks || this.drawn !== now.rev) { this.picks = picks; this.tick(cx, true); }
    });
  }
  close() { if (now.job?.view === this) { now.job = null; now.next = null; } }

  // What Herdr already has, at once.
  recall(f, key) {
    if (now.on?.key === key) return;
    const old = inMemory(f, key);
    if (!old || now.on === old || (old.key !== key && now.on?.look === old.look)) return;
    now.on = old; now.next = null; now.job = null; now.beat ??= old.plan.pose; now.rev++;
  }
  looksOf(e) { return e && !e.still ? looks(e.plan, now.beat) : []; }

  // extra: between two beats, because the look just changed.
  tick(cx, extra = false) {
    this.drawn = now.rev;
    const f = this.feed(extra);
    if (!f) return;
    this.veil = f.veil; this.hidden = f.hidden;
    if (f.hidden) { this.started = true; if (this.seen !== "hidden") { this.seen = "hidden"; cx.notify(); } return; }
    const key = keyOf(f);
    this.recall(f, key);
    this.drawn = now.rev; this.started = true;
    if (key !== this.asked) { this.asked = key; this.since = Date.now(); }
    if (Date.now() - this.since >= SETTLE) keepSize(f.size);
    if (key !== now.on?.key && key !== this.failed && !(now.job && Date.now() - now.job.at < DEAD) && Date.now() - this.since >= (now.on && !fits(now.on, f) ? SETTLE : 0)) this.prepare(cx, key, f);
    // Two copies in sight never make it go twice as fast.
    if (now.on && !f.still && !extra && Date.now() - now.moved > BEAT / 2) { now.beat++; now.moved = Date.now(); }
    this.size = f.size;
    const seen = `${now.rev} ${f.veil} ${f.size.width} ${f.size.height} ${this.looksOf(now.on).map((l) => l.pic ? `${l.pic}${l.x},${l.y},${l.w},${l.h},${l.step},${l.dx},${l.dy}` : `${l.alpha},${l.step},${l.alpha ? l.x : 0},${l.alpha ? l.y : 0}`).join(" ")}`;
    if (seen !== this.seen) { this.seen = seen; cx.notify(); }
  }

  // If it can't be made, plain ground.
  prepare(cx, key, f) {
    const job = (now.job = { view: this, at: Date.now() }), mine = () => now.job === job;
    now.next = null;
    cx.spawn(async (cx) => {
      try {
        const next = await ready(cx, f, () => mine() && this.asked === key, (e) => { if (mine()) { now.next = e; now.rev++; } });
        if (!next || !mine()) return;
        now.beat ??= next.plan.pose;
        now.on = next; now.next = null; now.rev++;
      } catch (e) {
        if (!mine()) return;
        this.failed = key; now.on = now.next = null; now.rev++;
        console.warn(`scene ${f.scene.id}: ${e?.message ?? e}`);
      } finally { if (mine()) { now.job = null; if (now.next) { now.next = null; now.rev++; } } }
    });
  }

  // Stretched to cover the panel while the scene of its new size is on its way.
  // only: one of its two pictures.
  picture(e, only = null) {
    const p = e.plan, k = this.size ? Math.max(this.size.width / (p.w * p.cell), this.size.height / (p.h * p.cell), 1) : 1;
    const cell = p.cell * (k > 1.02 ? k : 1), c = p.clip;
    const actor = (a, l) => {
      const s = p.sprites[a.sprite], w = s.w * cell, h = s.h * cell, x = l.x * cell, y = l.y * cell, file = e.files[a.sprite];
      // A small one made large shows a line along its edges: they stay out of sight.
      if (s.soft) return div().absolute().left(x + 2).top(y + 2).w(w - 4).h(h - 4).overflow_hidden().opacity(l.alpha).child(image(file).absolute().left(-2).top(-2).w(w).h(h));
      if (!s.steps) return image(file).absolute().left(x).top(y).w(w).h(h).opacity(l.alpha);
      return div().absolute().left(x).top(y).w(w).h(h).overflow_hidden().opacity(l.alpha).child(image(file).absolute().left(0).top(-l.step * h).w(w).h(h * s.steps));
    };
    // A hole over another picture, or a sprite's step.
    const W = cell * 3, H = cell * 6;
    const item = (i) => {
      const hole = i.pic === "alt" || i.pic === "front", s = hole ? null : p.sprites[i.pic], pic = i.pic === "front" ? front(e) : image(e.files[i.pic]);
      const box = div().absolute().left(i.x * W).top(i.y * H).w(i.w * W).h(i.h * H).overflow_hidden().opacity(i.a);
      return box.child(hole ? pic.absolute().left(c.x * cell + (i.dx - i.x) * W).top(c.y * cell + (i.dy - i.y) * H).w(c.w * cell).h(c.h * cell)
        : pic.absolute().left(i.dx * W).top(i.dy * H - i.step * s.h * cell).w(s.w * cell).h(s.h * cell * s.steps));
    };
    return div().absolute().inset_0().overflow_hidden()
      .children(only === "front" ? [] : [back(e).absolute().left(0).top(0).w(p.w * cell).h(p.h * cell)])
      .children(only === "back" ? [] : [front(e).absolute().left(c.x * cell).top(c.y * cell).w(c.w * cell).h(c.h * cell)])
      .children(only === "front" ? [] : this.looksOf(e).flatMap((l, i) => l.pic ? [item(l)] : (l.alpha > 0 ? [actor(p.actors[i], l)] : [])));
  }

  render() {
    const f = this.started ? null : this.feed(); // the panel's first frame comes before the first beat
    if (f) { this.size = f.size; this.veil = f.veil; this.hidden = f.hidden; }
    if (this.hidden || (!f && !this.started)) return div().absolute().inset_0();
    if (f) { this.recall(f, keyOf(f)); }
    // Its sharp part goes over the old scene: it shows the moment Herdr has read it. The rest
    // waits under it.
    const { on, next } = now, over = on && next;
    return div().absolute().inset_0().overflow_hidden()
      .children(next ? [this.picture(next, over ? "back" : null)] : [])
      .children(on ? [this.picture(on)] : [])
      .children(over ? [this.picture(next, "front")] : [])
      .children(this.veil ? [div().absolute().inset_0().bg(this.veil)] : []);
  }
}

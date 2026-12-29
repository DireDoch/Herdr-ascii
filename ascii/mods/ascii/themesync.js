// Keeps the shown theme on what the person chose: Omarchy's active theme (follow),
// one theme of any kind (manual), or one of their own (custom). Event driven: it
// waits on Omarchy's folders and does nothing in between.
//
//   io       the herdr module (watchFolder)      library  themelib.js
//   choice() -> { mode: "follow" | "manual" | "custom", manual: id, custom: id }
//   show(theme)   puts a library entry ({ id, kind, theme, light, ... }) on screen
//   wait(ms) resolves later
//   changed() after every look at the files, for whoever lists the themes
const SETTLE = 60; // Omarchy swaps folders in a few steps: look once they are done
const RETRY = 30000; // when a folder can't be watched (it isn't there yet, too big)

export function createSync({ io, library, choice, show, wait, changed = () => {} }) {
  let run = 0, running = 0, last = null; // running: the current run's number, 0 when stopped
  const watching = new Set();

  function target() {
    const c = choice();
    return c.mode === "manual" ? library.get(c.manual) : c.mode === "custom" ? library.get(c.custom) : library.active();
  }

  // No target (theme deleted, Omarchy gone, nothing picked yet): what is shown stays.
  async function update() {
    const x = running ? target() : null, key = x && JSON.stringify([x.kind === "builtin" && x.id, x.theme]);
    if (!x || key === last) return;
    last = key;
    await show(x);
  }

  // One look at a time; asked again meanwhile, one more follows.
  let looking = null, again = false;
  function look() {
    if (looking) { again = true; return looking; }
    looking = (async () => {
      do {
        again = false;
        await library.refresh();
        changed();
        await update();
      } while (again && running);
    })().finally(() => { looking = null; });
    return looking;
  }

  function watch(dir) {
    const w = io.watchFolder(dir);
    watching.add(w);
    // -> did it work? (either way the folder deserves a look)
    return w.then(() => true, () => false).finally(() => watching.delete(w));
  }

  // The next wait always starts before the files are read, so no change falls in between.
  async function follow(dir, mine) {
    let next = watch(dir);
    for (;;) {
      look().catch(() => {}); // unreadable this time: what is shown stays
      const worked = await next;
      if (running !== mine) return;
      await wait(worked ? SETTLE : RETRY);
      if (running !== mine) return;
      next = watch(dir);
    }
  }

  return {
    async start() {
      const mine = (running = ++run);
      await look();
      if (running !== mine) return;
      for (const dir of library.folders()) follow(dir, mine);
    },
    stop() {
      running = 0;
      for (const w of watching) w.cancel();
    },
    // The choice changed.
    update,
  };
}

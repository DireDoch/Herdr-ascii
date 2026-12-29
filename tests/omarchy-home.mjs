// A throwaway machine for the theme tests: a home with Omarchy's folders in it, and
// the few herdr functions the theme modules use, over real files and programs.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, renameSync, existsSync, watch, utimesSync, readdirSync, statSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";

export const colors = (o) => Object.entries(o).map(([k, v]) => `${k} = "${v}"`).join("\n") + "\n";
export const NORD = colors({ background: "#2e3440", foreground: "#d8dee9", accent: "#81a1c1" });
export const LATTE = colors({ background: "#eff1f5", foreground: "#4c4f69", accent: "#1e66f5" });
export const MOCHA = colors({ background: "#1e1e2e", foreground: "#cdd6f4", accent: "#89b4fa" });

export function machine({ omarchy = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "herdr-themes-"));
  const home = join(root, "home"), app = join(home, ".config/herdr-app"), official = join(root, "omarchy/themes");
  const user = join(home, ".config/omarchy/themes"), current = join(home, ".local/state/omarchy/current");
  mkdirSync(join(app, "data/ascii"), { recursive: true });
  let clock = 1.7e9;
  const put = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); clock += 10; utimesSync(path, clock, clock); };
  const reads = [], watches = new Set();
  const io = {
    home: () => home, appHome: () => app,
    exec: (cmd, args) => new Promise((ok, no) => execFile(cmd, args, { env: { PATH: process.env.PATH, HOME: home, OMARCHY_PATH: join(root, "omarchy") } },
      (e, stdout, stderr) => (e && typeof e.code !== "number" ? no(e) : ok({ code: e?.code ?? 0, stdout, stderr })))),
    readTextFile: async (path) => { reads.push(path); return existsSync(path) ? readFileSync(path, "utf8") : null; },
    // Like Herdr's: refuses a stale snapshot.
    writeTextFile: async (path, text, expected) => {
      if ((existsSync(path) ? readFileSync(path, "utf8") : null) !== expected) throw new Error("stale snapshot");
      writeFileSync(path, text);
      return null;
    },
    // Like Herdr's: one promise per change, with cancel().
    watchFolder: (dir) => {
      let done, w;
      const p = new Promise((ok, no) => {
        done = (v) => { w?.close(); watches.delete(p); ok(v); };
        try { w = watch(dir, { recursive: true }, (_e, f) => done([join(dir, f ?? "")])); } catch (e) { no(e); }
      });
      if (w) watches.add(p);
      p.cancel = () => done([]);
      return p;
    },
  };
  const m = {
    io, reads, watches, home, app, official, user, current,
    addOfficial: (name, text) => put(join(official, name, "colors.toml"), text),
    addUser: (name, text) => put(join(user, name, "colors.toml"), text),
    put, remove: (path) => rmSync(path, { recursive: true, force: true }),
    // What omarchy-theme-set does: stage a copy, delete the old folder, rename, then the name.
    setTheme(name) {
      const from = [join(user, name), join(official, name)].find(existsSync);
      put(join(current, "next-theme/colors.toml"), readFileSync(join(from, "colors.toml"), "utf8"));
      rmSync(join(current, "theme"), { recursive: true, force: true });
      renameSync(join(current, "next-theme"), join(current, "theme"));
      put(join(current, "theme.name"), name + "\n");
    },
    // Every Omarchy file with its content and time: must be the same after Herdr's work.
    omarchyFiles() {
      const all = {};
      const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else all[p] = `${statSync(p).mtimeMs} ${readFileSync(p, "utf8")}`; } };
      for (const d of [official, user, current]) if (existsSync(d)) walk(d);
      return all;
    },
    dispose: () => rmSync(root, { recursive: true, force: true }),
  };
  if (omarchy) { m.addOfficial("nord", NORD); m.addOfficial("catppuccin-latte", LATTE); m.addUser("my-mocha", MOCHA); m.setTheme("nord"); }
  return m;
}

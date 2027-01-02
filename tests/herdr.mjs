// A Herdr to test against: what the mod imports from "herdr", "gpui-kit" and "gpui-base", in
// memory. Import this file before any module of the mod (with `await import(...)`).
//
//   H          the fake's state, to read and change: shared, settings, spaces, panes, props...
//   H.exec etc can be replaced by a test; by default programs and files are the real ones
//   cx()       a context: spawn, sleep, timers that only run when asked (H.tick)
//   draw(view) renders a view; what it draws is an element that accepts any method
import { registerHooks } from "node:module";
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const COLORS = ["background", "chrome", "popover", "surface", "raised", "selected", "hover", "border", "input", "accent_foreground"];
const theme = { foreground: "#e0e0e0", muted: "#a0a0a0", dim: "#707070", accent: "#7aa2f7", working: "#7aa2f7", blocked: "#e0af68", done: "#9ece6a", idle: "#808080", ...Object.fromEntries(COLORS.map((k) => [k, "#16181d"])) };
["#15161e", "#f7768e", "#9ece6a", "#e0af68", "#7aa2f7", "#bb9af7", "#7dcfff", "#a9b1d6"].forEach((c, i) => { theme[`ansi${i}`] = theme[`ansi${i + 8}`] = c; });

export const H = {
  store: {}, settings: {}, spaces: [], panes: [], agents: [], themes: [], props: {}, theme, home: "/nowhere", appHome: "/nowhere/app",
  window: { visible: true, active: true }, checking: false, focused: null, layout: null, overlays: [], ran: [], said: [], timers: [], next: 1,
  exec: (cmd, args = [], o = {}) => new Promise((ok, no) => execFile(cmd, args, { cwd: o.cwd, timeout: o.timeout, maxBuffer: 8 << 20 }, (e, stdout, stderr) =>
    (e?.code === "ENOENT" ? no(new Error(`cannot start ${cmd}: program not found`)) : ok({ code: e ? (typeof e.code === "number" ? e.code : 1) : 0, stdout, stderr })))),
  readTextFile: async (path) => (existsSync(path) ? readFileSync(path, "utf8") : null),
  // Refuses a stale snapshot, like Herdr's.
  writeTextFile: async (path, text, expected) => {
    if ((existsSync(path) ? readFileSync(path, "utf8") : null) !== expected) throw new Error("stale snapshot");
    writeFileSync(path, text); return null;
  },
  watchFolder: () => Object.assign(new Promise(() => {}), { cancel() {} }),
  // Runs every repeating timer of that period, or all of them.
  tick: (ms = null) => { for (const t of H.timers.filter((t) => t.every && (ms === null || t.ms === ms))) t.run(cx()); },
};
globalThis.fakeHerdr = {
  exec: (...a) => H.exec(...a), readTextFile: (...a) => H.readTextFile(...a), writeTextFile: (...a) => H.writeTextFile(...a), watchFolder: (...a) => H.watchFolder(...a),
  home: () => H.home, appHome: () => H.appHome, checking: () => H.checking, window: () => H.window, settings: () => H.settings, theme: () => H.theme, themes: () => H.themes,
  spaces: () => H.spaces, panes: () => H.panes, agents: () => H.agents, focused: () => H.focused, layout: () => H.layout, props: () => H.props, updates: () => ({ app: {} }), keys: () => [],
  shared: (k) => H.store[k], setShared: (k, v) => { H.store[k] = JSON.parse(JSON.stringify(v ?? null)); return null; },
  openOverlay: (spec) => { const id = `o${H.next++}`; H.overlays.push({ id, ...spec }); return id; }, closeOverlay: (id) => { H.overlays = H.overlays.filter((o) => o.id !== id); return null; },
  run: (name, args) => { H.ran.push([name, args]); }, notify: (n) => { H.said.push(n); }, setAgentOrder() {}, nextCommand: () => new Promise(() => {}),
  knownAgents: async () => [], layoutOptions: () => H.settings.layouts?.[H.store.layout] ?? {}, copyText() {}, terminals: () => [], machines: () => [], commands: () => [],
};

// An element: any method gives it back; `when`, `child` and the like run what they are given.
function element() {
  return new Proxy(function () {}, {
    get: (_f, k) => (k === "then" || typeof k === "symbol" ? undefined : k === "when" ? (on, f) => { if (on) f(element()); return element(); } : () => element()),
    apply: () => element(),
  });
}
const handle = () => new Proxy({}, { get: (_o, k) => (k === "offset" ? () => ({ x: 0, y: 0 }) : k === "viewport_size" ? () => ({ width: 0, height: 0 }) : k === "value" ? () => "" : () => undefined) });
const maker = () => ({ new: () => element() });
globalThis.fakeKit = { View: class { constructor(p, c) { this.init?.(p, c); } }, div: element, svg: element, image: element, PathBuilder: { fill: element }, Background: { linear_gradient() {}, stop() {} } };
globalThis.fakeBase = {
  h_flex: element, v_flex: element, uniform_list: element, v_virtual_list: element, ...Object.fromEntries(["Slider", "SliderTrack", "SliderIndicator", "SliderThumb", "Input", "Scrollbar"].map((k) => [k, maker()])),
  ...Object.fromEntries(["SliderState", "InputState", "ScrollHandle", "VirtualListScrollHandle"].map((k) => [k, { new: handle }])),
};
globalThis.window ??= { paint_path: element };

const from = (name) => `data:text/javascript,export const {${Object.keys(globalThis[name]).join()}}=globalThis.${name}`;
const FAKES = { herdr: "fakeHerdr", "gpui-kit": "fakeKit", "gpui-base": "fakeBase" };
registerHooks({ resolve: (s, c, next) => (FAKES[s] ? { url: from(FAKES[s]), shortCircuit: true } : next(s, c)) });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function cx() {
  const c = {
    notified: 0, notify() { c.notified++; }, spawn: (f) => f(c), sleep, new: (V, p) => new V(p, c), bind_keys() {}, stop_propagation() {}, write_to_clipboard() {},
    focus_handle: () => ({ focus() {} }),
    timer: { every: (ms, run) => { H.timers.push({ ms, run, every: true }); }, after: (ms, run) => { H.timers.push({ ms, run }); return { cancel() {} }; } },
  };
  return c;
}
export const draw = (view) => view.render(cx());
export const until = async (what, ok, tries = 300) => { for (let i = 0; i < tries; i++) { if (ok()) return; await sleep(10); } throw new Error(`timed out: ${what}`); };

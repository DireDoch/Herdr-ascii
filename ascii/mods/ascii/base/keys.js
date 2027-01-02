// The Git environment's keys: one table that runs them, writes the `?` help and the line
// at the bottom, so what is shown is what works. Pure, node-tested.
// Bare keys only: anything held with ctrl, alt or cmd belongs to Herdr (keys.json).
//
// A key means the same thing everywhere it works. `in`: where it works (list, detail,
// diff); `mode`: only there; `hint`: its words in the bottom line.
const ALL = ["list", "detail", "diff"], LISTS = ["list", "detail"];

export const KEYS = [
  { id: "down",     keys: ["j", "down"],     in: ALL,   group: "move", label: "next line", hint: "move" },
  { id: "up",       keys: ["k", "up"],       in: ALL,   group: "move", label: "previous line" },
  { id: "pageDown", keys: ["pagedown"],      in: ALL,   group: "move", label: "a screen down" },
  { id: "pageUp",   keys: ["pageup"],        in: ALL,   group: "move", label: "a screen up" },
  { id: "first",    keys: ["g", "home"],     in: ALL,   group: "move", label: "first line (latest commit)" },
  { id: "last",     keys: ["G", "end"],      in: ALL,   group: "move", label: "last line (loads the whole history)" },
  { id: "head",     keys: ["h"],             in: LISTS, mode: "tree", group: "history", label: "HEAD", hint: "HEAD" },
  { id: "tipNext",  keys: ["n", "]"],        in: LISTS, mode: "tree", group: "history", label: "next branch tip", hint: "branch tip" },
  { id: "tipPrev",  keys: ["N", "["],        in: LISTS, mode: "tree", group: "history", label: "previous branch tip" },
  { id: "pushNext", keys: ["u", "}"],        in: LISTS, mode: "tree", group: "history", label: "next push (remote branch)" },
  { id: "pushPrev", keys: ["U", "{"],        in: LISTS, mode: "tree", group: "history", label: "previous push (remote branch)" },
  { id: "toParent", keys: ["<"],             in: LISTS, mode: "tree", group: "history", label: "go to the first parent" },
  { id: "toChild",  keys: [">"],             in: LISTS, mode: "tree", group: "history", label: "go to the nearest child" },
  { id: "compare",  keys: ["p"],             in: LISTS, mode: "tree", group: "history", label: "merge: compare with its next parent" },
  { id: "all",      keys: ["a"],             in: LISTS, mode: "tree", group: "history", label: "all branches / the current one" },
  { id: "changes",  keys: ["1"],             in: ALL,   group: "show", label: "Changes" },
  { id: "tree",     keys: ["2"],             in: ALL,   group: "show", label: "Git tree" },
  { id: "open",     keys: ["enter"],         in: LISTS, group: "show", label: "list: read the detail; detail: enlarge the diff", hint: "open" },
  { id: "switch",   keys: ["tab"],           in: LISTS, group: "show", label: "list / detail", hint: "list/detail" },
  { id: "branches", keys: ["b"],             in: LISTS, group: "find", label: "branches", hint: "branches" },
  { id: "tags",     keys: ["t"],             in: LISTS, group: "find", label: "tags", hint: "tags" },
  { id: "stashes",  keys: ["s"],             in: LISTS, group: "find", label: "stashes", hint: "stashes" },
  { id: "merges",   keys: ["+"],             in: LISTS, group: "find", label: "merge commits" },
  { id: "search",   keys: ["/"],             in: LISTS, group: "find", label: "search the loaded commits", hint: "search" },
  { id: "copy",     keys: ["y"],             in: ALL,   group: "panel", label: "copy the commit's hash, or the file's path", hint: "copy" },
  { id: "scene",    keys: ["c"],             in: ALL,   group: "theme", label: "the theme's next scene" },
  { id: "scenery",  keys: ["v"],             in: ALL,   group: "theme", label: "scenery: full, soft, faint, hidden" },
  { id: "panels",   keys: ["V"],             in: ALL,   group: "theme", label: "panels over it: the same" },
  { id: "refresh",  keys: ["r"],             in: ALL,   group: "panel", label: "refresh" },
  { id: "help",     keys: ["?"],             in: ALL,   group: "panel", label: "this help", hint: "keys" },
  { id: "back",     keys: ["escape"],        in: ALL,   group: "panel", label: "back: diff, detail, list, then close", hint: "back" },
];

// Inside a box typed characters are text, so only these work.
export const BOX_KEYS = [
  { id: "up", keys: ["up"] }, { id: "down", keys: ["down"] }, { id: "go", keys: ["enter"] },
  { id: "erase", keys: ["backspace"] }, { id: "cancel", keys: ["escape"] },
];

const NAMED = new Set(["up", "down", "left", "right", "pageup", "pagedown", "home", "end", "enter", "escape", "backspace", "tab", "space"]);

// A key event -> the name the tables use, or null when it belongs to Herdr.
export function token(e) {
  const m = e.modifiers ?? {};
  if (m.control || m.alt || m.platform || m.function) return null;
  if (NAMED.has(e.key)) return e.key;
  const ch = e.key_char;
  if (typeof ch === "string" && [...ch].length === 1 && ch !== " ") return ch;
  return e.key?.length === 1 ? e.key : null;
}

export const table = (where, mode) => KEYS.filter((k) => k.in.includes(where) && (!k.mode || k.mode === mode));
const find = (tok, keys) => (tok == null ? null : keys.find((k) => k.keys.includes(tok))?.id ?? null);
export const resolve = (tok, where, mode) => find(tok, table(where, mode));

const SHOW = { up: "↑", down: "↓", pageup: "PgUp", pagedown: "PgDn", home: "Home", end: "End", enter: "⏎", escape: "Esc", tab: "Tab" };
export const keyLabel = (key) => SHOW[key] ?? key;

// The bottom line: "? keys  Esc back  j move  ...", the ways out first since a narrow
// window cuts the end.
const OUT = ["help", "back"];
export const hints = (where, mode) => table(where, mode).filter((k) => k.hint).sort((a, b) => OUT.includes(b.id) - OUT.includes(a.id)).map((k) => `${keyLabel(k.keys[0])} ${k.hint}`).join("   ");

export function helpSections() {
  const out = [];
  for (const k of KEYS) {
    let s = out.find((x) => x.title === k.group);
    if (!s) out.push((s = { title: k.group, lines: [] }));
    s.lines.push({ keys: k.keys.map(keyLabel).join(" "), label: k.label });
  }
  return out;
}

// ---- boxes: b t s + lists, / search, ? help ----

const TITLES = { branches: "branches", tags: "tags", stashes: "stashes", merges: "merge commits", search: "search", help: "keys" };
export const openBox = (kind) => ({ kind, title: TITLES[kind], query: "", sel: 0 });

const words = (text) => text.toLowerCase().split(/\s+/).filter(Boolean);
const has = (text, query) => { const low = text.toLowerCase(); return words(query).every((w) => low.includes(w)); };

// What a box lists -> [{ label, kind, hash, note }]. `data` is { commits, refs, stashes }.
export function boxItems(box, { commits, refs, stashes }) {
  const commit = (c) => ({ label: `${c.hash.slice(0, 7)} ${c.subject}`, kind: c.parents.length > 1 ? "merge" : "commit", hash: c.hash, note: c.author });
  const track = (b) => [b.current && "HEAD", b.gone ? "upstream gone" : b.upstream && `${b.upstream} ↑${b.ahead} ↓${b.behind}`].filter(Boolean).join("  ");
  switch (box.kind) {
    case "branches": return [
      ...refs.branches.map((b) => ({ label: b.name, kind: "branch", hash: b.hash, note: track(b) })),
      ...refs.remotes.map((b) => ({ label: b.name, kind: "remote", hash: b.hash, note: "" })),
    ].filter((e) => has(e.label, box.query));
    case "tags": return refs.tags.map((g) => ({ label: g.name, kind: "tag", hash: g.hash, note: "" })).filter((e) => has(e.label, box.query));
    case "stashes": return stashes.map((s) => ({ label: `${s.name} ${s.text}`, kind: "stash", hash: s.hash, note: "" })).filter((e) => has(e.label, box.query));
    case "merges": return commits.filter((c) => c.parents.length > 1 && has(c.subject, box.query)).map(commit);
    // A hash's start, or every word somewhere in the message or author.
    case "search": {
      const typed = words(box.query);
      if (!typed.length) return [];
      return commits.filter((c) => (typed.length === 1 && c.hash.startsWith(typed[0])) || has(`${c.subject} ${c.author}`, box.query)).map(commit);
    }
    default: return [];
  }
}

// One key in a box -> { box } (null: closed), and `go`, the commit chosen.
export function boxKey(box, tok, data) {
  const id = find(tok, BOX_KEYS);
  if (id === "cancel" || (box.kind === "help" && tok === "?")) return { box: null };
  if (box.kind === "help") return { box };
  if (id === "erase") return { box: { ...box, query: [...box.query].slice(0, -1).join(""), sel: 0 } };
  if (id) {
    const items = boxItems(box, data);
    if (id === "go") return items[box.sel] ? { box: null, go: items[box.sel].hash } : { box };
    return { box: { ...box, sel: Math.max(0, Math.min(items.length - 1, box.sel + (id === "up" ? -1 : 1))) } };
  }
  const ch = tok === "space" ? " " : tok;
  return typeof ch === "string" && [...ch].length === 1 ? { box: { ...box, query: box.query + ch, sel: 0 } } : { box };
}

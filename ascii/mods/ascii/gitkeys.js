// The Git tree panel's keys: one table that both runs the keys and writes the
// `?` help, so the help always shows what really works. Pure (node tests).
// These keys only reach the panel while it has focus; Herdr's own bindings
// (keys.json) are all ctrl/alt/f-keys, and anything with ctrl/alt/cmd held
// is left to Herdr.
//
// A key may have several aliases, but no key may have two actions.

export const TREE_KEYS = [
  // Moving
  { id: "up",       keys: ["k", "up"],        label: "newer commit",                     group: "move" },
  { id: "down",     keys: ["j", "down"],      label: "older commit",                     group: "move" },
  { id: "pageUp",   keys: ["pageup"],         label: "a screen up",                      group: "move" },
  { id: "pageDown", keys: ["pagedown"],       label: "a screen down",                    group: "move" },
  { id: "latest",   keys: ["g", "home"],      label: "latest commit",                    group: "move" },
  { id: "oldest",   keys: ["G", "end"],       label: "oldest commit (loads the rest)",   group: "move" },
  { id: "head",     keys: ["h"],              label: "HEAD",                             group: "move" },
  { id: "tipNext",  keys: ["n", "]"],         label: "next branch tip",                  group: "move" },
  { id: "tipPrev",  keys: ["N", "["],         label: "previous branch tip",              group: "move" },
  { id: "pushNext", keys: ["u", "}"],         label: "next push (remote ref)",           group: "move" },
  { id: "pushPrev", keys: ["U", "{"],         label: "previous push (remote ref)",       group: "move" },
  { id: "parent",   keys: ["<"],              label: "parent commit (first parent)",     group: "move" },
  { id: "child",    keys: [">"],              label: "child commit",                     group: "move" },
  // Map
  { id: "overview", keys: ["o"],              label: "overview: the whole history",      group: "map" },
  { id: "zoom",     keys: ["z"],              label: "overview / zoomed map",            group: "map" },
  { id: "center",   keys: ["c"],              label: "centre map and list on selection", group: "map" },
  { id: "mapOlder", keys: ["left"],           label: "one map cell older",               group: "map" },
  { id: "mapNewer", keys: ["right"],          label: "one map cell newer",               group: "map" },
  { id: "more",     keys: ["m"],              label: "load 1000 more commits",           group: "map" },
  // Show
  { id: "open",     keys: ["enter"],          label: "open the commit's details",        group: "show" },
  { id: "details",  keys: ["d"],              label: "show / hide details",              group: "show" },
  { id: "branches", keys: ["b"],              label: "list branches",                    group: "show" },
  { id: "tags",     keys: ["t"],              label: "list tags",                        group: "show" },
  { id: "merges",   keys: ["+"],              label: "list merge commits",               group: "show" },
  { id: "search",   keys: ["/"],              label: "search commits",                   group: "show" },
  { id: "allBranches", keys: ["a"],           label: "all branches / current only",      group: "show" },
  { id: "parents",  keys: ["p"],              label: "show parent hashes",               group: "show" },
  { id: "help",     keys: ["?"],              label: "this help",                        group: "show" },
  { id: "refresh",  keys: ["r"],              label: "refresh",                          group: "panel" },
  { id: "close",    keys: ["escape"],         label: "close the panel",                  group: "panel" },
];

// The keys the Changes panel answers to (the rest are the tree's).
export const CHANGES_KEYS = TREE_KEYS.filter((k) => k.id === "refresh" || k.id === "close");

// Inside a list, the search box or the help, Escape closes that box first.
export const BOX_KEYS = [
  { id: "up",     keys: ["up"],      label: "previous entry" },
  { id: "down",   keys: ["down"],    label: "next entry" },
  { id: "go",     keys: ["enter"],   label: "go to the entry" },
  { id: "cancel", keys: ["escape"],  label: "close the box" },
];

const NAMED = new Set(["up", "down", "left", "right", "pageup", "pagedown", "home", "end", "enter", "escape", "backspace", "tab", "space"]);

// A key event -> the name used in the tables, or null when it belongs to Herdr
// (ctrl / alt / cmd / fn combinations).
export function token(e) {
  const m = e.modifiers ?? {};
  if (m.control || m.alt || m.platform || m.function) return null;
  if (NAMED.has(e.key)) return e.key;
  const ch = e.key_char;
  if (typeof ch === "string" && ch.length === 1 && ch !== " ") return ch;
  return e.key?.length === 1 ? e.key : null;
}

export function resolve(tok, table = TREE_KEYS) {
  if (tok == null) return null;
  return table.find((k) => k.keys.includes(tok))?.id ?? null;
}

// Keys bound to more than one action: [{ key, ids }].
export function duplicates(table) {
  const seen = new Map();
  for (const k of table) for (const key of k.keys) seen.set(key, [...(seen.get(key) ?? []), k.id]);
  return [...seen.entries()].filter(([, ids]) => ids.length > 1).map(([key, ids]) => ({ key, ids }));
}

// How a key is written in the help and the footer.
const SHOW = { up: "↑", down: "↓", left: "←", right: "→", pageup: "PgUp", pagedown: "PgDn", home: "Home", end: "End", enter: "⏎", escape: "Esc", backspace: "⌫", tab: "Tab", space: "Space" };
export const keyLabel = (key) => SHOW[key] ?? key;

// The `?` box: one section per group, in table order, one line per action.
export function helpSections(table) {
  const out = [];
  for (const k of table) {
    let s = out.find((x) => x.title === k.group);
    if (!s) out.push((s = { title: k.group, lines: [] }));
    s.lines.push({ keys: k.keys.map(keyLabel).join(" "), label: k.label });
  }
  return out;
}

// ---- Moves behind the new keys (commits: newest first, as loaded) ----

// `<`: the first parent's index, or i when it is the root or not loaded yet.
export function parentIndex(commits, i) {
  const p = commits[i]?.parents[0];
  const j = p ? commits.findIndex((c) => c.hash === p) : -1;
  return j >= 0 ? j : i;
}

// `>`: the nearest newer commit that has i as a parent, or i at the top.
export function childIndex(commits, i) {
  const h = commits[i]?.hash;
  for (let j = i - 1; j >= 0; j--) if (commits[j].parents.includes(h)) return j;
  return i;
}

// `b` / `t` / `+`: what the list box shows, newest first; local branches
// before remote ones. -> [{ label, i, kind }]
export function entries(commits, kind) {
  const out = [];
  if (kind === "branches") {
    commits.forEach((c, i) => c.refs.branches.forEach((b) => out.push({ label: b, i, kind: "branch" })));
    commits.forEach((c, i) => c.refs.remotes.forEach((r) => out.push({ label: r, i, kind: "remote" })));
  } else if (kind === "tags") {
    commits.forEach((c, i) => c.refs.tags.forEach((g) => out.push({ label: g, i, kind: "tag" })));
  } else if (kind === "merges") {
    commits.forEach((c, i) => { if (c.merge) out.push({ label: `${c.short} ${c.subject}`, i, kind: "merge" }); });
  }
  return out;
}

// `/`: commits whose hash starts with the query, or whose message + author
// hold every word of it (case ignored). Only the loaded commits. -> entries
export function search(commits, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out = [];
  commits.forEach((c, i) => {
    const text = `${c.subject} ${c.author}`.toLowerCase();
    const hit = (words.length === 1 && c.hash.startsWith(words[0])) || words.every((w) => text.includes(w));
    if (hit) out.push({ label: `${c.short} ${c.subject}`, i, kind: "commit" });
  });
  return out;
}

// ---- Boxes: b / t / + lists, / search, ? help ----
// While a box is open it gets every key: typed characters go to its filter,
// so letters there are text, never tree keys.

const TITLES = { branches: "branches", tags: "tags", merges: "merge commits", search: "search", help: "keys" };

export function openBox(kind) {
  return { kind, title: TITLES[kind], query: "", sel: 0 };
}

// What the box lists now: search results, or the list filtered by the query.
export function boxItems(box, commits) {
  if (box.kind === "help") return [];
  if (box.kind === "search") return search(commits, box.query);
  const q = box.query.toLowerCase();
  return entries(commits, box.kind).filter((e) => e.label.toLowerCase().includes(q));
}

// One key token in a box -> { box } (null: closed) and `go` (a commit index to jump to).
export function boxKey(box, tok, commits) {
  if (tok === "escape" || (box.kind === "help" && tok === "?")) return { box: null };
  if (box.kind === "help") return { box };
  const items = boxItems(box, commits);
  const id = resolve(tok, BOX_KEYS);
  if (id === "go") return items[box.sel] ? { box: null, go: items[box.sel].i } : { box };
  if (id === "up") return { box: { ...box, sel: Math.max(0, box.sel - 1) } };
  if (id === "down") return { box: { ...box, sel: Math.max(0, Math.min(items.length - 1, box.sel + 1)) } };
  if (tok === "backspace") return { box: { ...box, query: box.query.slice(0, -1), sel: 0 } };
  if (tok === "space") tok = " ";
  if (typeof tok === "string" && tok.length === 1) return { box: { ...box, query: box.query + tok, sel: 0 } };
  return { box };
}

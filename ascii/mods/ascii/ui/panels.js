// The big panels (the Git environment, Usage, Images) and the two popups (look picker, token
// budgets): what opens and closes them, whether one is open, whether a person can see it.
// A panel is a full-window overlay or a tab of its own, as the person picks (`ascii.panelMode`:
// "overlay" | "tab", switched from any panel header).
import { spaces, panes, focused, shared, setShared, run, openOverlay, closeOverlay, props, window } from "herdr";

// Where a space works now (default: the active one): its focused pane's folder, else its
// first pane's, else the space's folder; `on` is its machine (null: this computer).
export function location(id) {
  const space = spaces().find((s) => (id ? s.id === id : s.active)), f = focused();
  const tabs = new Set(space?.tabs.map((x) => x.id));
  const pane = f?.pane ? panes().find((p) => p.pane === f.pane && p.terminal && tabs.has(p.tab)) : null;
  const first = panes().find((p) => tabs.has(p.tab) && p.cwd);
  return { cwd: pane?.cwd || first?.cwd || space?.folder || null, on: space?.machine ?? null, space };
}

// `names`: the tab's name first, then names older versions gave it.
export const PANELS = {
  git: { names: ["Git", "Changes", "Git tree"], props: { role: "git" } },
  usage: { names: ["Usage"], props: { role: "usage" } },
  viewer: { names: ["Images"], props: { role: "viewer" } },
};
// The popups open right under the sidebar's buttons, never at the pointer.
// ponytail: fixed spots, they assume the sidebar stays on the left under the 46px brand block.
// The picker's height is a share of the window: its theme list scrolls.
const POPUPS = {
  picker: { key: "ascii.picker", width: 600, height: 0.85, at: { x: 8, y: 52 } },
  budgets: { key: "ascii.budgetsPopup", width: 420, height: 400, at: { x: 8, y: 80 } },
};

// ---- what is open
// The id of an open overlay is shared, so that the tab bar redraws; but Herdr keeps shared
// values when it stops, and never an overlay. So an id counts only once this run has seen
// it: from who opened it, or from the view inside it (a reload starts this list anew).
const live = new Set();
const keyOf = (id) => POPUPS[id]?.key ?? `ascii.overlay.${id}`;
const overlayOf = (id) => { const o = shared(keyOf(id)); return o && live.has(o) ? o : null; };
function show(id, spec) { const o = openOverlay({ mod: "ascii", frame: "none", ...spec }); live.add(o); setShared(keyOf(id), o); }
function hide(id) { const o = shared(keyOf(id)); if (o) { live.delete(o); closeOverlay(o); setShared(keyOf(id), null); } }

// Every panel and popup calls these: opened() in its init, closed() in its close, however it
// was closed (Esc, a click beside it).
export function opened(id) {
  const o = props()?.overlay;
  if (!o) return;
  live.add(o);
  if (shared(keyOf(id)) !== o) setShared(keyOf(id), o);
}
export function closed(id) {
  const o = props()?.overlay;
  if (!o) return;
  live.delete(o);
  if (shared(keyOf(id)) === o) setShared(keyOf(id), null);
}

// Pressed again it closes, so popups never stack.
export function togglePopup(id) {
  if (overlayOf(id)) return hide(id);
  const { key, ...spec } = POPUPS[id];
  show(id, { kind: "popup", ...spec, props: { role: id } });
}

// ---- overlay or tab

export const panelMode = () => (shared("ascii.panelMode") === "tab" ? "tab" : "overlay");
const activeSpace = () => spaces().find((s) => s.active)?.id;

// The tab showing panel `id` in a space (default: the active one): a tab named like the
// panel whose only pane is this mod.
function panelTab(id, spaceId = activeSpace()) {
  return spaces().find((s) => s.id === spaceId)?.tabs.find((c) => c.named && PANELS[id].names.includes(c.name) && panes().some((x) => x.tab === c.id && x.mod === "ascii")) ?? null;
}
const panelOpen = (id) => Boolean(panelMode() === "tab" ? panelTab(id)?.active : overlayOf(id));

function openPanel(id) {
  const { names, props } = PANELS[id];
  if (panelMode() === "tab") {
    const tab = panelTab(id);
    return tab ? run("tab.select", { id: tab.id }) : run("tab.new", { name: names[0], mod: "ascii", props: { ...props, space: activeSpace() } });
  }
  // Only one big overlay at a time.
  for (const other of Object.keys(PANELS)) hide(other);
  show(id, { kind: "dialog", width: 1, height: 1, props: { ...props, panel: id } });
}

// Close it (overlay) or its tab, from inside the panel or from the tab bar.
export function closePanel(id) {
  const o = props()?.overlay ?? (panelMode() === "overlay" ? overlayOf(id) : null);
  if (o) { live.delete(o); closeOverlay(o); if (shared(keyOf(id)) === o) setShared(keyOf(id), null); return; }
  const tab = panelTab(id);
  if (tab) run("tab.close", { id: tab.id });
}

// Panels open as m ("overlay" | "tab") from now on; the open one moves over.
export function switchPanelMode(id, m) {
  if (panelMode() === m) return;
  closePanel(id);
  setShared("ascii.panelMode", m);
  openPanel(id);
}

// ---- who sees what

// Is the panel `id` that asks, in an overlay or in a tab of `space`, what the person sees? One
// that isn't does nothing: no program, no frame. An overlay hides the tab under it.
export function inSight(id, space = props()?.space) {
  if (window()?.visible === false) return false;
  const mine = props()?.overlay;
  if (mine) return !Object.keys(PANELS).some((p) => p !== id && overlayOf(p));
  if (Object.keys(PANELS).some(overlayOf)) return false;
  const all = spaces(), here = all.find((s) => s.active);
  if (!here || (all.some((s) => s.id === space) && here.id !== space)) return false;
  const named = panelTab(id, here.id);
  if (named) return named.active;
  // The person renamed it: a tab of ours that bears no panel's name.
  const tab = here.tabs.find((x) => x.active);
  return Boolean(tab) && !Object.values(PANELS).some((p) => p.names.includes(tab.name)) && panes().some((p) => p.tab === tab.id && p.mod === "ascii");
}

// ---- The Git environment: one panel, two modes, each space its own ----
// `ascii.git`: { [space id]: { mode: "changes" | "tree", cwd } }, cwd being where it was opened.

export const gitOf = (space) => shared("ascii.git")?.[space] ?? {};
export const gitMode = (space) => (gitOf(space).mode === "changes" ? "changes" : "tree");
export function setGit(space, value) {
  const now = shared("ascii.git") ?? {}, alive = new Set(spaces().map((s) => s.id));
  setShared("ascii.git", { ...Object.fromEntries(Object.entries(now).filter(([id]) => alive.has(id))), [space]: { ...now[space], ...value } });
}

const isGitMode = (id) => id === "changes" || id === "tree";

// ---- the tab bar's toggles: changes, tree (the Git environment in that mode), usage, viewer

export function isOpen(id) {
  return isGitMode(id) ? panelOpen("git") && gitMode(activeSpace()) === id : panelOpen(id);
}
// Open it the chosen way, or close it. With the Git environment open in its other mode, only
// the mode changes.
export function togglePanel(id) {
  if (isOpen(id)) return closePanel(isGitMode(id) ? "git" : id);
  if (id === "viewer") setShared("ascii.viewer", null); // the active space's folder
  if (!isGitMode(id)) return openPanel(id);
  const space = activeSpace(), open = panelOpen("git");
  if (space) setGit(space, open ? { mode: id } : { mode: id, cwd: location().cwd });
  if (!open) openPanel("git");
}

// What the Images panel of the active space should show. `at` tells two requests apart.
export const askFor = (path) => setShared("ascii.viewer", { path, at: Date.now(), space: activeSpace() });

// Show a picture in the Images panel, opening it if needed.
export function openImage(path) {
  askFor(path);
  if (!panelOpen("viewer")) openPanel("viewer");
}

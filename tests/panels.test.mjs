// What opens, closes and shows: ascii/mods/ascii/ui/panels.js, and that a panel nobody sees
// runs nothing.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { H, cx, sleep } from "./herdr.mjs";

const P = await import("../ascii/mods/ascii/ui/panels.js");
const { default: Ascii } = await import("../ascii/mods/ascii/main.js");
const open = () => H.overlays.map((o) => o.props.role);
const tab = (id, name, active) => ({ id, name, named: true, active, index: 1 });
beforeEach(() => {
  for (const o of H.overlays) { H.props = { overlay: o.id }; for (const id of ["git", "usage", "viewer", "picker", "budgets"]) P.closed(id); }
  Object.assign(H, { store: {}, overlays: [], ran: [], timers: [], props: {}, window: { visible: true, active: true } });
  H.spaces = [{ id: "s1", name: "web", active: true, folder: "/w", tabs: [tab("t1", "sh", true), tab("t2", "Usage", false), tab("t3", "Images", false), tab("t4", "Git", false)] }, { id: "s2", name: "api", folder: "/a", tabs: [] }];
  H.panes = ["t2", "t3", "t4"].map((t) => ({ pane: `p-${t}`, tab: t, mod: "ascii" }));
});
const activate = (id) => { for (const t of H.spaces[0].tabs) t.active = t.id === id; };

test("popups: pressed again they close, and two never stack", () => {
  P.togglePopup("picker"); assert.deepEqual(open(), ["picker"]);
  P.togglePopup("picker"); assert.deepEqual(open(), []);
  P.togglePopup("budgets"); P.togglePopup("budgets"); assert.deepEqual([open(), H.store["ascii.budgetsPopup"]], [[], null]);
});

test("an id kept from before Herdr stopped is not an open overlay", () => {
  Object.assign(H.store, { "ascii.picker": "old1", "ascii.overlay.usage": "old2", "ascii.budgetsPopup": "old3" });
  assert.equal(P.isOpen("usage"), false);
  P.togglePopup("picker"); P.togglePopup("budgets"); P.togglePanel("usage");
  assert.deepEqual(open(), ["picker", "budgets", "usage"]);
  assert.equal(P.isOpen("usage"), true);
});

test("a view says it is open, and closed however that happened", () => {
  H.store["ascii.overlay.usage"] = "o9"; H.props = { overlay: "o9" };
  P.opened("usage"); assert.equal(P.isOpen("usage"), true); // the mod was reloaded under it
  P.closed("usage"); assert.deepEqual([P.isOpen("usage"), H.store["ascii.overlay.usage"]], [false, null]);
});

test("one big overlay at a time; the Git one changes mode in place", () => {
  P.togglePanel("usage"); P.togglePanel("changes"); assert.deepEqual(open(), ["git"]);
  const [{ id }] = H.overlays;
  P.togglePanel("tree"); assert.deepEqual([H.overlays[0].id, P.isOpen("tree"), P.isOpen("changes")], [id, true, false]);
  P.togglePanel("tree"); assert.deepEqual(open(), []);
});

test("in sight: the tab on screen, not under an overlay, nor in another space", () => {
  assert.equal(P.inSight("usage", "s1"), false);
  activate("t2"); assert.equal(P.inSight("usage", "s1"), true);
  assert.equal(P.inSight("viewer", "s1"), false); assert.equal(P.inSight("usage", "s2"), false);
  P.togglePopup("picker"); assert.equal(P.inSight("usage", "s1"), true);
  P.togglePanel("changes"); assert.equal(P.inSight("usage", "s1"), false);
  P.togglePanel("changes"); H.window.visible = false; assert.equal(P.inSight("usage", "s1"), false);
  H.window.visible = true; H.spaces[0].tabs[1].name = "My numbers"; assert.equal(P.inSight("usage", "s1"), true);
});

test("a panel out of sight runs no program; once seen it does", async () => {
  const was = H.exec;
  for (const [role, id] of [["usage", "t2"], ["viewer", "t3"], ["git", "t4"]]) {
    let ran = 0;
    H.exec = async () => { ran++; return { code: 1, stdout: "", stderr: "no" }; };
    activate("t1"); H.timers = []; H.props = { role, space: "s1" };
    new Ascii({}, cx());
    H.tick(); await sleep(20); H.tick(); await sleep(20);
    assert.equal(ran, 0, role);
    activate(id); H.tick(); await sleep(20);
    assert.ok(ran > 0, `${role}, seen`);
  }
  H.exec = was;
});

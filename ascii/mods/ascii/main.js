// Herdr ASCII: one mod, one part per place. Layout blocks pass props.role
// (sidebar, tabs, status); a pane header gets props.pane; the popup gets props.overlay;
// the big panels (git: the Git environment, usage, viewer: Images) come as overlays or mod tabs with their role.
import { View, div } from "gpui-kit";
import { props } from "herdr";
import Sidebar from "./bar/sidebar.js";
import Tabs from "./bar/tabs.js";
import Status from "./bar/status.js";
import Pane from "./bar/pane.js";
import Picker from "./picker/picker.js";
import Sort from "./bar/sort.js";
import Environment from "./git/environment.js";
import Usage from "./usage/usage.js";
import Games from "./games/games.js";
import Viewer from "./view/viewer.js";
import Budgets from "./usage/budgetpanel.js";

const PARTS = { sidebar: Sidebar, tabs: Tabs, status: Status, pane: Pane, picker: Picker, sort: Sort, git: Environment, usage: Usage, games: Games, budgets: Budgets, viewer: Viewer };

function role() {
  const p = props() ?? {};
  return p.role ?? (p.pane ? "pane" : p.overlay ? "picker" : null);
}

export default class Ascii extends View {
  init(p, cx) {
    const Part = PARTS[role()];
    if (!Part) return;
    for (const k of Object.getOwnPropertyNames(Part.prototype)) if (k !== "constructor" && k !== "init") this[k] = Part.prototype[k];
    Part.prototype.init?.call(this, p, cx);
  }

  render() { return div(); }
}

// Which scenes go with a theme, in the order of their numbers: 1, 2... Giving a theme its own, or
// one more: a file in scenes/, a line here. The key, the button and the pictures drawn ahead
// follow. Pure.
//   name   what is saved of the person's choice, and said over its number
//   scene  one picture for the whole panel, seen alone or behind the panels
//   cat    the same with the cat, where there is one
import tokyoBay from "../scenes/tokyo-bay.js";
import { tokyoWindow, tokyoWindowCat } from "../scenes/tokyo-window.js";
import ridges from "../scenes/ridges.js";

export const SCENES = {
  "tokyo-night": [{ name: "bay", scene: tokyoBay }, { name: "window", scene: tokyoWindow, cat: tokyoWindowCat }],
};
export const COMMON = [{ name: "ridges", scene: ridges }]; // of every theme that has none yet
export const everyScene = [...Object.values(SCENES), COMMON].flat().flatMap((s) => [s.scene, s.cat]).filter(Boolean);
export const sceneById = (id) => everyScene.find((s) => s.id === id);

// theme: an entry of the theme library -> { id, list }. A custom theme has the scenes of the
// theme it was made from, never those guessed from its name or its colours.
export function scenesFor(theme) {
  const id = theme?.kind === "custom" ? theme.sourceTheme : theme?.id;
  const [kind, slug] = String(id ?? "").split(/:(.*)/s);
  return (kind === "official" || kind === "user") && Object.hasOwn(SCENES, slug) ? { id: slug, list: SCENES[slug] } : { id: "common", list: COMMON };
}
// picks: { theme's id: name }, what was saved. -> where that one is in the list, the first by default.
export const pickedIn = ({ id, list }, picks) => Math.max(0, list.findIndex((s) => s.name === picks?.[id]));
export const sceneFor = (theme, { picks, cat = false } = {}) => { const all = scenesFor(theme), one = all.list[pickedIn(all, picks)]; return (cat && one.cat) || one.scene; };

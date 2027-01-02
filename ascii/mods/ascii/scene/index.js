// Which scene goes with a theme. Adding one: a file in scenes/, a line here. Pure.
import tokyoNight from "../scenes/tokyo-night.js";
import tokyoBay from "../scenes/tokyo-bay.js";
import still from "../scenes/ridges.js";

export const SCENES = { "tokyo-night": tokyoNight };
export const FALLBACK = still;
// What takes its place when it is seen alone, the panels faint or hidden: a picture made for
// that. A scene without one stays, drawn for the whole panel.
export const ALONE = { "tokyo-night": tokyoBay };
export const aloneFor = (scene) => ALONE[scene.id] ?? scene;
export const sceneById = (id) => [...Object.values(SCENES), ...Object.values(ALONE), FALLBACK].find((s) => s.id === id);

// theme: an entry of the theme library. A custom theme has the scene of the theme it was
// made from, never one guessed from its name or its colours.
export function sceneFor(theme) {
  const id = theme?.kind === "custom" ? theme.sourceTheme : theme?.id;
  const [kind, slug] = String(id ?? "").split(/:(.*)/s);
  return ((kind === "official" || kind === "user") && Object.hasOwn(SCENES, slug) && SCENES[slug]) || FALLBACK;
}

// The person's own Herdr themes: one JSON file in Herdr's home, next to nothing of
// Omarchy's. `io` as in themelib.js. A theme is { id, name, colors, sourceTheme? }:
// a palette, and the library id of the theme it was copied from.
import { toHex, completePalette, herdrTheme, isLight } from "../base/themecolors.js";

export const BLANK = { background: "#16181d", foreground: "#d7dae0", accent: "#7aa2f7" };

// Editing these redraws the shades made from them, unless both change together.
const DERIVED = { orange: ["yellow", "red"], darker_background: ["background"] };
for (const n of ["red", "green", "yellow", "blue", "magenta", "cyan"]) DERIVED[`bright_${n}`] = [n];

export function createCustomThemes(io) {
  const path = () => `${io.appHome()}/data/ascii/themes.json`;
  let list = [], shown = null, queue = Promise.resolve();

  function parse(text) {
    if (text == null) return { themes: [] };
    let data;
    try { data = JSON.parse(text); } catch { data = null; }
    if (!Array.isArray(data?.themes)) throw new Error(`${path()} is not valid: fix or move it, Herdr won't overwrite it`);
    return data;
  }
  const readable = (t) => Boolean(t && typeof t.id === "string" && completePalette(t.colors));

  // One write at a time, each from what is on disk now.
  function change(edit) {
    const run = async () => {
      for (let tries = 0; ; tries++) {
        const text = await io.readTextFile(path());
        const data = parse(text), next = data.themes.filter(readable), had = new Set(next), result = edit(next);
        // What we can't read (a typo made by hand) stays in the file, where it was.
        const themes = [...data.themes.filter((t) => !had.has(t) || next.includes(t)), ...next.filter((t) => !had.has(t))];
        try { await io.writeTextFile(path(), JSON.stringify({ ...data, themes }, null, 2) + "\n", text); } catch (e) {
          if (tries < 2) continue; // changed under us: read again
          throw e;
        }
        list = next; shown = null;
        return result;
      }
    };
    return (queue = queue.catch(() => {}).then(run));
  }

  const clean = (name) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  function freeName(themes, wanted) {
    const taken = new Set(themes.map((t) => t.name));
    let name = wanted;
    for (let n = 2; taken.has(name); n++) name = `${wanted} ${n}`;
    return name;
  }
  function find(themes, id) {
    const theme = themes.find((t) => t.id === id);
    if (!theme) throw new Error("this theme no longer exists");
    return theme;
  }

  return {
    async load() { list = parse(await io.readTextFile(path())).themes.filter(readable); shown = null; },
    all: () => (shown ??= list.map((t) => {
      const palette = completePalette(t.colors);
      return { id: t.id, kind: "custom", name: t.name || "Untitled", palette, theme: herdrTheme(palette), light: isLight(palette), sourceTheme: typeof t.sourceTheme === "string" ? t.sourceTheme : null };
    })),
    create: ({ name, colors, sourceTheme }) => change((themes) => {
      let n = Date.now();
      while (themes.some((t) => t.id === `custom:${n.toString(36)}`)) n++;
      const theme = { id: `custom:${n.toString(36)}`, name: freeName(themes, clean(name) || "My Theme"), colors: completePalette(colors ?? BLANK) };
      if (sourceTheme) theme.sourceTheme = sourceTheme;
      themes.push(theme);
      return theme.id;
    }),
    update: (id, { name, colors = {}, sourceTheme }) => {
      const hexes = {};
      for (const [k, v] of Object.entries(colors)) {
        if (!toHex(v)) return Promise.reject(new Error(`${k}: a colour is written #rrggbb`));
        hexes[k] = toHex(v);
      }
      return change((themes) => {
        const theme = find(themes, id);
        if (clean(name) && clean(name) !== theme.name) theme.name = freeName(themes.filter((t) => t !== theme), clean(name));
        if (sourceTheme) theme.sourceTheme = sourceTheme;
        else if (sourceTheme === null) delete theme.sourceTheme;
        const next = { ...theme.colors, ...hexes };
        for (const [shade, from] of Object.entries(DERIVED)) if (!hexes[shade] && from.some((k) => hexes[k] && hexes[k] !== theme.colors[k])) delete next[shade];
        theme.colors = completePalette(next);
      });
    },
    remove: (id) => change((themes) => { themes.splice(themes.indexOf(find(themes, id)), 1); }),
  };
}

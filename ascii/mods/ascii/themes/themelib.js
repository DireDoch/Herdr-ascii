// The theme library: Omarchy's themes (read from their files, cached until a file
// changes) and the person's own (customthemes.js). Only the latter can change. `io` is the herdr module, or tests/omarchy-home.mjs.
import { readTheme } from "../base/themecolors.js";
import { createCustomThemes } from "./customthemes.js";
import { knownTheme } from "./themefallback.js";
import { scanCommand, parseScan, displayName, writtenAt } from "./omarchy.js";

const ORDER = { official: 0, user: 1 };

// builtin(): Herdr ASCII's own palettes, as entries of kind "builtin" (themes.js).
export function createLibrary(io, { builtin = () => [] } = {}) {
  const cache = new Map(); // file path -> { stamp, colors }
  const custom = createCustomThemes(io);
  let omarchy = [], active = null, error = null, current = null, rev = 0, was = "";
  // Up when a theme changed: cheap to watch.
  const look = () => { const now = JSON.stringify([omarchy, custom.all()]); if (now !== was) { was = now; rev++; } };

  async function read(file) {
    const had = cache.get(file.path);
    if (had?.stamp === file.stamp) return had.colors;
    // A file caught half-written or broken by an edit: its last good colours stay.
    // So does one that can't be read at all: it is that theme's trouble, not the library's.
    const text = await io.readTextFile(file.path).catch(() => null);
    const colors = (text && readTheme(text)) ?? had?.colors ?? null;
    cache.set(file.path, { stamp: file.stamp, colors });
    return colors;
  }

  const entry = (kind, slug, colors) => ({ id: `${kind}:${slug}`, kind, slug, name: displayName(slug), ...colors });

  // Omarchy stages a copy of the theme when it's picked. The person's own file is the
  // better source once they edit it after that; any source beats a copy we can't read.
  async function readActive({ active: { slug, file }, themes }) {
    const own = themes.find((t) => t.kind === "user" && t.slug === slug)?.file;
    const source = omarchy.find((t) => t.slug === slug && t.kind === "user") ?? omarchy.find((t) => t.slug === slug);
    const staged = file && await read(file);
    const colors = own && writtenAt(own) > writtenAt(file) ? source : staged || source;
    return colors ? entry("active", slug, { palette: colors.palette, theme: colors.theme, light: colors.light }) : null;
  }

  const all = () => [...omarchy, ...builtin(), ...custom.all()];
  const get = (id) => (String(id).startsWith("custom:") ? custom.all() : String(id).startsWith("builtin:") ? builtin() : omarchy).find((x) => x.id === id) ?? null;
  // Where a copy of x comes from: a copy of a copy goes back to the first theme.
  const origin = (x) => (x?.kind === "custom" ? x.sourceTheme : x?.id);
  // Omarchy's files are the theme author's or Omarchy's, never ours to change.
  async function own(id) {
    if (!String(id).startsWith("custom:")) throw new Error("this theme is read-only: copy it first");
  }

  return {
    async refresh() {
      try { await custom.load(); error = null; } catch (e) { error = e.message; }
      const { stdout } = await io.exec(...scanCommand);
      const found = parseScan(stdout);
      const next = [];
      for (const t of found.themes) {
        const colors = (t.file && await read(t.file)) || (t.kind === "official" && knownTheme(t.slug));
        if (colors) next.push(entry(t.kind, t.slug, colors));
      }
      omarchy = next.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.slug.localeCompare(b.slug));
      current = found.active?.dir ?? current;
      active = found.active && await readActive(found);
      look();
    },
    all,
    get,
    rev: () => rev,
    active: () => active,
    // The folders whose changes matter: Omarchy's active theme, the person's themes.
    folders: () => [current ?? `${io.home()}/.local/state/omarchy/current`, `${io.home()}/.config/omarchy/themes`],
    // Why the person's themes can't be read or saved, or null.
    error: () => error,
    // from: a theme's id; colors: a palette; neither: a blank one.
    async create({ name, from, colors } = {}) {
      const base = from ? get(from) : null;
      if (from && !base) throw new Error("this theme no longer exists");
      const id = await custom.create({ name: name || (base && `${base.name} copy`), colors: colors ?? base?.palette, sourceTheme: origin(base) });
      look();
      return get(id);
    },
    // sourceTheme: a theme's id, or null for none; left out, it stays as it is.
    async update(id, change) {
      await own(id);
      const from = change.sourceTheme;
      if (from && from !== get(id)?.sourceTheme) {
        if (from.startsWith("custom:")) throw new Error("one's own theme can't be an origin");
        if (!get(from)) throw new Error("this theme no longer exists");
      }
      await custom.update(id, change);
      look();
      return get(id);
    },
    async remove(id) { await own(id); await custom.remove(id); look(); },
  };
}

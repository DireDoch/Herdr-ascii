// Where Omarchy keeps its themes and which one is on. Read-only: nothing here, or
// anywhere in this mod, writes in Omarchy's folders.
//
// Omarchy 4: themes in $OMARCHY_PATH/themes (/usr/share/omarchy/themes), the active
// one staged in ~/.local/state/omarchy/current (theme.name + theme/colors.toml).
// Older installs: ~/.local/share/omarchy/themes and ~/.config/omarchy/current.
// The person's themes: ~/.config/omarchy/themes, in both.

// One run lists every theme file with its time and size, then the active theme.
// Lines: kind \t stamp \t theme folder \t file ("" for a folder without colours) \t path
const SCRIPT = `
list() {
  find -L "$2" -mindepth 1 -maxdepth 1 -type d -printf "$1\\t0\\t%f\\t\\t%p\\n" 2>/dev/null
  find -L "$2" -mindepth 2 -maxdepth 2 -type f \\( -name colors.toml -o -name alacritty.toml \\) -printf "$1\\t%T@:%s\\t%P\\t%f\\t%p\\n" 2>/dev/null
}
if [ -n "$OMARCHY_PATH" ]; then set -- "$OMARCHY_PATH/themes"; else set -- /usr/share/omarchy/themes "$HOME/.local/share/omarchy/themes"; fi
for d; do if [ -d "$d" ]; then list official "$d"; break; fi; done
list user "$HOME/.config/omarchy/themes"
for d in "$HOME/.local/state/omarchy/current" "$HOME/.config/omarchy/current"; do
  if [ -f "$d/theme.name" ]; then
    printf 'name\\t\\t%s\\t\\t%s\\n' "$(head -n 1 "$d/theme.name")" "$d"
    find -L "$d/theme" -maxdepth 1 -type f \\( -name colors.toml -o -name alacritty.toml \\) -printf "active\\t%T@:%s\\t\\t%f\\t%p\\n" 2>/dev/null
    break
  fi
done
exit 0`;
export const scanCommand = ["sh", ["-c", SCRIPT]];

// -> { themes: [{ kind, slug, file: { path, stamp } | null }], active: { slug, dir, file } | null }
export function parseScan(stdout) {
  const themes = new Map();
  let active = null;
  // colors.toml wins over alacritty.toml.
  const better = (had, name, path, stamp) => (had && !had.path.endsWith("/alacritty.toml") ? had : name ? { path, stamp } : had);
  for (const line of String(stdout ?? "").split("\n")) {
    const [kind, stamp, rel, name, path] = line.split("\t");
    if (!path) continue;
    if (kind === "name") active = { slug: rel.trim(), dir: path, file: null };
    else if (kind === "active") { if (active) active.file = better(active.file, name, path, stamp); }
    else {
      const slug = rel.split("/")[0], id = `${kind}:${slug}`;
      if (slug.startsWith(".")) continue;
      const theme = themes.get(id) ?? { kind, slug, file: null };
      theme.file = better(theme.file, name, path, stamp);
      themes.set(id, theme);
    }
  }
  return { themes: [...themes.values()], active: active?.slug ? active : null };
}

// Seconds in a stamp, to tell which of two files was written last.
export const writtenAt = (file) => (file ? parseFloat(file.stamp) || 0 : 0);

// "tokyo-night" -> "Tokyo Night", as Omarchy shows it.
export const displayName = (slug) => slug.replace(/(^|-)([a-z])/g, (_m, dash, c) => (dash ? " " : "") + c.toUpperCase()).replace(/-/g, " ");

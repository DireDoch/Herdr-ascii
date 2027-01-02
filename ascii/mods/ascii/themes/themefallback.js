// Known palettes for a few official Omarchy themes, used only when their files can't be
// read (moved or renamed by an Omarchy update). Reading the files always comes first,
// so a new theme never needs a line here. Values: Omarchy 4.6.3.
import { completePalette, herdrTheme, isLight } from "../base/themecolors.js";

const KEYS = "background dark_background foreground dark_foreground muted accent selection red green yellow blue magenta cyan".split(" ");
const KNOWN = {
  "catppuccin": "#1e1e2e #161622 #cdd6f4 #6c7086 #585b70 #89b4fa #45475a #f38ba8 #a6e3a1 #f9e2af #89b4fa #f5c2e7 #94e2d5",
  "catppuccin-latte": "#eff1f5 #e3e4e8 #4c4f69 #9ca0b0 #acb0be #1e66f5 #ccd0da #d20f39 #40a02b #df8e1d #1e66f5 #ea76cb #179299",
  "everforest": "#2d353b #21272c #d3c6aa #4f585e #475258 #7fbbb3 #3d484d #e67e80 #a7c080 #dbbc7f #7fbbb3 #d699b6 #83c092",
  "gruvbox": "#282828 #1e1e1e #d4be98 #7c6f64 #665c54 #7daea3 #504945 #ea6962 #a9b665 #d8a657 #7daea3 #d3869b #89b482",
  "kanagawa": "#1f1f28 #17171e #dcd7ba #727169 #54546d #dcd7ba #363646 #c34043 #76946a #c0a36e #7e9cd8 #957fb8 #6a9589",
  "nord": "#2e3440 #222730 #d8dee9 #667080 #4c566a #81a1c1 #434c5e #bf616a #a3be8c #ebcb8b #81a1c1 #b48ead #88c0d0",
  "rose-pine": "#faf4ed #ede7e1 #575279 #9893a5 #cecacd #56949f #dfdad9 #b4637a #286983 #ea9d34 #56949f #907aa9 #d7827e",
  "tokyo-night": "#1a1b26 #13141c #a9b1d6 #565f89 #414868 #7aa2f7 #292e42 #f7768e #9ece6a #e0af68 #7aa2f7 #ad8ee6 #449dab",
};

export function knownTheme(slug) {
  if (!Object.hasOwn(KNOWN, slug)) return null;
  const values = KNOWN[slug].split(" ");
  const palette = completePalette(Object.fromEntries(KEYS.map((k, i) => [k, values[i]])));
  return { palette, theme: herdrTheme(palette), light: isLight(palette), fallback: true };
}

#!/usr/bin/env python3
"""Static art checks: every skin x palette x dark/light x icon set.

Reads the JSON tables in ascii/mods/ascii/base/art.js and every theme in ascii/themes/.
Thresholds (contrast ratios, WCAG 2.x formula) are documented in ascii/PALETTES.md:

  text      foreground on background/chrome/surface/popover   >= 7.0  (AAA body text)
  text      foreground on selected (active row)               >= 4.5  (AA)
  secondary muted on chrome and background                     >= 4.5  (AA)
  accent    accent on chrome and background                    >= 4.5  (AA: it is text, e.g. [ Theme ])
  ink       accent_foreground on accent (toggle ON, solid)     >= 4.5
  status    working / blocked / done on chrome                 >= 3.0  (AA large text / UI glyphs)
  dim       dim on chrome (rules, idle, toggle OFF)            >= 2.0  and below muted
  border    border on chrome                                   >= 1.4  (a line you can see)
  toggle    accent vs chrome beats dim vs chrome by            >= 1.5  (ON never reads like OFF)
  ansi      ansi1..ansi6 on background                         >= 3.0  (coloured program output)
  hierarchy contrast(foreground) > contrast(muted) > contrast(dim)
  status hues working, blocked, done pairwise RGB distance     >= 60   (tell them apart)

Skins: every field present; frame/rule glyphs one cell; markers one width; bar
(budget bar) full/empty one cell, brackets one cell or none, parts one cell each.

Run: python3 tests/check_art.py  (check.py runs it too). Exit 1 on any problem.
"""
import json, re, sys
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "ascii"
ART_JS = ROOT / "mods/ascii/base/art.js"
HEX6 = re.compile(r"^#[0-9a-fA-F]{6}$")
HEX = re.compile(r"^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$")

# Every Herdr panel colour a palette must set, so nothing is left to derivation.
ROLES = ["chrome", "canvas", "surface", "popover", "raised", "hover", "selected", "border", "input",
         "muted", "dim", "accent", "accent_foreground", "solid", "solid_foreground",
         "working", "blocked", "done", "idle", "unknown"]
SKIN_KEYS = ["id", "name", "ready", "palette", "icons", "glyphs", "h", "v", "tl", "tr", "rule", "sep",
             "l", "r", "ml", "mr", "spin", "ms", "blocked", "done", "idle", "spark", "radio", "check", "pin", "bar", "sample"]
ICON_STYLES = {"ascii", "cp437", "rogue", "svg", "svg-mono"}
ONE_CELL = ["h", "v", "tl", "tr", "rule"]


def load_art():
    src = ART_JS.read_text()
    m = re.search(r"//\s*ART_BEGIN\s*\n(.*?)\n;\s*//\s*ART_END", src, re.S)
    if not m:
        raise ValueError("art.js: ART_BEGIN ... ART_END block not found")
    return json.loads(m[1])


def lum(c):
    c = c.lstrip("#")[:6]
    def ch(v):
        v = int(v, 16) / 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(c[i:i + 2]) for i in (0, 2, 4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def dist(a, b):
    a, b = a.lstrip("#"), b.lstrip("#")
    return sum((int(a[i:i + 2], 16) - int(b[i:i + 2], 16)) ** 2 for i in (0, 2, 4)) ** 0.5


def check_theme(name, t, light):
    e = []
    c = t.get("colors", {})
    for k in ("background", "foreground", "selection"):
        if not HEX6.match(str(t.get(k, ""))):
            e.append(f"{name}: {k} must be #rrggbb, got {t.get(k)!r}")
    if len(t.get("ansi", [])) != 16:
        e.append(f"{name}: ansi needs 16 colors")
    for v in t.get("ansi", []) + list(c.values()) + [t.get("cursor", "#000000")]:
        if not HEX.match(str(v)):
            e.append(f"{name}: bad color {v!r}")
    missing = [r for r in ROLES if r not in c]
    if missing:
        return e + [f"{name}: missing roles {', '.join(missing)}"]
    if e:
        return e
    bg, fg = t["background"], t["foreground"]
    if (lum(bg) > 0.4) != light:
        e.append(f"{name}: background {bg} is not {'light' if light else 'dark'}")

    def need(label, a, b, lo):
        r = contrast(a, b)
        if r < lo:
            e.append(f"{name}: {label} contrast {r:.2f} < {lo}")
        return r

    for surf in ("background", "chrome", "surface", "popover"):
        need(f"foreground on {surf}", fg, bg if surf == "background" else c[surf], 7.0)
    need("foreground on selected", fg, c["selected"], 4.5)
    for surf, col in (("chrome", c["chrome"]), ("background", bg)):
        need(f"muted on {surf}", c["muted"], col, 4.5)
        need(f"accent on {surf}", c["accent"], col, 4.5)
    need("accent_foreground on accent", c["accent_foreground"], c["accent"], 4.5)
    need("solid_foreground on solid", c["solid_foreground"], c["solid"], 4.5)
    for s in ("working", "blocked", "done"):
        need(f"{s} on chrome", c[s], c["chrome"], 3.0)
    rd = need("dim on chrome", c["dim"], c["chrome"], 2.0)
    need("border on chrome", c["border"], c["chrome"], 1.4)
    rf, rm = contrast(fg, c["chrome"]), contrast(c["muted"], c["chrome"])
    if not (rf > rm > rd):
        e.append(f"{name}: hierarchy foreground {rf:.2f} > muted {rm:.2f} > dim {rd:.2f} broken")
    ra = contrast(c["accent"], c["chrome"])
    if ra - rd < 1.5:
        e.append(f"{name}: toggle ON (accent {ra:.2f}) too close to OFF (dim {rd:.2f})")
    for i in range(1, 7):
        need(f"ansi{i} on background", t["ansi"][i], bg, 3.0)
    for a, b in combinations(("working", "blocked", "done"), 2):
        if dist(c[a], c[b]) < 60:
            e.append(f"{name}: {a} and {b} look alike ({c[a]} vs {c[b]})")
    return e


def check_skin(s, art):
    e = []
    sid = s.get("id", "?")
    for k in SKIN_KEYS:
        if k not in s:
            e.append(f"skin {sid}: missing {k}")
    if e:
        return e
    if s["icons"] not in ICON_STYLES:
        e.append(f"skin {sid}: icons {s['icons']!r} not one of {sorted(ICON_STYLES)}")
    if s["glyphs"] not in art["glyphsets"]:
        e.append(f"skin {sid}: glyphs {s['glyphs']!r} not a glyph set")
    if s["icons"] not in ("svg", "svg-mono") and s["icons"] != s["glyphs"]:
        e.append(f"skin {sid}: text icon skins use the same set for icons and glyphs")
    if s["palette"] not in {p["id"] for p in art["palettes"]}:
        e.append(f"skin {sid}: home palette {s['palette']!r} unknown")
    for k in ONE_CELL:
        if len(s[k]) != 1:
            e.append(f"skin {sid}: {k} must be one character, got {s[k]!r}")
    if not isinstance(s["ms"], int) or s["ms"] < 16:
        e.append(f"skin {sid}: ms must be a whole number >= 16 (Herdr's frames minimum)")
    if not s["spin"]:
        e.append(f"skin {sid}: spin needs frames")
    widths = {len(x) for x in s["spin"] + [s["blocked"], s["done"], s["idle"], s["spark"]]}
    if len(widths) != 1:
        e.append(f"skin {sid}: marker glyphs differ in width {sorted(widths)}")
    for k in ("radio", "check", "pin"):
        if len(s[k]) != 2 or len(s[k][0]) != len(s[k][1]):
            e.append(f"skin {sid}: {k} must be an [on, off] pair of equal width")
    b = s["bar"]
    if not isinstance(b, dict) or set(b) != {"l", "r", "full", "empty", "parts"}:
        e.append(f"skin {sid}: bar needs exactly l, r, full, empty, parts")
    else:
        for k in ("full", "empty"):
            if not isinstance(b[k], str) or len(b[k]) != 1:
                e.append(f"skin {sid}: bar.{k} must be one character, got {b[k]!r}")
        for k in ("l", "r"):
            if not isinstance(b[k], str) or len(b[k]) > 1:
                e.append(f"skin {sid}: bar.{k} must be one character or empty, got {b[k]!r}")
        if not isinstance(b["parts"], list) or any(not isinstance(x, str) or len(x) != 1 for x in b["parts"]):
            e.append(f"skin {sid}: bar.parts must be one-character glyphs (least to most filled)")
    if sid == "ascii" and not json.dumps(s, ensure_ascii=False).isascii():
        e.append("skin ascii: non 7-bit character")
    return e


def check_icons(art):
    e = []
    sets = art["glyphsets"]
    for key, g in art["icons"].items():
        for st in sets:
            v = g.get(st)
            if not v:
                e.append(f"icon {key}: no {st} glyph")
                continue
            if st == "ascii" and (not v.isascii() or not 1 <= len(v) <= 3):
                e.append(f"icon {key}: ascii glyph {v!r} must be 1-3 7-bit characters")
            if st in ("cp437", "rogue") and len(v) != 1:
                e.append(f"icon {key}: {st} glyph {v!r} must be one character")
        extra = set(g) - set(sets)
        if extra:
            e.append(f"icon {key}: unknown sets {sorted(extra)}")
    for need in ("program", "shell", "agent", "mod"):
        if need not in art["icons"]:
            e.append(f"icons: fallback {need!r} missing")
    return e


def combos(art):
    """Every skin x palette x mode the picker can produce, with the theme file it uses."""
    for s in art["skins"]:
        if s.get("ready"):
            for p in art["palettes"]:
                for mode in ("dark", "light"):
                    yield s["id"], p["id"], mode, p[mode]


def check():
    """Returns (errors, number of combinations checked)."""
    errors = []
    try:
        art = load_art()
    except (OSError, ValueError) as ex:
        return [str(ex)], 0
    themes = {}
    for p in art["palettes"]:
        for mode in ("dark", "light"):
            name = p.get(mode)
            if name != f"{p['id']}-{mode}":
                errors.append(f"palette {p['id']}: {mode} theme should be {p['id']}-{mode}, got {name!r}")
                continue
            path = ROOT / "themes" / f"{name}.json"
            try:
                themes[name] = json.loads(path.read_text())
            except (OSError, ValueError) as ex:
                errors.append(f"palette {p['id']}: {path.name}: {ex}")
                continue
            errors += check_theme(path.name, themes[name], mode == "light")
    try:
        if json.loads((ROOT / "themes/ascii.json").read_text()) != themes.get("ascii-dark"):
            errors.append("themes/ascii.json differs from ascii-dark.json (it is its alias)")
    except (OSError, ValueError) as ex:
        errors.append(f"themes/ascii.json: {ex}")
    for s in art["skins"]:
        errors += check_skin(s, art)
    errors += check_icons(art)
    n = 0
    for sid, pid, mode, name in combos(art):
        n += 1
        if name not in themes:
            errors.append(f"combo {sid}/{pid}/{mode}: theme {name} missing")
    return errors, n


if __name__ == "__main__":
    errors, n = check()
    for e in errors:
        print("x", e)
    print(f"ok: {n} skin x palette x mode combinations, {len(load_art()['icons'])} icons" if not errors else f"{len(errors)} problem(s)")
    sys.exit(1 if errors else 0)

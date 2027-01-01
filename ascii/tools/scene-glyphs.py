#!/usr/bin/env python3
"""Writes mods/ascii/scene/glyphs.js: the characters scenes are drawn with, as outlines.

  uvx --from fonttools python ascii/tools/scene-glyphs.py [JetBrainsMono-Bold.ttf]

Outlines rather than text: a picture looks the same whatever fonts a machine has. Each
comes with where its ink lies, in 3 x 6 zones (0-9), which is what shape matching reads.
Needs rsvg-convert and ImageMagick. Run it again after adding a character to SET.
"""
import json, subprocess, sys
from pathlib import Path
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

SET = "".join(map(chr, range(33, 127))) + "·•●○◉◆▪▫□■▴△│─┌┐└┘┃━╱╲╳┼═"
font = TTFont(sys.argv[1] if len(sys.argv) > 1 else "/usr/share/fonts/TTF/JetBrainsMonoNerdFont-Bold.ttf")
glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
# A cell is 60 x 120 units, its baseline at 93.
k = 60 / glyphs[cmap[ord("M")]].width
shapes = {}
for c in SET:
    if ord(c) not in cmap:
        sys.exit(f"the font has no {c}")
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    glyphs[cmap[ord(c)]].draw(TransformPen(pen, (k, 0, 0, -k, 0, 93)))
    shapes[c] = pen.getCommands()
svg = "".join(f'<path transform="translate({i * 60})" d="{d}"/>' for i, d in enumerate(shapes.values()))
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{len(shapes) * 24}" height="48" viewBox="0 0 {len(shapes) * 60} 120"><rect width="100%" height="100%"/><g fill="#fff">{svg}</g></svg>'
png = subprocess.run(["rsvg-convert", "--unlimited"], input=svg.encode(), capture_output=True, check=True).stdout
raw = subprocess.run(["magick", "png:-", "-depth", "8", "gray:-"], input=png, capture_output=True, check=True).stdout
w, out = len(shapes) * 24, []
for i, (c, d) in enumerate(shapes.items()):
    zones = "".join(str(round(sum(raw[y * w + i * 24 + x] for y in range(zy * 8, zy * 8 + 8) for x in range(zx * 8, zx * 8 + 8)) / 64 / 255 * 9)) for zy in range(6) for zx in range(3))
    out.append(f"  {json.dumps(c, ensure_ascii=False)}: [{json.dumps(d)}, \"{zones}\"],")
(Path(__file__).parent.parent / "mods/ascii/scene/glyphs.js").write_text(
    "// Made by ascii/tools/scene-glyphs.py: don't edit. character: [outline in a 60 x 120 cell, ink in 3 x 6 zones].\n"
    "// Outlines from JetBrains Mono, copyright The JetBrains Mono Project Authors, SIL Open Font License 1.1\n"
    "// (https://openfontlicense.org), symbols it lacks from Nerd Fonts' build of it.\n"
    "export const GLYPHS = {\n" + "\n".join(out) + "\n};\n")

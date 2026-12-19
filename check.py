#!/usr/bin/env python3
"""Check the layout's own rules before ./sync.sh:
- every palette in art.js has valid themes/<id>-dark.json and <id>-light.json
  (hex colours, 16 ansi, every panel role set, contrast thresholds met)
- every ready skin has all its characters; the ASCII skin stays strict 7-bit
- every icon has a glyph in every glyph set (ascii glyphs 7-bit)
- themes/ascii.json (the layout's own theme) equals ascii-dark.json
Details and thresholds: tests/check_art.py and ascii/PALETTES.md.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "tests"))
import check_art  # noqa: E402


def check():
    errors, _ = check_art.check()
    return errors


if __name__ == "__main__":
    errors, n = check_art.check()
    for e in errors:
        print("x", e)
    print(f"ok ({n} skin x palette x mode combinations)" if not errors else f"{len(errors)} problem(s)")
    sys.exit(1 if errors else 0)

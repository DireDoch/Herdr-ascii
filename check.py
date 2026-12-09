#!/usr/bin/env python3
"""Check the layout's own rules before ./sync.sh:
- every ready skin in skins.js has a valid themes/<theme>.json
- the ASCII skin stays strict 7-bit
- theme colors are hex, ansi has 16 entries
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).parent / "ascii"
HEX = re.compile(r"^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$")

def check():
    errors = []
    src = (ROOT / "mods/ascii/skins.js").read_text()
    # ponytail: regex over the JS literal, breaks if a skin entry ever contains "{" or "}"
    skins = re.findall(r'\{\s*id:\s*"(\w+)"(.*?)\}', src, re.S)
    if not skins:
        return ["no skins found in skins.js"]
    for sid, body in skins:
        if sid == "ascii" and not body.isascii():
            errors.append("skin ascii: non 7-bit character")
        if "ready: true" not in body:
            continue
        m = re.search(r'theme:\s*"([\w-]+)"', body)
        if not m:
            errors.append(f"skin {sid}: ready but no theme")
            continue
        path = ROOT / "themes" / f"{m[1]}.json"
        try:
            t = json.loads(path.read_text())
        except (OSError, ValueError) as e:
            errors.append(f"skin {sid}: {path.name}: {e}")
            continue
        if len(t.get("ansi", [])) != 16:
            errors.append(f"{path.name}: ansi needs 16 colors")
        colors = [v for k, v in t.items() if k not in ("ansi", "colors") and isinstance(v, str)]
        colors += t.get("ansi", []) + list(t.get("colors", {}).values())
        errors += [f"{path.name}: bad color {c!r}" for c in colors if not HEX.match(str(c))]
    return errors

if __name__ == "__main__":
    errors = check()
    for e in errors:
        print("x", e)
    print("ok" if not errors else f"{len(errors)} problem(s)")
    sys.exit(1 if errors else 0)

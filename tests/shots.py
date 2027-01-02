#!/usr/bin/env python3
"""Screenshots of every skin x palette x dark/light (opt-in: it drives a Herdr window).

It never touches the window you work in unless you ask:

  python3 tests/shots.py --launch            # throwaway home in /tmp, its own window, closed at the end
  HERDR_APP_HOME=~/x python3 tests/shots.py  # a window already running on another home
  python3 tests/shots.py --mine              # your own window (changes its look, then puts it back)

Each combination is switched with `herdr-app do ascii.look.<skin>.<palette>.<mode>` and saved
as <out>/<skin>-<palette>-<mode>.png (default out: /tmp/herdr-ascii-shots). --picker also opens
the look picker in each shot; --only tui,dos limits skins; --palettes gothic limits palettes.
The window shows the same spaces and agents as yours (one herdr-core), so icons are real.
"""
import argparse, json, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import check_art  # noqa: E402

REPO = Path(__file__).resolve().parent.parent
DEFAULT_HOME = Path.home() / ".config/herdr-app"


def app(env, *args, check=True):
    r = subprocess.run(["herdr-app", *args], env=env, capture_output=True, text=True)
    if check and r.returncode:
        raise SystemExit(f"herdr-app {' '.join(args)}: {r.stderr.strip() or r.stdout.strip()}")
    return r.stdout


def sync(home):
    env = {**os.environ, "HERDR_APP_HOME": str(home), "SYNC_SKIP_HERDR_CHECK": "1"}
    r = subprocess.run([str(REPO / "sync.sh")], env=env, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(r.stdout + r.stderr)


def read(path):
    return json.loads(path.read_text()) if path.exists() else {}


# The commands that bring back the look of a window as it is now.
def look_of(home):
    s, settings = read(home / "shared.json"), read(home / "settings.json")
    anim = "off" if s.get("ascii.animations") is False else "on"
    picks = s.get("ascii.theme") or {}
    mode = settings.get("layouts", {}).get(s.get("layout", "ascii"), {}).get("theme_mode", "follow")
    back = [f"ascii.look.{s.get('ascii.skin', 'ascii')}..{s.get('ascii.mode', 'auto')}.{anim}"]
    back += [f"ascii.theme.{picks.get('manual') or 'builtin:' + s.get('ascii.palette', 'ascii')}"]
    return back + [f"ascii.theme.{mode}"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--launch", action="store_true", help="start a throwaway window on a temp home")
    ap.add_argument("--mine", action="store_true", help="allow driving ~/.config/herdr-app's window")
    ap.add_argument("--out", default="/tmp/herdr-ascii-shots")
    ap.add_argument("--only", help="skins, comma separated")
    ap.add_argument("--palettes", help="palettes, comma separated")
    ap.add_argument("--picker", action="store_true", help="open the look picker in each shot")
    ap.add_argument("--wait", type=float, default=1.2, help="seconds to let a switch settle")
    a = ap.parse_args()

    env = dict(os.environ)
    proc = None
    if a.launch:
        home = Path(tempfile.mkdtemp(prefix="herdr-ascii-home-"))
        sync(home)
        (home / "shared.json").write_text(json.dumps({"layout": "ascii", "frame.welcomed": "finished"}))
        env["HERDR_APP_HOME"] = str(home)
        proc = subprocess.Popen(["herdr-app"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        for _ in range(40):
            time.sleep(0.5)
            if subprocess.run(["herdr-app", "status"], env=env, capture_output=True).returncode == 0:
                break
        time.sleep(2)
        app(env, "do", "overlay.close", check=False)
    else:
        home = Path(env.get("HERDR_APP_HOME", DEFAULT_HOME)).expanduser()
        if home.resolve() == DEFAULT_HOME.resolve() and not a.mine:
            raise SystemExit("refusing to drive your own window: pass --launch, set HERDR_APP_HOME, or --mine")
        sync(home)
        time.sleep(1.5)

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    art = check_art.load_art()
    skins = a.only.split(",") if a.only else None
    pals = a.palettes.split(",") if a.palettes else None
    status = json.loads(app(env, "status"))
    if status.get("layout") != "ascii":
        app(env, "do", "layout.switch", "--name", "ascii")
    n, back = 0, look_of(home)
    try:
        for sid, pid, mode, _theme in check_art.combos(art):
            if (skins and sid not in skins) or (pals and pid not in pals):
                continue
            app(env, "do", f"ascii.look.{sid}.{pid}.{mode}")
            time.sleep(a.wait)
            if a.picker:
                app(env, "do", "ascii.picker")
                time.sleep(0.6)
            path = out / f"{sid}-{pid}-{mode}.png"
            app(env, "shot", str(path))
            if a.picker:
                app(env, "do", "ascii.picker")
            errs = json.loads(app(env, "status")).get("errors", [])
            print(f"{path}{'  ERRORS: ' + str(errs) if errs else ''}")
            n += 1
    finally:
        if a.mine:
            for command in back:
                app(env, "do", command, check=False)
                time.sleep(a.wait)
        if proc:
            proc.terminate()
            shutil.rmtree(env["HERDR_APP_HOME"], ignore_errors=True)
    print(f"{n} screenshots in {out}")


if __name__ == "__main__":
    main()

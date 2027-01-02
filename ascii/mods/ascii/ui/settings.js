// Herdr's settings.json, changed without losing what others write there.
import { appHome, readTextFile, writeTextFile } from "herdr";

// Change settings.json: edit(object), then written if that changed something. One change at a
// time. Rejects when it could not be saved; a file that isn't valid JSON is left alone.
let queue = Promise.resolve();
export const editSettings = (edit) => (queue = queue.catch(() => {}).then(() => change(edit)));
async function change(edit) {
  const path = `${appHome()}/settings.json`;
  for (let tries = 1; ; tries++) {
    const text = await readTextFile(path);
    let obj;
    try { obj = text ? JSON.parse(text) : {}; } catch { throw new Error("settings.json is not valid JSON: fix it first"); }
    const was = JSON.stringify(obj);
    edit(obj);
    if (JSON.stringify(obj) === was) return;
    try { await writeTextFile(path, JSON.stringify(obj, null, 2) + "\n", text); return; } catch (e) { if (tries >= 5) throw e; /* changed under us: read again */ }
  }
}

// Dark/light is Herdr's `appearance` in settings.json (absent: the system's).
export const setAppearance = (m) => editSettings((s) => { if (m === "auto") delete s.appearance; else s.appearance = m; });

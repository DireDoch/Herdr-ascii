// The pictures of scenes, made by Node instead of Herdr's own engine: over ten times
// faster, and Herdr does nothing meanwhile. store.js runs it, and draws by itself where there
// is no Node.
//   node draw.mjs '{ folder, size, rects, jobs: [{ dir, key, scene, skin, palette, still }], keep?: [dir], most? }'
// A folder holds one picture for good: its name comes from its key, and the key is written
// last. Done already: left alone. With `most`, the oldest beyond that many go, `keep` never.
import { mkdirSync, writeFileSync, renameSync, readFileSync, readdirSync, statSync, utimesSync, rmSync } from "node:fs";
import { join } from "node:path";
import { plan, build } from "./build.js";
import { sceneById } from "./index.js";

const { folder, size, rects, jobs, keep = [], most } = JSON.parse(process.argv[2]);
const read = (path) => { try { return readFileSync(path, "utf8"); } catch { return null; } };
for (const { dir, key, scene, skin, palette, still } of jobs) {
  const at = join(folder, dir), now = new Date();
  // Two of us may draw the same one: each writes its own files, then puts them in place.
  const put = (name, text) => { const path = join(at, name), own = `${path}.${process.pid}`; writeFileSync(own, text); renameSync(own, path); };
  if (read(join(at, "key.txt")) === key) { utimesSync(join(at, "key.txt"), now, now); continue; }
  mkdirSync(at, { recursive: true });
  const p = plan(sceneById(scene), size, rects, palette, skin), work = build(p, { still });
  let s; while (!(s = work.next()).done);
  put("back.svg", s.value.back); put("front.svg", s.value.front);
  if (!still) Object.keys(p.sprites).forEach((name, i) => put(`${i}.svg`, s.value.sheets[name]));
  put("key.txt", key);
}
if (most) {
  const stay = new Set([...keep, ...jobs.map((j) => j.dir)]), when = (dir) => { try { return statSync(join(folder, dir, "key.txt")).mtimeMs; } catch { return null; } };
  const old = readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z0-9]+$/.test(d.name) && !stay.has(d.name)).map((d) => [d.name, when(d.name)]).filter(([, t]) => t !== null).sort((a, b) => b[1] - a[1]);
  for (const [dir] of old.slice(Math.max(0, most - stay.size))) rmSync(join(folder, dir), { recursive: true, force: true });
}

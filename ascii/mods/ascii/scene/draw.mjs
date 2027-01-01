// The pictures of a scene, made by Node instead of Herdr's own engine: over ten times
// faster, and Herdr does nothing meanwhile. stage.js runs it, and draws by itself where there is no Node.
//   node draw.mjs '{ folder, scene, size, rects, palette, still, jobs: [{ set, key, skin }] }'
// A set's key is written last: a set without its key is not finished.
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { plan, build } from "./build.js";
import { sceneById } from "./index.js";

const { folder, scene, size, rects, palette, still, jobs } = JSON.parse(process.argv[2]);
for (const { set, key, skin } of jobs) {
  const dir = join(folder, set), put = (name, text) => { const path = join(dir, name); writeFileSync(`${path}.new`, text); renameSync(`${path}.new`, path); };
  mkdirSync(dir, { recursive: true });
  put("key.txt", "");
  const p = plan(sceneById(scene), size, rects, palette, skin), work = build(p, { still });
  let s; while (!(s = work.next()).done);
  put("back.svg", s.value.back); put("front.svg", s.value.front);
  if (!still) Object.keys(p.sprites).forEach((name, i) => put(`${i}.svg`, s.value.sheets[name]));
  put("key.txt", key);
}

// The pictures of scenes on disk, and what Herdr has of them in memory. One folder a picture,
// named after what it shows, next to the mod (writing inside it would reload it). Shared by
// the scene on screen (stage.js) and what gets it ready (ahead.js).
import { image } from "gpui-kit";
import { appHome, exec, readTextFile, writeTextFile, shared, setShared, theme } from "herdr";
import { plan, build } from "./build.js";
import { PROFILES } from "./profiles.js";
import { scenesFor, pickedIn, sceneFor } from "./index.js";
import { place, placeAlone } from "../env/layout.js";
import { ALONE, visibilityOf } from "../env/inks.js";
import { chosen, library } from "../themes.js";
import { completePalette, paletteFromHerdr } from "../themecolors.js";
import { animated, panelMode } from "../panels.js";
import { skin } from "../skins.js";

const FOLDER = "mods/ascii-scene", VERSION = 10; // VERSION: up when kit.js or a scene draws differently
const SLICE = 7, REST = 5, MOST = 120; // ms: work, pause; folders kept
export const LOAD = 450; // ms Herdr may take to read pictures
// ---- what to show

// Herdr just started and the themes are still being read: any scene would be the wrong one.
// Asked at every beat, and chosen() goes through the whole library: only until it is known.
const born = Date.now();
let known = false;
export const early = () => !known && !(known = Boolean(chosen()) || Date.now() - born > 4000);

// What the person chose: each theme's scene, by name, and the cat or not.
const PICKS = "ascii.scene.picks";
export const withCat = () => shared("ascii.cat") !== false;
const choice = () => ({ picks: shared(PICKS), cat: withCat() });
// The scenes of the theme on screen, and which one shows: { id, list, at }.
export const scenesNow = () => { const all = scenesFor(chosen()); return { ...all, at: pickedIn(all, shared(PICKS)) }; };
const picksWith = (id, name) => ({ ...shared(PICKS), [id]: name });
export const pickScene = (id, name) => setShared(PICKS, picksWith(id, name));
const framed = (scene, size, alone) => ({ scene, size, alone, rects: alone ? placeAlone(size) : place(size) });
// { scene, size, alone, rects, palette, skin, still } for a panel of that size, with the look of
// now. alone: the panels are faint or hidden, so nothing of it need be calm.
export function wanted(size) {
  const t = chosen();
  return { ...framed(sceneFor(t, choice()), size, visibilityOf(shared("ascii.panels")) <= ALONE), palette: completePalette(t?.palette ?? {}) ?? paletteFromHerdr(theme()), skin: skin().id, still: !animated() };
}
const textHash = (s, h = 5381) => { for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const hashes = new WeakMap(); // a palette -> its hash: asked at every beat
const paletteHash = (p) => { let h = hashes.get(p); if (!h) hashes.set(p, h = textHash(JSON.stringify(p))); return h; };
const lookOf = (f) => [VERSION, f.scene.id, paletteHash(f.palette), f.scene.letters ? f.skin : "", f.still ? "still" : "live", f.alone ? "alone" : ""].join(" ");
export const keyOf = (f) => `${lookOf(f)} ${Math.round(f.size.width)} ${Math.round(f.size.height)}`;
const dirOf = (key) => textHash(key) + textHash(key, 52711);
const pathOf = (name) => `${appHome()}/${FOLDER}/${name}`;

// The panel's last size, for the next time it opens.
export const lastSize = () => shared("ascii.scene.size")?.[panelMode()] ?? null;
export function keepSize(size) {
  const old = lastSize();
  if (!old || old.width !== size.width || old.height !== size.height) setShared("ascii.scene.size", { ...shared("ascii.scene.size"), [panelMode()]: { width: size.width, height: size.height } });
}

// ---- what is in memory: key -> entry

const loaded = new Map();
export const load = (entry) => loaded.set(entry.key, entry);
// That very picture, else the same one at another size.
export function inMemory(f, key = keyOf(f)) {
  const exact = loaded.get(key);
  if (exact) return exact;
  const look = lookOf(f);
  return [...loaded.values()].findLast((e) => e.look === look) ?? null;
}

// ---- drawing

const jobOf = (f) => { const key = keyOf(f); return { dir: dirOf(key), key, scene: f.scene.id, skin: f.skin, palette: f.palette, still: f.still, size: f.size, rects: f.rects }; };
async function node(f, jobs, { nice = false, ...more } = {}) {
  const args = [`${appHome()}/mods/ascii/scene/draw.mjs`, JSON.stringify({ folder: pathOf(""), jobs, ...more })];
  try { return (await (nice ? exec("nice", ["-n", "15", "node", ...args], { timeout: 120000 }) : exec("node", args, { timeout: 5000 }))).code === 0; } catch { return false; }
}
async function put(name, text) {
  for (let tries = 0; ; tries++) {
    const old = await readTextFile(pathOf(name));
    if (old === text) return;
    try { return await writeTextFile(pathOf(name), text, old); } catch (e) { if (tries > 1) throw e; }
  }
}

// Its pictures, on disk when this settles: { key, look, dir, plan, still, files }, or null when
// go() said to stop.
export async function make(cx, f, go) {
  const { key, dir, ...job } = jobOf(f), p = plan(f.scene, f.size, f.rects, f.palette, f.skin), names = f.still ? [] : Object.keys(p.sprites);
  const entry = { key, dir, look: lookOf(f), plan: p, still: f.still, width: f.size.width, height: f.size.height, files: Object.fromEntries(names.map((n, i) => [n, `${FOLDER}/${dir}/${i}.svg`])) };
  if ((await readTextFile(pathOf(`${dir}/key.txt`))) === key || (await node(f, [{ key, dir, ...job }]))) return go() ? entry : null;
  // Without Node: here, a few milliseconds at a time.
  const work = build(p, { still: f.still });
  let s, start = Date.now();
  while (!(s = work.next()).done) if (Date.now() - start > SLICE) { await cx.sleep(REST); if (!go()) return null; start = Date.now(); }
  await exec("mkdir", ["-p", pathOf(dir)]);
  for (const [name, text] of [["back", s.value.back], ["front", s.value.front], ...names.map((n, i) => [i, s.value.sheets[n]])]) { if (!go()) return null; await put(`${dir}/${name}.svg`, text); }
  await put(`${dir}/key.txt`, key);
  return go() ? entry : null;
}

// On disk before they are asked for: the other way to see this one, this theme's other scenes,
// this one in every skin, then every theme there is.
export function makeOthers(f) {
  const { id, list } = scenesNow(), all = [{ ...f, ...framed(f.scene, f.size, !f.alone) }, ...list.map(({ name }) => ({ ...f, scene: sceneFor(chosen(), { ...choice(), picks: picksWith(id, name) }) })), ...Object.keys(PROFILES).map((skin) => ({ ...f, skin })), ...library().all().flatMap((t) => { const palette = completePalette(t.palette ?? {}); return palette ? [{ ...f, scene: sceneFor(t, choice()), palette }] : []; })];
  const jobs = new Map(all.map((x) => { const j = jobOf(x); return [j.key, j]; }));
  return node(f, [...jobs.values()], { nice: true, keep: [...loaded.values()].map((e) => e.dir), most: MOST });
}

// ---- pictures

export const back = (e) => image(`${FOLDER}/${e.dir}/back.svg`);
export const front = (e) => image(`${FOLDER}/${e.dir}/front.svg`);
export const everyPicture = (e) => [back(e), front(e), ...Object.values(e.files).map((file) => image(file))];

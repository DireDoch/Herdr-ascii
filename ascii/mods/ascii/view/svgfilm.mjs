#!/usr/bin/env node
// Films a moving SVG (SMIL and CSS) into a looping animated WebP:
//   node svgfilm.mjs in.svg out.webp
// Run by the Images panel, outside Herdr. Chrome draws, since nothing smaller plays both
// kinds; it is driven frame by frame, so the result doesn't depend on the machine's speed.
// An SVG is a stranger's code: its scripts are off, and it gets no network and no files.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, accessSync, constants } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { timeline, clock } from "./timeline.mjs";
import { ANIM_PIXELS } from "./formats.js";

const SIDE = 800, FPS = 24, TIMEOUT = 50_000;
const BROWSERS = ["chromium", "google-chrome-stable", "google-chrome", "chromium-browser", "brave", "brave-browser", "microsoft-edge-stable"];

const [input, output] = process.argv.slice(2);
const find = (names) => {
  for (const n of names) for (const d of (process.env.PATH ?? "").split(delimiter)) {
    try { accessSync(join(d, n), constants.X_OK); return join(d, n); } catch {}
  }
  return null;
};

const browser = find(BROWSERS);
if (!browser) { console.error("needs Chrome or Chromium to play this SVG"); process.exit(3); }

const profile = mkdtempSync(join(tmpdir(), "herdr-svg-"));
const chrome = spawn(browser, ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
  "--disable-extensions", "--disable-background-networking", "--disable-sync", "--mute-audio", "--hide-scrollbars", "--force-color-profile=srgb",
  "--host-resolver-rules=MAP * ~NOTFOUND", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], detached: true });
const gone = new Promise((r) => { chrome.on("exit", r); chrome.on("error", r); });
let encoder;
// Chrome and its helpers are a process group of their own; its profile goes once they're gone.
let ending = false;
const end = async (code) => {
  if (ending) return;
  ending = true;
  encoder?.kill("SIGKILL");
  try { process.kill(-chrome.pid, "SIGKILL"); } catch {}
  await gone;
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 30 }); } catch {}
  process.exit(code);
};
const fail = (e) => { if (!ending) console.error(e?.message ?? String(e)); return end(1); };
setTimeout(() => fail("took too long"), TIMEOUT).unref();
for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => fail(s));
chrome.on("error", fail);

// The DevTools protocol over the pipe: messages end with a NUL.
let id = 0, rest = Buffer.alloc(0);
const waiting = new Map();
chrome.stdio[4].on("data", (d) => {
  rest = Buffer.concat([rest, d]);
  for (let i; (i = rest.indexOf(0)) >= 0; rest = rest.subarray(i + 1)) {
    const m = JSON.parse(rest.subarray(0, i)), w = waiting.get(m.id);
    if (w) { waiting.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result); }
  }
});
chrome.stdio[3].on("error", fail);
chrome.on("exit", () => { for (const w of waiting.values()) w.reject(new Error("Chrome stopped")); });
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  waiting.set(++id, { resolve, reject });
  chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
});

// In the page. Freezes everything and says what moves; then __seek(t) shows an instant.
function survey(side) {
  const root = document.documentElement;
  if (root.localName !== "svg") throw new Error("not an SVG");
  const vb = root.viewBox?.baseVal, pct = (l) => !l || l.unitType === 2;
  let w = pct(root.width?.baseVal) ? 0 : root.width.baseVal.value, h = pct(root.height?.baseVal) ? 0 : root.height.baseVal.value;
  const boxed = vb && vb.width > 0 && vb.height > 0;
  if (!w && !h) [w, h] = boxed ? [vb.width, vb.height] : [300, 150];
  else if (!w || !h) { const r = boxed ? vb.width / vb.height : 2; if (w) h = w / r; else w = h * r; }
  if (!boxed) root.setAttribute("viewBox", `0 0 ${w} ${h}`);
  const k = side / Math.max(w, h), size = { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  root.setAttribute("width", size.w); root.setAttribute("height", size.h);
  root.pauseAnimations();
  const smil = [...document.querySelectorAll("animate,animateTransform,animateMotion,animateColor,set")].map((e) => ({
    begin: e.getAttribute("begin"), dur: e.getAttribute("dur"), count: e.getAttribute("repeatCount"), total: e.getAttribute("repeatDur") }));
  const css = document.getAnimations().map((a) => {
    a.pause();
    const t = a.effect.getComputedTiming(), twice = t.direction.startsWith("alternate") && t.iterations === Infinity;
    return { delay: t.delay / 1000, period: (t.duration * (twice ? 2 : 1)) / 1000, count: t.iterations === Infinity ? -1 : t.iterations };
  });
  globalThis.__seek = (t) => { root.setCurrentTime(t); for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; } };
  return { size, smil, css };
}

try {
  let svg = readFileSync(input);
  if (svg[0] === 0x1f && svg[1] === 0x8b) svg = (await import("node:zlib")).gunzipSync(svg);
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const page = (m, p) => send(m, p, sessionId);
  const run = async (expression) => {
    const r = await page("Runtime.evaluate", { expression, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] ?? "page error");
    return r.result.value;
  };
  await page("Emulation.setScriptExecutionDisabled", { value: true });
  await page("Network.enable");
  await page("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  await page("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  const nav = await page("Page.navigate", { url: `data:image/svg+xml;base64,${svg.toString("base64")}` });
  if (nav.errorText) throw new Error(nav.errorText);
  while ((await run("document.readyState + document.contentType")) !== "completeimage/svg+xml") await new Promise((r) => setTimeout(r, 10));

  let found = await run(`(${survey})(${SIDE})`);
  const film = timeline([
    ...found.smil.flatMap((s) => {
      const delay = Math.min(...(s.begin ?? "0").split(";").map((b) => clock(b) ?? Infinity)), period = clock(s.dur);
      if (delay === Infinity) return []; // waits for a click
      const endless = s.count === "indefinite" || s.total === "indefinite";
      return [{ delay, period: s.dur ? period ?? 0 : 0.002, count: endless ? Infinity : Number(s.count) || 1 }];
    }),
    ...found.css.map((c) => ({ ...c, count: c.count < 0 ? Infinity : c.count })),
  ]);
  if (!film) throw new Error("nothing moves");

  const frames = Math.max(2, Math.round(film.length * FPS)), side = Math.min(SIDE, Math.floor(SIDE * Math.sqrt(ANIM_PIXELS / (found.size.w * found.size.h * frames))));
  if (side < SIDE) found = await run(`(${survey})(${side})`);
  const { w, h } = found.size;
  await page("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });

  encoder = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", `${FPS}`, "-c:v", "png", "-i", "-",
    "-c:v", "libwebp_anim", "-pix_fmt", "yuva420p", "-quality", "85", "-compression_level", "2", "-loop", "0", output], { stdio: ["pipe", "ignore", "inherit"] });
  const encoded = new Promise((resolve, reject) => { encoder.on("error", reject); encoder.on("exit", (c) => (c ? reject(new Error("ffmpeg failed")) : resolve())); });
  encoder.stdin.on("error", () => {});
  encoded.catch(() => {});
  for (let i = 0; i < frames; i++) {
    await run(`__seek(${film.start + (i * film.length) / frames})`);
    const { data } = await page("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    if (!encoder.stdin.write(Buffer.from(data, "base64"))) await Promise.race([new Promise((r) => encoder.stdin.once("drain", r)), encoded]);
  }
  encoder.stdin.end();
  await encoded;
  console.log(JSON.stringify({ w, h, frames, seconds: film.length }));
  await end(0);
} catch (e) { await fail(e); }

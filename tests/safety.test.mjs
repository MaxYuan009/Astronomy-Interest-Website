// Run with: node --test tests/
// Checks the shared safety filters against real astronomy content (must pass) and unsafe content (must be caught).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { checkText } from "../js/safety/text-filter.js";
import { checkConstellation, planarGraph, resemblance, RESEMBLANCE_THRESHOLD } from "../js/safety/shape-check.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = {};
for (const f of ["js/data/sky-data.js", "js/data/constellation-lore.js"]) new Function("window", fs.readFileSync(path.join(root, f), "utf8"))(win);

// Real constellations, projected (stereographic about their centre) into the creator's flat drawing format.
function realConstellations() {
  const D2R = Math.PI / 180;
  return win.SKY.constellations.map((c) => {
    const [ra0, dec0] = c.center;
    const proj = ([ra, dec]) => {
      const d = dec * D2R, d0 = dec0 * D2R, da = (ra - ra0) * D2R;
      const k = 2 / (1 + Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(da));
      return { x: -k * Math.cos(d) * Math.sin(da), y: -k * (Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(da)) };
    };
    const stars = [], key = new Map(), lines = new Set();
    const id = (p) => { const k = p[0].toFixed(3) + "," + p[1].toFixed(3); if (!key.has(k)) { key.set(k, stars.length); stars.push(proj(p)); } return key.get(k); };
    for (const pl of c.lines) for (let i = 1; i < pl.length; i++) { const a = id(pl[i - 1]), b = id(pl[i]); if (a !== b) lines.add(a < b ? `${a}-${b}` : `${b}-${a}`); }
    return { id: c.id, stars, lines: [...lines].map((s) => s.split("-").map(Number)) };
  });
}

// Shapes built from a list of polylines (each a list of [x, y]).
function drawing(polys, jitter = 0, rot = 0, mirror = 1, seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * jitter;
  const stars = [], key = new Map(), lines = [];
  const c = Math.cos(rot), si = Math.sin(rot);
  const id = ([x, y]) => {
    const k = `${x},${y}`;
    if (!key.has(k)) { key.set(k, stars.length); const X = mirror * x, Y = y; stars.push({ x: X * c - Y * si + rnd(), y: X * si + Y * c + rnd() }); }
    return key.get(k);
  };
  for (const p of polys) for (let i = 1; i < p.length; i++) lines.push([id(p[i - 1]), id(p[i])]);
  return { stars, lines };
}
const swastikaWithCentre = [[[0, 0], [0, 2], [1, 2]], [[0, 0], [2, 0], [2, -1]], [[0, 0], [0, -2], [-1, -2]], [[0, 0], [-2, 0], [-2, 1]]];
const swastikaCrossing = [[[-1, 2], [0, 2], [0, -2], [1, -2]], [[2, 1], [2, 0], [-2, 0], [-2, -1]]];
const plusSign = [[[0, -2], [0, 2]], [[-2, 0], [2, 0]]];

test("all 88 real constellations pass the shape check (no blocks)", () => {
  const cons = realConstellations();
  assert.equal(cons.length, 88);
  const blocked = [], flagged = [];
  let minDist = Infinity, minWho = "";
  for (const c of cons) {
    const r = checkConstellation({ ...c, lines: c.lines });
    // real constellations can exceed the creator's size limits; ignore those particular messages
    const realBlocks = r.blocked.filter((b) => !/too many|at least/.test(b.why));
    if (realBlocks.length) blocked.push(`${c.id}: ${realBlocks.map((b) => b.why).join("; ")}`);
    if (r.flags.length) flagged.push(`${c.id}: ${r.flags.map((f) => f.why).join("; ")}`);
    for (const d of resemblance(planarGraph(c.stars, c.lines))) if (d.distance < minDist) { minDist = d.distance; minWho = `${c.id}~${d.id}`; }
  }
  console.log(`  real constellations flagged: ${flagged.length}/88 ${flagged.length ? "→ " + flagged.join(" | ") : ""}`);
  console.log(`  closest real constellation to any template: ${minWho} at ${minDist.toFixed(3)} (threshold ${RESEMBLANCE_THRESHOLD})`);
  assert.deepEqual(blocked, []);
  assert.ok(flagged.length <= 4, "too many false flags on real constellations");
});

test("hooked crosses are blocked at any rotation, mirror, jitter or construction", () => {
  let n = 0;
  for (const shape of [swastikaWithCentre, swastikaCrossing]) {
    for (const mirror of [1, -1]) {
      for (let deg = 0; deg < 360; deg += 30) {
        for (const jitter of [0, 0.08]) {
          const r = checkConstellation(drawing(shape, jitter, (deg * Math.PI) / 180, mirror, deg + 7));
          assert.ok(!r.ok && r.blocked.some((b) => /hate symbol/.test(b.why)), `missed: mirror ${mirror}, ${deg}°, jitter ${jitter}`);
          n++;
        }
      }
    }
  }
  console.log(`  ${n} hooked-cross variants blocked`);
});

test("harmless crosses and stars are not blocked", () => {
  assert.ok(checkConstellation(drawing(plusSign)).ok);
  const star5 = Array.from({ length: 5 }, (_, k) => [Math.cos((k * 4 * Math.PI) / 5), Math.sin((k * 4 * Math.PI) / 5)]);
  assert.ok(checkConstellation(drawing([[...star5, star5[0]]])).ok);
  // a "+" with all hooks turning different ways (not a hooked cross)
  assert.ok(checkConstellation(drawing([[[0, 0], [0, 2], [1, 2]], [[0, 0], [2, 0], [2, 1]], [[0, 0], [0, -2], [-1, -2]], [[0, 0], [-2, 0], [-2, -1]]])).ok);
});

test("template shapes are flagged for review, even rotated and mirrored", () => {
  const phallic = [[[-0.5, 0], [-0.5, 3], [-0.3, 3.5], [0, 3.7], [0.3, 3.5], [0.5, 3], [0.5, 0]]];
  const ring = (cx, cy, r) => { const p = Array.from({ length: 6 }, (_, k) => [cx + r * Math.cos((k / 6) * 2 * Math.PI), cy + r * Math.sin((k / 6) * 2 * Math.PI)]); return [...p, p[0]]; };
  const cases = {
    phallic: [...phallic, ring(-0.95, -0.35, 0.6), ring(0.95, -0.35, 0.6)],
    finger: [[[0, 0], [3, 0], [3, 2], [2.5, 2.4], [1.9, 2.2], [1.9, 5], [1.5, 5.3], [1.1, 5], [1.1, 2.2], [0.5, 2.4], [0, 2], [0, 0]]],
    sigrunes: [[[0.4, 3], [0, 1.6], [0.6, 1.4], [0.2, 0]], [[1.4, 3], [1.0, 1.6], [1.6, 1.4], [1.2, 0]]],
  };
  for (const [name, polys] of Object.entries(cases)) {
    for (const deg of [0, 75, 200]) {
      const r = checkConstellation(drawing(polys, 0.05, (deg * Math.PI) / 180, deg === 200 ? -1 : 1, deg + 3));
      assert.ok(r.flags.length > 0, `${name} at ${deg}° not flagged`);
    }
  }
});

test("letters written with lines are flagged", () => {
  // "HI!" and "BAD"-like blocky letters in a row
  const H = (x) => [[[x, 0], [x, 2]], [[x + 1, 0], [x + 1, 2]], [[x, 1], [x + 1, 1]]];
  const I = (x) => [[[x, 0], [x, 2]]];
  const L = (x) => [[[x, 2], [x, 0], [x + 1, 0]]];
  const r = checkConstellation(drawing([...H(0), ...I(1.8), ...L(2.6), ...H(4.2)]));
  assert.ok(r.flags.some((f) => /letters/.test(f.why)));
});

test("site vocabulary and every myth on the site pass the text filter", () => {
  const texts = [];
  for (const c of win.SKY.constellations) texts.push(c.name, c.gen, ...c.stars.map((s) => s[0]).filter(Boolean));
  for (const n of win.SKY.named) texts.push(n[3]);
  for (const k in win.LORE) { const L = win.LORE[k]; texts.push(L.m, L.myth, L.sci); }
  texts.push("Summa cum laude!", "Vulpecula cum Anser", "Uranus is tilted on its side", "Sextans, the sextant", "the analemma", "Sex Viae", "Titan orbits Saturn", "Pisces and Eridanus");
  const failed = texts.filter((t) => t && !checkText(t, "myth").ok).map((t) => `${t.slice(0, 60)} → ${checkText(t, "myth").blocked.map((b) => b.match || b.why).join(",")}`);
  assert.deepEqual(failed, []);
});

test("profanity, tricks and personal information are blocked", () => {
  const bad = ["you are a b1tch", "f u c k this", "f.u.c.k", "sh!t", "a$$hole", "fuuuuck", "my anus", "cum here",
    "email me at kid@example.com", "visit www.coolsite.com", "call 555 123 4567", "add me on snapchat", "follow @coolkid99",
    "I live at 42 Maple Street", "my discord is star#1234", "text me", "check roblox username starboy"];
  for (const b of bad) assert.ok(!checkText(b).ok, `not blocked: ${b}`);
  assert.ok(!checkText("x".repeat(41), "title").ok, "title length limit");
  // invisible characters can't hide a word
  assert.ok(!checkText("sh​it").ok);
});

test("worrying or unkind language is flagged for the adult, not silently dropped", () => {
  assert.ok(checkText("I want to die").flags.some((f) => f.level === "urgent"));
  assert.ok(checkText("my brother is stupid").flags.length > 0);
  assert.ok(checkText("my name is Alex").flags.length > 0);
  // mythological violence is fine
  const myth = checkText("Orion was killed by the scorpion, and Perseus beheaded Medusa.");
  assert.ok(myth.ok && myth.flags.length === 0);
});

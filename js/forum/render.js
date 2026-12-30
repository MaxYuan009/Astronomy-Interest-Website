// Drawing helpers for creations: used by the Creator Studio, the forum gallery and the teacher review page.
import { generate, customPreset } from "../galaxy-core.js";

const D2R = Math.PI / 180;
export const REAL_FIELD = 34; // degrees across the real-sky patch shown in the constellation maker

// Stereographic projection of the real sky about `center` into the unit square (x right, y down; RA increases left).
export function projectReal(ra, dec, [ra0, dec0]) {
  const d = dec * D2R, d0 = dec0 * D2R, da = (ra - ra0) * D2R;
  const cosc = Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(da);
  const k = 2 / (1 + cosc);
  const X = k * Math.cos(d) * Math.sin(da), Y = k * (Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(da));
  const S = 2 * Math.tan((REAL_FIELD / 2) * D2R) * 2; // full width in projection units
  return { x: 0.5 - X / S, y: 0.5 - Y / S, front: cosc > 0.2 };
}
export function unprojectReal(x, y, [ra0, dec0]) {
  const S = 2 * Math.tan((REAL_FIELD / 2) * D2R) * 2;
  const X = (0.5 - x) * S, Y = (0.5 - y) * S;
  const rho = Math.hypot(X, Y);
  if (rho < 1e-9) return { ra: ra0, dec: dec0 };
  const c = 2 * Math.atan(rho / 2), d0 = dec0 * D2R;
  const dec = Math.asin(Math.cos(c) * Math.sin(d0) + (Y * Math.sin(c) * Math.cos(d0)) / rho) / D2R;
  const ra = ra0 + Math.atan2(X * Math.sin(c), rho * Math.cos(d0) * Math.cos(c) - Y * Math.sin(d0) * Math.sin(c)) / D2R;
  return { ra: (ra + 360) % 360, dec };
}

const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const seeded = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

export function fitCanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function drawSkyBackground(ctx, w, h, seedText) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, "#0d1233");
  g.addColorStop(1, "#03040b");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const rnd = seeded(hash(seedText));
  for (let i = 0; i < (w * h) / 900; i++) {
    ctx.fillStyle = `rgba(220,225,255,${0.15 + rnd() * 0.45})`;
    ctx.fillRect(rnd() * w, rnd() * h, rnd() < 0.9 ? 1 : 1.6, rnd() < 0.9 ? 1 : 1.6);
  }
}

// Real stars from window.SKY (if loaded) inside a real-sky patch
export function drawRealStars(ctx, w, h, center, dim = 1) {
  const S = window.SKY?.stars;
  if (!S) return;
  const side = Math.min(w, h), ox = (w - side) / 2, oy = (h - side) / 2;
  for (let i = 0; i < S.length; i += 4) {
    const mag = S[i + 2];
    if (mag > 5.6) break;
    const p = projectReal(S[i], S[i + 1], center);
    if (!p.front || p.x < -0.02 || p.x > 1.02 || p.y < -0.02 || p.y > 1.02) continue;
    ctx.fillStyle = `rgba(210,220,255,${(0.25 + (5.6 - mag) * 0.12) * dim})`;
    ctx.beginPath();
    ctx.arc(ox + p.x * side, oy + p.y * side, Math.max(0.6, (5.8 - mag) * 0.45), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawConstellation(canvas, creation, { highlight = -1, showReal = true } = {}) {
  const { ctx, w, h } = fitCanvas(canvas);
  const d = creation.data || { stars: [], lines: [] };
  drawSkyBackground(ctx, w, h, creation.title || "sky");
  const side = Math.min(w, h), ox = (w - side) / 2, oy = (h - side) / 2;
  if (d.mode === "real" && d.center && showReal) drawRealStars(ctx, w, h, d.center, 0.8);
  const P = (s) => [ox + s.x * side, oy + s.y * side];
  ctx.strokeStyle = "rgba(232,195,106,0.9)";
  ctx.lineWidth = Math.max(1.2, side / 260);
  ctx.lineCap = "round";
  for (const [a, b] of d.lines || []) {
    if (!d.stars[a] || !d.stars[b]) continue;
    ctx.beginPath(); ctx.moveTo(...P(d.stars[a])); ctx.lineTo(...P(d.stars[b])); ctx.stroke();
  }
  d.stars.forEach((s, i) => {
    const [x, y] = P(s);
    const r = Math.max(1.6, (6.2 - (s.mag ?? 3)) * side / 300);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.5);
    g.addColorStop(0, "rgba(255,255,255,0.85)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i === highlight ? "#e8c36a" : "#fff";
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  });
}

// Flat preview of a galaxy using the same generator as the 3D view
const galaxyCache = new Map();
export function drawGalaxy(canvas, creation, { stars = 9000, incl = 50 } = {}) {
  const { ctx, w, h } = fitCanvas(canvas);
  ctx.fillStyle = "#020309";
  ctx.fillRect(0, 0, w, h);
  const params = { ...creation.data, seed: creation.title || "galaxy" };
  const key = JSON.stringify(params) + stars;
  let pts = galaxyCache.get(key);
  if (!pts) {
    const g = generate(customPreset(params), stars).stars;
    const A = (n) => g.getAttribute(n).array;
    const rad = A("aRadius"), ang = A("aAngle"), hgt = A("aHeight"), tilt = A("aTilt"), col = A("aColor"), size = A("aSize");
    const ci = Math.cos(incl * D2R), si = Math.sin(incl * D2R);
    pts = [];
    for (let k = 0; k < rad.length; k++) {
      let x = rad[k] * Math.cos(ang[k]), y = hgt[k], z = rad[k] * Math.sin(ang[k]);
      const a = tilt[k * 2], n = tilt[k * 2 + 1];
      [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
      [x, z] = [x * Math.cos(n) + z * Math.sin(n), -x * Math.sin(n) + z * Math.cos(n)];
      pts.push([x, z * ci - y * si, col[k * 3], col[k * 3 + 1], col[k * 3 + 2], size[k]]);
    }
    galaxyCache.set(key, pts);
    if (galaxyCache.size > 40) galaxyCache.delete(galaxyCache.keys().next().value);
  }
  const s = Math.min(w, h) / 24;
  ctx.globalCompositeOperation = "lighter";
  for (const [x, y, r, g, b, sz] of pts) {
    ctx.fillStyle = `rgba(${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0},0.55)`;
    const d = Math.max(0.8, sz * s * 0.06);
    ctx.fillRect(w / 2 + x * s - d / 2, h / 2 + y * s - d / 2, d, d);
  }
  ctx.globalCompositeOperation = "source-over";
}

export function starColorFor(m) {
  return m >= 2 ? "#cad7ff" : m >= 1.2 ? "#f4f4ff" : m >= 0.8 ? "#fff1c9" : m >= 0.45 ? "#ffd29a" : "#ff9f6e";
}

// Top-down solar system; distances on a square-root scale so close and far planets both fit
export function drawSystem(canvas, creation, t = 0) {
  const { ctx, w, h } = fitCanvas(canvas);
  drawSkyBackground(ctx, w, h, creation.title || "system");
  const d = creation.data || { starMass: 1, planets: [] };
  const amax = Math.max(1, ...d.planets.map((p) => p.a * (1 + p.e)));
  const R = Math.min(w, h) * 0.45;
  const sc = (r) => R * Math.sqrt(r / amax);
  const cx = w / 2, cy = h / 2;
  d.planets.forEach((p, k) => {
    const peri = (k * 137.5) * D2R;
    ctx.strokeStyle = "rgba(127,178,255,0.3)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let j = 0; j <= 96; j++) {
      const nu = (j / 96) * 2 * Math.PI, r = (p.a * (1 - p.e * p.e)) / (1 + p.e * Math.cos(nu));
      const x = cx + sc(r) * Math.cos(nu + peri), y = cy + sc(r) * Math.sin(nu + peri) * Math.cos(p.i * D2R * 0.6);
      j ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    // position from Kepler's equation, period from Kepler's third law (years)
    const period = Math.sqrt(p.a ** 3 / d.starMass);
    const M = ((t / period) * 2 * Math.PI + k) % (2 * Math.PI);
    let E = M;
    for (let it = 0; it < 6; it++) E -= (E - p.e * Math.sin(E) - M) / (1 - p.e * Math.cos(E));
    const nu = 2 * Math.atan2(Math.sqrt(1 + p.e) * Math.sin(E / 2), Math.sqrt(1 - p.e) * Math.cos(E / 2));
    const r = p.a * (1 - p.e * Math.cos(E));
    const x = cx + sc(r) * Math.cos(nu + peri), y = cy + sc(r) * Math.sin(nu + peri) * Math.cos(p.i * D2R * 0.6);
    const size = 2 + Math.log10(p.mass + 1) * 1.6;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
    for (let m = 0; m < (p.moons || 0); m++) {
      const ma = t * 6 + m * 2.1;
      ctx.fillStyle = "#ddd";
      ctx.beginPath(); ctx.arc(x + Math.cos(ma) * (size + 4 + m * 3), y + Math.sin(ma) * (size + 4 + m * 3), 1.2, 0, Math.PI * 2); ctx.fill();
    }
  });
  const sr = 6 + Math.pow(d.starMass, 0.5) * 6;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, sr * 3);
  g.addColorStop(0, starColorFor(d.starMass));
  g.addColorStop(0.3, starColorFor(d.starMass) + "88");
  g.addColorStop(1, "transparent");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(cx, cy, sr * 3, 0, Math.PI * 2); ctx.fill();
}

export function drawCreation(canvas, creation, t = 0) {
  if (creation.kind === "constellation") drawConstellation(canvas, creation);
  else if (creation.kind === "galaxy") drawGalaxy(canvas, creation, { stars: 6000 });
  else drawSystem(canvas, creation, t);
}

export const KIND_LABEL = { constellation: "Constellation", galaxy: "Galaxy", system: "Solar system" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Creator Studio: make a constellation, galaxy or solar system, write its myth, save it or share it with your class.
import { moderateCreation, describe, PALETTE, GALAXY_TYPES, GALAXY_TINTS } from "./safety/index.js";
import { getForum, drafts, ForumError } from "./forum/api.js";
import { drawConstellation, drawSystem, drawSkyBackground, drawRealStars, fitCanvas, projectReal, unprojectReal, esc, KIND_LABEL } from "./forum/render.js";
import { createGalaxyViewer } from "./galaxy-core.js";
import { customSystemScenario } from "./sim-scenarios.js";

const $ = (id) => document.getElementById(id);
const forum = getForum();
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- state
const blank = {
  constellation: () => ({ mode: "free", center: [83, 5], stars: [], lines: [] }),
  galaxy: () => ({ type: "spiral", arms: 2, pitch: 16, bulge: 0.15, barLength: 0, hii: 0.05, dust: true, tint: "classic" }),
  system: () => ({ starMass: 1, planets: [{ name: "Primus", a: 1, mass: 1, e: 0.02, i: 0, color: PALETTE[0], moons: 1 }] }),
};
let kind = ["constellation", "galaxy", "system"].includes(params.get("kind")) ? params.get("kind") : "constellation";
const work = { constellation: blank.constellation(), galaxy: blank.galaxy(), system: blank.system() };
const meta = { title: "", latin: "", myth: "", remixOf: null, localId: null };
let pen = null; // index of the star the next line starts from
const undoStack = [];

const creation = () => ({ kind, title: meta.title, latin: meta.latin, myth: meta.myth, remixOf: meta.remixOf, data: structuredClone(work[kind]) });

// ---------------------------------------------------------------- tabs
function setKind(k) {
  kind = k;
  document.querySelectorAll("[data-kind]").forEach((b) => b.classList.toggle("active", b.dataset.kind === k));
  ["constellation", "galaxy", "system"].forEach((x) => ($(`${x}Controls`).hidden = x !== k));
  $("conCanvas").hidden = k !== "constellation";
  $("sysCanvas").hidden = k !== "system";
  $("galaxyStage").hidden = k !== "galaxy";
  $("stageHint").textContent = {
    constellation: work.constellation.mode === "real" ? "Click real stars to join them with lines. Click empty sky to lift your pen. Drag to look around (before you add stars)." : "Click to place stars. Click a star to draw a line from it; click another to join them. Click the same star again to lift your pen.",
    galaxy: "Drag to turn your galaxy · scroll to zoom",
    system: "Your planets orbit at speeds set by Kepler’s laws (distances shown on a squeezed scale).",
  }[k];
  if (k === "galaxy") showGalaxy();
  refresh();
}
document.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => setKind(b.dataset.kind)));

// ---------------------------------------------------------------- constellation maker
const con = () => work.constellation;
const conCanvas = $("conCanvas");
function snapshot() { undoStack.push(JSON.stringify({ c: con(), pen })); if (undoStack.length > 100) undoStack.shift(); }
function drawCon() {
  const c = con();
  if (c.mode === "real") {
    const { ctx, w, h } = fitCanvas(conCanvas);
    drawSkyBackground(ctx, w, h, "real");
    drawRealStars(ctx, w, h, c.center, 1);
    overlayCon(ctx, w, h);
  } else {
    drawConstellation(conCanvas, { kind: "constellation", title: meta.title || "x", data: c }, { highlight: pen ?? -1 });
  }
  $("conCount").textContent = `${c.stars.length}/25 stars · ${c.lines.length}/30 lines`;
}
function overlayCon(ctx, w, h) {
  const c = con(), side = Math.min(w, h), ox = (w - side) / 2, oy = (h - side) / 2;
  ctx.strokeStyle = "rgba(232,195,106,0.95)";
  ctx.lineWidth = 2;
  for (const [a, b] of c.lines) { ctx.beginPath(); ctx.moveTo(ox + c.stars[a].x * side, oy + c.stars[a].y * side); ctx.lineTo(ox + c.stars[b].x * side, oy + c.stars[b].y * side); ctx.stroke(); }
  c.stars.forEach((s, i) => {
    ctx.strokeStyle = i === pen ? "#e8c36a" : "rgba(232,195,106,0.8)";
    ctx.lineWidth = i === pen ? 2.5 : 1.5;
    ctx.beginPath(); ctx.arc(ox + s.x * side, oy + s.y * side, 7, 0, Math.PI * 2); ctx.stroke();
  });
}
function canvasPoint(e) {
  const r = conCanvas.getBoundingClientRect(), side = Math.min(r.width, r.height);
  return { x: (e.clientX - r.left - (r.width - side) / 2) / side, y: (e.clientY - r.top - (r.height - side) / 2) / side, side };
}
function nearestStar(p) {
  let best = -1, bd = 16 / p.side;
  con().stars.forEach((s, i) => { const d = Math.hypot(s.x - p.x, s.y - p.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
function nearestRealStar(p) {
  const S = window.SKY?.stars;
  if (!S) return null;
  let best = null, bd = 14 / p.side;
  for (let i = 0; i < S.length; i += 4) {
    if (S[i + 2] > 5.6) break;
    const q = projectReal(S[i], S[i + 1], con().center);
    if (!q.front) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bd) { bd = d; best = { x: q.x, y: q.y, mag: S[i + 2], ra: S[i], dec: S[i + 1] }; }
  }
  return best;
}
function connect(a, b) {
  const c = con();
  if (a === null || a === b) return;
  if (c.lines.length >= 30) return note("That’s the most lines a constellation can have (30).");
  if (!c.lines.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) c.lines.push([a, b]);
}
let drag = null;
conCanvas.addEventListener("pointerdown", (e) => { conCanvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, moved: false, center: [...con().center] }; });
conCanvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true;
  const c = con();
  if (drag.moved && c.mode === "real" && c.stars.length === 0) {
    const r = conCanvas.getBoundingClientRect(), side = Math.min(r.width, r.height);
    const p0 = unprojectReal(0.5, 0.5, drag.center), p1 = unprojectReal(0.5 - (e.clientX - drag.x) / side, 0.5 - (e.clientY - drag.y) / side, drag.center);
    c.center = [p1.ra, Math.max(-85, Math.min(85, p1.dec))];
    void p0;
    drawCon();
  }
});
conCanvas.addEventListener("pointerup", (e) => {
  const d = drag;
  drag = null;
  if (!d || d.moved) { if (d?.moved && con().mode === "real" && con().stars.length) note("Clear your drawing to move to another patch of sky."); return; }
  const c = con(), p = canvasPoint(e);
  const hit = nearestStar(p);
  snapshot();
  if (hit >= 0) {
    if (pen === hit) pen = null; // tap the same star again: lift the pen
    else { connect(pen, hit); pen = hit; }
  } else if (c.mode === "free") {
    if (p.x < 0.02 || p.x > 0.98 || p.y < 0.02 || p.y > 0.98) { undoStack.pop(); return; }
    if (c.stars.length >= 25) { undoStack.pop(); return note("That’s the most stars a constellation can have (25)."); }
    c.stars.push({ x: +p.x.toFixed(4), y: +p.y.toFixed(4), mag: Number($("brightness").value) });
    const idx = c.stars.length - 1;
    connect(pen, idx);
    pen = idx;
  } else {
    const real = nearestRealStar(p);
    if (!real) { undoStack.pop(); pen = null; drawCon(); return; }
    if (c.stars.length >= 25) { undoStack.pop(); return note("That’s the most stars a constellation can have (25)."); }
    const r4 = (v) => +v.toFixed(4);
    c.stars.push({ x: r4(real.x), y: r4(real.y), mag: +real.mag.toFixed(2), ra: +real.ra.toFixed(3), dec: +real.dec.toFixed(3) });
    const idx = c.stars.length - 1;
    connect(pen, idx);
    pen = idx;
  }
  refresh();
});
conCanvas.addEventListener("contextmenu", (e) => { e.preventDefault(); pen = null; drawCon(); });
window.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea, select")) return;
  if (e.key === "Escape") { pen = null; drawCon(); }
  if ((e.ctrlKey || e.metaKey) && e.key === "z") { e.preventDefault(); undo(); }
});
function undo() {
  const last = undoStack.pop();
  if (!last) return;
  const s = JSON.parse(last);
  work.constellation = s.c;
  pen = s.pen;
  refresh();
}
$("undo").addEventListener("click", undo);
$("liftPen").addEventListener("click", () => { pen = null; drawCon(); });
$("clearCon").addEventListener("click", () => { snapshot(); const m = con().mode, ctr = con().center; work.constellation = { ...blank.constellation(), mode: m, center: ctr }; pen = null; refresh(); });
document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
  if (con().stars.length && !confirm("Switching mode clears your drawing. Continue?")) return;
  snapshot();
  work.constellation = { ...blank.constellation(), mode: b.dataset.mode, center: randomPatch() };
  pen = null;
  document.querySelectorAll("[data-mode]").forEach((x) => x.classList.toggle("active", x === b));
  $("brightnessRow").hidden = b.dataset.mode !== "free";
  $("newPatch").hidden = b.dataset.mode !== "real";
  setKind("constellation");
}));
function randomPatch() {
  // a patch with plenty of naked-eye stars
  const S = window.SKY?.stars;
  for (let tries = 0; tries < 40; tries++) {
    const ra = Math.random() * 360, dec = Math.asin(Math.random() * 1.7 - 0.85) * (180 / Math.PI);
    if (!S) return [ra, dec];
    let n = 0;
    for (let i = 0; i < S.length && S[i + 2] <= 4.5; i += 4) { const q = projectReal(S[i], S[i + 1], [ra, dec]); if (q.front && q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1) n++; }
    if (n >= 14) return [+ra.toFixed(2), +dec.toFixed(2)];
  }
  return [83, 5];
}
$("newPatch").addEventListener("click", () => {
  if (con().stars.length && !confirm("Moving to a new patch clears your drawing. Continue?")) return;
  snapshot();
  work.constellation = { ...blank.constellation(), mode: "real", center: randomPatch() };
  pen = null;
  refresh();
});

// ---------------------------------------------------------------- galaxy maker
let galaxyViewer = null;
let galaxyTimer = null;
function showGalaxy() {
  if (!galaxyViewer) galaxyViewer = createGalaxyViewer($("galaxyStage"), { stars: matchMedia("(pointer: coarse)").matches ? 25000 : 45000 });
  clearTimeout(galaxyTimer);
  galaxyTimer = setTimeout(() => galaxyViewer.show({ ...work.galaxy, seed: meta.title || "my galaxy" }), 80);
}
const g = () => work.galaxy;
$("gType").innerHTML = GALAXY_TYPES.map((t) => `<option value="${t}">${{ spiral: "Spiral", barred: "Barred spiral", lenticular: "Lenticular (lens-shaped)", elliptical: "Elliptical", irregular: "Irregular" }[t]}</option>`).join("");
$("gTints").innerHTML = GALAXY_TINTS.map((t) => `<button class="btn" data-tint="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join("");
const gInputs = [["gArms", "arms", (v) => v], ["gPitch", "pitch", (v) => `${v}°`], ["gBulge", "bulge", (v) => `${Math.round(v * 100)}%`], ["gBar", "barLength", (v) => v], ["gHii", "hii", (v) => `${Math.round(v * 100)}%`]];
function syncGalaxyUi() {
  $("gType").value = g().type;
  for (const [id, key, fmt] of gInputs) { $(id).value = g()[key]; $(id).previousElementSibling.querySelector("output").textContent = fmt(g()[key]); }
  $("gDust").checked = g().dust;
  document.querySelectorAll("[data-tint]").forEach((b) => b.classList.toggle("active", b.dataset.tint === g().tint));
  const spiral = ["spiral", "barred"].includes(g().type);
  $("gArms").disabled = $("gPitch").disabled = !spiral;
  $("gBar").disabled = !["barred", "irregular"].includes(g().type);
  $("gBulge").disabled = ["elliptical", "irregular"].includes(g().type);
}
$("gType").addEventListener("change", () => { g().type = $("gType").value; if (g().type === "barred" && g().barLength < 1.5) g().barLength = 2.4; syncGalaxyUi(); showGalaxy(); refresh(); });
for (const [id, key, fmt] of gInputs) $(id).addEventListener("input", () => { g()[key] = key === "arms" ? parseInt($(id).value, 10) : Number($(id).value); $(id).previousElementSibling.querySelector("output").textContent = fmt(g()[key]); showGalaxy(); refresh(); });
$("gDust").addEventListener("change", () => { g().dust = $("gDust").checked; showGalaxy(); refresh(); });
document.querySelectorAll("[data-tint]").forEach((b) => b.addEventListener("click", () => { g().tint = b.dataset.tint; syncGalaxyUi(); showGalaxy(); refresh(); }));

// ---------------------------------------------------------------- solar system maker
const sys = () => work.system;
const massLabel = (m) => (m < 0.3 ? "small, like Mars" : m < 3 ? "Earth-like" : m < 40 ? "an ice giant, like Neptune" : m < 150 ? "a gas giant, like Saturn" : "a giant, like Jupiter");
const logSlider = (v, lo, hi) => Math.log(v / lo) / Math.log(hi / lo); // value → 0..1
const fromLog = (t, lo, hi) => lo * Math.pow(hi / lo, t);
function renderPlanets() {
  $("planetRows").innerHTML = sys().planets.map((p, k) => `
    <div class="planet-row card" data-k="${k}">
      <div class="planet-head"><span class="dot" style="background:${p.color}"></span>
        <input type="text" maxlength="20" value="${esc(p.name)}" data-f="name" aria-label="Planet ${k + 1} name" />
        <button class="btn" data-remove="${k}" aria-label="Remove planet" ${sys().planets.length <= 1 ? "disabled" : ""}>✕</button></div>
      <label class="control">Distance from star <output>${p.a.toFixed(p.a < 1 ? 2 : 1)} AU</output></label>
      <input type="range" min="0" max="1" step="0.005" value="${logSlider(p.a, 0.05, 60)}" data-f="a" />
      <label class="control">Mass <output>${p.mass < 1 ? p.mass.toFixed(2) : Math.round(p.mass)} × Earth (${massLabel(p.mass)})</output></label>
      <input type="range" min="0" max="1" step="0.005" value="${logSlider(p.mass, 0.01, 5000)}" data-f="mass" />
      <label class="control">Orbit stretch (eccentricity) <output>${p.e.toFixed(2)}</output></label>
      <input type="range" min="0" max="0.7" step="0.01" value="${p.e}" data-f="e" />
      <label class="control">Tilt <output>${p.i}°</output></label>
      <input type="range" min="0" max="40" step="1" value="${p.i}" data-f="i" />
      <label class="control">Moons <output>${p.moons}</output></label>
      <input type="range" min="0" max="3" step="1" value="${p.moons}" data-f="moons" />
      <div class="swatches">${PALETTE.map((c) => `<button class="swatch ${c === p.color ? "active" : ""}" style="background:${c}" data-color="${c}" aria-label="Colour ${c}"></button>`).join("")}</div>
    </div>`).join("");
  $("addPlanet").disabled = sys().planets.length >= 8;
}
$("planetRows").addEventListener("input", (e) => {
  const row = e.target.closest("[data-k]");
  if (!row) return;
  const p = sys().planets[Number(row.dataset.k)], f = e.target.dataset.f;
  if (f === "name") p.name = e.target.value;
  else if (f === "a") p.a = +fromLog(Number(e.target.value), 0.05, 60).toFixed(3);
  else if (f === "mass") p.mass = +fromLog(Number(e.target.value), 0.01, 5000).toPrecision(3);
  else if (f === "moons") p.moons = parseInt(e.target.value, 10);
  else p[f] = Number(e.target.value);
  if (f !== "name") {
    const out = e.target.previousElementSibling.querySelector("output");
    out.textContent = f === "a" ? `${p.a.toFixed(p.a < 1 ? 2 : 1)} AU` : f === "mass" ? `${p.mass < 1 ? p.mass.toFixed(2) : Math.round(p.mass)} × Earth (${massLabel(p.mass)})` : f === "e" ? p.e.toFixed(2) : f === "i" ? `${p.i}°` : p.moons;
  }
  $("stability").textContent = "";
  refresh();
});
$("planetRows").addEventListener("click", (e) => {
  const row = e.target.closest("[data-k]");
  if (!row) return;
  const k = Number(row.dataset.k);
  if (e.target.dataset.remove !== undefined) { sys().planets.splice(k, 1); renderPlanets(); refresh(); }
  if (e.target.dataset.color) { sys().planets[k].color = e.target.dataset.color; renderPlanets(); refresh(); }
});
$("addPlanet").addEventListener("click", () => {
  const n = sys().planets.length;
  if (n >= 8) return;
  const last = sys().planets[n - 1];
  const names = ["Secundus", "Tertius", "Quartus", "Quintus", "Sextus", "Septimus", "Octavus"];
  sys().planets.push({ name: names[n - 1] || `Planet ${n + 1}`, a: +Math.min(60, (last?.a || 0.6) * 1.7).toFixed(2), mass: 5, e: 0.03, i: 1, color: PALETTE[n % PALETTE.length], moons: 0 });
  renderPlanets();
  refresh();
});
$("starMass").addEventListener("input", () => {
  sys().starMass = Number($("starMass").value);
  $("starMassOut").textContent = `${sys().starMass.toFixed(2)} × the Sun`;
  refresh();
});
let sysT = 0, lastFrame = performance.now();
function animateSystem(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (kind === "system") {
    const amax = Math.max(...sys().planets.map((p) => p.a));
    sysT += dt * Math.max(0.2, Math.sqrt(amax ** 3 / sys().starMass) / 10);
    drawSystem($("sysCanvas"), { title: meta.title || "x", data: sys() }, sysT);
  }
  requestAnimationFrame(animateSystem);
}
requestAnimationFrame(animateSystem);

// Stability test: the real N-body engine, in small slices so the page stays responsive.
$("testStability").addEventListener("click", () => {
  const sc = customSystemScenario(sys(), meta.title || "My solar system");
  const { sys: S } = sc.build();
  const amax = Math.max(...sys().planets.map((p) => p.a * (1 + p.e)));
  const startBodies = S.bodies.filter((b) => b.m > 1e-8).length;
  const goal = Math.min(1000, Math.max(100, Math.sqrt(amax ** 3 / sys().starMass) * 30));
  const t0 = performance.now();
  const out = $("stability");
  out.innerHTML = "Testing…";
  const lost = [];
  (function slice() {
    S.advance(goal / 200, 25);
    for (const ev of S.events.splice(0)) if (ev.lost.m > 1e-8) lost.push(`${ev.lost.name || "A planet"} crashed into ${ev.into.name || "something"}`);
    const star0 = S.bodies[0];
    for (const b of S.bodies) {
      if (b === star0 || b.m <= 1e-8 || b.escaped) continue;
      if (Math.hypot(b.x - star0.x, b.y - star0.y, b.z - star0.z) > amax * 6) { b.escaped = true; lost.push(`${b.name} was flung out of the system`); }
    }
    const done = S.t >= goal || performance.now() - t0 > 6000;
    out.innerHTML = `Simulated ${Math.round(S.t)} years…`;
    if (!done) return void setTimeout(slice, 0);
    const years = Math.round(S.t);
    out.innerHTML = lost.length
      ? `<span style="color:var(--rose)">Unstable!</span> Within ${years} years: ${esc(lost.join("; "))}. Try spreading your planets further apart or making them smaller.`
      : `<span style="color:#5fd38d">Stable for at least ${years} years</span> (${startBodies - 1} planet${startBodies > 2 ? "s" : ""} all still in orbit). Real solar systems need planets well spaced, like ours!`;
  })();
});
$("open3d").addEventListener("click", () => {
  try { localStorage.setItem("adastra.customSystem", JSON.stringify({ title: meta.title || "My solar system", data: sys() })); } catch { /* storage unavailable */ }
  window.open("simulator.html?custom=1", "_blank");
});

// ---------------------------------------------------------------- name, Latin helper & myth
const NOUNS = [["Felis", "Felis", "cat"], ["Canis", "Canis", "dog"], ["Lupus", "Lupi", "wolf"], ["Vulpes", "Vulpis", "fox"], ["Ursa", "Ursae", "bear"], ["Equus", "Equi", "horse"],
  ["Draco", "Draconis", "dragon"], ["Noctua", "Noctuae", "owl"], ["Aquila", "Aquilae", "eagle"], ["Delphinus", "Delphini", "dolphin"], ["Balaena", "Balaenae", "whale"], ["Testudo", "Testudinis", "tortoise"],
  ["Rana", "Ranae", "frog"], ["Apis", "Apis", "bee"], ["Papilio", "Papilionis", "butterfly"], ["Serpens", "Serpentis", "snake"], ["Leo", "Leonis", "lion"], ["Tigris", "Tigris", "tiger"],
  ["Elephas", "Elephantis", "elephant"], ["Corona", "Coronae", "crown"], ["Lucerna", "Lucernae", "lantern"], ["Clavis", "Clavis", "key"], ["Rota", "Rotae", "wheel"], ["Ancora", "Ancorae", "anchor"],
  ["Navis", "Navis", "ship"], ["Arbor", "Arboris", "tree"], ["Flos", "Floris", "flower"], ["Rosa", "Rosae", "rose"], ["Liber", "Libri", "book"], ["Gladius", "Gladii", "sword"],
  ["Turris", "Turris", "tower"], ["Mons", "Montis", "mountain"], ["Cithara", "Citharae", "lute"], ["Sagitta", "Sagittae", "arrow"], ["Scutum", "Scuti", "shield"], ["Horologium", "Horologii", "clock"],
  ["Puella", "Puellae", "girl"], ["Puer", "Pueri", "boy"], ["Regina", "Reginae", "queen"], ["Rex", "Regis", "king"], ["Nauta", "Nautae", "sailor"], ["Pictor", "Pictoris", "painter"]];
const ADJS = [["", "", ""], ["Major", "Majoris", "greater"], ["Minor", "Minoris", "lesser"], ["Australis", "Australis", "southern"], ["Borealis", "Borealis", "northern"], ["Volans", "Volantis", "flying"]];
$("latinNoun").innerHTML = `<option value="">Pick a word…</option>` + NOUNS.map(([n, , en], i) => `<option value="${i}">${en} → ${n}</option>`).join("");
$("latinAdj").innerHTML = ADJS.map(([a, , en], i) => `<option value="${i}">${en ? `${en} → ${a}` : "(no describing word)"}</option>`).join("");
function updateLatin() {
  const n = NOUNS[$("latinNoun").value], a = ADJS[$("latinAdj").value];
  if (!n) { $("latinPreview").textContent = ""; return; }
  const name = a[0] ? `${n[0]} ${a[0]}` : n[0], gen = a[0] ? `${n[1]} ${a[1]}` : n[1];
  $("latinPreview").innerHTML = `<b>${esc(name)}</b> (“the ${a[2] ? a[2] + " " : ""}${n[2]}”). Its brightest star would be called <span class="latin">α ${esc(gen)}</span>. <button class="btn" id="useLatin" style="padding:0.15rem 0.6rem;font-size:0.75rem">Use this name</button>`;
  $("useLatin").onclick = () => { meta.latin = name; $("latin").value = name; refresh(); };
}
$("latinNoun").addEventListener("change", updateLatin);
$("latinAdj").addEventListener("change", updateLatin);
for (const f of ["title", "latin", "myth"]) $(f).addEventListener("input", () => { meta[f] = $(f).value; if (f === "title" && kind === "galaxy") showGalaxy(); refresh(); });
document.querySelectorAll("[data-prompt]").forEach((b) => b.addEventListener("click", () => {
  const t = $("myth");
  t.value = (t.value.trim() ? t.value.trimEnd() + "\n\n" : "") + b.dataset.prompt + " ";
  meta.myth = t.value;
  t.focus();
  refresh();
}));

// ---------------------------------------------------------------- safety panel, save & share
let lastCheck = null;
function refresh() {
  if (kind === "constellation") drawCon();
  $("mythCount").textContent = `${meta.myth.length}/1500`;
  const r = moderateCreation(creation());
  lastCheck = r;
  const panel = $("safety");
  if (r.ok) {
    panel.className = "callout safe";
    panel.innerHTML = `✓ <b>Ready to share!</b> When you share it, your teacher checks it before your class can see it.`;
  } else {
    panel.className = "callout unsafe";
    panel.innerHTML = `<b>Before you can share:</b><ul>${r.blocked.slice(0, 6).map((b) => `<li>${esc(describe(b))}</li>`).join("")}</ul>`;
  }
  updateShareButton();
}
async function updateShareButton() {
  const me = await forum.me();
  const btn = $("share");
  btn.disabled = !lastCheck?.ok || !me || !["student", "teacher", "admin"].includes(me.role);
  $("shareHint").innerHTML = !me ? `To share, <a href="forum.html">join your class</a> first. You can still save on this device.`
    : me.role === "teacher_pending" ? "Your teacher account is waiting for approval."
    : me.role === "student" ? `Signed in as <b>${esc(me.displayName)}</b> (${esc(me.className || "your class")}).` : `Signed in as a teacher.`;
  $("classPickRow").hidden = !(me && me.role !== "student");
  if (me && me.role !== "student" && !$("classPick").options.length) {
    const classes = await forum.myClasses();
    $("classPick").innerHTML = classes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
  }
}
function note(msg) { $("toast").textContent = msg; $("toast").hidden = false; clearTimeout(note.t); note.t = setTimeout(() => ($("toast").hidden = true), 3500); }

$("saveDraft").addEventListener("click", () => {
  meta.localId = meta.localId || `d${Date.now().toString(36)}`;
  drafts.save({ localId: meta.localId, ...creation() });
  note("Saved on this device.");
  renderDrafts();
});
$("share").addEventListener("click", async () => {
  const btn = $("share");
  btn.disabled = true;
  try {
    await forum.submit(creation(), { classId: $("classPick").value });
    if (meta.localId) drafts.remove(meta.localId);
    $("shareResult").innerHTML = `🚀 <b>Sent!</b> Your teacher will look at “${esc(meta.title)}” soon. You can see it under <a href="forum.html#mine">My creations</a>.`;
    renderDrafts();
  } catch (e) {
    $("shareResult").innerHTML = `<span style="color:var(--rose)">${esc(e.message)}</span>${e instanceof ForumError && e.blocked?.length ? `<ul>${e.blocked.map((b) => `<li>${esc(describe(b))}</li>`).join("")}</ul>` : ""}`;
  } finally { updateShareButton(); }
});

function renderDrafts() {
  const list = drafts.all();
  $("drafts").innerHTML = list.length ? list.map((d) => `<li><b>${esc(d.title || "(untitled)")}</b> <small>${KIND_LABEL[d.kind]} · ${new Date(d.savedAt).toLocaleDateString()}</small>
    <button class="btn" data-load="${d.localId}" style="padding:0.15rem 0.6rem;font-size:0.75rem">Open</button>
    <button class="btn" data-del="${d.localId}" style="padding:0.15rem 0.6rem;font-size:0.75rem">Delete</button></li>`).join("") : "<li><small>No drafts yet.</small></li>";
}
$("drafts").addEventListener("click", (e) => {
  if (e.target.dataset.load) loadCreation(drafts.get(e.target.dataset.load), e.target.dataset.load);
  if (e.target.dataset.del && confirm("Delete this draft?")) { drafts.remove(e.target.dataset.del); renderDrafts(); }
});

function loadCreation(c, localId = null, remixOf = null) {
  if (!c) return;
  kind = c.kind;
  work[kind] = structuredClone(c.data);
  Object.assign(meta, { title: remixOf ? `${c.title} (remix)`.slice(0, 40) : c.title, latin: c.latin || "", myth: remixOf ? "" : c.myth || "", remixOf: remixOf || c.remixOf || null, localId });
  for (const f of ["title", "latin", "myth"]) $(f).value = meta[f];
  undoStack.length = 0;
  pen = null;
  if (kind === "constellation") {
    document.querySelectorAll("[data-mode]").forEach((x) => x.classList.toggle("active", x.dataset.mode === con().mode));
    $("brightnessRow").hidden = con().mode !== "free";
    $("newPatch").hidden = con().mode !== "real";
  }
  syncGalaxyUi();
  renderPlanets();
  $("starMass").value = sys().starMass;
  $("starMassOut").textContent = `${sys().starMass.toFixed(2)} × the Sun`;
  $("remixBanner").hidden = !meta.remixOf;
  if (remixOf) $("remixBanner").innerHTML = `🔁 You’re remixing “${esc(c.title)}” by ${esc(c.authorName || "a classmate")}. Make it your own and write your own myth!`;
  setKind(kind);
}

// ---------------------------------------------------------------- start
syncGalaxyUi();
renderPlanets();
renderDrafts();
$("starMassOut").textContent = "1.00 × the Sun";
if (forum.mode === "demo") $("demoNote").hidden = false;
if (params.get("draft")) loadCreation(drafts.get(params.get("draft")), params.get("draft"));
else if (params.get("remix")) forum.get(params.get("remix")).then((c) => (c ? loadCreation(c, null, c.id) : note("That creation isn’t available to remix."))).catch(() => note("That creation isn’t available to remix."));
setKind(kind);
new ResizeObserver(() => kind === "constellation" && drawCon()).observe(conCanvas);

// automated-check hook
window.__studio = { work, meta, setKind, refresh, get lastCheck() { return lastCheck; } };

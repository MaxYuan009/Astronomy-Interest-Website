// 3D Stellar Motion simulator: Three.js renderer + UI around the N-body engine (nbody.js).
// Simulation coordinates: x–y reference plane, z up. Three.js is y-up, so (x, y, z)sim → (x, z, −y)three.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { orbitalElements } from "./nbody.js";
import { SCENARIOS, LAUNCH_MASSES, starColor, customSystemScenario } from "./sim-scenarios.js";

const $ = (id) => document.getElementById(id);
const lowPower = matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 4) <= 4;

// ---------- Renderer, scene, camera ----------
const stage = $("stage");
const renderer = new THREE.WebGLRenderer({ antialias: !lowPower });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowPower ? 1.5 : 2));
renderer.autoClear = false;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.001, 1e5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;

// Background stars live in their own scene and only follow the camera's rotation.
const bgScene = new THREE.Scene();
const bgCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
{
  const n = 2500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(50);
    pos.set([v.x, v.y, v.z], i * 3);
    const b = 0.35 + Math.random() * 0.5;
    col.set([b, b, b * (0.9 + Math.random() * 0.2)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  bgScene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.3, sizeAttenuation: false, vertexColors: true, transparent: true })));
}

scene.add(new THREE.AmbientLight(0xffffff, 0.22));
const lights = [new THREE.PointLight(0xfff4e0, 2.4, 0, 0), new THREE.PointLight(0xfff4e0, 1.6, 0, 0)];
lights.forEach((l) => scene.add(l));

const toThree = (x, y, z, out = new THREE.Vector3()) => out.set(x, z, -y);
// Optional reference body: everything is drawn relative to it (e.g. Star A in the Kozai scenario).
const frameOff = { x: 0, y: 0, z: 0 };
const toThreeRel = (x, y, z, out = new THREE.Vector3()) => out.set(x - frameOff.x, z - frameOff.z, -(y - frameOff.y));
function updateFrame() {
  const fb = scen.frame ? sys.bodies.find((b) => b.name === scen.frame) : null;
  frameOff.x = fb ? fb.x : 0; frameOff.y = fb ? fb.y : 0; frameOff.z = fb ? fb.z : 0;
}

function radialTexture(stops) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowTex = radialTexture([[0, "rgba(255,255,255,1)"], [0.2, "rgba(255,255,255,0.5)"], [1, "rgba(255,255,255,0)"]]);
const dotTex = radialTexture([[0, "rgba(255,255,255,1)"], [0.5, "rgba(255,255,255,0.8)"], [1, "rgba(255,255,255,0)"]]);
const sphereGeo = new THREE.SphereGeometry(1, lowPower ? 18 : 28, lowPower ? 12 : 20);

// ---------- State ----------
let scen = null, sys = null, built = null;
let visuals = new Map(); // body.id → { mesh, glow, trail, label, tail }
let dots = null, particlePoints = null, grid = null, well = null, comMarker = null;
let paused = false, frame = 0, e0 = 0, slowFrames = 0;
let selected = null, follow = "free";
let mode = "camera";
let keplerState = null, kozaiState = null;
const labelLayer = $("labelLayer");

// ---------- Display sizes ----------
function displayRadius(b) {
  const S = scen.sizeScale;
  if ($("trueScale").checked && scen.realScale && b.physR > 0) return b.physR;
  if (b.size) return b.size * S;
  if (b.kind === "star") return 0.05 * Math.pow(b.m, 0.35) * S;
  if (b.kind === "comet") return 0.012 * S;
  return (0.012 + 0.008 * Math.log10(b.m / 1.66e-7 + 1)) * S;
}

function makeVisual(b) {
  const v = {};
  const color = new THREE.Color(b.color);
  const isLum = b.kind === "star" || b.kind === "core";
  v.mesh = new THREE.Mesh(sphereGeo, isLum ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0 }));
  scene.add(v.mesh);
  if (isLum || b.kind === "comet") {
    v.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: b.kind === "comet" ? 0.5 : 0.9 }));
    scene.add(v.glow);
  }
  // trail
  const n = scen.trailMax;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const cols = new Float32Array(n * 3);
  g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  g.setDrawRange(0, 0);
  v.trail = new THREE.Line(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  v.trail.frustumCulled = false;
  v.trailBuf = new Float32Array(n * 3);
  v.trailHead = 0;
  v.trailCount = 0;
  v.color = color;
  scene.add(v.trail);
  if (b.kind === "comet") {
    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    tg.setAttribute("color", new THREE.BufferAttribute(new Float32Array([0.75, 0.9, 1, 0, 0, 0]), 3));
    v.tail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    v.tail.frustumCulled = false;
    scene.add(v.tail);
  }
  if (b.name) {
    v.label = document.createElement("div");
    v.label.className = "sim-label";
    v.label.textContent = b.name;
    labelLayer.append(v.label);
  }
  visuals.set(b.id, v);
  return v;
}

function disposeVisual(id) {
  const v = visuals.get(id);
  if (!v) return;
  for (const o of [v.mesh, v.glow, v.trail, v.tail]) {
    if (!o) continue;
    scene.remove(o);
    if (o.geometry && o.geometry !== sphereGeo) o.geometry.dispose();
    o.material.dispose();
  }
  if (v.label) v.label.remove();
  visuals.delete(id);
}

function clearScene() {
  for (const id of [...visuals.keys()]) disposeVisual(id);
  for (const o of [dots, particlePoints, grid, well, comMarker]) {
    if (!o) continue;
    scene.remove(o);
    o.traverse?.((c) => { c.geometry?.dispose(); c.material?.dispose(); });
  }
  dots = particlePoints = grid = well = comMarker = null;
  if (keplerState) [...keplerState.meshes, keplerState.live].forEach((m) => { if (!m) return; scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
  keplerState = null;
  kozaiState = null;
}

// ---------- Load a scenario ----------
function load(id) {
  clearScene();
  scen = SCENARIOS.find((s) => s.id === id);
  built = scen.build({ date: new Date(), lowPower });
  sys = built.sys;
  sys.merge = sys.merge && $("merge").checked;
  e0 = sys.energy();
  selected = null;
  follow = "free";
  paused = false;
  $("playPause").textContent = "❚❚ Pause";
  sys.bodies.forEach(makeVisual);

  // screen-space dots so bodies never vanish when zoomed far out
  const dg = new THREE.BufferGeometry();
  dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
  dg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
  dots = new THREE.Points(dg, new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, map: dotTex, transparent: true, depthWrite: false }));
  dots.frustumCulled = false;
  scene.add(dots);

  if (sys.particles) {
    const n = sys.particles.n;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    pg.setAttribute("color", new THREE.BufferAttribute(Float32Array.from(built.particleColors), 3));
    particlePoints = new THREE.Points(pg, new THREE.PointsMaterial({ size: 1.1, sizeAttenuation: true, vertexColors: true, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    particlePoints.frustumCulled = false;
    scene.add(particlePoints);
  }

  const d = scen.camera.dist;
  grid = makeRefGrid();
  scene.add(grid);

  comMarker = new THREE.Group();
  const cm = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
  const s = d * 0.015;
  for (const v of [[s, 0, 0], [0, s, 0], [0, 0, s]]) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-v[0], -v[1], -v[2]), new THREE.Vector3(...v)]);
    comMarker.add(new THREE.Line(g, cm));
  }
  scene.add(comMarker);

  bgScene.children[0].material.opacity = scen.dimBackground ? 0.25 : 1;
  buildWell();
  if (scen.kepler) keplerState = { meshes: [], current: [], start: 0, idx: 0, period: null };
  if (scen.kozai) kozaiState = { samples: [], nextT: 0 };
  $("kozaiBox").hidden = !scen.kozai;

  camera.near = d * 0.0005;
  camera.far = d * 400;
  camera.updateProjectionMatrix();
  setView(scen.camera.elev, d, scen.camera.targetX || 0);

  // UI
  $("info").innerHTML = `<h3 style="margin-top:0">${scen.label}</h3><p>${scen.info}</p>${built.note ? `<p style="font-size:0.8rem">${built.note}</p>` : ""}`;
  [...$("presets").children].forEach((b) => b.classList.toggle("active", b.dataset.id === id));
  $("speed").value = 0;
  updateSpeedLabel();
  $("trueScaleRow").hidden = !scen.realScale;
  $("trueScale").checked = false;
  $("trails").checked = !scen.trailsOff;
  $("wellRow").hidden = !!sys.particles || scen.id === "cluster";
  $("launchBtn").disabled = !scen.launch;
  $("launchBtn").title = scen.launch ? "" : "Launching is available in the planetary scenarios";
  setMode(scen.launch && scen.startInLaunch ? "launch" : "camera");
  $("zooms").innerHTML = (scen.zooms || []).map(([label, dist]) => `<button class="btn" data-zoom="${dist}">${label}</button>`).join("");
  $("zooms").querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => setView(null, Number(b.dataset.zoom))));
  refreshFollowList();
  renderSelection();
  updateReadout();
}

function setView(elevDeg, dist, targetX = null) {
  // Keep the current azimuth unless a new target is given (scenario start), then look from the "south".
  const offset = camera.position.clone().sub(controls.target);
  const r = dist ?? (offset.length() || 1);
  const curElev = Math.asin(Math.max(-1, Math.min(1, offset.y / (offset.length() || 1)))) * (180 / Math.PI);
  const el = ((elevDeg ?? curElev) * Math.PI) / 180;
  let az = Math.atan2(offset.x, offset.z) || 0;
  if (targetX !== null) { controls.target.set(targetX, 0, 0); az = 0; follow = "free"; }
  const horiz = Math.cos(el) * r;
  camera.position.set(controls.target.x + horiz * Math.sin(az), controls.target.y + Math.sin(el) * r, controls.target.z + horiz * Math.cos(az));
  controls.update();
}

// ---------- Gravity well ("rubber sheet" analogy) ----------
// Distance from the camera to the reference plane point under the view centre. Sizing the grid and the sheet by
// this (not by the distance to the target) keeps them visible when the target sits above or below the plane.
const _under = new THREE.Vector3();
const planeDistance = () => camera.position.distanceTo(_under.set(controls.target.x, 0, controls.target.z));

// ---------- Reference grid (polar rings + spokes) that follows the camera ----------
// Rings stay centred on the system (or the frame body) and keep fixed radii in space; their spacing is a power of
// two tied to the zoom. Only the parts within ~7 camera distances of the view centre are drawn, fading at the rim,
// so the cost is fixed however far you zoom or pan.
const GRID_MAX_RINGS = 48, GRID_ARC_SEG = 72, GRID_SPOKES = 12, GRID_SPOKE_SEG = 24;
const GRID_RING = new THREE.Color(0x1d2448).multiplyScalar(0.55).toArray();
const GRID_MAJOR = new THREE.Color(0x34407a).multiplyScalar(0.55).toArray();
function makeRefGrid() {
  const maxVerts = (GRID_MAX_RINGS * GRID_ARC_SEG + GRID_SPOKES * GRID_SPOKE_SEG) * 2;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(maxVerts * 3), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(maxVerts * 3), 3));
  g.setDrawRange(0, 0);
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false;
  return lines;
}
const gridFade = (r) => {
  const f = r < 0.35 ? 1 : r >= 1 ? 0 : 1 - (r - 0.35) / 0.65;
  return f * f * (3 - 2 * f);
};
function updateRefGrid() {
  if (!grid || !grid.visible) return;
  const pos = grid.geometry.attributes.position.array, col = grid.geometry.attributes.color.array;
  const camDist = planeDistance();
  const R = 7 * camDist;
  const step = Math.pow(2, Math.round(Math.log2((2 * R) / 40)));
  const tx = controls.target.x, tz = controls.target.z, t = Math.hypot(tx, tz), th0 = Math.atan2(tz, tx);
  let n = 0;
  const vert = (x, z, c) => {
    const f = gridFade(Math.hypot(x - tx, z - tz) / R);
    pos[n * 3] = x; pos[n * 3 + 1] = 0; pos[n * 3 + 2] = z;
    col[n * 3] = c[0] * f; col[n * 3 + 1] = c[1] * f; col[n * 3 + 2] = c[2] * f;
    n++;
  };
  // rings: the arc of each circle that lies inside the disc of radius R around the view centre
  const k0 = Math.max(1, Math.ceil((t - R) / step)), k1 = Math.min(k0 + GRID_MAX_RINGS - 1, Math.floor((t + R) / step));
  for (let k = k0; k <= k1; k++) {
    const rho = k * step;
    let a0 = -Math.PI, a1 = Math.PI;
    if (t + rho > R && t > 0) {
      const c = (rho * rho + t * t - R * R) / (2 * rho * t);
      if (c >= 1) continue;
      const half = Math.acos(Math.max(-1, c));
      a0 = th0 - half; a1 = th0 + half;
    }
    const color = k % 4 === 0 ? GRID_MAJOR : GRID_RING;
    for (let j = 0; j < GRID_ARC_SEG; j++) {
      const b0 = a0 + ((a1 - a0) * j) / GRID_ARC_SEG, b1 = a0 + ((a1 - a0) * (j + 1)) / GRID_ARC_SEG;
      vert(rho * Math.cos(b0), rho * Math.sin(b0), color);
      vert(rho * Math.cos(b1), rho * Math.sin(b1), color);
    }
  }
  // spokes: the part of each ray from the centre that crosses the disc
  for (let s = 0; s < GRID_SPOKES; s++) {
    const ang = (s / GRID_SPOKES) * Math.PI * 2, dx = Math.cos(ang), dz = Math.sin(ang);
    const p = tx * dx + tz * dz, perp2 = t * t - p * p;
    if (perp2 >= R * R) continue;
    const h = Math.sqrt(R * R - perp2), r0 = Math.max(0, p - h), r1 = p + h;
    if (r1 <= 0) continue;
    for (let j = 0; j < GRID_SPOKE_SEG; j++) {
      const ra = r0 + ((r1 - r0) * j) / GRID_SPOKE_SEG, rb = r0 + ((r1 - r0) * (j + 1)) / GRID_SPOKE_SEG;
      vert(ra * dx, ra * dz, GRID_MAJOR);
      vert(rb * dx, rb * dz, GRID_MAJOR);
    }
  }
  grid.geometry.setDrawRange(0, n);
  grid.geometry.attributes.position.needsUpdate = true;
  grid.geometry.attributes.color.needsUpdate = true;
}

// The sheet follows the camera: an even grid around the point the camera looks at (spacing scaled to the zoom
// and snapped so lines stay fixed in space), then cells that grow geometrically out to ~7× the camera distance,
// fading to black so it reaches the horizon without a visible edge. The vertex count never changes.
const WELL_REACH = 168; // half-width of the sheet, in units of the inner cell size (≈ 7 × camera distance)
let wellOffsets = null; // grid-line offsets from the centre, in inner-cell units
// Vertex colours are linear; this matches the earlier look (#5a7bd6 at ~28% opacity) under additive blending.
const WELL_COLOR = new THREE.Color(0x5a7bd6).multiplyScalar(0.11).toArray();
function buildWell() {
  if (well) { scene.remove(well); well.geometry.dispose(); well.material.dispose(); well = null; }
  if (!$("well").checked || sys.particles || scen.id === "cluster") return;
  const seg = lowPower ? 80 : 120, half = seg / 2, even = half / 2;
  // find the growth ratio g so that `even` uniform cells + `half − even` growing cells reach WELL_REACH
  const reach = (g) => { let x = even, step = 1; for (let k = even; k < half; k++) { step *= g; x += step; } return x; };
  let lo = 1, hi = 2;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; reach(mid) < WELL_REACH ? (lo = mid) : (hi = mid); }
  wellOffsets = [0];
  let x = 0, step = 1;
  for (let k = 1; k <= half; k++) { if (k > even) step *= lo; x += step; wellOffsets.push(x); }
  const g = new THREE.PlaneGeometry(1, 1, seg, seg);
  g.rotateX(-Math.PI / 2);
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  well = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  well.frustumCulled = false;
  well.userData.seg = seg;
  scene.add(well);
  grid.visible = false;
}
function updateWell() {
  if (!well) return;
  const pos = well.geometry.attributes.position, col = well.geometry.attributes.color;
  const seg = well.userData.seg, half = seg / 2;
  // inner cell size: ~1/24 of the camera distance, snapped to a power of two so the pattern is stable
  const camDist = planeDistance();
  const cell = Math.pow(2, Math.round(Math.log2(camDist / 24)));
  const cx = Math.round(controls.target.x / cell) * cell, cz = Math.round(controls.target.z / cell) * cell;
  const R = WELL_REACH * cell;
  const d = scen.camera.dist, soft = d * 0.06, A = d * d * 0.02, maxDepth = d * 0.9;
  const Mtot = sys.bodies.reduce((a, b) => a + b.m, 0) || 1;
  // same reference frame as the drawn bodies (e.g. relative to Star A in the Kozai scenario)
  const B = sys.bodies.map((b) => [b.x - frameOff.x, -(b.y - frameOff.y), b.m / Mtot]); // three x, z
  const base = WELL_COLOR;
  for (let iy = 0, i = 0; iy <= seg; iy++) {
    const ky = iy - half, z = cz + Math.sign(ky) * wellOffsets[Math.abs(ky)] * cell;
    for (let ix = 0; ix <= seg; ix++, i++) {
      const kx = ix - half, x = cx + Math.sign(kx) * wellOffsets[Math.abs(kx)] * cell;
      let phi = 0;
      for (const [bx, bz, m] of B) phi += m / Math.sqrt((x - bx) ** 2 + (z - bz) ** 2 + soft * soft);
      pos.setXYZ(i, x, -Math.min(maxDepth, A * phi) + A / (d * 1.5), z);
      // fade towards the rim (additive blending: black = invisible)
      const r = Math.hypot(x - cx, z - cz) / R;
      const f = r < 0.35 ? 1 : r >= 1 ? 0 : 1 - (r - 0.35) / 0.65;
      const ff = f * f * (3 - 2 * f);
      col.setXYZ(i, base[0] * ff, base[1] * ff, base[2] * ff);
    }
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
}

// ---------- Osculating orbit ellipse (selected body, or the scenario's highlighted body) ----------
const orbitLine = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(129 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xe8c36a, transparent: true, opacity: 0.75 }));
orbitLine.frustumCulled = false;
scene.add(orbitLine);
function updateOrbitLine() {
  const b = selected || (scen.showOrbit && sys.bodies.find((x) => x.name === scen.showOrbit));
  const p = b && sys.primaryOf(b);
  orbitLine.visible = false;
  if (!b || !p || !$("showOrbit").checked) return;
  const el = orbitalElements(sys, b, p);
  if (!(el.a > 0) || el.e >= 0.999) return;
  const H = el.h;
  let P = el.evec, eLen = el.e;
  if (eLen < 1e-6) { // circular: any direction in the plane
    P = Math.abs(H[2]) < 0.9 ? [H[1], -H[0], 0] : [0, H[2], -H[1]];
  }
  const pl = Math.hypot(...P);
  P = P.map((x) => x / pl);
  const Q = [H[1] * P[2] - H[2] * P[1], H[2] * P[0] - H[0] * P[2], H[0] * P[1] - H[1] * P[0]];
  const semi = el.a * (1 - eLen * eLen);
  const pos = orbitLine.geometry.attributes.position;
  for (let k = 0; k <= 128; k++) {
    const nu = (k / 128) * Math.PI * 2;
    const r = semi / (1 + eLen * Math.cos(nu));
    const c = r * Math.cos(nu), s = r * Math.sin(nu);
    toThreeRel(p.x + c * P[0] + s * Q[0], p.y + c * P[1] + s * Q[1], p.z + c * P[2] + s * Q[2], tmp);
    pos.setXYZ(k, tmp.x, tmp.y, tmp.z);
  }
  pos.needsUpdate = true;
  orbitLine.visible = true;
}

// ---------- Per-frame visual update ----------
const tmp = new THREE.Vector3();
function updateVisuals() {
  const dpos = dots.geometry.attributes.position, dcol = dots.geometry.attributes.color;
  const B = sys.bodies;
  // brightest stars light the planets
  const lum = B.filter((b) => b.kind === "star").sort((a, b) => b.m - a.m);
  lights.forEach((l, i) => {
    const b = lum[i];
    l.visible = !!b && scen.id !== "cluster";
    if (b) toThreeRel(b.x, b.y, b.z, l.position);
  });
  const camDist = camera.position.distanceTo(controls.target);
  for (let k = 0; k < B.length; k++) {
    const b = B[k];
    const v = visuals.get(b.id) || makeVisual(b);
    toThreeRel(b.x, b.y, b.z, tmp);
    const r = displayRadius(b);
    v.mesh.position.copy(tmp);
    v.mesh.scale.setScalar(r);
    if (v.glow) {
      v.glow.position.copy(tmp);
      const gs = b.kind === "comet" ? r * 5 : Math.max(r * 6, b.kind === "core" ? r * 6 : camDist * 0.012);
      v.glow.scale.set(gs, gs, 1);
    }
    if (v.tail) {
      const sun = lum[0];
      const p = v.tail.geometry.attributes.position;
      if (sun) {
        const dx = b.x - sun.x, dy = b.y - sun.y, dz = b.z - sun.z, rr = Math.hypot(dx, dy, dz);
        const len = Math.min(2.5, 0.8 / (rr * rr)) * scen.sizeScale;
        p.setXYZ(0, tmp.x, tmp.y, tmp.z);
        toThreeRel(b.x + (dx / rr) * len, b.y + (dy / rr) * len, b.z + (dz / rr) * len, tmp);
        p.setXYZ(1, tmp.x, tmp.y, tmp.z);
        p.needsUpdate = true;
        toThreeRel(b.x, b.y, b.z, tmp);
      }
    }
    if (k < 64) {
      dpos.setXYZ(k, tmp.x, tmp.y, tmp.z);
      dcol.setXYZ(k, v.color.r, v.color.g, v.color.b);
    }
    v.trail.visible = $("trails").checked;
  }
  dots.geometry.setDrawRange(0, Math.min(64, B.length));
  dpos.needsUpdate = true;
  dcol.needsUpdate = true;

  if (particlePoints) {
    const src = sys.particles.pos, dst = particlePoints.geometry.attributes.position.array;
    for (let k = 0; k < src.length; k += 3) { dst[k] = src[k] - frameOff.x; dst[k + 1] = src[k + 2] - frameOff.z; dst[k + 2] = -(src[k + 1] - frameOff.y); }
    particlePoints.geometry.attributes.position.needsUpdate = true;
  }

  const c = sys.centreOfMass();
  toThreeRel(c.x, c.y, c.z, comMarker.position);
  comMarker.visible = $("showCom").checked && B.length > 1;
  if (!well) grid.visible = $("grid").checked;
}

function pushTrails() {
  for (const b of sys.bodies) {
    const v = visuals.get(b.id);
    if (!v) continue;
    const n = scen.trailMax;
    v.trailBuf[v.trailHead * 3] = b.x - frameOff.x;
    v.trailBuf[v.trailHead * 3 + 1] = b.z - frameOff.z;
    v.trailBuf[v.trailHead * 3 + 2] = -(b.y - frameOff.y);
    v.trailHead = (v.trailHead + 1) % n;
    v.trailCount = Math.min(n, v.trailCount + 1);
    const pos = v.trail.geometry.attributes.position.array, col = v.trail.geometry.attributes.color.array;
    for (let i = 0; i < v.trailCount; i++) {
      const src = ((v.trailHead - v.trailCount + i + n) % n) * 3;
      pos[i * 3] = v.trailBuf[src]; pos[i * 3 + 1] = v.trailBuf[src + 1]; pos[i * 3 + 2] = v.trailBuf[src + 2];
      const f = (i + 1) / v.trailCount; // fade towards the tail
      col[i * 3] = v.color.r * f; col[i * 3 + 1] = v.color.g * f; col[i * 3 + 2] = v.color.b * f;
    }
    v.trail.geometry.setDrawRange(0, v.trailCount);
    v.trail.geometry.attributes.position.needsUpdate = true;
    v.trail.geometry.attributes.color.needsUpdate = true;
  }
}

function updateLabels() {
  const show = $("labels").checked;
  const w = stage.clientWidth, h = stage.clientHeight;
  for (const b of sys.bodies) {
    const v = visuals.get(b.id);
    if (!v || !v.label) continue;
    toThreeRel(b.x, b.y, b.z, tmp).project(camera);
    const vis = show && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1;
    v.label.style.display = vis ? "block" : "none";
    if (vis) v.label.style.transform = `translate(${((tmp.x + 1) / 2) * w + 8}px, ${((1 - tmp.y) / 2) * h - 8}px)`;
    v.label.classList.toggle("selected", selected === b);
  }
}

// ---------- Kepler wedges & Kozai chart ----------
function updateKepler() {
  const K = keplerState;
  const B = sys.bodies;
  if (!K || B.length < 2) return;
  const star = B[0], p = B[scen.kepler];
  if (!p) return;
  if (!K.period) K.period = orbitalElements(sys, p, star).period;
  K.current.push([p.x, p.y, p.z]);
  const slice = K.period / 12;
  const make = (pts, idx) => {
    const arr = [];
    for (let i = 1; i < pts.length; i++) arr.push(star.x, star.z, -star.y, pts[i - 1][0], pts[i - 1][2], -pts[i - 1][1], pts[i][0], pts[i][2], -pts[i][1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(arr), 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: idx % 2 ? 0x7fb2ff : 0xe8c36a, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
    scene.add(m);
    return m;
  };
  if (K.live) { scene.remove(K.live); K.live.geometry.dispose(); K.live.material.dispose(); }
  if (sys.t - K.start >= slice) {
    K.meshes.push(make(K.current, K.idx));
    if (K.meshes.length > 11) { const m = K.meshes.shift(); scene.remove(m); m.geometry.dispose(); m.material.dispose(); }
    K.current = [[p.x, p.y, p.z]];
    K.start += slice;
    K.idx++;
  }
  K.live = K.current.length > 1 ? make(K.current, K.idx) : null;
}

function updateKozai() {
  const Z = kozaiState;
  if (!Z) return;
  const [A, P] = sys.bodies;
  if (!A || !P || P.name !== "Planet") return;
  if (sys.t >= Z.nextT) {
    const el = orbitalElements(sys, P, A);
    Z.samples.push([sys.t, el.e, el.i]);
    if (Z.samples.length > 600) Z.samples.shift();
    Z.nextT = sys.t + 2;
    drawKozai(el);
  }
}
function drawKozai(el) {
  const c = $("kozaiChart"), ctx = c.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = c.clientWidth, H = c.clientHeight;
  if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const S = kozaiState.samples;
  if (S.length < 2) return;
  const t0 = S[0][0], t1 = Math.max(S[S.length - 1][0], t0 + 1);
  ctx.strokeStyle = "rgba(150,170,255,0.15)";
  for (let k = 0; k <= 4; k++) { ctx.beginPath(); ctx.moveTo(0, (H * k) / 4); ctx.lineTo(W, (H * k) / 4); ctx.stroke(); }
  const line = (idx, max, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    S.forEach((s, k) => {
      const x = ((s[0] - t0) / (t1 - t0)) * W, y = H - (s[idx] / max) * H;
      k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  };
  line(1, 1, "#e8c36a");
  line(2, 90, "#7fb2ff");
  $("kozaiNow").innerHTML = `<span style="color:#e8c36a">eccentricity ${el.e.toFixed(2)}</span> · <span style="color:#7fb2ff">tilt ${el.i.toFixed(0)}°</span> · last ${Math.round(t1 - t0)} yr`;
}

// ---------- Readouts & selection ----------
const fmtMass = (m) => {
  if (scen.units.length !== "AU") return `${m.toPrecision(3)} M☉`;
  if (m >= 0.05) return `${m.toPrecision(3)} M☉`;
  if (m >= 3e-4) return `${(m / 9.546e-4).toPrecision(3)} Jupiter masses`;
  if (m > 1e-12) return `${(m / 3.003e-6).toPrecision(3)} Earth masses`;
  return "negligible";
};
function timeText() {
  const u = scen.units;
  if (built.startDate) {
    const d = new Date(built.startDate.getTime() + sys.t * 365.25 * 86400000);
    return `${d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })} (+${sys.t.toFixed(2)} yr)`;
  }
  return `${sys.t.toFixed(sys.t < 10 ? 2 : 1)} ${u.time}`;
}
function updateReadout() {
  const e = sys.energy();
  const drift = e0 ? ((e - e0) / Math.abs(e0)) * 100 : 0;
  $("readout").innerHTML = `
    <li><b>Time:</b> ${timeText()}</li>
    <li><b>Bodies:</b> ${sys.bodies.length}${sys.particles ? ` + ${sys.particles.n} disk stars` : ""}</li>
    <li><b>Energy change:</b> ${Math.abs(drift) < 0.0005 ? "&lt; 0.001" : drift.toFixed(3)}% ${sys.bodies.length < 2 ? "" : e < 0 ? "(bound)" : "(unbound)"}</li>
    ${slowFrames > 30 ? `<li style="color:var(--rose)">This device can’t keep up at this speed, so time is running slower than requested.</li>` : ""}`;
  renderSelection();
}

function renderSelection() {
  const box = $("selected");
  if (!selected || !sys.bodies.includes(selected)) {
    selected = null;
    box.innerHTML = `<p style="font-size:0.85rem">Click a body in the view to see its orbit.</p>`;
    return;
  }
  const b = selected, u = scen.units;
  const p = sys.primaryOf(b);
  let rows = `<li><b>Mass:</b> ${fmtMass(b.m)}</li>`;
  if (p) {
    const el = orbitalElements(sys, b, p);
    rows += `<li><b>Orbiting:</b> ${p.name || "a star"}</li>
      <li><b>Distance:</b> ${el.r.toPrecision(3)} ${u.length} · <b>speed</b> ${(el.v * u.kms).toPrecision(3)} km/s</li>
      <li><b>Orbit:</b> ${el.a > 0 ? `a = ${el.a.toPrecision(3)} ${u.length}, ` : ""}e = ${el.e.toFixed(3)}, tilt ${el.i.toFixed(1)}°</li>`;
    if (el.a > 0 && el.e < 1) {
      const T = el.period;
      rows += `<li><b>Period:</b> ${T.toPrecision(3)} ${u.time}</li>`;
      if (u.length === "AU") rows += `<li><b>Kepler’s 3rd law:</b> T² ÷ a³ = ${((T * T) / el.a ** 3).toFixed(3)}, which should equal 1 ÷ (total mass in M☉) = ${(1 / (b.m + p.m)).toFixed(3)}</li>`;
    } else rows += `<li><b>Escaping!</b> It is moving faster than escape speed.</li>`;
  }
  box.innerHTML = `<p style="margin:0 0 0.3rem"><b style="color:var(--gold)">${b.name || (b.kind === "star" ? "Star" : "Body")}</b> <button class="btn" id="followSel" style="padding:0.15rem 0.6rem;font-size:0.75rem">Follow</button></p><ul class="fact-list">${rows}</ul>`;
  $("followSel").onclick = () => { follow = String(b.id); $("follow").value = follow; };
}

function refreshFollowList() {
  const opts = [["free", "Free camera"], ["com", "Centre of mass"]];
  sys.bodies.forEach((b, i) => { if (b.name || sys.bodies.length <= 12) opts.push([String(b.id), b.name || `Body ${i + 1}`]); });
  $("follow").innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
  if (![...$("follow").options].some((o) => o.value === follow)) follow = "free";
  $("follow").value = follow;
}

// ---------- Picking ----------
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function screenPick(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  const x = clientX - rect.left, y = clientY - rect.top;
  let best = null, bestD = 16;
  for (const b of sys.bodies) {
    toThreeRel(b.x, b.y, b.z, tmp).project(camera);
    if (tmp.z > 1) continue;
    const d = Math.hypot(((tmp.x + 1) / 2) * rect.width - x, ((1 - tmp.y) / 2) * rect.height - y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}
const planeHit = (clientX, clientY) => {
  const rect = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  return raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) ? { x: hit.x, y: -hit.z } : null;
};

// ---------- Launch mode (click on the plane, drag to set velocity, tilt slider for inclination) ----------
let launch = null;
const previewLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0xe8c36a, dashSize: 1, gapSize: 1, transparent: true, opacity: 0.8 }));
const arrowLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe8c36a }));
previewLine.frustumCulled = arrowLine.frustumCulled = false;
scene.add(previewLine, arrowLine);
previewLine.visible = arrowLine.visible = false;

function dominantAt(x, y, z) {
  let best = null, bestF = 0;
  for (const b of sys.bodies) {
    const r2 = (b.x - x) ** 2 + (b.y - y) ** 2 + (b.z - z) ** 2;
    const f = b.m / (r2 + 1e-12);
    if (f > bestF) { bestF = f; best = b; }
  }
  return best;
}
function launchVelocity(start, end) {
  const p = dominantAt(start.x, start.y, 0);
  if (!p) return null;
  const rx = start.x - p.x, ry = start.y - p.y, rz = -p.z;
  const r = Math.hypot(rx, ry, rz) || 1e-9;
  const vc = Math.sqrt((sys.G * p.m) / r);
  // dragging a distance of half the distance to the primary gives circular speed
  let vx = ((end.x - start.x) / (0.5 * r)) * vc, vy = ((end.y - start.y) / (0.5 * r)) * vc, vz = 0;
  // tilt: rotate the velocity about the radial direction (Rodrigues' rotation)
  const t = (Number($("tilt").value) * Math.PI) / 180;
  if (t) {
    const kx = rx / r, ky = ry / r, kz = rz / r;
    const c = Math.cos(t), s = Math.sin(t), dot = kx * vx + ky * vy + kz * vz;
    const cx = ky * vz - kz * vy, cy = kz * vx - kx * vz, cz = kx * vy - ky * vx;
    [vx, vy, vz] = [vx * c + cx * s + kx * dot * (1 - c), vy * c + cy * s + ky * dot * (1 - c), vz * c + cz * s + kz * dot * (1 - c)];
  }
  return { vx: vx + p.vx, vy: vy + p.vy, vz: vz + p.vz, ratio: Math.hypot(vx, vy, vz) / vc, primary: p, r, vc };
}
function predict(start, v) {
  const pts = [];
  let x = start.x, y = start.y, z = 0, vx = v.vx - v.primary.vx, vy = v.vy - v.primary.vy, vz = v.vz - v.primary.vz;
  // integrate relative to a frozen snapshot of the bodies (moving with the primary)
  const B = sys.bodies.map((b) => [b.x, b.y, b.z, b.m, Math.max(b.physR, displayRadius(b) * 0.3)]);
  const vrel = Math.hypot(vx, vy, vz);
  const tmax = Math.min(4 * Math.PI * Math.sqrt(v.r ** 3 / (sys.G * v.primary.m)) * 3, (60 * v.r) / Math.max(vrel, 1e-9));
  let t = 0;
  for (let i = 0; i < 4000 && t < tmax; i++) {
    let ax = 0, ay = 0, az = 0, tau = Infinity;
    for (const [bx, by, bz, m, rad] of B) {
      const dx = bx - x, dy = by - y, dz = bz - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < rad * rad) return pts;
      const f = (sys.G * m) / (d2 * Math.sqrt(d2));
      ax += dx * f; ay += dy * f; az += dz * f;
      if (m > 0) tau = Math.min(tau, Math.sqrt((d2 * Math.sqrt(d2)) / (sys.G * m)));
    }
    const dt = Math.min(0.03 * tau, tmax / 400);
    vx += ax * dt; vy += ay * dt; vz += az * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    t += dt;
    if (i % 3 === 0) pts.push(new THREE.Vector3(x, z, -y));
  }
  return pts;
}
function updateLaunchPreview() {
  if (!launch) return;
  const v = launchVelocity(launch.start, launch.end);
  if (!v) return;
  arrowLine.geometry.dispose();
  arrowLine.geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(launch.start.x, 0, -launch.start.y), new THREE.Vector3(launch.end.x, 0, -launch.end.y)]);
  const pts = predict(launch.start, v);
  previewLine.geometry.dispose();
  previewLine.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? [new THREE.Vector3(launch.start.x, 0, -launch.start.y), ...pts] : []);
  previewLine.computeLineDistances();
  const d = camera.position.distanceTo(controls.target);
  previewLine.material.dashSize = d * 0.01;
  previewLine.material.gapSize = d * 0.008;
  previewLine.visible = arrowLine.visible = true;
  $("launchHint").innerHTML = `Speed: <b>${(Math.hypot(v.vx - v.primary.vx, v.vy - v.primary.vy, v.vz - v.primary.vz) * scen.units.kms).toFixed(1)} km/s</b> = <b>${v.ratio.toFixed(2)} ×</b> circular speed around ${v.primary.name || "the nearest star"} ${v.ratio > 1.414 ? "(escape!)" : ""}`;
}

stage.addEventListener("pointerdown", (e) => {
  if (mode !== "launch" || e.button !== 0 || e.target !== renderer.domElement || launch) return;
  const p = planeHit(e.clientX, e.clientY);
  if (!p) return;
  e.stopPropagation(); // keep OrbitControls from rotating while launching
  renderer.domElement.setPointerCapture(e.pointerId);
  launch = { id: e.pointerId, start: p, end: p };
  updateLaunchPreview();
}, true);
stage.addEventListener("pointermove", (e) => {
  if (!launch || e.pointerId !== launch.id) return;
  e.stopPropagation();
  const p = planeHit(e.clientX, e.clientY);
  if (p) { launch.end = p; updateLaunchPreview(); }
}, true);
const endLaunch = (e) => {
  if (!launch || e.pointerId !== launch.id) return;
  e.stopPropagation();
  const v = launchVelocity(launch.start, launch.end);
  if (v && e.type === "pointerup") {
    const m = Number($("launchMass").value);
    const isStar = m >= 0.05;
    const b = sys.add({
      m, x: launch.start.x, y: launch.start.y, z: 0, vx: v.vx, vy: v.vy, vz: v.vz,
      kind: isStar ? "star" : "planet",
      color: isStar ? starColor(m) : ["#7fd0ff", "#ffb08a", "#b7f0a1", "#e7a8ff", "#ffe08a"][sys.nextId % 5],
      physR: isStar ? Math.pow(m, 0.8) * 0.00465 : 4.26e-5 * Math.cbrt(m / 3.003e-6),
    });
    makeVisual(b);
    e0 = sys.energy();
    refreshFollowList();
  }
  launch = null;
  previewLine.visible = arrowLine.visible = false;
};
stage.addEventListener("pointerup", endLaunch, true);
stage.addEventListener("pointercancel", endLaunch, true);

// click-to-select (camera mode)
let downAt = null;
renderer.domElement.addEventListener("pointerdown", (e) => (downAt = [e.clientX, e.clientY]));
renderer.domElement.addEventListener("pointerup", (e) => {
  if (!downAt || mode === "launch") return;
  if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5) {
    selected = screenPick(e.clientX, e.clientY);
    renderSelection();
  }
  downAt = null;
});

function setMode(m) {
  mode = m;
  $("cameraBtn").classList.toggle("active", m === "camera");
  $("launchBtn").classList.toggle("active", m === "launch");
  $("launchControls").hidden = m !== "launch";
  renderer.domElement.style.cursor = m === "launch" ? "crosshair" : "grab";
  $("launchHint").textContent = "Click on the grid and drag. The arrow sets the direction and speed.";
}

// ---------- Main loop ----------
const clock = new THREE.Clock();
function speedValue() { return scen.speed * Math.pow(10, Number($("speed").value)); }
function updateSpeedLabel() {
  const s = speedValue();
  $("speedOut").textContent = `${s < 0.1 ? s.toPrecision(2) : s < 10 ? s.toFixed(2) : s.toFixed(0)} ${scen.units.time} per second`;
}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (!paused && sys) {
    const want = speedValue() * dt;
    const got = sys.advance(want, lowPower ? 7 : 11);
    slowFrames = got < want * 0.9 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    if (sys.events.length) {
      for (const ev of sys.events) {
        if (ev.lost === selected) selected = ev.into;
        disposeVisual(ev.lost.id);
      }
      sys.events.length = 0;
      refreshFollowList();
    }
    updateFrame();
    if (frame % 2 === 0) pushTrails();
    updateKepler();
    updateKozai();
  }
  // camera follow
  if (sys && follow !== "free") {
    const b = follow === "com" ? sys.centreOfMass() : sys.bodies.find((x) => String(x.id) === follow);
    if (b) {
      toThreeRel(b.x, b.y, b.z, tmp);
      const delta = tmp.sub(controls.target);
      controls.target.add(delta);
      camera.position.add(delta);
    } else follow = "free";
  }
  controls.update();
  if (sys) {
    updateFrame();
    updateVisuals();
    updateOrbitLine();
    if (frame % 2 === 0) { updateWell(); updateRefGrid(); }
    updateLabels();
    if (frame % 15 === 0) updateReadout();
  }
  bgCamera.quaternion.copy(camera.quaternion);
  renderer.clear();
  renderer.render(bgScene, bgCamera);
  renderer.render(scene, camera);
  frame++;
  requestAnimationFrame(tick);
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = bgCamera.aspect = w / h;
  camera.updateProjectionMatrix();
  bgCamera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ---------- UI wiring ----------
// A solar system sent from the Creator Studio (simulator.html?custom=1)
const custom = (() => {
  if (!new URLSearchParams(location.search).has("custom")) return null;
  try { return JSON.parse(localStorage.getItem("adastra.customSystem")); } catch { return null; }
})();
if (custom?.data?.planets?.length) SCENARIOS.unshift(customSystemScenario(custom.data, custom.title || "My solar system"));
SCENARIOS.forEach((s) => {
  const b = document.createElement("button");
  b.className = "btn";
  b.textContent = s.label;
  b.dataset.id = s.id;
  b.addEventListener("click", () => load(s.id));
  $("presets").append(b);
});
$("launchMass").innerHTML = LAUNCH_MASSES.map(([l, m]) => `<option value="${m}">${l}</option>`).join("");
$("launchMass").value = String(3.003e-6);
$("playPause").addEventListener("click", () => {
  paused = !paused;
  $("playPause").textContent = paused ? "▶ Play" : "❚❚ Pause";
});
$("reset").addEventListener("click", () => load(scen.id));
$("clearTrails").addEventListener("click", () => visuals.forEach((v) => { v.trailCount = 0; v.trail.geometry.setDrawRange(0, 0); }));
$("speed").addEventListener("input", updateSpeedLabel);
$("tilt").addEventListener("input", () => { $("tiltOut").textContent = `${$("tilt").value}°`; updateLaunchPreview(); });
$("cameraBtn").addEventListener("click", () => setMode("camera"));
$("launchBtn").addEventListener("click", () => scen.launch && setMode("launch"));
$("follow").addEventListener("change", () => (follow = $("follow").value));
$("viewTop").addEventListener("click", () => setView(89.9, null));
$("viewTilt").addEventListener("click", () => setView(30, null));
$("viewEdge").addEventListener("click", () => setView(0.5, null));
$("merge").addEventListener("change", () => (sys.merge = $("merge").checked));
$("well").addEventListener("change", () => { buildWell(); if (!$("well").checked) grid.visible = $("grid").checked; });
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  if (e.code === "Space") { e.preventDefault(); $("playPause").click(); }
});

// automated-check hook
window.__sim = { load, get sys() { return sys; }, get scen() { return scen; }, setMode, get lowPower() { return lowPower; }, get well() { return well; }, get grid() { return grid; }, camera, controls, frameOff };

resize();
load(SCENARIOS[0].id === "custom" ? "custom" : "solar");
tick();

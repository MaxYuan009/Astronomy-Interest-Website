// 3D Galaxy Explorer — procedurally generated galaxies rendered as GPU particles.
// Each star stores its orbit (radius, phase, height, tilt) and the vertex shader
// advances it in time, so rotation costs nothing on the CPU.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GALAXIES } from "./data/galaxies.js";
import { R, generate, ORBIT_GLSL, STAR_FRAG, DUST_FRAG } from "./galaxy-core.js";

// ---------- Scene setup ----------
const stage = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000004);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 3;
controls.maxDistance = 80;
controls.autoRotateSpeed = 0.4;

const uniforms = {
  uTime: { value: 0 },
  uDiff: { value: 0 },
  uSize: { value: 1 },
  uPixelRatio: { value: renderer.getPixelRatio() },
  uScale: { value: new THREE.Vector3(1, 1, 1) },
};

const starMat = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: ORBIT_GLSL,
  fragmentShader: STAR_FRAG,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  transparent: true,
});
const dustMat = new THREE.ShaderMaterial({
  uniforms: { ...uniforms, uOpacity: { value: 0.55 } },
  vertexShader: ORBIT_GLSL,
  fragmentShader: DUST_FRAG,
  blending: THREE.NormalBlending,
  depthWrite: false,
  transparent: true,
});

// Background stars
{
  const n = 4000;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(600 + Math.random() * 300);
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8890b0, size: 1.2, sizeAttenuation: false })));
}

// Soft core glow sprite
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,235,200,1)");
  g.addColorStop(0.25, "rgba(255,200,140,0.45)");
  g.addColorStop(1, "rgba(255,180,120,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
scene.add(glow);

// The Sun marker (Milky Way only)
const SUN_R = 5.2; // ≈ 26,000 ly of a 50,000 ly radius
const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
scene.add(sunMesh);
const sunLabel = document.createElement("div");
sunLabel.className = "sun-label";
sunLabel.textContent = "Sol — you are here";
stage.append(sunLabel);

let starPoints = null;
let dustPoints = null;
let current = GALAXIES[0];

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
const ui = {
  presets: $("presets"),
  stars: $("starCount"),
  arms: $("arms"),
  pitch: $("pitch"),
  speed: $("speed"),
  size: $("size"),
  diff: $("differential"),
  dust: $("dustToggle"),
  autoRotate: $("autoRotate"),
  info: $("info"),
  hud: $("hud"),
};

GALAXIES.forEach((g) => {
  const b = document.createElement("button");
  b.className = "btn";
  b.textContent = g.name;
  b.dataset.id = g.id;
  b.addEventListener("click", () => selectGalaxy(g));
  ui.presets.append(b);
});

function bindOutput(input, fmt = (v) => v) {
  const out = input.previousElementSibling?.querySelector("output");
  const update = () => out && (out.textContent = fmt(input.value));
  input.addEventListener("input", update);
  update();
}
bindOutput(ui.stars, (v) => Number(v).toLocaleString());
bindOutput(ui.arms);
bindOutput(ui.pitch, (v) => v + "°");
bindOutput(ui.speed, (v) => v + "×");
bindOutput(ui.size, (v) => v + "×");

let regenTimer;
const scheduleRegen = () => {
  clearTimeout(regenTimer);
  regenTimer = setTimeout(rebuild, 150);
};
ui.stars.addEventListener("input", scheduleRegen);
ui.arms.addEventListener("input", scheduleRegen);
ui.pitch.addEventListener("input", scheduleRegen);
ui.dust.addEventListener("change", () => dustPoints && (dustPoints.visible = ui.dust.checked));
ui.diff.addEventListener("change", () => (uniforms.uDiff.value = ui.diff.checked ? 1 : 0));
ui.size.addEventListener("input", () => (uniforms.uSize.value = Number(ui.size.value)));
ui.autoRotate.addEventListener("change", () => (controls.autoRotate = ui.autoRotate.checked));
$("resetView").addEventListener("click", () => resetCamera());
$("resetTime").addEventListener("click", () => (uniforms.uTime.value = 0));

function selectGalaxy(g) {
  current = g;
  [...ui.presets.children].forEach((b) => b.classList.toggle("active", b.dataset.id === g.id));
  const spiralish = g.params.arms > 0;
  ui.arms.disabled = ui.pitch.disabled = !spiralish;
  if (spiralish) {
    ui.arms.value = g.params.arms;
    ui.pitch.value = g.params.pitch;
  }
  ui.arms.dispatchEvent(new Event("input"));
  ui.pitch.dispatchEvent(new Event("input"));
  ui.dust.disabled = !g.params.dust;
  ui.diff.checked = false;
  uniforms.uDiff.value = 0;
  uniforms.uTime.value = 0;
  rebuild();
  resetCamera();
  renderInfo(g);
}

function rebuild() {
  const g = current;
  const overrides = g.params.arms > 0 ? { arms: Number(ui.arms.value), pitch: Number(ui.pitch.value) } : {};
  const { stars, dust } = generate(g, Number(ui.stars.value), overrides);

  if (starPoints) {
    scene.remove(starPoints);
    starPoints.geometry.dispose();
  }
  if (dustPoints) {
    scene.remove(dustPoints);
    dustPoints.geometry.dispose();
  }
  starPoints = new THREE.Points(stars, starMat);
  dustPoints = new THREE.Points(dust, dustMat);
  dustPoints.renderOrder = 1;
  dustPoints.visible = ui.dust.checked && !!g.params.dust;
  scene.add(starPoints, dustPoints);

  uniforms.uScale.value.set(1, 1, 1);
  if (g.type === "elliptical") uniforms.uScale.value.set(1, 0.85, 0.92);

  const glowSize = g.type === "elliptical" ? 9 : g.type === "irregular" ? 0 : g.params.bulgeSize * 3.2;
  glow.scale.set(glowSize, glowSize, 1);
  glow.visible = glowSize > 0;
  glow.material.opacity = g.type === "elliptical" ? 0.7 : 0.55;

  sunMesh.visible = !!g.sun;
  sunLabel.style.display = g.sun ? "block" : "none";
  ui.hud.textContent = `${stars.getAttribute("aRadius").count.toLocaleString()} stars drawn · drag to rotate · scroll/pinch to zoom · right-drag to pan`;
}

function resetCamera() {
  const incl = (current.view.incl * Math.PI) / 180;
  const dist = current.type === "elliptical" ? 30 : 24;
  camera.position.set(0, Math.cos(incl) * dist, Math.sin(incl) * dist);
  controls.target.set(0, 0, 0);
  controls.update();
}

function renderInfo(g) {
  ui.info.innerHTML = `
    <h2>${g.name}</h2>
    <p class="latin">${g.latin}</p>
    <span class="tag">${g.hubble}</span>
    <p>${g.text}</p>
    <ul class="fact-list">${g.facts.map(([k, v]) => `<li><b>${k}:</b> ${v}</li>`).join("")}</ul>
    <h3>Myth &amp; name</h3>
    <p>${g.myth}</p>`;
}

// ---------- Render loop ----------
function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();

const clock = new THREE.Clock();
const tmp = new THREE.Vector3();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.1);
  uniforms.uTime.value += dt * Number(ui.speed.value);
  controls.update();

  if (current.sun) {
    const w = uniforms.uDiff.value ? 1.3 / (SUN_R + 0.9) : 0.12;
    const th = 2.2 - uniforms.uTime.value * w;
    sunMesh.position.set(SUN_R * Math.cos(th), 0, SUN_R * Math.sin(th));
    tmp.copy(sunMesh.position).project(camera);
    const visible = tmp.z < 1;
    sunLabel.style.display = visible ? "block" : "none";
    sunLabel.style.left = `${((tmp.x + 1) / 2) * stage.clientWidth}px`;
    sunLabel.style.top = `${((1 - tmp.y) / 2) * stage.clientHeight}px`;
  }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

selectGalaxy(GALAXIES[0]);
tick();

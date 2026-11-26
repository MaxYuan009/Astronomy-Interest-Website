// Galaxy generator shared by the Galaxy Explorer, the Creator Studio and the Star Forum.
// Each star stores its orbit (radius, phase, height, tilt) and the vertex shader advances it in time.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export const R = 10; // galaxy radius in scene units

// ---------- Seeded random helpers ----------
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rand = mulberry32(1);
const gauss = () => {
  // Box–Muller
  const u = 1 - rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const sphereIncl = () => Math.acos(2 * rand() - 1);

// ---------- Palette ----------
const COL = {
  old: [1.0, 0.78, 0.52],
  core: [1.0, 0.88, 0.7],
  young: [0.62, 0.76, 1.0],
  white: [0.95, 0.95, 1.0],
  hii: [1.0, 0.42, 0.62],
  jet: [0.45, 0.65, 1.0],
  dust: [0.06, 0.04, 0.03],
};
// Colour schemes for user-made galaxies (young-star arms, star-forming regions, old stars, core)
export const TINTS = {
  classic: { young: [0.62, 0.76, 1.0], hii: [1.0, 0.42, 0.62], old: [1.0, 0.78, 0.52], core: [1.0, 0.88, 0.7] },
  blue: { young: [0.45, 0.65, 1.0], hii: [0.55, 0.8, 1.0], old: [0.8, 0.85, 1.0], core: [0.9, 0.95, 1.0] },
  gold: { young: [1.0, 0.85, 0.55], hii: [1.0, 0.6, 0.3], old: [1.0, 0.7, 0.4], core: [1.0, 0.9, 0.6] },
  rose: { young: [1.0, 0.6, 0.8], hii: [1.0, 0.35, 0.55], old: [1.0, 0.75, 0.7], core: [1.0, 0.88, 0.85] },
  emerald: { young: [0.5, 1.0, 0.75], hii: [0.3, 0.9, 0.6], old: [0.85, 1.0, 0.7], core: [0.9, 1.0, 0.85] },
  violet: { young: [0.75, 0.6, 1.0], hii: [0.95, 0.45, 1.0], old: [0.85, 0.7, 1.0], core: [0.95, 0.88, 1.0] },
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------- Galaxy generation ----------
export function generate(preset, starCount, overrides = {}) {
  const p = { ...preset.params, ...overrides };
  const T = TINTS[p.tint] || TINTS.classic;
  COL.young = T.young; COL.hii = T.hii; COL.old = T.old; COL.core = T.core;
  rand = mulberry32(preset.id.split("").reduce((a, c) => a + c.charCodeAt(0), 7));

  const stars = new Builder(starCount);
  const dust = new Builder(Math.floor(starCount * 0.22));
  const pitch = Math.max(p.pitch, 1) * (Math.PI / 180);
  const armStart = p.barLength > 0 ? p.barLength : 0.8;
  const diskScale = R / 3.2;

  const addBulgeStar = (size) => {
    const r = p.bulgeSize * Math.pow(rand(), 1.6) * (0.4 + 0.6 * rand());
    stars.push(r, rand() * Math.PI * 2, 0, sphereIncl(), rand() * Math.PI * 2, mix(COL.core, COL.old, rand()), size * (0.8 + rand() * 0.8), 0);
  };

  const armAngle = (r, k, arms) => (k * 2 * Math.PI) / arms + Math.log(r / armStart) / Math.tan(pitch);

  if (preset.type === "elliptical") {
    for (let i = 0; i < starCount; i++) {
      const roll = rand();
      if (roll < 0.012) {
        // globular clusters in a wide halo
        const r = R * (0.3 + 1.1 * rand());
        stars.push(r, rand() * 6.283, 0, sphereIncl(), rand() * 6.283, [1, 0.9, 0.7], 2.6, 0);
      } else if (p.jet && roll < 0.05) {
        const t = Math.pow(rand(), 0.7);
        const along = 0.4 + t * R * 1.5;
        stars.push(Math.abs(gauss()) * 0.05 * (1 + t * 4), rand() * 6.283, along, 0, 0, mix([0.8, 0.9, 1], COL.jet, t), 1.6 - t * 0.8, 1);
      } else {
        const r = R * 0.95 * Math.pow(rand(), 2.4);
        stars.push(r, rand() * 6.283, 0, sphereIncl(), rand() * 6.283, mix(COL.core, COL.old, Math.min(1, r / 4 + rand() * 0.3)), 0.9 + rand() * 0.6, 0);
      }
    }
    return { stars: stars.build(), dust: dust.build() };
  }

  if (preset.type === "irregular") {
    const clumps = [];
    for (let c = 0; c < 9; c++) {
      clumps.push({ x: (rand() * 2 - 1) * R * 0.6, z: (rand() * 2 - 1) * R * 0.45, s: 0.6 + rand() * 1.2 });
    }
    const tarantula = { x: R * 0.35, z: -R * 0.15, s: 0.55 };
    for (let i = 0; i < starCount; i++) {
      let x, z, col, size = 1, rigid = 1;
      const roll = rand();
      if (roll < 0.28) {
        // off-centre bar
        x = gauss() * p.barLength * 0.7 - 1.2;
        z = gauss() * p.barLength * 0.22 + 0.4;
        col = mix(COL.white, COL.old, rand() * 0.7);
      } else if (roll < 0.36) {
        x = tarantula.x + gauss() * tarantula.s;
        z = tarantula.z + gauss() * tarantula.s;
        col = rand() < 0.6 ? COL.hii : COL.young;
        size = 1.3 + rand();
      } else if (roll < 0.75) {
        const c = clumps[Math.floor(rand() * clumps.length)];
        x = c.x + gauss() * c.s;
        z = c.z + gauss() * c.s;
        col = rand() < p.hii ? COL.hii : mix(COL.young, COL.white, rand());
        size = rand() < p.hii ? 1.6 : 1;
      } else {
        x = gauss() * R * 0.45;
        z = gauss() * R * 0.35;
        col = mix(COL.white, COL.old, rand());
        size = 0.7;
      }
      const r = Math.hypot(x, z);
      stars.push(r, Math.atan2(z, x), gauss() * p.thickness, 0, 0, col, size * (0.8 + rand() * 0.6), rigid);
    }
    return { stars: stars.build(), dust: dust.build() };
  }

  // Spiral, barred spiral and lenticular share a disk + bulge.
  for (let i = 0; i < starCount; i++) {
    const roll = rand();
    if (roll < p.bulge) {
      addBulgeStar(1.1);
      continue;
    }
    if (preset.type === "barred" && roll < p.bulge + 0.1) {
      const x = (rand() * 2 - 1) * p.barLength;
      const z = gauss() * 0.28 * (1 - Math.abs(x) / p.barLength * 0.5);
      stars.push(Math.hypot(x, z), Math.atan2(z, x), gauss() * 0.15, 0, 0, mix(COL.core, COL.old, rand()), 1.1, 1);
      continue;
    }
    if (p.ring && roll < p.bulge + 0.2) {
      const r = R * 0.72 + gauss() * 0.35;
      stars.push(r, rand() * 6.283, gauss() * 0.06, 0, 0, mix(COL.white, COL.core, rand()), 1.0, 0);
      continue;
    }

    const inArm = p.arms > 0 && rand() < 0.62;
    if (inArm) {
      const r = armStart + (R - armStart) * Math.pow(rand(), 0.9);
      const k = Math.floor(rand() * p.arms);
      const spread = 0.12 + 0.25 * (r / R);
      const theta = armAngle(r, k, p.arms) + gauss() * spread;
      const isHii = rand() < p.hii;
      const col = isHii ? COL.hii : mix(COL.young, COL.white, rand() * 0.6);
      const h = gauss() * p.thickness * (1 - 0.4 * (r / R));
      stars.push(r + gauss() * 0.2, theta, h, 0, 0, col, isHii ? 2.0 + rand() : 0.9 + rand() * 0.7, 0);
    } else {
      const r = Math.min(R * 1.05, -diskScale * Math.log(1 - rand() * 0.96) + 0.3);
      const h = gauss() * p.thickness * 1.4;
      stars.push(r, rand() * 6.283, h, 0, 0, mix(COL.white, COL.old, 0.3 + rand() * 0.6), 0.55 + rand() * 0.5, 0);
    }
  }

  // Dust lanes: on the inner (concave) edge of each arm, or a ring for the Sombrero.
  if (p.dust) {
    const n = dust.capacity;
    for (let i = 0; i < n; i++) {
      if (p.ring) {
        const r = R * 0.78 + gauss() * 0.3;
        dust.push(r, rand() * 6.283, gauss() * 0.04, 0, 0, COL.dust, 2.6, 0);
      } else if (p.arms > 0) {
        const r = armStart + (R - armStart) * Math.pow(rand(), 0.8);
        const k = Math.floor(rand() * p.arms);
        const theta = armAngle(r, k, p.arms) - 0.22 + gauss() * 0.07;
        dust.push(r, theta, gauss() * 0.05, 0, 0, COL.dust, 2.2, 0);
      }
    }
  }
  return { stars: stars.build(), dust: dust.build() };
}

class Builder {
  constructor(capacity) {
    this.capacity = capacity;
    this.n = 0;
    this.radius = new Float32Array(capacity);
    this.angle = new Float32Array(capacity);
    this.height = new Float32Array(capacity);
    this.tilt = new Float32Array(capacity * 2);
    this.color = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.rigid = new Float32Array(capacity);
  }
  push(r, a, h, incl, node, col, size, rigid) {
    if (this.n >= this.capacity) return;
    const i = this.n++;
    this.radius[i] = r;
    this.angle[i] = a;
    this.height[i] = h;
    this.tilt[i * 2] = incl;
    this.tilt[i * 2 + 1] = node;
    this.color.set(col, i * 3);
    this.size[i] = size;
    this.rigid[i] = rigid;
  }
  build() {
    const g = new THREE.BufferGeometry();
    const n = this.n;
    // "position" is required by three.js for bounding/culling; the shader ignores it.
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("aRadius", new THREE.BufferAttribute(this.radius.subarray(0, n), 1));
    g.setAttribute("aAngle", new THREE.BufferAttribute(this.angle.subarray(0, n), 1));
    g.setAttribute("aHeight", new THREE.BufferAttribute(this.height.subarray(0, n), 1));
    g.setAttribute("aTilt", new THREE.BufferAttribute(this.tilt.subarray(0, n * 2), 2));
    g.setAttribute("aColor", new THREE.BufferAttribute(this.color.subarray(0, n * 3), 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size.subarray(0, n), 1));
    g.setAttribute("aRigid", new THREE.BufferAttribute(this.rigid.subarray(0, n), 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 3);
    return g;
  }
}

// ---------- Shaders ----------
// Angular speed: rigid (pattern speed) or differential with a flat rotation curve, ω = v / (r + r_core).
export const ORBIT_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uDiff;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3 uScale;
  attribute float aRadius;
  attribute float aAngle;
  attribute float aHeight;
  attribute vec2 aTilt;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aRigid;
  varying vec3 vColor;

  float omegaAt(float r, float rigid) {
    float rigidW = 0.12;
    float diffW = 1.3 / (r + 0.9);
    return mix(rigidW, diffW, uDiff * (1.0 - rigid));
  }

  void main() {
    float theta = aAngle - uTime * omegaAt(aRadius, aRigid);
    vec3 p = vec3(aRadius * cos(theta), aHeight, aRadius * sin(theta));
    // tilt orbit plane: about X by inclination, then about Y by node
    float ci = cos(aTilt.x), si = sin(aTilt.x);
    p = vec3(p.x, p.y * ci - p.z * si, p.y * si + p.z * ci);
    float cn = cos(aTilt.y), sn = sin(aTilt.y);
    p = vec3(p.x * cn + p.z * sn, p.y, -p.x * sn + p.z * cn);
    p *= uScale;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uSize * uPixelRatio * (40.0 / -mv.z), 0.5, 64.0);
    vColor = aColor;
  }
`;

export const STAR_FRAG = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = pow(smoothstep(0.5, 0.0, d), 1.6);
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`;

export const DUST_FRAG = /* glsl */ `
  varying vec3 vColor;
  uniform float uOpacity;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d) * uOpacity;
    gl_FragColor = vec4(vColor, a);
  }
`;


// ---------- Compact viewer for any container (Creator Studio, forum) ----------
// params: { seed, type, arms, pitch, bulge, barLength, hii, dust, tint }
export function customPreset(params) {
  return {
    id: String(params.seed || "custom"),
    type: params.type,
    params: {
      arms: params.type === "spiral" || params.type === "barred" ? params.arms : 0,
      pitch: params.pitch,
      bulge: params.type === "elliptical" ? 1 : params.type === "irregular" ? 0 : params.bulge,
      bulgeSize: params.type === "elliptical" ? 9 : 0.8 + params.bulge * 5,
      barLength: params.type === "barred" || params.type === "irregular" ? Math.max(1.2, params.barLength) : 0,
      thickness: params.type === "irregular" ? 0.4 : 0.15,
      hii: params.hii,
      dust: !!params.dust && params.type !== "elliptical" && params.type !== "irregular",
      ring: params.type === "lenticular",
      jet: false,
      tint: params.tint,
    },
  };
}

export function createGalaxyViewer(container, { stars = 40000, autoRotate = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  container.append(renderer.domElement);
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000004);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 500);
  camera.position.set(0, 16, 18);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.autoRotate = autoRotate;
  controls.autoRotateSpeed = 0.6;
  const uniforms = { uTime: { value: 0 }, uDiff: { value: 0 }, uSize: { value: 1.1 }, uPixelRatio: { value: renderer.getPixelRatio() }, uScale: { value: new THREE.Vector3(1, 1, 1) } };
  const starMat = new THREE.ShaderMaterial({ uniforms, vertexShader: ORBIT_GLSL, fragmentShader: STAR_FRAG, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const dustMat = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uOpacity: { value: 0.55 } }, vertexShader: ORBIT_GLSL, fragmentShader: DUST_FRAG, blending: THREE.NormalBlending, depthWrite: false, transparent: true });
  let points = [];
  let running = true;
  function show(params) {
    points.forEach((p) => { scene.remove(p); p.geometry.dispose(); });
    const g = generate(customPreset(params), stars);
    const sp = new THREE.Points(g.stars, starMat), dp = new THREE.Points(g.dust, dustMat);
    dp.renderOrder = 1;
    uniforms.uScale.value.set(1, params.type === "elliptical" ? 0.85 : 1, params.type === "elliptical" ? 0.92 : 1);
    points = [sp, dp];
    scene.add(sp, dp);
  }
  const clock = new THREE.Clock();
  function frame() {
    if (!running) return;
    const w = container.clientWidth, h = container.clientHeight;
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    uniforms.uTime.value += Math.min(clock.getDelta(), 0.1);
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();
  return {
    show,
    dispose() { running = false; points.forEach((p) => p.geometry.dispose()); starMat.dispose(); dustMat.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}

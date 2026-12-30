// Scenarios for the 3D Stellar Motion simulator. Each build() returns a ready System plus view hints.
// Coordinates: x–y is the reference plane (the ecliptic for the Solar System), z points "up" (north).
import { System, UNITS, stateFromElements, plummer, rng } from "./nbody.js";

const MSUN = 1;
const MEARTH = 3.003e-6, MJUP = 9.546e-4;
const AU_PER_RSUN = 0.004650;

export const LAUNCH_MASSES = [
  ["Moon-sized", 3.69e-8],
  ["Earth-sized", MEARTH],
  ["Jupiter-sized", MJUP],
  ["Red dwarf star (0.1 M☉)", 0.1],
  ["Sun-like star (1 M☉)", 1],
];

// Colour of a main-sequence star from its mass (hotter = bluer)
export function starColor(m) {
  if (m >= 8) return "#9bb5ff";
  if (m >= 2) return "#cad7ff";
  if (m >= 1.2) return "#f4f4ff";
  if (m >= 0.8) return "#fff1c9";
  if (m >= 0.45) return "#ffd29a";
  return "#ff9f6e";
}
// Rough main-sequence radius in solar radii
const starRadius = (m) => (m < 1 ? Math.pow(m, 0.8) : Math.pow(m, 0.57));

const twoBody = (sys, m1, m2, el, extra1 = {}, extra2 = {}) => {
  const s = stateFromElements(el, sys.G * (m1 + m2));
  const f1 = m2 / (m1 + m2), f2 = m1 / (m1 + m2);
  sys.add({ m: m1, x: -s.x * f1, y: -s.y * f1, z: -s.z * f1, vx: -s.vx * f1, vy: -s.vy * f1, vz: -s.vz * f1, ...extra1 });
  sys.add({ m: m2, x: s.x * f2, y: s.y * f2, z: s.z * f2, vx: s.vx * f2, vy: s.vy * f2, vz: s.vz * f2, ...extra2 });
};
const star = (m, name = "", extra = {}) => ({ m, name, kind: "star", color: starColor(m), physR: starRadius(m) * AU_PER_RSUN, ...extra });

export const SCENARIOS = [
  {
    id: "solar",
    label: "Solar System today",
    units: UNITS.solar,
    info: "The Sun, the eight planets, Pluto and Halley’s Comet, starting from their <b>real positions today</b>. They are computed from NASA/JPL orbital elements and then left to move under each other’s gravity. Notice how Pluto’s orbit is tilted 17° and crosses inside Neptune’s, and how Halley’s Comet orbits <b>backwards</b> on a steeply tilted, stretched-out path. Speed time up to watch it return in 2061.",
    launch: true,
    realScale: true,
    speed: 0.25,
    sizeScale: 1,
    trailMax: 400,
    camera: { dist: 4.5, elev: 35 },
    zooms: [["Inner planets", 4.5], ["Jupiter & Saturn", 22], ["Outer planets", 75]],
    build({ date }) {
      const E = globalThis.Ephem;
      const sys = new System(UNITS.solar, { eta: 0.012 });
      const G = sys.G;
      const jd = E.julianDay(date);
      const T = E.centuries(jd);
      sys.add({ name: "Sun", m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kind: "star", color: "#fff1c1", physR: AU_PER_RSUN });
      const PL = [
        ["Mercury", "Mercury", 1.6601e-7, 1.631e-5, "#c9bfb2"],
        ["Venus", "Venus", 2.4478e-6, 4.045e-5, "#f3d9a4"],
        ["Earth", "Earth", 3.0404e-6, 4.264e-5, "#6fb7ff"],
        ["Mars", "Mars", 3.2272e-7, 2.266e-5, "#ff7f5a"],
        ["Jupiter", "Jupiter", 9.5479e-4, 4.779e-4, "#e8c39a"],
        ["Saturn", "Saturn", 2.8589e-4, 4.028e-4, "#f1d79a"],
        ["Uranus", "Uranus", 4.3662e-5, 1.709e-4, "#a8e6ef"],
        ["Neptune", "Neptune", 5.1514e-5, 1.655e-4, "#7f9cff"],
      ];
      for (const [name, key, m, physR, color] of PL) {
        const el = E.elements(key, T);
        const s = stateFromElements({ a: el.a, e: el.e, i: el.I, node: el.node, peri: el.wbar - el.node, M: el.L - el.wbar }, G * (1 + m));
        sys.add({ name, m, ...s, kind: "planet", color, physR });
      }
      // Pluto: J2000 mean elements (JPL), mean longitude advancing at its mean rate
      {
        const s = stateFromElements({ a: 39.48211675, e: 0.2488273, i: 17.14001206, node: 110.30393684, peri: 224.06891629 - 110.30393684, M: 238.92903833 + 145.20780515 * T - 224.06891629 }, G);
        sys.add({ name: "Pluto", m: 6.58e-9, ...s, kind: "planet", color: "#d9c3a8", physR: 7.94e-6 });
      }
      // Halley's Comet: osculating elements for the 1986 apparition (perihelion 1986 Feb 9.5)
      {
        const a = 17.834, Tp = 2446470.96;
        const n = Math.sqrt(G / a ** 3); // rad / yr
        const M = ((n * (jd - Tp)) / 365.25) * (180 / Math.PI);
        const s = stateFromElements({ a, e: 0.96714, i: 162.26, node: 58.42, peri: 111.33, M }, G);
        sys.add({ name: "Halley’s Comet", m: 1e-16, ...s, kind: "comet", color: "#bfe8ff", physR: 3e-8 });
      }
      sys.recentre();
      return { sys, startDate: date };
    },
  },
  {
    id: "kepler",
    label: "Kepler’s 2nd Law",
    units: UNITS.solar,
    info: "One planet on an elliptical orbit (eccentricity 0.6) around a Sun-like star, seen from above. Each coloured wedge is swept out in <b>the same amount of time</b> (1/12 of an orbit). Near the star the planet moves fast and the wedge is short and wide; far away it is long and thin, but the <b>areas are equal</b>. <span class='latin'>Aequales areas aequalibus temporibus.</span>",
    launch: true,
    speed: 0.35,
    sizeScale: 1.4,
    trailMax: 500,
    camera: { dist: 5.5, elev: 89, targetX: -0.9 },
    kepler: 1,
    build() {
      const sys = new System(UNITS.solar);
      sys.add(star(1, "Star", { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, color: "#fff1c1" }));
      const s = stateFromElements({ a: 1.5, e: 0.6, i: 0, node: 0, peri: 0, M: 0 }, sys.G * (1 + MEARTH));
      sys.add({ name: "Planet", m: MEARTH, ...s, color: "#6fb7ff", physR: 4.3e-5 });
      sys.recentre();
      return { sys };
    },
  },
  {
    id: "binary",
    label: "Binary Star",
    units: UNITS.solar,
    info: "Two Sun-like stars, 1 AU apart, orbiting their shared <b>centre of mass</b> (the small cross) every 0.71 years. More than half of all Sun-like stars have at least one companion. If we see such a pair edge-on, the stars eclipse each other, as Algol, the “Demon Star” in Perseus, does every 2.87 days.",
    launch: true,
    speed: 0.15,
    sizeScale: 0.9,
    trailMax: 300,
    camera: { dist: 3.2, elev: 30 },
    build() {
      const sys = new System(UNITS.solar);
      twoBody(sys, 1, 1, { a: 1, e: 0, i: 0, node: 0, peri: 0, M: 0 }, star(1, "Star A"), star(1, "Star B", { color: "#ffe2a8" }));
      sys.recentre();
      return { sys };
    },
  },
  {
    id: "unequal",
    label: "Unequal Binary",
    units: UNITS.solar,
    info: "A 2 M☉ white star and a 0.5 M☉ orange dwarf on eccentric orbits (e = 0.5). Both circle the centre of mass, but the heavy star moves four times less. Astronomers find planets around other stars by measuring exactly this kind of <b>wobble</b> (the radial-velocity method).",
    launch: true,
    speed: 0.8,
    sizeScale: 1.2,
    trailMax: 400,
    camera: { dist: 8, elev: 35 },
    build() {
      const sys = new System(UNITS.solar);
      twoBody(sys, 2, 0.5, { a: 3, e: 0.5, i: 0, node: 0, peri: 0, M: 180 }, star(2, "Star A"), star(0.5, "Star B"));
      sys.recentre();
      return { sys };
    },
  },
  {
    id: "figure8",
    label: "Figure-Eight",
    units: UNITS.solar,
    info: "Three Sun-like stars chasing each other along a single figure-eight. This exact solution of the <b>three-body problem</b> was found by Cris Moore (1993) and proven by Chenciner &amp; Montgomery (2000). It is extremely delicate: launch a Jupiter-sized planet nearby and watch the dance dissolve into <b>chaos</b>.",
    launch: true,
    speed: 0.15,
    sizeScale: 0.9,
    trailMax: 600,
    camera: { dist: 3, elev: 50 },
    build() {
      const sys = new System(UNITS.solar, { eta: 0.01 });
      sys.merge = false;
      const vs = Math.sqrt(sys.G * 1 / 1); // L = 1 AU, m = 1 M☉
      const p1 = [0.97000436, -0.24308753], v3 = [-0.93240737, -0.86473146];
      sys.add(star(1, "", { x: p1[0], y: p1[1], z: 0, vx: (-v3[0] / 2) * vs, vy: (-v3[1] / 2) * vs, vz: 0, color: "#ffb37a" }));
      sys.add(star(1, "", { x: -p1[0], y: -p1[1], z: 0, vx: (-v3[0] / 2) * vs, vy: (-v3[1] / 2) * vs, vz: 0, color: "#9cc4ff" }));
      sys.add(star(1, "", { x: 0, y: 0, z: 0, vx: v3[0] * vs, vy: v3[1] * vs, vz: 0, color: "#ff8fb1" }));
      return { sys };
    },
  },
  {
    id: "kepler16",
    label: "Two Suns (Kepler-16)",
    units: UNITS.solar,
    info: "The real system Kepler-16, 245 light-years away: an orange and a red dwarf orbit each other every 41 days, and a Saturn-sized planet, <b>Kepler-16b</b>, orbits both every 229 days. It was discovered by NASA’s Kepler mission in 2011, the first confirmed planet with two suns. Try launching a planet much closer in: orbits near a binary are unstable.",
    launch: true,
    speed: 0.08,
    sizeScale: 0.35,
    trailMax: 500,
    camera: { dist: 2.2, elev: 40 },
    build() {
      const sys = new System(UNITS.solar);
      const mA = 0.6897, mB = 0.20255;
      twoBody(sys, mA, mB, { a: 0.22431, e: 0.15944, i: 0, node: 0, peri: 263.464, M: 0 }, star(mA, "Kepler-16 A", { physR: 0.6489 * AU_PER_RSUN }), star(mB, "Kepler-16 B", { physR: 0.2262 * AU_PER_RSUN }));
      const mp = 0.333 * MJUP;
      const s = stateFromElements({ a: 0.7048, e: 0.0069, i: 0.3, node: 0, peri: 318, M: 100 }, sys.G * (mA + mB + mp));
      sys.add({ name: "Kepler-16b", m: mp, ...s, color: "#d8c49a", physR: 0.7538 * 4.779e-4 });
      sys.recentre();
      return { sys };
    },
  },
  {
    id: "kozai",
    label: "Kozai–Lidov Cycles",
    units: UNITS.solar,
    info: "A Jupiter-like planet orbits a Sun-like star on a circular orbit tilted <b>65°</b> to the orbit of a second star 10 AU away. The companion’s gentle, repeated tug makes the planet slowly <b>trade tilt for stretch</b>: its orbit becomes a long ellipse (eccentricity up to ≈ 0.84), then turns back into a tilted circle, over and over. The effect was discovered by Mikhail Lidov (1961) and Yoshihide Kozai (1962). It may explain “hot Jupiters” and some comets. Watch the chart below. One full cycle takes several hundred years, so raise the <b>Speed</b> slider (up to 100 yr per second) to see it unfold.",
    launch: false,
    speed: 1,
    sizeScale: 0.6,
    trailMax: 160,
    camera: { dist: 6, elev: 22 },
    trailsOff: true,
    kozai: true,
    frame: "Star A",
    showOrbit: "Planet",
    build() {
      const sys = new System(UNITS.solar, { eta: 0.015 });
      const mA = 1, mB = 1, mp = MJUP;
      // planet around star A
      const sp = stateFromElements({ a: 1, e: 0.01, i: 65, node: 0, peri: 90, M: 0 }, sys.G * (mA + mp));
      const fA = mp / (mA + mp);
      const A = star(mA, "Star A", { x: -sp.x * fA, y: -sp.y * fA, z: -sp.z * fA, vx: -sp.vx * fA, vy: -sp.vy * fA, vz: -sp.vz * fA });
      const P = { name: "Planet", m: mp, x: sp.x * (1 - fA), y: sp.y * (1 - fA), z: sp.z * (1 - fA), vx: sp.vx * (1 - fA), vy: sp.vy * (1 - fA), vz: sp.vz * (1 - fA), color: "#e8c39a", physR: 4.779e-4 };
      // companion around the (A + planet) pair
      const so = stateFromElements({ a: 10, e: 0, i: 0, node: 0, peri: 0, M: 0 }, sys.G * (mA + mp + mB));
      const fIn = mB / (mA + mp + mB), fOut = (mA + mp) / (mA + mp + mB);
      for (const o of [A, P]) {
        o.x -= so.x * fIn; o.y -= so.y * fIn; o.z -= so.z * fIn; o.vx -= so.vx * fIn; o.vy -= so.vy * fIn; o.vz -= so.vz * fIn;
      }
      sys.add(A);
      sys.add(P);
      sys.add(star(mB, "Star B", { x: so.x * fOut, y: so.y * fOut, z: so.z * fOut, vx: so.vx * fOut, vy: so.vy * fOut, vz: so.vz * fOut, color: "#ffd9a0" }));
      sys.recentre();
      return { sys };
    },
  },
  {
    id: "cluster",
    label: "Star Cluster (3D)",
    units: UNITS.cluster,
    info: "A young cluster of stars in a ball about 1 parsec (3.3 light-years) across. It starts with too little motion to support itself, so it <b>collapses under its own gravity</b>, rebounds, and settles down. Close encounters fling some stars out entirely (“evaporation”). This is how clusters such as the Pleiades slowly fall apart. Blue stars are the most massive.",
    launch: false,
    speed: 0.6,
    sizeScale: 1,
    trailMax: 70,
    camera: { dist: 5, elev: 20 },
    build({ lowPower }) {
      const n = lowPower ? 70 : 120;
      const rand = rng(42);
      const sys = new System(UNITS.cluster, { softening: 0.01, eta: 0.03, dtMin: 2e-4 });
      sys.merge = false;
      const masses = Array.from({ length: n }, () => Math.min(12, 0.25 * Math.pow(1 - rand() * 0.98, -1 / 1.35)));
      const M = masses.reduce((a, b) => a + b, 0);
      const Lu = 0.5; // pc: virial radius
      const Vu = Math.sqrt((sys.G * M) / Lu);
      plummer(n, rand).forEach((p, k) => {
        const m = masses[k];
        sys.add({ m, x: p.pos[0] * Lu, y: p.pos[1] * Lu, z: p.pos[2] * Lu, vx: p.vel[0] * Vu * 0.5, vy: p.vel[1] * Vu * 0.5, vz: p.vel[2] * Vu * 0.5, kind: "star", color: starColor(m), physR: 0, size: 0.022 * Math.pow(m, 0.35) });
      });
      sys.recentre();
      return { sys, note: `${n} stars, ${Math.round(M)} M☉ in total` };
    },
  },
  {
    id: "galaxies",
    label: "Galaxy Collision",
    units: UNITS.galaxy,
    info: "Two disk galaxies, each 100 billion solar masses, swing past each other. As in Alar and Juri Toomre’s famous 1972 simulation, gravity pulls long <b>tidal tails</b> and a bridge of stars out of the disks. This is how galaxies like the Antennae and the Mice got their shapes. (The disk stars are “test particles”: they feel the two galaxy cores but not each other.)",
    launch: false,
    speed: 25,
    sizeScale: 1,
    trailMax: 300,
    camera: { dist: 165, elev: 78 },
    dimBackground: true,
    build({ lowPower }) {
      const n = lowPower ? 1600 : 4000;
      const sys = new System(UNITS.galaxy, { softening: 1, eta: 0.02, dtMax: 0.5 });
      sys.merge = false;
      const M = 1e11, rp = 10;
      const vp = Math.sqrt((2 * sys.G * 2 * M) / rp) * 0.97; // just under parabolic
      const A = sys.add({ name: "Galaxy A", m: M, x: -rp / 2, y: 0, z: 0, vx: 0, vy: -vp / 2, vz: 0, kind: "core", color: "#cfe0ff", size: 1.2 });
      const B = sys.add({ name: "Galaxy B", m: M, x: rp / 2, y: 0, z: 0, vx: 0, vy: vp / 2, vz: 0, kind: "core", color: "#ffe1a6", size: 1.2 });
      // run the two cores backwards from closest approach so the disks start well apart
      for (const b of sys.bodies) { b.vx = -b.vx; b.vy = -b.vy; b.vz = -b.vz; }
      sys.accel();
      while (sys.t < 260) sys.step(260 - sys.t);
      for (const b of sys.bodies) { b.vx = -b.vx; b.vy = -b.vy; b.vz = -b.vz; }
      sys.t = 0;
      sys.accel();
      // disks of test particles on circular orbits around each core
      const rand = rng(7);
      const pos = [], vel = [], colors = [];
      const eps2 = 1;
      const disk = (core, count, tiltDeg, color) => {
        const ti = (tiltDeg * Math.PI) / 180;
        for (let k = 0; k < count; k++) {
          const r = 2 + 9 * Math.pow(rand(), 0.8); // 2–11 kpc, weighted to the outer disk where tails form
          const th = rand() * Math.PI * 2;
          // orbit in the disk plane, sense matching the galaxies' orbit (prograde)
          const vc = Math.sqrt((sys.G * core.m * r * r) / Math.pow(r * r + eps2, 1.5));
          let p = [r * Math.cos(th), r * Math.sin(th), 0];
          let v = [-vc * Math.sin(th), vc * Math.cos(th), 0];
          const rot = ([x, y, z]) => [x, y * Math.cos(ti) - z * Math.sin(ti), y * Math.sin(ti) + z * Math.cos(ti)];
          p = rot(p); v = rot(v);
          pos.push(core.x + p[0], core.y + p[1], core.z + p[2]);
          vel.push(core.vx + v[0], core.vy + v[1], core.vz + v[2]);
          colors.push(...color);
        }
      };
      disk(A, n / 2, 15, [0.72, 0.82, 1]);
      disk(B, n / 2, 60, [1, 0.85, 0.6]);
      sys.setParticles(pos, vel, 1);
      sys.recentre();
      return { sys, particleColors: colors, note: `${n} disk stars` };
    },
  },
  {
    id: "sandbox",
    label: "Empty Sandbox",
    units: UNITS.solar,
    info: "Just the Sun. Switch to <b>Launch</b> mode, then click on the grid and drag to fling in planets or stars. The dotted line previews the path. Can you make a perfect circle (1.00 × circular speed), an ellipse, an escape (more than 1.41 ×), or a tilted orbit?",
    launch: true,
    realScale: true,
    speed: 0.25,
    sizeScale: 1,
    trailMax: 500,
    camera: { dist: 4.5, elev: 40 },
    startInLaunch: true,
    build() {
      const sys = new System(UNITS.solar);
      sys.add({ name: "Sun", m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kind: "star", color: "#fff1c1", physR: AU_PER_RSUN });
      return { sys };
    },
  },
];

// A solar system made in the Creator Studio: { starMass, planets: [{ name, a, mass (Earth masses), e, i, color, moons }] }
export function customSystemScenario(d, title = "My solar system") {
  const amax = Math.max(1, ...d.planets.map((p) => p.a * (1 + p.e)));
  return {
    id: "custom",
    label: title.length > 24 ? title.slice(0, 23) + "…" : title,
    units: UNITS.solar,
    info: `<b>${title.replace(/[<>&]/g, "")}</b>, made in the Creator Studio. Every planet now feels every other planet’s gravity. Does your system stay stable, or do planets get thrown out?`,
    launch: true,
    realScale: true,
    speed: Math.max(0.1, Math.sqrt(amax ** 3 / d.starMass) / 12),
    sizeScale: Math.max(0.5, amax / 6),
    trailMax: 500,
    camera: { dist: amax * 2.2, elev: 35 },
    build() {
      const sys = new System(UNITS.solar);
      const M = d.starMass;
      sys.add(star(M, "Star", { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
      d.planets.forEach((p, k) => {
        const m = p.mass * MEARTH;
        const el = { a: p.a, e: p.e, i: p.i, node: (k * 67) % 360, peri: (k * 137.5) % 360, M: (k * 97) % 360 };
        const s = stateFromElements(el, sys.G * (M + m));
        const physR = 4.26e-5 * Math.cbrt(p.mass) * (p.mass > 50 ? 0.6 : 1);
        const planet = sys.add({ name: p.name || `Planet ${k + 1}`, m, ...s, color: p.color, physR });
        // moons well inside the planet's Hill sphere so they stay bound
        const hill = p.a * (1 - p.e) * Math.cbrt(m / (3 * M));
        for (let j = 0; j < (p.moons || 0); j++) {
          const ms = stateFromElements({ a: hill * (0.25 + 0.1 * j), e: 0, i: 0, node: 0, peri: 0, M: j * 120 }, sys.G * (m + 1e-9));
          sys.add({ m: 1e-9, x: planet.x + ms.x, y: planet.y + ms.y, z: planet.z + ms.z, vx: planet.vx + ms.vx, vy: planet.vy + ms.vy, vz: planet.vz + ms.vz, color: "#dddddd", physR: 1e-6, size: 0.006 * Math.max(0.5, amax / 6) });
        }
      });
      sys.recentre();
      return { sys };
    },
  };
}

// N-body gravity engine (3D) for the Stellar Motion simulator.
// Units are chosen per scenario (e.g. AU / year / solar mass, where G = 4π²).
// Integrator: kick-drift-kick leapfrog with an adaptive global time step set by the closest/fastest pair.
// Massless "test particles" (used for galaxy disks) feel the massive bodies but not each other.

export const UNITS = {
  solar: { length: "AU", time: "yr", mass: "M☉", G: 4 * Math.PI * Math.PI, kms: 4.740470 },
  cluster: { length: "pc", time: "Myr", mass: "M☉", G: 4.49850215e-3, kms: 0.977792 },
  galaxy: { length: "kpc", time: "Myr", mass: "M☉", G: 4.49850215e-12, kms: 977.792 },
};

const D2R = Math.PI / 180;

export class System {
  constructor(units, { softening = 0, eta = 0.012, dtMax = Infinity, dtMin = 0 } = {}) {
    this.u = units;
    this.G = units.G;
    this.eps2 = softening * softening;
    this.eta = eta;
    this.dtMax = dtMax;
    this.dtMin = dtMin;
    this.bodies = []; // { name, m, x,y,z, vx,vy,vz, ax,ay,az, physR, color, kind, id }
    this.t = 0;
    this.merge = true;
    this.particles = null; // { n, pos: Float64Array, vel: Float64Array, acc: Float64Array }
    this.particleEps2 = 0;
    this.minTau = Infinity;
    this.nextId = 1;
    this.events = [];
  }

  add(b) {
    const body = { ax: 0, ay: 0, az: 0, physR: 0, kind: "planet", color: "#ccd", name: "", ...b, id: this.nextId++ };
    this.bodies.push(body);
    this.accel();
    return body;
  }

  setParticles(pos, vel, eps) {
    const n = pos.length / 3;
    this.particles = { n, pos: Float64Array.from(pos), vel: Float64Array.from(vel), acc: new Float64Array(n * 3) };
    this.particleEps2 = eps * eps;
    this.accelParticles();
  }

  // Accelerations for massive bodies; also records the shortest pair timescale for the step size.
  accel() {
    const B = this.bodies, G = this.G, eps2 = this.eps2;
    let minTau = Infinity;
    for (const b of B) b.ax = b.ay = b.az = 0;
    for (let i = 0; i < B.length; i++) {
      const a = B[i];
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j];
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
        const r2 = dx * dx + dy * dy + dz * dz;
        const d2 = r2 + eps2;
        const inv3 = G / (d2 * Math.sqrt(d2));
        a.ax += dx * inv3 * b.m; a.ay += dy * inv3 * b.m; a.az += dz * inv3 * b.m;
        b.ax -= dx * inv3 * a.m; b.ay -= dy * inv3 * a.m; b.az -= dz * inv3 * a.m;
        const mu = G * (a.m + b.m);
        if (mu > 0) {
          // free-fall / orbital timescale of this pair, and the time to cross the gap at the current speed
          const tau = Math.sqrt(d2 * Math.sqrt(d2) / mu);
          const dvx = b.vx - a.vx, dvy = b.vy - a.vy, dvz = b.vz - a.vz;
          const v2 = dvx * dvx + dvy * dvy + dvz * dvz;
          const tcross = v2 > 0 ? Math.sqrt(d2 / v2) : Infinity;
          minTau = Math.min(minTau, tau, tcross);
        }
      }
    }
    this.minTau = minTau;
  }

  accelParticles() {
    const P = this.particles;
    if (!P) return;
    const B = this.bodies, G = this.G, eps2 = this.particleEps2;
    const { pos, acc, n } = P;
    acc.fill(0);
    for (const b of B) {
      const gm = G * b.m;
      for (let i = 0, k = 0; i < n; i++, k += 3) {
        const dx = b.x - pos[k], dy = b.y - pos[k + 1], dz = b.z - pos[k + 2];
        const d2 = dx * dx + dy * dy + dz * dz + eps2;
        const f = gm / (d2 * Math.sqrt(d2));
        acc[k] += dx * f; acc[k + 1] += dy * f; acc[k + 2] += dz * f;
      }
    }
  }

  timestep() {
    let dt = this.eta * this.minTau;
    if (!Number.isFinite(dt)) dt = this.dtMax;
    return Math.max(this.dtMin, Math.min(this.dtMax, dt));
  }

  step(dtLimit) {
    const dt = Math.min(this.timestep(), dtLimit);
    const B = this.bodies, P = this.particles, h = dt / 2;
    for (const b of B) { b.vx += h * b.ax; b.vy += h * b.ay; b.vz += h * b.az; b.x += dt * b.vx; b.y += dt * b.vy; b.z += dt * b.vz; }
    if (P) {
      const { pos, vel, acc } = P;
      for (let k = 0; k < pos.length; k++) { vel[k] += h * acc[k]; pos[k] += dt * vel[k]; }
    }
    this.accel();
    this.accelParticles();
    for (const b of B) { b.vx += h * b.ax; b.vy += h * b.ay; b.vz += h * b.az; }
    if (P) {
      const { vel, acc } = P;
      for (let k = 0; k < vel.length; k++) vel[k] += h * acc[k];
    }
    this.t += dt;
    if (this.merge) this.mergeCollisions();
    return dt;
  }

  // Advance by `span` (may stop early if the wall-clock budget runs out). Returns time actually advanced.
  advance(span, budgetMs = 10) {
    const t0 = this.t;
    const end = performance.now() + budgetMs;
    let steps = 0;
    while (this.t - t0 < span * (1 - 1e-12)) {
      this.step(span - (this.t - t0));
      steps++;
      if ((steps & 7) === 0 && performance.now() > end) break;
    }
    this.lastSteps = steps;
    return this.t - t0;
  }

  mergeCollisions() {
    const B = this.bodies;
    let merged = false;
    for (let i = 0; i < B.length; i++) {
      for (let j = i + 1; j < B.length; j++) {
        const a = B[i], b = B[j];
        const rr = a.physR + b.physR;
        if (rr <= 0) continue;
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        if (dx * dx + dy * dy + dz * dz < rr * rr) {
          const big = a.m >= b.m ? a : b, small = big === a ? b : a;
          const m = a.m + b.m;
          for (const k of ["x", "y", "z", "vx", "vy", "vz"]) big[k] = (a[k] * a.m + b[k] * b.m) / m;
          big.physR = Math.cbrt(big.physR ** 3 + small.physR ** 3);
          big.m = m;
          B.splice(B.indexOf(small), 1);
          this.events.push({ type: "merge", into: big, lost: small, t: this.t });
          merged = true;
          j = B.length; i = -1; // restart scan
          break;
        }
      }
    }
    if (merged) this.accel();
  }

  energy() {
    const B = this.bodies, G = this.G, eps2 = this.eps2;
    let e = 0;
    for (let i = 0; i < B.length; i++) {
      const a = B[i];
      e += 0.5 * a.m * (a.vx * a.vx + a.vy * a.vy + a.vz * a.vz);
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j];
        e -= (G * a.m * b.m) / Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 + eps2);
      }
    }
    return e;
  }

  centreOfMass() {
    let m = 0, x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0;
    for (const b of this.bodies) { m += b.m; x += b.m * b.x; y += b.m * b.y; z += b.m * b.z; vx += b.m * b.vx; vy += b.m * b.vy; vz += b.m * b.vz; }
    return m ? { x: x / m, y: y / m, z: z / m, vx: vx / m, vy: vy / m, vz: vz / m, m } : { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, m: 0 };
  }

  // Shift everything so the centre of mass is at rest at the origin.
  recentre() {
    const c = this.centreOfMass();
    for (const b of this.bodies) { b.x -= c.x; b.y -= c.y; b.z -= c.z; b.vx -= c.vx; b.vy -= c.vy; b.vz -= c.vz; }
    if (this.particles) {
      const { pos, vel } = this.particles;
      for (let k = 0; k < pos.length; k += 3) { pos[k] -= c.x; pos[k + 1] -= c.y; pos[k + 2] -= c.z; vel[k] -= c.vx; vel[k + 1] -= c.vy; vel[k + 2] -= c.vz; }
    }
    this.accel();
    this.accelParticles();
  }

  // The body whose gravity on `b` is strongest among those more massive than it.
  primaryOf(b) {
    let best = null, bestF = 0;
    for (const o of this.bodies) {
      if (o === b || o.m <= b.m) continue;
      const r2 = (o.x - b.x) ** 2 + (o.y - b.y) ** 2 + (o.z - b.z) ** 2;
      const f = o.m / r2;
      if (f > bestF) { bestF = f; best = o; }
    }
    return best;
  }
}

// Orbital elements of body b relative to primary p (inclination relative to the x–y reference plane).
export function orbitalElements(sys, b, p) {
  const rx = b.x - p.x, ry = b.y - p.y, rz = b.z - p.z;
  const vx = b.vx - p.vx, vy = b.vy - p.vy, vz = b.vz - p.vz;
  const mu = sys.G * (b.m + p.m);
  const r = Math.hypot(rx, ry, rz), v2 = vx * vx + vy * vy + vz * vz;
  const hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx;
  const h = Math.hypot(hx, hy, hz);
  const ex = (vy * hz - vz * hy) / mu - rx / r, ey = (vz * hx - vx * hz) / mu - ry / r, ez = (vx * hy - vy * hx) / mu - rz / r;
  const e = Math.hypot(ex, ey, ez);
  const a = 1 / (2 / r - v2 / mu);
  const i = Math.acos(Math.max(-1, Math.min(1, hz / h))) / D2R;
  const period = a > 0 ? 2 * Math.PI * Math.sqrt((a * a * a) / mu) : Infinity;
  return { a, e, i, period, r, v: Math.sqrt(v2), mu, h: [hx / h, hy / h, hz / h], evec: [ex, ey, ez] };
}

// Position and velocity from Keplerian elements (angles in degrees, M = mean anomaly).
export function stateFromElements({ a, e, i, node, peri, M }, mu) {
  const Mr = (((M % 360) + 540) % 360 - 180) * D2R;
  let E = e < 0.8 ? Mr : Math.PI * Math.sign(Mr || 1);
  for (let k = 0; k < 50; k++) {
    const dE = (E - e * Math.sin(E) - Mr) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-13) break;
  }
  const cE = Math.cos(E), sE = Math.sin(E), sq = Math.sqrt(1 - e * e);
  const n = Math.sqrt(mu / (a * a * a));
  const Edot = n / (1 - e * cE);
  const px = a * (cE - e), py = a * sq * sE;
  const qx = -a * sE * Edot, qy = a * sq * cE * Edot;
  const cw = Math.cos(peri * D2R), sw = Math.sin(peri * D2R), cO = Math.cos(node * D2R), sO = Math.sin(node * D2R), ci = Math.cos(i * D2R), si = Math.sin(i * D2R);
  const rot = (x, y) => [
    (cw * cO - sw * sO * ci) * x + (-sw * cO - cw * sO * ci) * y,
    (cw * sO + sw * cO * ci) * x + (-sw * sO + cw * cO * ci) * y,
    sw * si * x + cw * si * y,
  ];
  const [x, y, z] = rot(px, py);
  const [vx, vy, vz] = rot(qx, qy);
  return { x, y, z, vx, vy, vz };
}

// Seeded random numbers so scenarios are reproducible.
export function rng(seed = 1) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Plummer sphere in N-body units (G = M = 1, virial radius 1), Aarseth, Hénon & Wielen (1974).
export function plummer(n, rand) {
  const out = [];
  const a = (3 * Math.PI) / 16;
  const randDir = (len) => {
    const z = 2 * rand() - 1, phi = 2 * Math.PI * rand(), s = Math.sqrt(1 - z * z);
    return [len * s * Math.cos(phi), len * s * Math.sin(phi), len * z];
  };
  for (let k = 0; k < n; k++) {
    let r;
    do { r = 1 / Math.sqrt(Math.pow(rand() * 0.999 + 1e-4, -2 / 3) - 1); } while (r > 8);
    let q, g;
    do { q = rand(); g = rand() * 0.1; } while (g > q * q * Math.pow(1 - q * q, 3.5));
    const ve = Math.SQRT2 * Math.pow(1 + r * r, -0.25);
    out.push({ pos: randDir(r * a), vel: randDir((q * ve) / Math.sqrt(a)) });
  }
  return out;
}

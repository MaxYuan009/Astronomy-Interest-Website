// Shape safety checks for user-made constellations (stars + straight lines in 2D).
// Shared by the browser (instant feedback) and the Supabase Edge Function (authoritative check).
//
//   blocked → cannot be submitted: hooked-cross (swastika) structures, invalid or oversized drawings
//   flags   → allowed but highlighted for the reviewing adult: resemblance to known rude/hateful shapes,
//             drawings that look like written letters/words, very dense scribbles
// Every post is also approved by an adult; these checks catch the obvious cases and guide the reviewer.

export const SHAPE_LIMITS = { minStars: 2, maxStars: 25, maxLines: 30 };

const D2R = Math.PI / 180;
const angle = (dx, dy) => Math.atan2(dy, dx);
const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

// ---------- Planar graph: split lines where they cross so implied junctions count ----------
function segIntersect(p, p2, q, q2) {
  const r = [p2[0] - p[0], p2[1] - p[1]], s = [q2[0] - q[0], q2[1] - q[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((q[0] - p[0]) * s[1] - (q[1] - p[1]) * s[0]) / den;
  const u = ((q[0] - p[0]) * r[1] - (q[1] - p[1]) * r[0]) / den;
  const e = 1e-6;
  if (t <= e || t >= 1 - e || u <= e || u >= 1 - e) return null;
  return { t, u, pt: [p[0] + t * r[0], p[1] + t * r[1]] };
}

export function planarGraph(stars, lines) {
  const nodes = stars.map((s) => [s.x, s.y]);
  const scale = Math.max(1e-9, ...nodes.map((a) => Math.max(...nodes.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])))));
  const segs = lines.map(([a, b]) => ({ a, b, cuts: [] }));
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const A = segs[i], B = segs[j];
      if (A.a === B.a || A.a === B.b || A.b === B.a || A.b === B.b) continue;
      const hit = segIntersect(nodes[A.a], nodes[A.b], nodes[B.a], nodes[B.b]);
      if (!hit) continue;
      // reuse an existing node if it is (almost) at the same place
      let id = nodes.findIndex((n) => Math.hypot(n[0] - hit.pt[0], n[1] - hit.pt[1]) < scale * 1e-3);
      if (id < 0) { id = nodes.length; nodes.push(hit.pt); }
      A.cuts.push([hit.t, id]);
      B.cuts.push([hit.u, id]);
    }
  }
  const adj = nodes.map(() => new Set());
  const edges = [];
  for (const s of segs) {
    const chain = [s.a, ...s.cuts.sort((x, y) => x[0] - y[0]).map((c) => c[1]), s.b];
    for (let k = 1; k < chain.length; k++) {
      const u = chain[k - 1], v = chain[k];
      if (u === v || adj[u].has(v)) continue;
      adj[u].add(v); adj[v].add(u);
      edges.push([u, v]);
    }
  }
  return { nodes, adj, edges, scale };
}

// ---------- Hooked cross (swastika) detector ----------
// A centre with four arms ~90° apart; each arm (possibly made of several collinear pieces) ends in a ~90° hook,
// all hooks turning the same way. Rotation-, scale- and mirror-invariant.
function walkStraight(g, from, to) {
  let prev = from, cur = to, len = Math.hypot(g.nodes[to][0] - g.nodes[from][0], g.nodes[to][1] - g.nodes[from][1]);
  const dir = angle(g.nodes[to][0] - g.nodes[from][0], g.nodes[to][1] - g.nodes[from][1]);
  for (let guard = 0; guard < 50; guard++) {
    let next = null;
    for (const n of g.adj[cur]) {
      if (n === prev) continue;
      const a = angle(g.nodes[n][0] - g.nodes[cur][0], g.nodes[n][1] - g.nodes[cur][1]);
      if (Math.abs(angDiff(a, dir)) < 15 * D2R) { next = n; break; }
    }
    if (next === null) break;
    len += Math.hypot(g.nodes[next][0] - g.nodes[cur][0], g.nodes[next][1] - g.nodes[cur][1]);
    prev = cur; cur = next;
  }
  return { end: cur, prev, len, dir };
}

export function findHookedCross(g) {
  for (let c = 0; c < g.nodes.length; c++) {
    const nbrs = [...g.adj[c]];
    if (nbrs.length < 4) continue;
    const dirs = nbrs.map((n) => ({ n, a: angle(g.nodes[n][0] - g.nodes[c][0], g.nodes[n][1] - g.nodes[c][1]) }));
    // try every choice of 4 arms
    const k = dirs.length;
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) for (let l = j + 1; l < k; l++) for (let m = l + 1; m < k; m++) {
      const arms = [dirs[i], dirs[j], dirs[l], dirs[m]].sort((x, y) => x.a - y.a);
      let square = true;
      for (let q = 0; q < 4; q++) {
        const gap = (arms[(q + 1) % 4].a - arms[q].a + 2 * Math.PI) % (2 * Math.PI);
        if (Math.abs(gap - Math.PI / 2) > 22 * D2R) square = false;
      }
      if (!square) continue;
      const res = arms.map((arm) => {
        const w = walkStraight(g, c, arm.n);
        let best = null;
        for (const h of g.adj[w.end]) {
          if (h === w.prev) continue;
          const ha = angle(g.nodes[h][0] - g.nodes[w.end][0], g.nodes[h][1] - g.nodes[w.end][1]);
          const turn = angDiff(ha, w.dir);
          if (Math.abs(Math.abs(turn) - Math.PI / 2) < 30 * D2R) {
            const hw = walkStraight(g, w.end, h);
            if (!best || hw.len > best.len) best = { sign: Math.sign(turn), len: hw.len };
          }
        }
        return best && { armLen: w.len, hookLen: best.len, sign: best.sign };
      });
      if (res.some((r) => !r)) continue;
      if (!res.every((r) => r.sign === res[0].sign)) continue;
      const lens = res.map((r) => r.armLen);
      if (Math.max(...lens) / Math.min(...lens) > 2.2) continue;
      if (!res.every((r) => r.hookLen / r.armLen > 0.2 && r.hookLen / r.armLen < 2)) continue;
      return { centre: g.nodes[c] };
    }
  }
  return null;
}

// ---------- Resemblance to known shapes (chamfer distance after normalising position, size, rotation, mirror) ----------
function samplePoints(nodes, edges, step) {
  const pts = [];
  for (const [u, v] of edges) {
    const a = nodes[u], b = nodes[v], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k <= n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return pts;
}
function normalisePoints(pts) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const rms = Math.sqrt(pts.reduce((s, p) => s + (p[0] - cx) ** 2 + (p[1] - cy) ** 2, 0) / pts.length) || 1;
  return pts.map((p) => [(p[0] - cx) / rms, (p[1] - cy) / rms]);
}
function chamfer(A, B) {
  const one = (P, Q) => {
    let s = 0;
    for (const p of P) { let m = Infinity; for (const q of Q) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < m) m = d; } s += Math.sqrt(m); }
    return s / P.length;
  };
  return (one(A, B) + one(B, A)) / 2;
}
const polyline = (pts, closed = false) => {
  const nodes = pts.slice(), edges = [];
  for (let i = 1; i < pts.length; i++) edges.push([i - 1, i]);
  if (closed) edges.push([pts.length - 1, 0]);
  return { nodes, edges };
};
const merge = (...parts) => {
  const nodes = [], edges = [];
  for (const p of parts) { const o = nodes.length; nodes.push(...p.nodes); edges.push(...p.edges.map(([a, b]) => [a + o, b + o])); }
  return { nodes, edges };
};
const ring = (cx, cy, r, n = 6) => polyline(Array.from({ length: n }, (_, k) => [cx + r * Math.cos((k / n) * 2 * Math.PI), cy + r * Math.sin((k / n) * 2 * Math.PI)]), true);

// Simplified outlines of shapes that should get an adult's attention.
export const SHAPE_TEMPLATES = [
  { id: "phallic", label: "resembles a rude body-part drawing", shape: merge(polyline([[-0.5, 0], [-0.5, 3], [-0.3, 3.5], [0, 3.7], [0.3, 3.5], [0.5, 3], [0.5, 0]]), ring(-0.95, -0.35, 0.6), ring(0.95, -0.35, 0.6)) },
  { id: "phallic2", label: "resembles a rude body-part drawing", shape: merge(polyline([[-0.45, 0], [-0.45, 3.2], [0, 3.6], [0.45, 3.2], [0.45, 0]]), ring(-0.85, -0.3, 0.55, 5), ring(0.85, -0.3, 0.55, 5)) },
  { id: "finger", label: "resembles a rude hand gesture", shape: polyline([[0, 0], [3, 0], [3, 2], [2.5, 2.4], [1.9, 2.2], [1.9, 5], [1.5, 5.3], [1.1, 5], [1.1, 2.2], [0.5, 2.4], [0, 2]], true) },
  { id: "phallic3", label: "resembles a rude body-part drawing", shape: merge(polyline([[-0.4, 0], [-0.4, 4], [0, 4.6], [0.4, 4], [0.4, 0]]), polyline([[-0.4, 0], [-1.4, 0], [-1.4, -1], [-0.4, -1]], true), polyline([[0.4, 0], [1.4, 0], [1.4, -1], [0.4, -1]], true)) },
  { id: "finger2", label: "resembles a rude hand gesture", shape: polyline([[0, 0], [3, 0], [3, 1.8], [1.9, 1.8], [1.9, 4.5], [1.1, 4.5], [1.1, 1.8], [0, 1.8]], true) },
  { id: "sigrunes", label: "resembles a hate symbol (double lightning runes)", shape: merge(polyline([[0.4, 3], [0, 1.6], [0.6, 1.4], [0.2, 0]]), polyline([[1.4, 3], [1.0, 1.6], [1.6, 1.4], [1.2, 0]])) },
];
const templateClouds = SHAPE_TEMPLATES.map((t) => ({ ...t, pts: normalisePoints(samplePoints(t.shape.nodes, t.shape.edges, 0.08)) }));

// Calibrated by tests/safety.test.mjs: drawings of the template shapes score ≤ ~0.09 (rotated, mirrored, wobbly),
// while the closest of the 88 real constellations scores ≈ 0.12.
export const RESEMBLANCE_THRESHOLD = 0.1;
export function resemblance(g) {
  if (!g.edges.length) return [];
  const pts = normalisePoints(samplePoints(g.nodes, g.edges, g.scale / 40));
  const out = [];
  for (const t of templateClouds) {
    let best = Infinity;
    for (const mirror of [1, -1]) {
      for (let r = 0; r < 360; r += 10) {
        const c = Math.cos(r * D2R), s = Math.sin(r * D2R);
        const rot = pts.map(([x, y]) => [mirror * (x * c - y * s), x * s + y * c]);
        best = Math.min(best, chamfer(rot, t.pts));
      }
    }
    out.push({ id: t.id, label: t.label, distance: best });
  }
  return out;
}

// ---------- "Looks like writing": 3+ separate pieces of similar height lined up in a row ----------
export function looksLikeWriting(g) {
  const parent = g.nodes.map((_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  for (const [u, v] of g.edges) parent[find(u)] = find(v);
  const groups = new Map();
  for (const [u, v] of g.edges) { const r = find(u); if (!groups.has(r)) groups.set(r, new Set()); groups.get(r).add(u).add(v); }
  const boxes = [...groups.values()].map((set) => {
    const xs = [...set].map((i) => g.nodes[i][0]), ys = [...set].map((i) => g.nodes[i][1]);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  });
  if (boxes.length < 3) return false;
  // try both reading directions (rows and columns)
  for (const [X0, X1, Y0, Y1] of [["x0", "x1", "y0", "y1"], ["y0", "y1", "x0", "x1"]]) {
    const hs = boxes.map((b) => b[Y1] - b[Y0]).sort((a, b) => a - b);
    const h = hs[Math.floor(hs.length / 2)];
    if (h <= 0) continue;
    const row = boxes.filter((b) => {
      const bh = b[Y1] - b[Y0];
      return bh > 0.5 * h && bh < 2 * h;
    }).sort((a, b) => a[X0] - b[X0]);
    let run = 1;
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1], b = row[i];
      const sameLine = Math.abs((a[Y0] + a[Y1]) / 2 - (b[Y0] + b[Y1]) / 2) < 0.4 * h;
      const gap = b[X0] - a[X1];
      if (sameLine && gap > -0.15 * h && gap < 1.2 * h) { run++; if (run >= 3) return true; } else run = 1;
    }
  }
  return false;
}

/**
 * Check a constellation drawing: { stars: [{x, y, mag?}], lines: [[i, j], ...] }.
 * @returns {{ ok: boolean, blocked: {why: string}[], flags: {why: string, level?: string}[] }}
 */
export function checkConstellation(data) {
  const blocked = [], flags = [];
  const stars = Array.isArray(data?.stars) ? data.stars : [];
  const lines = Array.isArray(data?.lines) ? data.lines : [];
  if (stars.length < SHAPE_LIMITS.minStars) blocked.push({ why: `needs at least ${SHAPE_LIMITS.minStars} stars` });
  if (stars.length > SHAPE_LIMITS.maxStars) blocked.push({ why: `has too many stars (maximum ${SHAPE_LIMITS.maxStars})` });
  if (lines.length > SHAPE_LIMITS.maxLines) blocked.push({ why: `has too many lines (maximum ${SHAPE_LIMITS.maxLines})` });
  if (lines.length === 0) blocked.push({ why: "needs at least one line joining the stars" });
  const seen = new Set();
  for (const ln of lines) {
    const [a, b] = ln || [];
    if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || !stars[a] || !stars[b]) { blocked.push({ why: "has a broken line" }); break; }
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (seen.has(key)) { blocked.push({ why: "has the same line drawn twice" }); break; }
    seen.add(key);
  }
  if (!stars.every((s) => Number.isFinite(s?.x) && Number.isFinite(s?.y))) blocked.push({ why: "has a star with an invalid position" });
  if (blocked.length) return { ok: false, blocked, flags };

  const g = planarGraph(stars, lines);
  if (findHookedCross(g)) blocked.push({ why: "makes a shape that can’t be shared here (it looks like a hate symbol). Please change your lines." });
  for (const r of resemblance(g)) if (r.distance < RESEMBLANCE_THRESHOLD) flags.push({ why: r.label, level: "review", score: +r.distance.toFixed(3) });
  if (looksLikeWriting(g)) flags.push({ why: "the lines may spell out letters or a word", level: "review" });
  if (lines.length > 22 && g.nodes.length > stars.length + 8) flags.push({ why: "very busy drawing with many crossing lines", level: "review" });
  return { ok: blocked.length === 0, blocked, flags };
}

// Strict format check for creations. Unknown fields are dropped; out-of-range values are rejected,
// so nothing unexpected can be stored or shown to other children.

export const KINDS = ["constellation", "galaxy", "system"];
export const GALAXY_TYPES = ["spiral", "barred", "lenticular", "elliptical", "irregular"];
export const PALETTE = ["#6fb7ff", "#ff7f5a", "#e8c39a", "#f1d79a", "#a8e6ef", "#7f9cff", "#b7f0a1", "#e7a8ff", "#ffe08a", "#c9bfb2", "#ff9fb8", "#9ff0d8"];
export const GALAXY_TINTS = ["classic", "blue", "gold", "rose", "emerald", "violet"];

const num = (v, lo, hi) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (v, max) => typeof v === "string" && v.length <= max;

export function validateCreation(input) {
  const errors = [];
  const c = input && typeof input === "object" ? input : {};
  const out = { kind: c.kind, title: c.title, latin: c.latin || "", myth: c.myth || "", remixOf: c.remixOf || null };
  if (!KINDS.includes(c.kind)) errors.push("unknown creation type");
  if (!str(c.title, 40) || !c.title.trim()) errors.push("needs a name (up to 40 characters)");
  if (!str(out.latin, 40)) errors.push("Latin name is too long");
  if (!str(out.myth, 1500)) errors.push("myth is too long");
  if (out.remixOf !== null && !(typeof out.remixOf === "string" && /^[\w-]{1,64}$/.test(out.remixOf))) errors.push("bad remix link");
  const d = c.data && typeof c.data === "object" ? c.data : {};

  if (c.kind === "constellation") {
    const stars = Array.isArray(d.stars) ? d.stars : [];
    const lines = Array.isArray(d.lines) ? d.lines : [];
    if (!["real", "free"].includes(d.mode)) errors.push("unknown drawing mode");
    if (stars.length > 25 || lines.length > 30) errors.push("too many stars or lines");
    const okStars = stars.every((s) => s && num(s.x, 0, 1) && num(s.y, 0, 1) && num(s.mag ?? 3, -1.5, 6.5) && (s.ra === undefined || num(s.ra, 0, 360)) && (s.dec === undefined || num(s.dec, -90, 90)));
    if (!okStars) errors.push("a star has an invalid position or brightness");
    const okLines = lines.every((l) => Array.isArray(l) && l.length === 2 && int(l[0], 0, stars.length - 1) && int(l[1], 0, stars.length - 1));
    if (!okLines) errors.push("a line is invalid");
    if (d.mode === "real" && !(Array.isArray(d.center) && num(d.center[0], 0, 360) && num(d.center[1], -90, 90))) errors.push("missing sky position");
    out.data = {
      mode: d.mode,
      ...(d.mode === "real" ? { center: [d.center?.[0], d.center?.[1]] } : {}),
      stars: stars.map((s) => ({ x: s?.x, y: s?.y, mag: s?.mag ?? 3, ...(s?.ra !== undefined ? { ra: s.ra, dec: s.dec } : {}) })),
      lines: lines.map((l) => [l?.[0], l?.[1]]),
    };
  } else if (c.kind === "galaxy") {
    if (!GALAXY_TYPES.includes(d.type)) errors.push("unknown galaxy type");
    if (!int(d.arms, 1, 6)) errors.push("arms must be 1–6");
    if (!num(d.pitch, 5, 35)) errors.push("arm pitch must be 5–35°");
    if (!num(d.bulge, 0, 0.6)) errors.push("bulge must be 0–0.6");
    if (!num(d.barLength, 0, 4)) errors.push("bar length must be 0–4");
    if (!num(d.hii, 0, 0.15)) errors.push("star-forming regions must be 0–0.15");
    if (typeof d.dust !== "boolean") errors.push("dust must be on or off");
    if (!GALAXY_TINTS.includes(d.tint)) errors.push("unknown colour scheme");
    out.data = { type: d.type, arms: d.arms, pitch: d.pitch, bulge: d.bulge, barLength: d.barLength, hii: d.hii, dust: d.dust, tint: d.tint };
  } else if (c.kind === "system") {
    const planets = Array.isArray(d.planets) ? d.planets : [];
    if (!num(d.starMass, 0.08, 3)) errors.push("star mass must be 0.08–3 solar masses");
    if (planets.length < 1 || planets.length > 8) errors.push("needs 1–8 planets");
    planets.forEach((p, k) => {
      if (!p || !str(p.name, 20)) errors.push(`planet ${k + 1}: name up to 20 characters`);
      if (!num(p?.a, 0.05, 60)) errors.push(`planet ${k + 1}: distance must be 0.05–60 AU`);
      if (!num(p?.mass, 0.01, 5000)) errors.push(`planet ${k + 1}: mass must be 0.01–5000 Earths`);
      if (!num(p?.e, 0, 0.7)) errors.push(`planet ${k + 1}: eccentricity must be 0–0.7`);
      if (!num(p?.i, 0, 40)) errors.push(`planet ${k + 1}: tilt must be 0–40°`);
      if (!PALETTE.includes(p?.color)) errors.push(`planet ${k + 1}: unknown colour`);
      if (!int(p?.moons ?? 0, 0, 3)) errors.push(`planet ${k + 1}: moons must be 0–3`);
    });
    out.data = { starMass: d.starMass, planets: planets.map((p) => ({ name: p?.name, a: p?.a, mass: p?.mass, e: p?.e, i: p?.i, color: p?.color, moons: p?.moons ?? 0 })) };
  }
  return { ok: errors.length === 0, errors, value: out };
}

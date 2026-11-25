// Shared sky helpers used by the star map and the Sky Tonight page:
// reference curves (galactic equator, ecliptic), star colours, and "which constellation contains this point?".
(function () {
  const SKY = window.SKY;
  const CONS = SKY.constellations;
  const D2R = Math.PI / 180;

  // ---------- Reference curves ----------
  const galactic = [];
  {
    const aG = 192.85948 * D2R, dG = 27.12825 * D2R, lN = 122.93192 * D2R;
    for (let l = 0; l <= 360; l += 2) {
      const L = l * D2R;
      const dec = Math.asin(Math.cos(dG) * Math.cos(lN - L));
      const ra = aG + Math.atan2(Math.sin(lN - L), -Math.sin(dG) * Math.cos(lN - L));
      galactic.push([((ra / D2R) % 360 + 360) % 360, dec / D2R]);
    }
  }
  const ecliptic = [];
  {
    const e = 23.44 * D2R;
    for (let lam = 0; lam <= 360; lam += 2) {
      const L = lam * D2R;
      ecliptic.push([((Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / D2R) + 360) % 360, Math.asin(Math.sin(e) * Math.sin(L)) / D2R]);
    }
  }

  // B−V colour index → approximate star colour
  function bvColor(bv) {
    const stops = [[-0.4, [155, 176, 255]], [0, [202, 216, 255]], [0.4, [248, 247, 255]], [0.8, [255, 244, 222]], [1.2, [255, 210, 161]], [1.6, [255, 180, 120]], [2.0, [255, 160, 100]]];
    if (bv <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (bv <= stops[i][0]) {
        const [b0, c0] = stops[i - 1], [b1, c1] = stops[i];
        const t = (bv - b0) / (b1 - b0);
        return c0.map((v, k) => Math.round(v + (c1[k] - v) * t));
      }
    }
    return stops[stops.length - 1][1];
  }
  const starColors = [];
  for (let i = 0; i < SKY.stars.length; i += 4) starColors.push(`rgb(${bvColor(SKY.stars[i + 3]).join(",")})`);

  // ---------- Picking: which boundary contains a sky point? ----------
  // Each boundary ring gets a bounding cap (mean direction + angular radius) so we only test nearby rings.
  // A nearby ring is projected stereographically around the point itself and winding-number tested at the origin
  // (far-side vertices would blow up in that projection, which the cap pre-filter rules out).
  const unit = (ra, dec) => [Math.cos(dec * D2R) * Math.cos(ra * D2R), Math.cos(dec * D2R) * Math.sin(ra * D2R), Math.sin(dec * D2R)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const rings = [];
  for (const c of CONS) {
    for (const ring of c.bounds) {
      const vs = ring.map(([r, d]) => unit(r, d));
      const m = vs.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0]);
      const len = Math.hypot(...m) || 1;
      const centre = m.map((x) => x / len);
      const minDot = Math.min(...vs.map((v) => dot(v, centre)));
      rings.push({ c, ring, centre, minDot: minDot - 0.01 });
    }
  }
  function constellationAt(ra, dec) {
    const u = unit(ra, dec);
    const d0 = dec * D2R, s0 = Math.sin(d0), c0 = Math.cos(d0);
    for (const { c, ring, centre, minDot } of rings) {
      if (dot(u, centre) < minDot) continue;
      let wn = 0;
      let px = null, py = null;
      for (let i = 0; i <= ring.length; i++) {
        const [r, d] = ring[i % ring.length];
        const dd = d * D2R, da = (r - ra) * D2R;
        const sd = Math.sin(dd), cd = Math.cos(dd), cda = Math.cos(da);
        const k = 2 / (1 + s0 * sd + c0 * cd * cda);
        const x = k * cd * Math.sin(da), y = k * (c0 * sd - s0 * cd * cda);
        if (px !== null) {
          if (py <= 0) { if (y > 0 && px * y - x * py > 0) wn++; }
          else if (y <= 0 && px * y - x * py < 0) wn--;
        }
        px = x; py = y;
      }
      if (wn !== 0) return c;
    }
    return null;
  }


  window.SkyCore = { galactic, ecliptic, bvColor, starColors, constellationAt };
})();

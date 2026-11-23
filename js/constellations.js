// Interactive sky map of all 88 IAU constellations.
// Stereographic projection (like a planetarium) centred on (view.ra, view.dec): drag to turn the sky,
// scroll/pinch or buttons to zoom, click inside any constellation boundary to select it.
(function () {
  const SKY = window.SKY;
  const LORE = window.LORE;
  const ORIGINS = window.ORIGINS;
  const ZODIAC = new Set(window.ZODIAC);
  const canvas = document.getElementById("skymap");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const D2R = Math.PI / 180;
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  const CONS = SKY.constellations;
  const byId = Object.fromEntries(CONS.map((c) => [c.id, c]));
  const sizeRank = Object.fromEntries([...CONS].sort((a, b) => b.area - a.area).map((c, i) => [c.id, i + 1]));

  const view = { ra: 85, dec: 5, zoom: 1.6 };
  let selected = null;
  let hovered = null;
  let W = 0, H = 0;

  // ---------- Projection ----------
  let sinD0 = 0, cosD0 = 1, R = 300;
  function setup() {
    sinD0 = Math.sin(view.dec * D2R);
    cosD0 = Math.cos(view.dec * D2R);
    R = (Math.min(W, H) / 2) * view.zoom * 0.5;
  }
  // returns [x, y, cosc]; points with cosc < -0.3 are considered behind the viewer
  function project(ra, dec) {
    const d = dec * D2R, da = (ra - view.ra) * D2R;
    const sd = Math.sin(d), cd = Math.cos(d), cda = Math.cos(da);
    const cosc = sinD0 * sd + cosD0 * cd * cda;
    const k = 2 / (1 + Math.max(cosc, -0.95));
    const x = k * cd * Math.sin(da);
    const y = k * (cosD0 * sd - sinD0 * cd * cda);
    return [W / 2 - x * R, H / 2 - y * R, cosc];
  }
  function unproject(X, Y) {
    const x = (W / 2 - X) / R, y = (H / 2 - Y) / R;
    const rho = Math.hypot(x, y);
    if (rho < 1e-9) return { ra: view.ra, dec: view.dec };
    const c = 2 * Math.atan(rho / 2);
    const sc = Math.sin(c), cc = Math.cos(c);
    const dec = Math.asin(cc * sinD0 + (y * sc * cosD0) / rho) / D2R;
    const ra = view.ra + Math.atan2(x * sc, rho * cosD0 * cc - y * sinD0 * sc) / D2R;
    return { ra: (ra + 360) % 360, dec };
  }
  const visible = (p) => p[2] > -0.3;

  // Draw a polyline of [ra, dec] points, lifting the pen when a point is behind us or the jump is too big.
  function path(points, close = false) {
    let prev = null;
    let first = null;
    for (const [ra, dec] of points) {
      const p = project(ra, dec);
      if (!visible(p)) { prev = null; continue; }
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < Math.max(W, H)) ctx.lineTo(p[0], p[1]);
      else ctx.moveTo(p[0], p[1]);
      if (!first) first = p;
      prev = p;
    }
    if (close && first && prev) ctx.lineTo(first[0], first[1]);
  }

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

  // ---------- Draw ----------
  const opt = (id) => $(id).checked;
  let drawQueued = false;
  function requestDraw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(() => {
      drawQueued = false;
      draw();
    });
  }

  function draw() {
    setup();
    ctx.clearRect(0, 0, W, H);
    const pxPerDeg = R * D2R;

    if (opt("showMilkyWay")) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      [[24, 0.03], [13, 0.045], [6, 0.06]].forEach(([deg, a]) => {
        ctx.strokeStyle = `rgba(170,160,255,${a})`;
        ctx.lineWidth = deg * pxPerDeg;
        ctx.beginPath(); path(galactic); ctx.stroke();
      });
      ctx.lineCap = "butt";
    }

    if (opt("showGrid")) {
      ctx.strokeStyle = "rgba(127,178,255,0.1)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let dec = -60; dec <= 60; dec += 30) path(Array.from({ length: 91 }, (_, i) => [i * 4, dec]));
      for (let h = 0; h < 24; h += 2) path(Array.from({ length: 37 }, (_, i) => [h * 15, -90 + i * 5]));
      ctx.stroke();
      ctx.strokeStyle = "rgba(127,178,255,0.25)";
      ctx.beginPath(); path(Array.from({ length: 91 }, (_, i) => [i * 4, 0])); ctx.stroke();
      ctx.fillStyle = "rgba(127,178,255,0.55)";
      ctx.font = "11px Inter, sans-serif";
      for (let h = 0; h < 24; h += 2) {
        const p = project(h * 15, 0);
        if (visible(p) && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H) ctx.fillText(`${h}h`, p[0] + 3, p[1] - 3);
      }
      [[90, "North celestial pole"], [-90, "South celestial pole"]].forEach(([dec, label]) => {
        const p = project(0, dec);
        if (!visible(p)) return;
        ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillText(label, p[0] + 6, p[1] + 4);
      });
    }

    if (opt("showEcliptic")) {
      ctx.strokeStyle = "rgba(232,195,106,0.45)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); path(ecliptic); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Boundaries
    if (opt("showBounds")) {
      ctx.strokeStyle = "rgba(180,170,255,0.22)";
      ctx.setLineDash([2, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const c of CONS) for (const ring of c.bounds) path(ring);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (const c of [hovered, selected]) {
      if (!c) continue;
      ctx.beginPath();
      for (const ring of c.bounds) path(ring, true);
      ctx.fillStyle = c === selected ? "rgba(232,195,106,0.07)" : "rgba(127,178,255,0.06)";
      ctx.fill("evenodd");
      ctx.strokeStyle = c === selected ? "rgba(232,195,106,0.6)" : "rgba(127,178,255,0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Stars, faintest-limit depends on zoom
    const magLimit = Math.min(6, 4.6 + Math.log2(view.zoom) * 0.7);
    const sizeK = Math.min(1.7, 0.75 + view.zoom * 0.15);
    const S = SKY.stars;
    for (let i = S.length - 4, n = S.length / 4 - 1; i >= 0; i -= 4, n--) {
      const mag = S[i + 2];
      if (mag > magLimit) continue;
      const p = project(S[i], S[i + 1]);
      if (!visible(p) || p[0] < -5 || p[0] > W + 5 || p[1] < -5 || p[1] > H + 5) continue;
      const r = Math.max(0.5, (5.2 - mag) * 0.62) * sizeK;
      if (mag < 1.6) {
        const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 3.2);
        g.addColorStop(0, "rgba(255,255,255,0.55)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p[0], p[1], r * 3.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = Math.min(1, 0.35 + (magLimit - mag) * 0.3);
      ctx.fillStyle = starColors[n];
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Stick figures
    for (const c of CONS) {
      const isSel = c === selected, isHov = c === hovered;
      ctx.strokeStyle = isSel ? "rgba(232,195,106,0.95)" : isHov ? "rgba(190,210,255,0.85)" : "rgba(127,178,255,0.42)";
      ctx.lineWidth = isSel ? 2 : 1.1;
      ctx.beginPath();
      for (const line of c.lines) path(line);
      ctx.stroke();
    }

    // Star names
    if (opt("showStarNames")) {
      ctx.font = "11px Inter, sans-serif";
      ctx.fillStyle = "rgba(231,233,246,0.8)";
      const nameLimit = 1.2 + view.zoom * 0.45;
      for (const [ra, dec, mag, name, con] of SKY.named) {
        const selLimit = 2.6 + view.zoom * 0.25;
        if (mag > nameLimit && !(selected && con === selected.id && mag < selLimit)) continue;
        const p = project(ra, dec);
        if (visible(p)) ctx.fillText(name, p[0] + 5, p[1] - 4);
      }
    }

    // Constellation names
    if (opt("showLabels")) {
      ctx.textAlign = "center";
      for (const c of CONS) {
        const isSel = c === selected;
        if (!isSel && c.rank > 2 && view.zoom < 1.4) continue;
        const p = project(c.center[0], c.center[1]);
        if (!visible(p)) continue;
        ctx.fillStyle = isSel ? "#e8c36a" : c === hovered ? "rgba(232,195,106,0.95)" : "rgba(232,195,106,0.6)";
        ctx.font = `${isSel ? "700 14px" : c.rank === 1 ? "12px" : "11px"} Cinzel, serif`;
        ctx.fillText(c.name.toUpperCase(), p[0], p[1]);
      }
      ctx.textAlign = "left";
    }
  }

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

  // ---------- Interaction ----------
  const pointers = new Map();
  let drag = null;
  let pinch = null;

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: view.zoom };
      drag = null;
    } else {
      drag = { x: e.offsetX, y: e.offsetY, moved: false };
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      view.zoom = clampZoom(pinch.zoom * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.dist));
      requestDraw();
      return;
    }
    if (drag) {
      if (Math.abs(e.offsetX - drag.x) + Math.abs(e.offsetY - drag.y) > 3) drag.moved = true;
      if (drag.moved) {
        // keep the sky point under the pointer fixed while dragging
        setup();
        const p0 = unproject(drag.x, drag.y);
        const p1 = unproject(e.offsetX, e.offsetY);
        view.ra = (view.ra - (((p1.ra - p0.ra + 540) % 360) - 180) + 360) % 360;
        view.dec = Math.max(-89.9, Math.min(89.9, view.dec - (p1.dec - p0.dec)));
        drag.x = e.offsetX;
        drag.y = e.offsetY;
        requestDraw();
      }
      return;
    }
    if (e.pointerType === "mouse") {
      setup();
      const q = unproject(e.offsetX, e.offsetY);
      const c = constellationAt(q.ra, q.dec);
      if (c !== hovered) {
        hovered = c;
        tooltip(c, e.offsetX, e.offsetY);
        requestDraw();
      } else if (c) tooltip(c, e.offsetX, e.offsetY);
    }
  });
  const endPointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag && !drag.moved && e.type === "pointerup") {
      setup();
      const q = unproject(e.offsetX, e.offsetY);
      const c = constellationAt(q.ra, q.dec);
      if (c) select(c, { fly: false });
    }
    drag = null;
  };
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("pointerleave", () => {
    if (hovered) { hovered = null; tooltip(null); requestDraw(); }
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    view.zoom = clampZoom(view.zoom * Math.exp(-e.deltaY * 0.0015));
    requestDraw();
  }, { passive: false });
  const clampZoom = (z) => Math.max(0.6, Math.min(14, z));
  $("zoomIn").addEventListener("click", () => { view.zoom = clampZoom(view.zoom * 1.3); requestDraw(); });
  $("zoomOut").addEventListener("click", () => { view.zoom = clampZoom(view.zoom / 1.3); requestDraw(); });
  ["showLabels", "showStarNames", "showBounds", "showEcliptic", "showGrid", "showMilkyWay"].forEach((id) => $(id).addEventListener("change", requestDraw));
  document.querySelectorAll("[data-goto]").forEach((b) =>
    b.addEventListener("click", () => {
      const [ra, dec] = b.dataset.goto.split(",").map(Number);
      flyTo(ra, dec, 1.2);
    })
  );

  const tip = $("skyTip");
  function tooltip(c, x, y) {
    if (!c) { tip.hidden = true; return; }
    tip.hidden = false;
    tip.innerHTML = `<b>${c.name}</b> · ${LORE[c.id].m}`;
    tip.style.left = `${Math.min(x + 14, W - 200)}px`;
    tip.style.top = `${y + 14}px`;
  }

  function flyTo(ra, dec, minZoom = 2.2, maxZoom = 6) {
    const start = { ra: view.ra, dec: view.dec, zoom: view.zoom };
    const dRa = ((ra - start.ra + 540) % 360) - 180;
    const targetZoom = Math.min(maxZoom, Math.max(start.zoom, minZoom));
    const t0 = performance.now();
    (function anim(now) {
      const t = Math.min(1, (now - t0) / 800);
      const k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      view.ra = (start.ra + dRa * k + 360) % 360;
      view.dec = start.dec + (dec - start.dec) * k;
      view.zoom = start.zoom + (targetZoom - start.zoom) * k;
      draw();
      if (t < 1) requestAnimationFrame(anim);
    })(t0);
  }

  // ---------- Facts ----------
  // Month when a constellation is highest around 9 pm: on ~March 21 the meridian at 21:00 is RA 9h.
  function bestMonth(raDeg) {
    const day = (80 + ((raDeg / 15 - 9) * 365.25) / 24 + 365) % 365;
    return MONTHS[new Date(2025, 0, 1 + Math.round(day)).getMonth()];
  }
  function visibility(c) {
    const [lo, hi] = c.decRange;
    const fmt = (lat) => (lat >= 0 ? `${Math.round(lat)}°N` : `${Math.round(-lat)}°S`);
    return `${fmt(Math.min(90, 90 + lo))} to ${fmt(Math.max(-90, hi - 90))}`;
  }
  const isNorthern = (c) => c.center[1] >= 0;

  function designation(c, bayer) {
    if (!bayer) return "";
    // α1 → α¹ (components of a multiple star); Flamsteed numbers such as "61" stay as they are
    const sup = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
    const pretty = /^\D/.test(bayer) ? bayer.replace(/\d/g, (d) => sup[d]) : bayer;
    return `${pretty} ${c.gen}`;
  }

  // ---------- Detail panel ----------
  function select(c, { fly = true, scroll = false } = {}) {
    selected = c;
    if (fly) flyTo(c.center[0], c.center[1], Math.min(5, Math.max(2.4, 40 / Math.sqrt(c.area))));
    else requestDraw();
    if (location.hash !== "#" + c.id) history.replaceState(null, "", "#" + c.id);
    document.querySelectorAll(".constellation-card").forEach((el) => el.classList.toggle("selected", el.dataset.id === c.id));

    const L = LORE[c.id];
    const origin = ORIGINS[L.o];
    const etym = { ...(L.stars || {}) };
    const rows = c.stars.map(([name, bayer, mag]) => {
      const note = etym[name] || "";
      delete etym[name];
      return [name || "—", designation(c, bayer), mag.toFixed(2), note];
    });
    Object.entries(etym).forEach(([name, note]) => rows.push([name, "", "—", note]));

    $("detail").innerHTML = `
      <div class="card">
        <h2>${c.name}</h2>
        <p><span class="latin">${c.gen}</span> · ${c.id} · “${L.m}”</p>
        <div>
          <span class="tag">${origin.label}</span>
          ${ZODIAC.has(c.id) ? '<span class="tag">Zodiac</span>' : ""}
          <span class="tag">${isNorthern(c) ? "Northern sky" : "Southern sky"}</span>
        </div>
        <ul class="fact-list">
          <li><b>Size:</b> ${c.area.toLocaleString()} square degrees, ${ordinal(sizeRank[c.id])} largest of 88</li>
          <li><b>Best evening viewing:</b> ${bestMonth(c.center[0])}</li>
          <li><b>Fully visible from:</b> latitudes ${visibility(c)}</li>
        </ul>
        <h3 style="color:var(--gold);margin-top:1rem">The Story</h3>
        <p>${L.myth}</p>
        <h3 style="color:var(--gold);margin-top:1rem">The Science</h3>
        <p>${L.sci}</p>
        <p style="font-size:0.82rem"><b style="color:var(--text)">Origin:</b> ${origin.detail}</p>
      </div>
      <div class="card">
        <h3 style="color:var(--gold)">Brightest stars &amp; their names</h3>
        <div class="table-scroll">
          <table class="data">
            <thead><tr><th>Star</th><th>Designation</th><th>Mag.</th><th>Name origin</th></tr></thead>
            <tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td class="latin">${r[1]}</td><td>${r[2]}</td><td>${r[3] || "—"}</td></tr>`).join("")}</tbody>
          </table>
        </div>
        <p style="font-size:0.8rem;margin-top:0.8rem">Lower magnitude = brighter. Each step of 1 magnitude is about 2.5× in brightness; the faintest stars visible from a dark site are about magnitude 6.</p>
      </div>`;
    if (scroll) $("map-section").scrollIntoView({ behavior: "smooth" });
  }
  const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");

  // ---------- Cards, filters & search ----------
  const FILTERS = {
    all: () => true,
    zodiac: (c) => ZODIAC.has(c.id),
    ancient: (c) => ["P", "A"].includes(LORE[c.id].o),
    modern: (c) => !["P", "A"].includes(LORE[c.id].o),
    north: (c) => isNorthern(c),
    south: (c) => !isNorthern(c),
  };
  let filter = "all";
  const sorted = [...CONS].sort((a, b) => a.name.localeCompare(b.name));
  const grid = $("cards");
  sorted.forEach((c) => {
    const L = LORE[c.id];
    const el = document.createElement("div");
    el.className = "card constellation-card";
    el.dataset.id = c.id;
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.innerHTML = `<h3>${c.name}</h3><div class="genitive latin">${c.gen}</div><p>${L.m}</p><span class="tag">${ORIGINS[L.o].label}</span>`;
    const go = () => select(c, { scroll: true });
    el.addEventListener("click", go);
    el.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), go()));
    grid.append(el);
  });

  function applyFilter() {
    const q = $("search").value.trim().toLowerCase();
    let shown = 0;
    for (const el of grid.children) {
      const c = byId[el.dataset.id];
      const L = LORE[c.id];
      const match = FILTERS[filter](c) && (!q || [c.name, c.gen, c.id, L.m].some((s) => s.toLowerCase().includes(q)));
      el.hidden = !match;
      if (match) shown++;
    }
    $("count").textContent = `${shown} of 88 constellations`;
  }
  document.querySelectorAll("[data-filter]").forEach((b) =>
    b.addEventListener("click", () => {
      filter = b.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach((x) => x.classList.toggle("active", x === b));
      applyFilter();
    })
  );
  $("search").addEventListener("input", applyFilter);
  $("search").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const first = [...grid.children].find((el) => !el.hidden);
    if (first) select(byId[first.dataset.id], { scroll: true });
  });

  // ---------- Boot ----------
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  W = canvas.clientWidth;
  H = canvas.clientHeight;

  window.addEventListener("hashchange", () => {
    const c = byId[location.hash.slice(1)];
    if (c && c !== selected) select(c, { scroll: true });
  });
  applyFilter();
  select(byId[location.hash.slice(1)] || byId.Ori);
  resize();
})();

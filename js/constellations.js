// Interactive sky map: equirectangular RA/Dec projection with pan (drag), zoom (wheel/buttons)
// and click-to-select constellations. Also draws the ecliptic and the Milky Way band.
(function () {
  const DATA = window.CONSTELLATIONS;
  const canvas = document.getElementById("skymap");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);
  const DEG = Math.PI / 180;

  const view = { ra: 80, dec: 15, scale: 6 }; // centre RA (deg), Dec (deg), pixels per degree
  let selected = null;
  let hovered = null;

  // ---------- Precompute ----------
  DATA.forEach((c) => {
    c.starMap = Object.fromEntries(c.stars.map((s) => [s[0], { key: s[0], name: s[1], bayer: s[2], ra: s[3] * 15, dec: s[4], mag: s[5], meaning: s[6] }]));
    const pts = Object.values(c.starMap);
    // circular mean for RA so constellations that straddle 0h work
    const x = pts.reduce((a, p) => a + Math.cos(p.ra * DEG), 0);
    const y = pts.reduce((a, p) => a + Math.sin(p.ra * DEG), 0);
    c.center = { ra: (Math.atan2(y, x) / DEG + 360) % 360, dec: pts.reduce((a, p) => a + p.dec, 0) / pts.length };
    c.minDec = Math.min(...pts.map((p) => p.dec));
  });

  // Seeded faint background stars
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const background = Array.from({ length: 2600 }, () => ({
    ra: rnd() * 360,
    dec: Math.asin(rnd() * 2 - 1) / DEG,
    mag: 3.5 + rnd() * 3,
  }));

  // Galactic equator (b = 0) converted to equatorial coordinates (J2000).
  const galactic = [];
  {
    const aG = 192.85948 * DEG, dG = 27.12825 * DEG, lN = 122.93192 * DEG;
    for (let l = 0; l <= 360; l += 2) {
      const L = l * DEG;
      const dec = Math.asin(Math.cos(dG) * Math.cos(lN - L));
      const ra = aG + Math.atan2(Math.sin(lN - L), -Math.sin(dG) * Math.cos(lN - L));
      galactic.push({ ra: ((ra / DEG) % 360 + 360) % 360, dec: dec / DEG });
    }
  }
  // Ecliptic: the Sun's yearly path, obliquity 23.44°
  const ecliptic = [];
  {
    const e = 23.44 * DEG;
    for (let lam = 0; lam <= 360; lam += 2) {
      const L = lam * DEG;
      const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
      const dec = Math.asin(Math.sin(e) * Math.sin(L));
      ecliptic.push({ ra: ((ra / DEG) + 360) % 360, dec: dec / DEG });
    }
  }

  // ---------- Projection ----------
  const wrap180 = (d) => ((d + 540) % 360) - 180;
  function project(ra, dec) {
    // RA increases to the LEFT, as when you face south and look up.
    const dx = -wrap180(ra - view.ra);
    return [canvas.clientWidth / 2 + dx * view.scale, canvas.clientHeight / 2 - (dec - view.dec) * view.scale];
  }
  const starRadius = (mag) => Math.max(0.6, 4.2 - mag * 0.85) * Math.min(1.6, Math.sqrt(view.scale / 6));

  function polyline(points, close = false) {
    ctx.beginPath();
    let prev = null;
    for (const p of points) {
      const [x, y] = project(p.ra, p.dec);
      if (prev && Math.abs(x - prev[0]) > canvas.clientWidth / 2) ctx.moveTo(x, y);
      else if (prev) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      prev = [x, y];
    }
    if (close) ctx.closePath();
    ctx.stroke();
  }

  // ---------- Draw ----------
  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);

    // Milky Way band: a few wide, faint strokes
    if ($("showMilkyWay").checked) {
      ctx.lineCap = "round";
      [[22, 0.035], [12, 0.05], [5, 0.06]].forEach(([deg, a]) => {
        ctx.strokeStyle = `rgba(170,160,255,${a})`;
        ctx.lineWidth = deg * view.scale;
        polyline(galactic);
      });
      ctx.lineCap = "butt";
    }

    // Grid: celestial equator and RA hour lines
    if ($("showGrid").checked) {
      ctx.strokeStyle = "rgba(127,178,255,0.12)";
      ctx.lineWidth = 1;
      for (let dec = -60; dec <= 90; dec += 30) {
        polyline(Array.from({ length: 73 }, (_, i) => ({ ra: i * 5, dec })));
      }
      for (let hr = 0; hr < 24; hr += 2) {
        const [x] = project(hr * 15, 0);
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
        ctx.fillStyle = "rgba(127,178,255,0.4)";
        ctx.font = "11px Inter, sans-serif";
        ctx.fillText(`${hr}h`, x + 3, h - 6);
      }
      const [, ey] = project(0, 0);
      ctx.fillText("Aequator caelestis (celestial equator)", 8, ey - 4);
    }

    if ($("showEcliptic").checked) {
      ctx.strokeStyle = "rgba(232,195,106,0.45)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.2;
      polyline(ecliptic);
      ctx.setLineDash([]);
      const [lx, ly] = project(90, 23.44);
      ctx.fillStyle = "rgba(232,195,106,0.7)";
      ctx.font = "italic 12px Inter, sans-serif";
      ctx.fillText("Ecliptica, the Sun’s path", lx + 6, ly - 6);
    }

    for (const s of background) {
      const [x, y] = project(s.ra, s.dec);
      if (x < -5 || x > w + 5 || y < -5 || y > h + 5) continue;
      ctx.fillStyle = "rgba(220,225,255,0.55)";
      ctx.beginPath(); ctx.arc(x, y, starRadius(s.mag) * 0.7, 0, Math.PI * 2); ctx.fill();
    }

    for (const c of DATA) {
      const isSel = c === selected;
      const isHov = c === hovered;
      ctx.strokeStyle = isSel ? "rgba(232,195,106,0.95)" : isHov ? "rgba(180,200,255,0.8)" : "rgba(127,178,255,0.45)";
      ctx.lineWidth = isSel ? 2 : 1.2;
      for (const [a, b] of c.lines) {
        const A = c.starMap[a], B = c.starMap[b];
        const [x1, y1] = project(A.ra, A.dec);
        const [x2, y2] = project(B.ra, B.dec);
        if (Math.abs(x1 - x2) > w / 2) continue;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      }
      for (const s of Object.values(c.starMap)) {
        const [x, y] = project(s.ra, s.dec);
        const r = starRadius(s.mag);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
        glow.addColorStop(0, "rgba(255,255,255,0.9)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(x, y, r * 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        if ((isSel || view.scale > 11) && s.mag < 3.6 && !s.name.includes(" ")) {
          ctx.fillStyle = "rgba(231,233,246,0.85)";
          ctx.font = "11px Inter, sans-serif";
          ctx.fillText(s.name, x + r + 4, y + 4);
        }
      }
      if ($("showLabels").checked) {
        const [cx] = project(c.center.ra, c.center.dec);
        const [, cy] = project(c.center.ra, c.minDec);
        ctx.fillStyle = isSel ? "#e8c36a" : "rgba(232,195,106,0.65)";
        ctx.font = `${isSel ? "600 " : ""}14px Cinzel, serif`;
        ctx.textAlign = "center";
        ctx.fillText(c.name.toUpperCase(), cx, cy + 24);
        ctx.textAlign = "left";
      }
    }
  }

  // ---------- Interaction ----------
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, ra: view.ra, dec: view.dec, moved: false };
  });
  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      view.ra = (drag.ra + dx / view.scale + 360) % 360;
      view.dec = Math.max(-70, Math.min(85, drag.dec + dy / view.scale));
      draw();
    } else {
      const h = pick(e.clientX - rect.left, e.clientY - rect.top);
      if (h !== hovered) {
        hovered = h;
        canvas.style.cursor = h ? "pointer" : "grab";
        draw();
      }
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    if (drag && !drag.moved) {
      const rect = canvas.getBoundingClientRect();
      const c = pick(e.clientX - rect.left, e.clientY - rect.top);
      if (c) select(c, false);
    }
    drag = null;
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  $("zoomIn").addEventListener("click", () => zoom(1.3));
  $("zoomOut").addEventListener("click", () => zoom(1 / 1.3));
  ["showLabels", "showEcliptic", "showGrid", "showMilkyWay"].forEach((id) => $(id).addEventListener("change", draw));

  function zoom(f) {
    view.scale = Math.max(2.5, Math.min(30, view.scale * f));
    draw();
  }

  // Nearest constellation: distance to any of its line segments, in screen pixels.
  function pick(px, py) {
    let best = null, bestD = 22;
    for (const c of DATA) {
      for (const [a, b] of c.lines) {
        const [x1, y1] = project(c.starMap[a].ra, c.starMap[a].dec);
        const [x2, y2] = project(c.starMap[b].ra, c.starMap[b].dec);
        if (Math.abs(x1 - x2) > canvas.clientWidth / 2) continue;
        const d = segDist(px, py, x1, y1, x2, y2);
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    return best;
  }
  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  // Smoothly fly the view to a constellation.
  function flyTo(c) {
    const start = { ra: view.ra, dec: view.dec, scale: view.scale };
    const dRa = wrap180(c.center.ra - start.ra);
    const targetScale = Math.max(start.scale, 9);
    const t0 = performance.now();
    (function anim(now) {
      const t = Math.min(1, (now - t0) / 700);
      const k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      view.ra = (start.ra + dRa * k + 360) % 360;
      view.dec = start.dec + (c.center.dec - start.dec) * k;
      view.scale = start.scale + (targetScale - start.scale) * k;
      draw();
      if (t < 1) requestAnimationFrame(anim);
    })(t0);
  }

  // ---------- Detail panel & cards ----------
  function select(c, fly = true) {
    selected = c;
    if (fly) flyTo(c); else draw();
    document.querySelectorAll(".constellation-card").forEach((el) => el.classList.toggle("selected", el.dataset.id === c.id));
    const stars = Object.values(c.starMap).sort((a, b) => a.mag - b.mag);
    $("detail").innerHTML = `
      <div class="card">
        <h2>${c.name}</h2>
        <p><span class="latin">${c.genitive}</span> · “${c.meaning}” · best seen: ${c.best}</p>
        <h3 style="color:var(--gold);margin-top:1rem">The Myth</h3>
        <p>${c.myth}</p>
        <h3 style="color:var(--gold);margin-top:1rem">The Science</h3>
        <p>${c.science}</p>
      </div>
      <div class="card">
        <h3 style="color:var(--gold)">Stars &amp; their names</h3>
        <div class="table-scroll">
          <table class="data">
            <thead><tr><th>Star</th><th>Designation</th><th>Mag.</th><th>Name origin</th></tr></thead>
            <tbody>
              ${stars.map((s) => `<tr><td>${s.name}</td><td class="latin">${s.bayer.replace(/ \w+$/, " " + c.genitive)}</td><td>${s.mag.toFixed(1)}</td><td>${s.meaning || "—"}</td></tr>`).join("")}
            </tbody>
          </table>
        </div>
        <p style="font-size:0.8rem;margin-top:0.8rem">Lower magnitude = brighter. Each step of 1 magnitude is about 2.5× in brightness.</p>
      </div>`;
  }

  const grid = $("cards");
  DATA.forEach((c) => {
    const el = document.createElement("div");
    el.className = "card constellation-card";
    el.dataset.id = c.id;
    el.tabIndex = 0;
    el.innerHTML = `<h3>${c.name}</h3><div class="genitive latin">${c.genitive}</div><p>${c.meaning}</p>`;
    const go = () => {
      select(c);
      $("map-section").scrollIntoView({ behavior: "smooth" });
    };
    el.addEventListener("click", go);
    el.addEventListener("keydown", (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), go()));
    grid.append(el);
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);

  select(DATA[0]);
  resize();
})();

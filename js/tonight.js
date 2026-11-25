// Sky Tonight: the real sky for a place and time, drawn as an all-sky dome (zenith in the centre,
// horizon at the rim), with the Sun, Moon and planets, twilight colours and a night summary.
(function () {
  const SKY = window.SKY;
  const LORE = window.LORE;
  const E = window.Ephem;
  const { galactic, ecliptic, starColors, constellationAt } = window.SkyCore;
  const $ = (id) => document.getElementById(id);
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const canvas = $("dome");
  const ctx = canvas.getContext("2d");
  const CONS = SKY.constellations;

  // ---------- Places ----------
  const CITIES = [
    ["Rome", 41.9, 12.5, "Europe/Rome"],
    ["Athens", 37.98, 23.73, "Europe/Athens"],
    ["London", 51.51, -0.13, "Europe/London"],
    ["Paris", 48.86, 2.35, "Europe/Paris"],
    ["Cairo", 30.04, 31.24, "Africa/Cairo"],
    ["Cape Town", -33.92, 18.42, "Africa/Johannesburg"],
    ["Mumbai", 19.08, 72.88, "Asia/Kolkata"],
    ["Beijing", 39.9, 116.4, "Asia/Shanghai"],
    ["Tokyo", 35.68, 139.69, "Asia/Tokyo"],
    ["Sydney", -33.87, 151.21, "Australia/Sydney"],
    ["Auckland", -36.85, 174.76, "Pacific/Auckland"],
    ["Honolulu", 21.31, -157.86, "Pacific/Honolulu"],
    ["Los Angeles", 34.05, -118.24, "America/Los_Angeles"],
    ["Denver", 39.74, -104.99, "America/Denver"],
    ["Chicago", 41.88, -87.63, "America/Chicago"],
    ["New York", 40.71, -74.01, "America/New_York"],
    ["Mexico City", 19.43, -99.13, "America/Mexico_City"],
    ["São Paulo", -23.55, -46.63, "America/Sao_Paulo"],
    ["Reykjavík", 64.15, -21.94, "Atlantic/Reykjavik"],
  ];
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };

  let place = store.get("adastra.place", null);
  if (!place) {
    const c = CITIES.find((x) => x[3] === deviceTz) || CITIES[0];
    place = { name: c[0], lat: c[1], lon: c[2], tz: c[3] };
  }

  // ---------- Time zones (display & input in the place's own time zone) ----------
  const partsCache = new Map();
  function fmtFor(tz) {
    if (!partsCache.has(tz)) {
      partsCache.set(tz, new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }
    return partsCache.get(tz);
  }
  function localParts(date, tz) {
    const p = Object.fromEntries(fmtFor(tz).formatToParts(date).map((x) => [x.type, x.value]));
    return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
  }
  function tzOffsetMs(date, tz) {
    const p = localParts(date, tz);
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(date.getTime() / 1000) * 1000;
  }
  function fromLocal(y, m, d, h, mi, tz) {
    const guess = Date.UTC(y, m - 1, d, h, mi);
    let t = guess - tzOffsetMs(new Date(guess), tz);
    t = guess - tzOffsetMs(new Date(t), tz);
    return new Date(t);
  }
  const pad = (n) => String(n).padStart(2, "0");
  const fmtTime = (date) => {
    if (!date) return "—";
    const p = localParts(date, place.tz);
    return `${pad(p.h)}:${pad(p.mi)}`;
  };
  const fmtDate = (date) => date.toLocaleDateString(undefined, { timeZone: place.tz, weekday: "short", day: "numeric", month: "short", year: "numeric" });

  // ---------- State ----------
  let time = new Date();
  const view = { facing: place.lat >= 0 ? 180 : 0, zoom: 1, panX: 0, panY: 0 };
  let playing = false;
  let selectedObj = null;

  // Star/line positions precessed to the current epoch (recomputed when the year changes noticeably).
  let epochT = null;
  let stars = null; // Float64Array [ra, dec] of date
  let lines = null; // per constellation: array of polylines [[ra, dec], ...] of date
  let centres = null;
  let eclipticD = null, galacticD = null;
  function precessAll(T) {
    const P = E.precessionMatrix(T);
    const conv = ([ra, dec]) => {
      const v = E.mul(P, E.unit(ra, dec));
      return [((Math.atan2(v[1], v[0]) * R2D) + 360) % 360, Math.asin(v[2]) * R2D];
    };
    const S = SKY.stars;
    stars = new Float64Array((S.length / 4) * 2);
    for (let i = 0, j = 0; i < S.length; i += 4, j += 2) {
      const [ra, dec] = conv([S[i], S[i + 1]]);
      stars[j] = ra;
      stars[j + 1] = dec;
    }
    lines = CONS.map((c) => c.lines.map((pl) => pl.map(conv)));
    centres = CONS.map((c) => conv(c.center));
    eclipticD = ecliptic.map(conv);
    galacticD = galactic.map(conv);
    epochT = T;
  }
  const toJ2000 = (ra, dec) => {
    const v = E.mulT(E.precessionMatrix(E.centuries(E.julianDay(time))), E.unit(ra, dec));
    return [((Math.atan2(v[1], v[0]) * R2D) + 360) % 360, Math.asin(v[2]) * R2D];
  };

  // ---------- Solar system ----------
  const PLANET_INFO = {
    Mercury: { latin: "Mercurius", color: "#c9bfb2", text: "The swift messenger of the gods. Mercury never strays far from the Sun, so look for it low in the twilight just after sunset or before sunrise." },
    Venus: { latin: "Venus", color: "#fff4d0", text: "Goddess of love, and the brightest planet. As the Morning Star the Romans called it Lucifer (“light-bringer”); as the Evening Star, Vesper." },
    Mars: { latin: "Mars", color: "#ff8a5c", text: "God of war, named for its blood-red colour, which comes from iron oxide (rust) in its dust. The Greeks called it Ares." },
    Jupiter: { latin: "Iuppiter", color: "#ffe2b8", text: "King of the gods and the largest planet. Even binoculars show its four Galilean moons (Io, Europa, Ganymede and Callisto), which Galileo discovered in 1610." },
    Saturn: { latin: "Saturnus", color: "#f1d79a", text: "God of time and the harvest, father of Jupiter. Any small telescope shows its rings, made of countless chunks of ice." },
    Uranus: { latin: "Uranus", color: "#a8e6ef", text: "Ouranos, the primordial sky. It was the first planet discovered with a telescope (William Herschel, 1781). Under dark skies it is barely visible to the naked eye." },
    Neptune: { latin: "Neptunus", color: "#7f9cff", text: "God of the sea. It was found by mathematics in 1846, predicted from its pull on Uranus before anyone saw it. It needs a telescope." },
  };
  // Apparent magnitude (classical formulas; i = phase angle in degrees)
  function planetMag(name, p) {
    const k = 5 * Math.log10(p.sunDist * p.dist), i = p.phaseAngle;
    switch (name) {
      case "Mercury": return -0.42 + k + 0.038 * i - 0.000273 * i * i + 2e-6 * i ** 3;
      case "Venus": return -4.4 + k + 0.0009 * i + 0.000239 * i * i - 6.5e-7 * i ** 3;
      case "Mars": return -1.52 + k + 0.016 * i;
      case "Jupiter": return -9.4 + k + 0.005 * i;
      case "Saturn": return -8.88 + k;
      case "Uranus": return -7.19 + k;
      case "Neptune": return -6.87 + k;
    }
    return 6;
  }

  const lstAt = (date) => (E.gmst(date) + place.lon + 360) % 360;

  function bodiesAt(date) {
    const lst = lstAt(date);
    const out = {};
    const s = E.sun(date);
    out.Sun = { ...s, ...E.altAz(s.ra, s.dec, lst, place.lat), mag: -26.7 };
    const m = E.moon(date);
    const mh = E.altAz(m.ra, m.dec, lst, place.lat);
    out.Moon = { ...m, ...mh, geoAlt: mh.alt, mag: -12 };
    out.Moon.alt = mh.alt - Math.asin(Math.cos(mh.alt * D2R) / m.dist) * R2D; // topocentric parallax
    for (const name of E.PLANETS) {
      const p = E.planet(name, date);
      out[name] = { ...p, ...E.altAz(p.ra, p.dec, lst, place.lat), mag: planetMag(name, p) };
    }
    return out;
  }

  // ---------- Night summary (sampled every 6 minutes from local noon to noon) ----------
  let night = null;
  function nightKey(date) {
    const p = localParts(date, place.tz);
    let base = fromLocal(p.y, p.m, p.d, 12, 0, place.tz);
    if (p.h < 12) base = new Date(base.getTime() - 86400000);
    return { key: `${place.lat},${place.lon},${base.getTime()}`, start: base };
  }
  function buildNight() {
    const { key, start } = nightKey(time);
    if (night && night.key === key) return;
    const N = 241, step = 6 * 60000;
    const samples = [];
    for (let i = 0; i < N; i++) {
      const t = new Date(start.getTime() + i * step);
      const b = bodiesAt(t);
      samples.push({ t, b });
    }
    const crossings = (get, h0) => {
      const ev = [];
      for (let i = 1; i < N; i++) {
        const a = get(samples[i - 1]) - h0, b = get(samples[i]) - h0;
        if ((a < 0) !== (b < 0)) {
          const f = a / (a - b);
          ev.push({ t: new Date(samples[i - 1].t.getTime() + f * step), rising: b > a });
        }
      }
      return ev;
    };
    const sunAlt = (s) => s.b.Sun.alt;
    const sunEv = crossings(sunAlt, -0.833);
    const darkEv = crossings(sunAlt, -18);
    const res = {
      key, start, samples,
      sunset: (sunEv.find((e) => !e.rising) || {}).t,
      sunrise: (sunEv.filter((e) => e.rising).pop() || {}).t,
      darkStart: (darkEv.find((e) => !e.rising) || {}).t,
      darkEnd: (darkEv.filter((e) => e.rising).pop() || {}).t,
      minSun: Math.min(...samples.map(sunAlt)),
      maxSun: Math.max(...samples.map(sunAlt)),
      moonEv: crossings((s) => s.b.Moon.geoAlt, 0.125),
      planets: {},
    };
    for (const name of E.PLANETS) {
      const dark = samples.filter((s) => s.b.Sun.alt < -10 && s.b[name].alt > 7);
      const ev = crossings((s) => s.b[name].alt, -0.567);
      const mid = samples[Math.floor(N / 2)].b;
      const elong = sep(mid[name].ra, mid[name].dec, mid.Sun.ra, mid.Sun.dec);
      let best = null;
      for (const s of dark) if (!best || s.b[name].alt > best.b[name].alt) best = s;
      res.planets[name] = { dark, ev, elong, best, mag: mid[name].mag };
    }
    night = res;
    renderNight();
  }
  function sep(ra1, d1, ra2, d2) {
    const c = Math.sin(d1 * D2R) * Math.sin(d2 * D2R) + Math.cos(d1 * D2R) * Math.cos(d2 * D2R) * Math.cos((ra1 - ra2) * D2R);
    return Math.acos(Math.max(-1, Math.min(1, c))) * R2D;
  }
  const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const compass = (az) => COMPASS[Math.round(az / 22.5) % 16];

  function moonPhaseName(m) {
    const f = m.illum;
    if (f < 0.03) return "New Moon";
    if (f > 0.97) return "Full Moon";
    if (Math.abs(f - 0.5) < 0.06) return m.waxing ? "First Quarter" : "Last Quarter";
    if (f < 0.5) return m.waxing ? "Waxing Crescent" : "Waning Crescent";
    return m.waxing ? "Waxing Gibbous" : "Waning Gibbous";
  }

  function renderNight() {
    const n = night;
    let sunHtml;
    if (n.minSun > -0.833) sunHtml = `<li><b>Midnight Sun:</b> the Sun does not set tonight.</li>`;
    else if (n.maxSun < -0.833) sunHtml = `<li><b>Polar night:</b> the Sun does not rise today.</li>`;
    else {
      sunHtml = `<li><b>Sunset:</b> ${fmtTime(n.sunset)}</li>
        <li><b>Full darkness:</b> ${n.minSun > -18 ? "never tonight (twilight all night)" : `${fmtTime(n.darkStart)} – ${fmtTime(n.darkEnd)}`}</li>
        <li><b>Sunrise:</b> ${fmtTime(n.sunrise)}</li>`;
    }
    const moonMid = n.samples[Math.floor(n.samples.length / 2)].b.Moon;
    const moonEv = n.moonEv.map((e) => `${e.rising ? "rises" : "sets"} ${fmtTime(e.t)}`).join(", ") || (moonMid.geoAlt > 0 ? "up all night" : "not up tonight");
    $("nightSummary").innerHTML = `
      <p style="margin:0 0 0.4rem"><b style="color:var(--text)">Night of ${fmtDate(n.start)}</b></p>
      <ul class="fact-list">${sunHtml}
        <li><b>Moon:</b> ${moonPhaseName(moonMid)}, ${Math.round(moonMid.illum * 100)}% lit · ${moonEv}</li>
      </ul>`;

    $("planetList").innerHTML = E.PLANETS.map((name) => {
      const p = n.planets[name];
      const info = PLANET_INFO[name];
      let status;
      if (p.elong < 12) status = "Too close to the Sun to see";
      else if (!p.dark.length) status = "Not up during darkness";
      else {
        const a = p.dark[0].t, b = p.dark[p.dark.length - 1].t;
        const bb = p.best.b[name];
        status = `Visible ${fmtTime(a)}–${fmtTime(b)} · highest ${fmtTime(p.best.t)} (${Math.round(bb.alt)}° ${compass(bb.az)})`;
      }
      const scope = name === "Neptune" ? " · telescope needed" : name === "Uranus" ? " · binoculars" : "";
      return `<li><button class="link-btn" data-planet="${name}"><span class="dot" style="background:${info.color}"></span><b>${name}</b></button> <span class="latin">${info.latin}</span><br><small>${status} · mag ${p.mag.toFixed(1)}${scope}</small></li>`;
    }).join("");
    document.querySelectorAll("[data-planet]").forEach((b) => b.addEventListener("click", () => selectPlanet(b.dataset.planet)));
  }

  // ---------- Projection (stereographic all-sky dome) ----------
  let W = 0, H = 0, R = 1, cx = 0, cy = 0;
  function setupView() {
    R = (Math.min(W, H) / 2) * 0.92 * view.zoom;
    cx = W / 2 + view.panX;
    cy = H / 2 + view.panY;
  }
  function proj(alt, az) {
    const z = (90 - alt) * D2R;
    const r = R * Math.tan(z / 2);
    const th = (az - view.facing) * D2R;
    return [cx + r * Math.sin(th), cy + r * Math.cos(th)];
  }
  function unproj(x, y) {
    const dx = x - cx, dy = y - cy;
    const z = 2 * Math.atan(Math.hypot(dx, dy) / R) * R2D;
    return { alt: 90 - z, az: (view.facing + Math.atan2(dx, dy) * R2D + 360) % 360 };
  }

  // ---------- Drawing ----------
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  function skyColors(sunAlt) {
    const stops = [[-18, [3, 5, 13], [6, 9, 22]], [-12, [9, 15, 38], [18, 24, 54]], [-6, [22, 38, 78], [70, 70, 110]], [0, [45, 80, 140], [210, 130, 90]], [8, [70, 125, 190], [150, 190, 225]]];
    if (sunAlt <= stops[0][0]) return [stops[0][1], stops[0][2]];
    for (let i = 1; i < stops.length; i++) {
      if (sunAlt <= stops[i][0]) {
        const t = (sunAlt - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
        return [mix(stops[i - 1][1], stops[i][1], t), mix(stops[i - 1][2], stops[i][2], t)];
      }
    }
    return [stops[4][1], stops[4][2]];
  }
  // Faintest visible star: from the chosen site darkness, brightened by twilight.
  function limitingMag(sunAlt, moon) {
    let site = Number($("darkness").value);
    // a bright Moon high in the sky washes out faint stars (up to ~1.5 magnitudes at full Moon)
    if (moon && moon.alt > 0) site -= 1.5 * moon.illum * Math.sqrt(Math.sin(moon.alt * D2R));
    if (sunAlt >= -1) return -1.5;
    if (sunAlt <= -18) return site;
    return -1.5 + (site + 1.5) * Math.pow((-1 - sunAlt) / 17, 1.3);
  }

  let current = null; // bodies at `time`
  let lstNow = 0;
  let pickables = [];

  function draw() {
    const T = E.centuries(E.julianDay(time));
    if (epochT === null || Math.abs(T - epochT) > 0.005) precessAll(T);
    buildNight();
    setupView();
    current = bodiesAt(time);
    lstNow = lstAt(time);
    const sunAlt = current.Sun.alt;
    const lim = limitingMag(sunAlt, current.Moon);
    pickables = [];
    ctx.clearRect(0, 0, W, H);

    // Ground & horizon
    ctx.fillStyle = "#050806";
    ctx.fillRect(0, 0, W, H);
    const [top, horizon] = skyColors(sunAlt);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, `rgb(${top})`);
    g.addColorStop(0.75, `rgb(${mix(top, horizon, 0.45)})`);
    g.addColorStop(1, `rgb(${horizon})`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();

    const hz = (ra, dec) => {
      const h = E.altAz(ra, dec, lstNow, place.lat);
      return [h.alt + E.refraction(h.alt), h.az];
    };
    const polyline = (pts) => {
      let prev = null;
      for (const [ra, dec] of pts) {
        const [alt, az] = hz(ra, dec);
        if (alt < -12) { prev = null; continue; }
        const p = proj(alt, az);
        if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < R) ctx.lineTo(p[0], p[1]);
        else ctx.moveTo(p[0], p[1]);
        prev = p;
      }
    };
    const darkF = Math.max(0, Math.min(1, (-sunAlt - 4) / 12)); // 0 in daylight → 1 at night

    if ($("tMilkyWay").checked && darkF > 0) {
      ctx.lineCap = "round";
      [[24, 0.03], [13, 0.045], [6, 0.06]].forEach(([deg, a]) => {
        ctx.strokeStyle = `rgba(170,160,255,${a * darkF * (Number($("darkness").value) - 3) / 3})`;
        ctx.lineWidth = deg * R * D2R * 0.9;
        ctx.beginPath(); polyline(galacticD); ctx.stroke();
      });
      ctx.lineCap = "butt";
    }

    if ($("tGrid").checked) {
      ctx.strokeStyle = "rgba(127,178,255,0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const alt of [30, 60]) { const r = R * Math.tan(((90 - alt) * D2R) / 2); ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2); }
      for (let az = 0; az < 360; az += 45) { const p = proj(0, az); ctx.moveTo(cx, cy); ctx.lineTo(p[0], p[1]); }
      ctx.stroke();
      ctx.fillStyle = "rgba(127,178,255,0.45)";
      ctx.font = "10px Inter, sans-serif";
      for (const alt of [30, 60]) { const p = proj(alt, view.facing); ctx.fillText(`${alt}°`, p[0] + 3, p[1] - 2); }
    }

    if ($("tEcliptic").checked) {
      ctx.strokeStyle = "rgba(232,195,106,0.4)";
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); polyline(eclipticD); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Constellation lines (dimmer in daylight)
    if ($("tLines").checked) {
      const a = 0.18 + 0.32 * darkF;
      CONS.forEach((c, i) => {
        const sel = selectedObj && selectedObj.type === "con" && selectedObj.c === c;
        ctx.strokeStyle = sel ? "rgba(232,195,106,0.95)" : `rgba(127,178,255,${a})`;
        ctx.lineWidth = sel ? 2 : 1;
        ctx.beginPath();
        for (const pl of lines[i]) polyline(pl);
        ctx.stroke();
      });
    }

    // Stars
    const sizeK = Math.min(1.8, 0.8 + view.zoom * 0.2);
    for (let i = 0, n = 0; i < stars.length; i += 2, n++) {
      const mag = SKY.stars[n * 4 + 2];
      if (mag > lim) break; // stars are sorted brightest first
      const [alt, az] = hz(stars[i], stars[i + 1]);
      if (alt < 0) continue;
      const p = proj(alt, az);
      // atmospheric extinction dims stars near the horizon
      const ext = alt < 15 ? (15 - alt) / 15 * 0.8 : 0;
      if (mag + ext > lim) continue;
      const r = Math.max(0.5, (lim + 0.8 - mag - ext) * 0.42) * sizeK;
      ctx.globalAlpha = Math.max(0.25, Math.min(1, (lim - mag - ext) / 2 + 0.3));
      ctx.fillStyle = starColors[n];
      ctx.beginPath(); ctx.arc(p[0], p[1], Math.min(r, 4.5), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Bright star names
    if ($("tNames").checked) {
      ctx.font = "11px Inter, sans-serif";
      ctx.fillStyle = `rgba(231,233,246,${0.45 + 0.4 * darkF})`;
      const nameLim = Math.min(lim, 1.4 + view.zoom * 0.5);
      const P = E.precessionMatrix(epochT);
      for (const [ra0, dec0, mag, name, con] of SKY.named) {
        if (mag > nameLim) continue;
        const v = E.mul(P, E.unit(ra0, dec0));
        const [alt, az] = hz(Math.atan2(v[1], v[0]) * R2D, Math.asin(v[2]) * R2D);
        if (alt < 2) continue;
        const p = proj(alt, az);
        ctx.fillText(name, p[0] + 5, p[1] - 4);
        pickables.push({ type: "star", name, mag, con, x: p[0], y: p[1], alt, az, r: 9 });
      }
    }

    // Constellation names
    if ($("tConNames").checked) {
      ctx.textAlign = "center";
      ctx.font = "11px Cinzel, serif";
      CONS.forEach((c, i) => {
        if (c.rank > 2 && view.zoom < 1.5) return;
        const [alt, az] = hz(centres[i][0], centres[i][1]);
        if (alt < 4) return;
        const p = proj(alt, az);
        ctx.fillStyle = `rgba(232,195,106,${0.4 + 0.35 * darkF})`;
        ctx.fillText(c.name.toUpperCase(), p[0], p[1]);
      });
      ctx.textAlign = "left";
    }

    // Planets, Moon, Sun
    for (const name of E.PLANETS) {
      const b = current[name];
      const alt = b.alt + E.refraction(b.alt);
      if (alt < -1) continue;
      const p = proj(alt, b.az);
      const info = PLANET_INFO[name];
      const visibleNow = b.mag <= lim + 0.5;
      const r = Math.max(2.2, Math.min(6, 4.2 - b.mag * 0.55)) * Math.sqrt(sizeK);
      if (visibleNow && b.mag < 0.5) {
        const gl = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 3.5);
        gl.addColorStop(0, info.color + "aa");
        gl.addColorStop(1, info.color + "00");
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(p[0], p[1], r * 3.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = visibleNow ? 1 : 0.45;
      ctx.fillStyle = info.color;
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const isSel = selectedObj && selectedObj.type === "planet" && selectedObj.name === name;
      if ($("tPlanetNames").checked && (visibleNow || isSel || view.zoom >= 2)) {
        ctx.fillStyle = visibleNow ? "#e8c36a" : "rgba(232,195,106,0.6)";
        ctx.font = `${visibleNow ? "600 " : ""}12px Inter, sans-serif`;
        ctx.fillText(name, p[0] + r + 4, p[1] + 4);
      }
      pickables.push({ type: "planet", name, x: p[0], y: p[1], r: 14 });
    }
    drawMoon();
    {
      const s = current.Sun;
      const alt = s.alt + E.refraction(s.alt);
      if (alt > -1) {
        const p = proj(alt, s.az);
        const gl = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 60);
        gl.addColorStop(0, "rgba(255,250,220,1)");
        gl.addColorStop(0.15, "rgba(255,235,170,0.8)");
        gl.addColorStop(1, "rgba(255,220,150,0)");
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(p[0], p[1], 60, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fffbe8";
        ctx.beginPath(); ctx.arc(p[0], p[1], 9, 0, Math.PI * 2); ctx.fill();
        pickables.push({ type: "sun", x: p[0], y: p[1], r: 16 });
      }
    }

    // selected highlight ring
    if (selectedObj && selectedObj.type !== "con") {
      const hit = pickables.find((o) => o.type === selectedObj.type && o.name === selectedObj.name);
      if (hit) {
        ctx.strokeStyle = "rgba(232,195,106,0.9)";
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(hit.x, hit.y, 13, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();

    // Horizon rim & compass points
    ctx.strokeStyle = "rgba(232,195,106,0.5)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 8; i++) {
      const az = i * 45;
      const th = (az - view.facing) * D2R;
      const rr = R + (i % 2 ? 12 : 16);
      ctx.fillStyle = i % 2 ? "rgba(154,161,196,0.8)" : "#e8c36a";
      ctx.font = i % 2 ? "11px Inter, sans-serif" : "700 15px Cinzel, serif";
      ctx.fillText(["N", "NE", "E", "SE", "S", "SW", "W", "NW"][i], cx + rr * Math.sin(th), cy + rr * Math.cos(th));
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    updateHud(sunAlt);
    if (selectedObj) renderSelection();
  }

  function drawMoon() {
    const m = current.Moon;
    const alt = m.alt + E.refraction(m.alt);
    if (alt < -1) return;
    const p = proj(alt, m.az);
    const r = 9 * Math.sqrt(Math.min(2.5, view.zoom));
    // Direction towards the Sun on screen: step a little from the Moon along the great circle towards the Sun.
    const toVec = (al, az) => [Math.cos(al * D2R) * Math.cos(az * D2R), Math.cos(al * D2R) * Math.sin(az * D2R), Math.sin(al * D2R)];
    const vm = toVec(alt, m.az), vs = toVec(current.Sun.alt, current.Sun.az);
    const d = vm[0] * vs[0] + vm[1] * vs[1] + vm[2] * vs[2];
    const t = vs.map((v, i) => v - d * vm[i]);
    const tl = Math.hypot(...t) || 1;
    const step = vm.map((v, i) => v + (0.02 * t[i]) / tl);
    const sAlt = Math.asin(step[2] / Math.hypot(...step)) * R2D, sAz = Math.atan2(step[1], step[0]) * R2D;
    const q = proj(sAlt, sAz);
    const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);

    const glow = ctx.createRadialGradient(p[0], p[1], r, p[0], p[1], r * 4);
    glow.addColorStop(0, `rgba(240,235,210,${0.25 * m.illum})`);
    glow.addColorStop(1, "rgba(240,235,210,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p[0], p[1], r * 4, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(angle);
    ctx.fillStyle = "#2a2c3a";
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f2ecd6";
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false); // lit limb faces the Sun (+x)
    ctx.ellipse(0, 0, Math.abs(1 - 2 * m.illum) * r, r, 0, Math.PI / 2, -Math.PI / 2, m.illum < 0.5);
    ctx.fill();
    ctx.restore();
    if ($("tPlanetNames").checked) {
      ctx.fillStyle = "#e8c36a";
      ctx.font = "600 12px Inter, sans-serif";
      ctx.fillText("Moon", p[0] + r + 4, p[1] + 4);
    }
    pickables.push({ type: "moon", x: p[0], y: p[1], r: r + 6 });
  }

  function updateHud(sunAlt) {
    const phase = sunAlt > -0.833 ? "Daytime: the Sun is up" : sunAlt > -6 ? "Civil twilight" : sunAlt > -12 ? "Nautical twilight" : sunAlt > -18 ? "Astronomical twilight" : "Night: full darkness";
    $("clock").innerHTML = `<b>${fmtTime(time)}</b> · ${fmtDate(time)} · ${place.name} · ${phase}`;
    const visible = CONS.map((c, i) => ({ c, alt: E.altAz(centres[i][0], centres[i][1], lstNow, place.lat).alt })).filter((x) => x.alt > 20 && x.c.rank === 1).sort((a, b) => b.alt - a.alt);
    $("upNow").innerHTML = visible.map((x) => `<a class="tag" href="constellations.html#${x.c.id}" title="${LORE[x.c.id].m}">${x.c.name}</a>`).join("") || "<small>None high up right now.</small>";
  }

  // ---------- Selection / info card ----------
  function selectPlanet(name) {
    selectedObj = { type: "planet", name };
    draw();
  }
  function conAtRaDec(ra, dec) {
    const [r, d] = toJ2000(ra, dec);
    return constellationAt(r, d);
  }
  function whereText(b) {
    return b.alt > 0 ? `${Math.round(b.alt)}° above the horizon, towards the ${compass(b.az)}` : `below the horizon (${compass(b.az)})`;
  }
  function renderSelection() {
    const o = selectedObj;
    let html = "";
    if (o.type === "planet") {
      const b = current[o.name], info = PLANET_INFO[o.name], c = conAtRaDec(b.ra, b.dec);
      html = `<h3>${o.name} <span class="latin">· ${info.latin}</span></h3>
        <p>${info.text}</p>
        <ul class="fact-list"><li><b>Now:</b> ${whereText(b)}</li><li><b>In:</b> ${c ? `<a href="constellations.html#${c.id}">${c.name}</a>` : "—"}</li>
        <li><b>Brightness:</b> magnitude ${b.mag.toFixed(1)}</li><li><b>Distance:</b> ${b.dist.toFixed(2)} AU (light takes ${Math.round(b.dist * 8.317)} min)</li></ul>`;
    } else if (o.type === "moon") {
      const m = current.Moon, c = conAtRaDec(m.ra, m.dec);
      html = `<h3>The Moon <span class="latin">· Luna</span></h3>
        <p>Greek Selene, Roman Luna, goddess of the Moon who drove a silver chariot across the night sky. The word “month” comes from “moon.”</p>
        <ul class="fact-list"><li><b>Phase:</b> ${moonPhaseName(m)}, ${Math.round(m.illum * 100)}% lit</li><li><b>Now:</b> ${whereText(m)}</li>
        <li><b>In:</b> ${c ? `<a href="constellations.html#${c.id}">${c.name}</a>` : "—"}</li><li><b>Distance:</b> ${Math.round(m.dist * 6378).toLocaleString()} km</li></ul>`;
    } else if (o.type === "sun") {
      const s = current.Sun, c = conAtRaDec(s.ra, s.dec);
      html = `<h3>The Sun <span class="latin">· Sol</span></h3>
        <p>Greek Helios, Roman Sol. <b>Never look at it directly</b>, and never through binoculars or a telescope without a proper solar filter.</p>
        <ul class="fact-list"><li><b>Now:</b> ${whereText(s)}</li><li><b>In front of:</b> ${c ? c.name : "—"}</li></ul>`;
    } else if (o.type === "star") {
      const c = SKY.constellations.find((x) => x.id === o.con);
      const etym = c && LORE[c.id].stars ? LORE[c.id].stars[o.name] : "";
      html = `<h3>${o.name}</h3>${etym ? `<p>${etym}</p>` : ""}
        <ul class="fact-list"><li><b>Magnitude:</b> ${o.mag.toFixed(2)}</li><li><b>In:</b> ${c ? `<a href="constellations.html#${c.id}">${c.name}</a>` : "—"}</li></ul>`;
    } else if (o.type === "con") {
      const L = LORE[o.c.id];
      html = `<h3>${o.c.name} <span class="latin">· ${o.c.gen}</span></h3><p>“${L.m}.” ${L.myth.split(". ").slice(0, 2).join(". ")}.</p>
        <p><a href="constellations.html#${o.c.id}">Read its full story →</a></p>`;
    }
    $("objInfo").hidden = false;
    $("objInfo").innerHTML = `<button class="close" aria-label="Close" id="closeInfo">×</button>${html}`;
    $("closeInfo").onclick = () => { selectedObj = null; $("objInfo").hidden = true; draw(); };
  }

  // ---------- Interaction ----------
  const pointers = new Map();
  let drag = null, pinch = null;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: view.zoom };
      drag = null;
    } else drag = { x: e.offsetX, y: e.offsetY, px: view.panX, py: view.panY, moved: false };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      zoomTo(pinch.zoom * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d));
    } else if (drag) {
      const dx = e.offsetX - drag.x, dy = e.offsetY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved && view.zoom > 1.01) {
        view.panX = drag.px + dx;
        view.panY = drag.py + dy;
        requestDraw();
      }
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag && !drag.moved) pick(e.offsetX, e.offsetY);
    drag = null;
  });
  canvas.addEventListener("pointercancel", (e) => { pointers.delete(e.pointerId); pinch = null; drag = null; });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomTo(view.zoom * Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY); }, { passive: false });

  function zoomTo(z, ax = W / 2, ay = H / 2) {
    const nz = Math.max(1, Math.min(8, z));
    const f = nz / view.zoom;
    // keep the point under the cursor fixed
    view.panX = (view.panX + W / 2 - ax) * f - (W / 2 - ax);
    view.panY = (view.panY + H / 2 - ay) * f - (H / 2 - ay);
    view.zoom = nz;
    if (nz === 1) view.panX = view.panY = 0;
    requestDraw();
  }

  function pick(x, y) {
    let best = null, bestD = Infinity;
    for (const o of pickables) {
      const d = Math.hypot(o.x - x, o.y - y);
      const pri = o.type === "star" ? d + 4 : d; // prefer solar-system bodies when close
      if (d < o.r && pri < bestD) { best = o; bestD = pri; }
    }
    if (best) selectedObj = best.type === "star" ? best : { type: best.type, name: best.name };
    else {
      const hz = unproj(x, y);
      if (hz.alt < 0) { selectedObj = null; $("objInfo").hidden = true; draw(); return; }
      const eq = E.raDecFromAltAz(hz.alt, hz.az, lstNow, place.lat);
      const c = conAtRaDec(eq.ra, eq.dec);
      selectedObj = c ? { type: "con", c } : null;
    }
    if (!selectedObj) $("objInfo").hidden = true;
    draw();
  }

  let queued = false;
  function requestDraw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; draw(); });
  }

  // ---------- Controls ----------
  const citySel = $("city");
  citySel.innerHTML = CITIES.map((c, i) => `<option value="${i}">${c[0]}</option>`).join("") + `<option value="custom">Custom coordinates…</option>`;
  function syncPlaceUi() {
    const idx = CITIES.findIndex((c) => c[0] === place.name);
    citySel.value = idx >= 0 ? String(idx) : "custom";
    $("lat").value = place.lat.toFixed(2);
    $("lon").value = place.lon.toFixed(2);
    $("tzNote").textContent = `Times shown in ${place.tz.replace(/_/g, " ")} time.`;
    syncTimeUi();
  }
  function setPlace(p) {
    place = p;
    store.set("adastra.place", place);
    night = null;
    syncPlaceUi();
    draw();
  }
  citySel.addEventListener("change", () => {
    if (citySel.value === "custom") return;
    const c = CITIES[Number(citySel.value)];
    setPlace({ name: c[0], lat: c[1], lon: c[2], tz: c[3] });
  });
  const applyCoords = () => {
    const lat = Number($("lat").value), lon = Number($("lon").value);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return;
    setPlace({ name: `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(1)}°${lon >= 0 ? "E" : "W"}`, lat, lon, tz: deviceTz });
  };
  $("lat").addEventListener("change", applyCoords);
  $("lon").addEventListener("change", applyCoords);
  $("geolocate").addEventListener("click", () => {
    const status = $("geoStatus");
    if (!navigator.geolocation) { status.textContent = "Location isn’t available in this browser."; return; }
    status.textContent = "Finding you…";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        status.textContent = "";
        setPlace({ name: "My location", lat: pos.coords.latitude, lon: pos.coords.longitude, tz: deviceTz });
      },
      () => { status.textContent = "Couldn’t get your location. Pick a city or type coordinates instead."; },
      { timeout: 10000, maximumAge: 600000 }
    );
  });

  function syncTimeUi() {
    const p = localParts(time, place.tz);
    $("when").value = `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
  }
  $("when").addEventListener("change", () => {
    const m = /^(\d+)-(\d+)-(\d+)T(\d+):(\d+)/.exec($("when").value);
    if (!m) return;
    time = fromLocal(+m[1], +m[2], +m[3], +m[4], +m[5], place.tz);
    draw();
  });
  const setTime = (t) => { time = t; syncTimeUi(); draw(); };
  $("now").addEventListener("click", () => setTime(new Date()));
  $("tonight").addEventListener("click", () => {
    const p = localParts(time, place.tz);
    setTime(fromLocal(p.y, p.m, p.d, 21, 0, place.tz));
  });
  $("back").addEventListener("click", () => setTime(new Date(time.getTime() - 3600000)));
  $("fwd").addEventListener("click", () => setTime(new Date(time.getTime() + 3600000)));
  $("play").addEventListener("click", () => {
    playing = !playing;
    $("play").textContent = playing ? "❚❚ Pause" : "▶ Time-lapse";
    $("play").classList.toggle("active", playing);
    if (playing) { last = performance.now(); requestAnimationFrame(loop); }
  });
  let last = 0;
  function loop(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time = new Date(time.getTime() + dt * Number($("speed").value) * 60000);
    draw();
    syncTimeUi();
    requestAnimationFrame(loop);
  }
  $("speed").addEventListener("input", () => ($("speedOut").textContent = `${$("speed").value} min/s`));
  document.querySelectorAll("[data-face]").forEach((b) =>
    b.addEventListener("click", () => {
      view.facing = Number(b.dataset.face);
      document.querySelectorAll("[data-face]").forEach((x) => x.classList.toggle("active", x === b));
      draw();
    })
  );
  document.querySelector(`[data-face="${view.facing}"]`).classList.add("active");
  $("resetView").addEventListener("click", () => { view.zoom = 1; view.panX = view.panY = 0; draw(); });
  ["darkness", "tLines", "tNames", "tConNames", "tPlanetNames", "tGrid", "tEcliptic", "tMilkyWay"].forEach((id) => $(id).addEventListener("change", () => draw()));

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
  syncPlaceUi();
  // Expose a tiny hook for automated checks.
  window.__skyTonight = { setTime, setPlace: (p) => setPlace(p), get night() { return night; }, get current() { return current; } };
  resize();
})();

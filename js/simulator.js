// Stellar Motion Simulator — a 2D N-body gravity sandbox.
// Units: G = 1. Integration: leapfrog (kick-drift-kick), which conserves energy well over long runs.
(function () {
  const canvas = document.getElementById("sim");
  const ctx = canvas.getContext("2d");
  const $ = (id) => document.getElementById(id);

  const G = 1;
  const SOFTENING = 2; // avoids infinite forces in close encounters
  const BASE_DT = 0.02;

  const state = {
    bodies: [],
    time: 0,
    paused: false,
    view: { x: 0, y: 0, scale: 1 }, // world → screen: (p - view) * scale + center
    mode: "launch",
    keplerWedges: null,
    preset: "solar",
  };

  // ---------- Bodies ----------
  let nextId = 1;
  function body(x, y, vx, vy, m, opts = {}) {
    return {
      id: nextId++,
      x, y, vx, vy, m,
      ax: 0, ay: 0,
      name: opts.name || "",
      color: opts.color || colorForMass(m),
      trail: [],
    };
  }
  const radiusOf = (b) => 1.5 + Math.cbrt(b.m) * 0.65;

  function colorForMass(m) {
    if (m >= 600) return "#fff4d6";
    if (m >= 200) return "#ffd27a";
    if (m >= 50) return "#ff9f6b";
    if (m >= 5) return "#9cc4ff";
    return "#c8d4ff";
  }

  const circularV = (M, r) => Math.sqrt((G * M) / r);

  // ---------- Presets ----------
  const PRESETS = {
    solar: {
      label: "Solar System",
      info: "A heavy star with five planets on circular orbits. Inner planets go round faster. That is <b>Kepler’s third law</b>: the square of the orbital period is proportional to the cube of the orbit’s size (T² ∝ a³).",
      build() {
        const M = 1000;
        const B = [body(0, 0, 0, 0, M, { name: "Sol", color: "#fff1c1" })];
        const planets = [
          ["Mercurius", 55, 0.4, "#b9b0a5"],
          ["Venus", 85, 1.2, "#f4d39b"],
          ["Terra", 120, 1.3, "#6fb7ff"],
          ["Mars", 165, 0.6, "#ff7f5a"],
          ["Iuppiter", 290, 8, "#e8b98a"],
        ];
        planets.forEach(([name, r, m, color], i) => {
          const a = i * 1.7;
          const v = circularV(M, r);
          B.push(body(r * Math.cos(a), r * Math.sin(a), -v * Math.sin(a), v * Math.cos(a), m, { name, color }));
        });
        return { bodies: B, scale: 1.3 };
      },
    },
    kepler: {
      label: "Kepler’s 2nd Law",
      info: "One planet on an elliptical orbit (eccentricity 0.6). Each coloured wedge is swept out in the <b>same amount of time</b>. Near the star the planet moves fast and the wedge is short and wide; far away it moves slowly and the wedge is long and thin, but the areas are equal. <span class='latin'>Aequales areas aequalibus temporibus.</span>",
      build() {
        const M = 1000;
        const a = 180, e = 0.6;
        const rp = a * (1 - e);
        const vp = Math.sqrt((G * M * (1 + e)) / rp); // vis-viva at perihelion
        return {
          bodies: [body(0, 0, 0, 0, M, { name: "Sol", color: "#fff1c1" }), body(rp, 0, 0, vp, 0.5, { name: "Planeta", color: "#6fb7ff" })],
          scale: 1.4,
          offsetX: -a * e,
          speed: 3,
          kepler: { period: 2 * Math.PI * Math.sqrt(a ** 3 / (G * M)) },
        };
      },
    },
    binary: {
      label: "Binary Star",
      info: "Two equal stars orbit their shared <b>centre of mass</b> (the + sign). Over half of all Sun-like stars have at least one companion. Algol (β Persei, the “Demon Star”) is a famous eclipsing binary: it dims every 2.87 days when one star passes in front of the other.",
      build() {
        const m = 500, d = 120;
        const v = Math.sqrt((G * m) / (2 * d));
        return {
          bodies: [body(-d / 2, 0, 0, -v, m, { name: "Castor-like A" }), body(d / 2, 0, 0, v, m, { name: "B" })],
          scale: 1.8,
        };
      },
    },
    unequal: {
      label: "Unequal Binary",
      info: "A massive star and a lighter companion on eccentric orbits. Both orbit the centre of mass (+), but the heavier star moves much less. Astronomers find unseen planets this way: the <b>radial-velocity “wobble”</b> a planet causes in its star.",
      build() {
        const m1 = 800, m2 = 200, d = 160;
        const vrel = Math.sqrt((G * (m1 + m2)) / d) * 0.8;
        const v1 = (vrel * m2) / (m1 + m2), v2 = (vrel * m1) / (m1 + m2);
        const x1 = (-d * m2) / (m1 + m2), x2 = (d * m1) / (m1 + m2);
        return { bodies: [body(x1, 0, 0, -v1, m1), body(x2, 0, 0, v2, m2)], scale: 1.7 };
      },
    },
    figure8: {
      label: "Figure-Eight",
      info: "Three equal masses chasing each other along a single figure-eight. This exact solution of the <b>three-body problem</b> was found numerically by Cris Moore in 1993 and proven by Chenciner &amp; Montgomery in 2000. It is extremely delicate: try adding a tiny planet and watch it fall apart into <b>chaos</b>.",
      build() {
        const L = 150, m = 1000;
        const vs = Math.sqrt((G * m) / L);
        const p1 = [0.97000436, -0.24308753];
        const v3 = [-0.93240737, -0.86473146];
        return {
          bodies: [
            body(p1[0] * L, p1[1] * L, (-v3[0] / 2) * vs, (-v3[1] / 2) * vs, m, { color: "#ffb37a" }),
            body(-p1[0] * L, -p1[1] * L, (-v3[0] / 2) * vs, (-v3[1] / 2) * vs, m, { color: "#9cc4ff" }),
            body(0, 0, v3[0] * vs, v3[1] * vs, m, { color: "#ff8fb1" }),
          ],
          scale: 2.2,
          softening: 0.01,
        };
      },
    },
    circumbinary: {
      label: "Circumbinary Planet",
      info: "A planet orbiting <b>both</b> stars of a close binary, so it has two suns in its sky. This was science fiction until 2011, when NASA’s Kepler mission found Kepler-16b. Move the planet in too close and its orbit becomes unstable.",
      build() {
        const m = 400, d = 50;
        const v = Math.sqrt((G * m) / (2 * d));
        const r = 230;
        const vp = circularV(2 * m, r);
        return {
          bodies: [
            body(-d / 2, 0, 0, -v, m, { color: "#ffd27a" }),
            body(d / 2, 0, 0, v, m, { color: "#ff9f6b" }),
            body(0, r, -vp, 0, 1, { name: "Planeta", color: "#6fb7ff" }),
          ],
          scale: 1.5,
        };
      },
    },
    cluster: {
      label: "Star Cluster",
      info: "120 stars in a slowly rotating cloud. Watch it <b>collapse under its own gravity</b>, form close pairs, and fling some stars out entirely (“evaporation”). This is how open clusters such as the Pleiades slowly fall apart.",
      build() {
        const B = [];
        for (let i = 0; i < 120; i++) {
          const r = 250 * Math.sqrt(Math.random());
          const a = Math.random() * Math.PI * 2;
          const m = 2 + Math.random() ** 3 * 40;
          const spin = 0.004 * r;
          B.push(body(r * Math.cos(a), r * Math.sin(a), -spin * Math.sin(a) + (Math.random() - 0.5) * 0.4, spin * Math.cos(a) + (Math.random() - 0.5) * 0.4, m));
        }
        return { bodies: B, scale: 1.2 };
      },
    },
    sandbox: {
      label: "Empty Sandbox",
      info: "Just one star. <b>Click and drag</b> anywhere to launch your own planets. The dotted line previews the path. Try for a perfect circle, then an ellipse, then an escape trajectory.",
      build() {
        return { bodies: [body(0, 0, 0, 0, 1000, { name: "Sol", color: "#fff1c1" })], scale: 1.3 };
      },
    },
  };

  let softening = SOFTENING;

  function loadPreset(key) {
    const p = PRESETS[key];
    const res = p.build();
    state.preset = key;
    state.bodies = res.bodies;
    state.time = 0;
    softening = res.softening ?? SOFTENING;
    $("speed").value = res.speed || 1;
    $("speed").dispatchEvent(new Event("input"));
    state.view.scale = res.scale * fitScale();
    state.view.x = res.offsetX || 0;
    state.view.y = 0;
    state.keplerWedges = res.kepler ? { period: res.kepler.period, list: [], current: { idx: 0, pts: [] }, start: 0 } : null;
    computeAccelerations(state.bodies);
    $("info").innerHTML = `<h3 style="margin-top:0">${p.label}</h3><p>${p.info}</p>`;
    [...$("presets").children].forEach((b) => b.classList.toggle("active", b.dataset.key === key));
  }

  // Scale so that ~±350 world units fit on the shorter side.
  const fitScale = () => Math.min(canvas.clientWidth, canvas.clientHeight) / 800;

  // ---------- Physics ----------
  function computeAccelerations(B) {
    const eps2 = softening * softening;
    for (const b of B) b.ax = b.ay = 0;
    for (let i = 0; i < B.length; i++) {
      const a = B[i];
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy + eps2;
        const inv = G / (d2 * Math.sqrt(d2));
        a.ax += dx * inv * b.m; a.ay += dy * inv * b.m;
        b.ax -= dx * inv * a.m; b.ay -= dy * inv * a.m;
      }
    }
  }

  function step(dt) {
    const B = state.bodies;
    for (const b of B) { b.vx += 0.5 * dt * b.ax; b.vy += 0.5 * dt * b.ay; }
    for (const b of B) { b.x += dt * b.vx; b.y += dt * b.vy; }
    computeAccelerations(B);
    for (const b of B) { b.vx += 0.5 * dt * b.ax; b.vy += 0.5 * dt * b.ay; }
    if ($("merge").checked) mergeCollisions();
    state.time += dt;
  }

  function mergeCollisions() {
    const B = state.bodies;
    for (let i = 0; i < B.length; i++) {
      for (let j = i + 1; j < B.length; j++) {
        const a = B[i], b = B[j];
        const rr = radiusOf(a) + radiusOf(b);
        if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < rr * rr * 0.5) {
          const m = a.m + b.m;
          const big = a.m >= b.m ? a : b;
          // conserve momentum and centre of mass
          a.x = (a.x * a.m + b.x * b.m) / m; a.y = (a.y * a.m + b.y * b.m) / m;
          a.vx = (a.vx * a.m + b.vx * b.m) / m; a.vy = (a.vy * a.m + b.vy * b.m) / m;
          a.name = big.name; a.color = big === a ? a.color : b.color;
          a.m = m;
          if (a.m >= 50 && !a.name) a.color = colorForMass(m);
          B.splice(j, 1);
          j--;
        }
      }
    }
  }

  function energy() {
    const B = state.bodies;
    let ke = 0, pe = 0;
    for (let i = 0; i < B.length; i++) {
      const a = B[i];
      ke += 0.5 * a.m * (a.vx * a.vx + a.vy * a.vy);
      for (let j = i + 1; j < B.length; j++) {
        const b = B[j];
        pe -= (G * a.m * b.m) / Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + softening * softening);
      }
    }
    return ke + pe;
  }

  function centerOfMass() {
    let m = 0, x = 0, y = 0;
    for (const b of state.bodies) { m += b.m; x += b.x * b.m; y += b.y * b.m; }
    return m ? { x: x / m, y: y / m } : { x: 0, y: 0 };
  }

  // ---------- Coordinates ----------
  const toScreen = (x, y) => [
    (x - state.view.x) * state.view.scale + canvas.clientWidth / 2,
    (y - state.view.y) * state.view.scale + canvas.clientHeight / 2,
  ];
  const toWorld = (sx, sy) => [
    (sx - canvas.clientWidth / 2) / state.view.scale + state.view.x,
    (sy - canvas.clientHeight / 2) / state.view.scale + state.view.y,
  ];

  // ---------- Input ----------
  let drag = null;
  const LAUNCH_FACTOR = 0.025;

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
    const pan = state.mode === "pan" || e.button === 1 || e.button === 2 || e.shiftKey;
    drag = { pan, sx, sy, cx: sx, cy: sy, vx0: state.view.x, vy0: state.view.y };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const rect = canvas.getBoundingClientRect();
    drag.cx = e.clientX - rect.left;
    drag.cy = e.clientY - rect.top;
    if (drag.pan) {
      state.view.x = drag.vx0 - (drag.cx - drag.sx) / state.view.scale;
      state.view.y = drag.vy0 - (drag.cy - drag.sy) / state.view.scale;
      $("followCom").checked = false;
    }
  });
  canvas.addEventListener("pointerup", () => {
    if (!drag) return;
    if (!drag.pan) {
      const [x, y] = toWorld(drag.sx, drag.sy);
      const vx = (drag.cx - drag.sx) * LAUNCH_FACTOR;
      const vy = (drag.cy - drag.sy) * LAUNCH_FACTOR;
      const nb = body(x, y, vx, vy, Number($("mass").value));
      state.bodies.push(nb);
      computeAccelerations(state.bodies);
    }
    drag = null;
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0012));
  }, { passive: false });

  function zoomAt(sx, sy, factor) {
    const [wx, wy] = toWorld(sx, sy);
    state.view.scale = Math.min(20, Math.max(0.05, state.view.scale * factor));
    const [wx2, wy2] = toWorld(sx, sy);
    state.view.x += wx - wx2;
    state.view.y += wy - wy2;
  }

  // Predict the path of a body about to be launched (other bodies held fixed — a quick approximation).
  function predictPath(x, y, vx, vy) {
    const pts = [];
    const B = state.bodies;
    const eps2 = softening * softening;
    const dt = 0.3;
    for (let i = 0; i < 700; i++) {
      let ax = 0, ay = 0;
      for (const b of B) {
        const dx = b.x - x, dy = b.y - y;
        const d2 = dx * dx + dy * dy + eps2;
        if (d2 < radiusOf(b) ** 2) return pts;
        const inv = (G * b.m) / (d2 * Math.sqrt(d2));
        ax += dx * inv; ay += dy * inv;
      }
      vx += ax * dt; vy += ay * dt;
      x += vx * dt; y += vy * dt;
      if (i % 3 === 0) pts.push([x, y]);
    }
    return pts;
  }

  // ---------- Drawing ----------
  function drawGrid() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    let spacing = 100;
    while (spacing * state.view.scale < 60) spacing *= 2;
    while (spacing * state.view.scale > 200) spacing /= 2;
    const [x0, y0] = toWorld(0, 0);
    const [x1, y1] = toWorld(w, h);
    ctx.strokeStyle = "rgba(120,140,255,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(x0 / spacing) * spacing; x < x1; x += spacing) {
      const [sx] = toScreen(x, 0);
      ctx.moveTo(sx, 0); ctx.lineTo(sx, h);
    }
    for (let y = Math.floor(y0 / spacing) * spacing; y < y1; y += spacing) {
      const [, sy] = toScreen(0, y);
      ctx.moveTo(0, sy); ctx.lineTo(w, sy);
    }
    ctx.stroke();
  }

  function drawKepler() {
    const K = state.keplerWedges;
    if (!K || state.bodies.length < 2) return;
    const sun = state.bodies[0];
    const colors = ["rgba(232,195,106,0.35)", "rgba(127,178,255,0.35)"];
    for (const wedge of [...K.list, K.current]) {
      if (wedge.pts.length < 2) continue;
      ctx.fillStyle = colors[wedge.idx % 2];
      ctx.beginPath();
      ctx.moveTo(...toScreen(sun.x, sun.y));
      for (const [x, y] of wedge.pts) ctx.lineTo(...toScreen(x, y));
      ctx.closePath();
      ctx.fill();
    }
  }

  // Every 1/12 of an orbit, close the current wedge and start a new one.
  function updateKepler() {
    const K = state.keplerWedges;
    if (!K || state.bodies.length < 2) return;
    const p = state.bodies[1];
    K.current.pts.push([p.x, p.y]);
    const slice = K.period / 12;
    if (state.time - K.start >= slice) {
      K.list.push(K.current);
      K.current = { idx: K.current.idx + 1, pts: [[p.x, p.y]] };
      K.start += slice;
      if (K.list.length > 11) K.list.shift();
    }
  }

  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.fillStyle = "#02030a";
    ctx.fillRect(0, 0, w, h);
    drawGrid();
    drawKepler();

    const showTrails = $("trails").checked;
    if (showTrails) {
      for (const b of state.bodies) {
        if (b.trail.length < 2) continue;
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        b.trail.forEach(([x, y], i) => {
          const [sx, sy] = toScreen(x, y);
          i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        });
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    for (const b of state.bodies) {
      const [sx, sy] = toScreen(b.x, b.y);
      const r = Math.max(1.5, radiusOf(b) * Math.sqrt(state.view.scale));
      if (b.m >= 50) {
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4);
        g.addColorStop(0, b.color);
        g.addColorStop(0.25, b.color + "88");
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r * 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();

      if ($("vectors").checked) {
        ctx.strokeStyle = "rgba(127,255,170,0.8)";
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + b.vx * 12, sy + b.vy * 12); ctx.stroke();
      }
      if ($("labels").checked && b.name) {
        ctx.fillStyle = "rgba(231,233,246,0.8)";
        ctx.font = "italic 12px Inter, sans-serif";
        ctx.fillText(b.name, sx + r + 4, sy - r - 2);
      }
    }

    // centre of mass marker
    if (state.bodies.length > 1) {
      const c = centerOfMass();
      const [cx, cy] = toScreen(c.x, c.y);
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
      ctx.stroke();
    }

    // launch preview
    if (drag && !drag.pan) {
      ctx.strokeStyle = "#e8c36a";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(drag.sx, drag.sy); ctx.lineTo(drag.cx, drag.cy); ctx.stroke();
      const [x, y] = toWorld(drag.sx, drag.sy);
      const vx = (drag.cx - drag.sx) * LAUNCH_FACTOR;
      const vy = (drag.cy - drag.sy) * LAUNCH_FACTOR;
      const pts = predictPath(x, y, vx, vy);
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = "rgba(232,195,106,0.6)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(drag.sx, drag.sy);
      for (const [px, py] of pts) ctx.lineTo(...toScreen(px, py));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#e8c36a";
      ctx.font = "12px Inter, sans-serif";
      ctx.fillText(`v = ${Math.hypot(vx, vy).toFixed(2)}`, drag.cx + 8, drag.cy);
    }
  }

  // ---------- Loop ----------
  let frame = 0;
  let e0 = null;
  function loop() {
    if (!state.paused) {
      const speed = Number($("speed").value);
      const sub = Math.max(1, Math.round(8 * speed));
      for (let i = 0; i < sub; i++) step(BASE_DT);
      updateKepler();
      frame++;
      if (frame % 2 === 0) {
        const maxLen = Number($("trailLength").value);
        for (const b of state.bodies) {
          b.trail.push([b.x, b.y]);
          if (b.trail.length > maxLen) b.trail.splice(0, b.trail.length - maxLen);
        }
      }
    }
    if ($("followCom").checked && state.bodies.length) {
      const c = centerOfMass();
      state.view.x += (c.x - state.view.x) * 0.1;
      state.view.y += (c.y - state.view.y) * 0.1;
    }
    draw();
    if (frame % 15 === 0) updateReadout();
    requestAnimationFrame(loop);
  }

  function updateReadout() {
    const e = energy();
    $("readout").innerHTML = `
      <li><b>Bodies:</b> ${state.bodies.length}</li>
      <li><b>Time:</b> ${state.time.toFixed(0)} units</li>
      <li><b>Total energy:</b> ${e.toFixed(1)} ${e < 0 ? "(bound system)" : "(unbound)"}</li>`;
  }

  // ---------- UI wiring ----------
  Object.entries(PRESETS).forEach(([key, p]) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = p.label;
    b.dataset.key = key;
    b.addEventListener("click", () => loadPreset(key));
    $("presets").append(b);
  });

  const bindOut = (id, fmt) => {
    const el = $(id);
    const out = el.previousElementSibling.querySelector("output");
    const u = () => (out.textContent = fmt(el.value));
    el.addEventListener("input", u);
    u();
  };
  bindOut("speed", (v) => v + "×");
  bindOut("mass", (v) => v);
  bindOut("trailLength", (v) => v);

  $("playPause").addEventListener("click", (e) => {
    state.paused = !state.paused;
    e.target.textContent = state.paused ? "▶ Play" : "❚❚ Pause";
  });
  $("reset").addEventListener("click", () => loadPreset(state.preset));
  $("clearTrails").addEventListener("click", () => state.bodies.forEach((b) => (b.trail = [])));
  $("zoomIn").addEventListener("click", () => zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 1.3));
  $("zoomOut").addEventListener("click", () => zoomAt(canvas.clientWidth / 2, canvas.clientHeight / 2, 1 / 1.3));
  document.querySelectorAll("[data-mode]").forEach((btn) =>
    btn.addEventListener("click", () => {
      state.mode = btn.dataset.mode;
      document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("active", b === btn));
    })
  );
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.code === "Space") { e.preventDefault(); $("playPause").click(); }
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  loadPreset("solar");
  loop();
})();

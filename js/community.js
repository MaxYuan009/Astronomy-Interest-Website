// Community page: moon phase, seasonal constellations, meteor shower calendar and observing log.
(function () {
  const $ = (id) => document.getElementById(id);
  const DAY = 86400000;
  const SYNODIC = 29.530588853; // days
  const REF_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14); // a known new moon

  // ---------- Moon ----------
  const now = new Date();
  const age = ((((now - REF_NEW_MOON) / DAY) % SYNODIC) + SYNODIC) % SYNODIC;
  const frac = age / SYNODIC;
  const illum = (1 - Math.cos(2 * Math.PI * frac)) / 2;

  const PHASES = [
    [0.0339, "New Moon", "Luna Nova"],
    [0.216, "Waxing Crescent", "Luna Crescens"],
    [0.284, "First Quarter", "Prima Quadra"],
    [0.466, "Waxing Gibbous", "Luna Gibbosa Crescens"],
    [0.534, "Full Moon", "Luna Plena"],
    [0.716, "Waning Gibbous", "Luna Gibbosa Decrescens"],
    [0.784, "Last Quarter", "Ultima Quadra"],
    [0.966, "Waning Crescent", "Luna Decrescens"],
    [1.01, "New Moon", "Luna Nova"],
  ];
  const [, phaseName, phaseLatin] = PHASES.find(([limit]) => frac < limit);

  const nextDate = (targetFrac) => {
    let d = (targetFrac - frac) * SYNODIC;
    if (d <= 0.5) d += SYNODIC;
    return new Date(now.getTime() + d * DAY);
  };
  const fmt = (d) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  $("moonInfo").innerHTML = `
    <h3 style="margin:0">${phaseName}</h3>
    <p class="latin" style="margin:0.2rem 0">${phaseLatin}</p>
    <ul class="fact-list">
      <li><b>Illuminated:</b> ${(illum * 100).toFixed(0)}%</li>
      <li><b>Age:</b> ${age.toFixed(1)} days</li>
      <li><b>Next full Moon:</b> ${fmt(nextDate(0.5))}</li>
      <li><b>Next new Moon:</b> ${fmt(nextDate(1))}</li>
    </ul>`;

  // Draw the lit portion: a half-disc plus a half-ellipse whose width follows the phase.
  (function drawMoon() {
    const c = $("moon");
    const ctx = c.getContext("2d");
    const r = c.width / 2 - 8, cx = c.width / 2, cy = c.height / 2;
    ctx.fillStyle = "#1a1d33";
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

    const waxing = frac < 0.5;
    const k = Math.cos(2 * Math.PI * frac); // 1 = new, -1 = full
    ctx.fillStyle = "#f2ecd6";
    ctx.shadowColor = "rgba(242,236,214,0.6)";
    ctx.shadowBlur = 18;
    ctx.beginPath();
    // lit limb: right side when waxing (Northern Hemisphere view), left when waning
    ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !waxing);
    // terminator
    ctx.ellipse(cx, cy, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === waxing);
    ctx.fill();
    ctx.shadowBlur = 0;

    // a few maria for texture
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "rgba(120,115,100,0.25)";
    [[-0.25, -0.2, 0.22], [0.15, -0.3, 0.15], [0.05, 0.15, 0.25], [-0.3, 0.3, 0.12]].forEach(([x, y, s]) => {
      ctx.beginPath(); ctx.arc(cx + x * r, cy + y * r, s * r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalCompositeOperation = "source-over";
  })();

  // ---------- Seasonal constellations ----------
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const m = now.getMonth();
  // A constellation is highest around 9 pm in the month when the 21:00 meridian (RA 9h on ~March 21) reaches it.
  const bestMonthIndex = (raDeg) => new Date(2025, 0, 1 + Math.round((80 + ((raDeg / 15 - 9) * 365.25) / 24 + 365) % 365)).getMonth();
  const sky = window.SKY ? window.SKY.constellations : [];
  const lore = window.LORE || {};
  // Prominent constellations (rank 1) at their best this month or next, visible from northern mid-latitudes.
  const seasonal = sky
    .filter((c) => c.rank === 1 && c.center[1] > -40)
    .filter((c) => {
      const d = (bestMonthIndex(c.center[0]) - m + 12) % 12;
      return d === 0 || d === 1 || d === 11;
    })
    .sort((a, b) => b.center[1] - a.center[1]);
  $("season").innerHTML = seasonal.length
    ? `<ul class="fact-list">${seasonal
        .map((c) => `<li><a href="constellations.html#${c.id}"><b>${c.name}</b></a> <span class="latin">(${c.gen})</span>: ${lore[c.id] ? lore[c.id].m : ""}, best in ${MONTHS[bestMonthIndex(c.center[0])]}</li>`)
        .join("")}</ul>`
    : `<p>Check the star map for what’s up tonight.</p>`;

  // ---------- Meteor showers ----------
  // [name, peak month (0-11), peak day, ZHR, parent body, radiant constellation, myth/name note]
  const SHOWERS = [
    ["Quadrantids", 0, 3, 110, "asteroid 2003 EH1", "Boötes", "Named after Quadrans Muralis, an obsolete constellation (“the Mural Quadrant”)."],
    ["Lyrids", 3, 22, 18, "Comet Thatcher", "Lyra", "Recorded by Chinese observers in 687 BCE, among the oldest known showers."],
    ["Eta Aquariids", 4, 6, 50, "Comet Halley", "Aquarius", "Debris from Halley’s Comet. Best from the Southern Hemisphere."],
    ["Southern Delta Aquariids", 6, 30, 25, "Comet 96P/Machholz (probable)", "Aquarius", "Aquarius, the water-bearer, is often identified with Ganymede, cup-bearer to the gods."],
    ["Perseids", 7, 12, 100, "Comet Swift–Tuttle", "Perseus", "Once called the “Tears of St. Lawrence,” whose feast day is August 10."],
    ["Draconids", 9, 8, 10, "Comet Giacobini–Zinner", "Draco", "Draco (Draconis) is the dragon that guarded the golden apples of the Hesperides."],
    ["Orionids", 9, 21, 20, "Comet Halley", "Orion", "A second helping of Halley’s Comet dust."],
    ["Leonids", 10, 17, 15, "Comet Tempel–Tuttle", "Leo", "Produced spectacular storms in 1833 and 1966."],
    ["Geminids", 11, 14, 150, "asteroid 3200 Phaethon", "Gemini", "Phaethon is the boy who crashed the Sun’s chariot. Fittingly, this asteroid passes very close to the Sun."],
    ["Ursids", 11, 22, 10, "Comet Tuttle", "Ursa Minor", "Radiates from near the Little Bear, close to Polaris."],
  ];

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const withDates = SHOWERS.map((s) => {
    let d = new Date(now.getFullYear(), s[1], s[2]);
    if (d < today - 1 * DAY) d = new Date(now.getFullYear() + 1, s[1], s[2]);
    return { s, d };
  }).sort((a, b) => a.d - b.d);

  $("showers").innerHTML = withDates
    .map(({ s, d }, i) => {
      const days = Math.round((d - today) / DAY);
      const when = days <= 0 ? "Peaking now!" : days === 1 ? "Tomorrow" : `In ${days} days`;
      return `
      <div class="card event ${i === 0 ? "upcoming" : ""}">
        ${i === 0 ? '<span class="tag">Next up</span>' : ""}
        <h3>${s[0]}</h3>
        <p><b style="color:var(--text)">${fmt(d)}</b> · ${when}</p>
        <ul class="fact-list">
          <li><b>Up to:</b> ~${s[3]} per hour</li>
          <li><b>Radiant:</b> ${s[5]}</li>
          <li><b>Parent:</b> ${s[4]}</li>
        </ul>
        <p style="font-size:0.85rem">${s[6]}</p>
      </div>`;
    })
    .join("");

  // ---------- Observing log ----------
  const KEY = "adastra.observingLog";
  const load = () => {
    try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { return []; }
  };
  const save = (entries) => {
    try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch (e) { /* storage unavailable */ }
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let entries = load();
  function renderLog() {
    $("logList").innerHTML = entries.length
      ? entries
          .map(
            (e, i) => `
        <div class="log-entry">
          <b>${esc(e.object)}</b> <small>· ${esc(e.date)} · ${esc(e.sky)}</small>
          ${e.notes ? `<p style="margin:0.3rem 0;color:var(--muted)">${esc(e.notes)}</p>` : ""}
          <button class="btn" data-del="${i}" style="padding:0.2rem 0.6rem;font-size:0.75rem">Remove</button>
        </div>`
          )
          .join("")
      : `<p style="color:var(--muted)">No entries yet. Go outside, look up, and record your first observation!</p>`;
    $("logList").querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", () => {
        entries.splice(Number(b.dataset.del), 1);
        save(entries);
        renderLog();
      })
    );
  }

  $("logDate").valueAsDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  $("logForm").addEventListener("submit", (e) => {
    e.preventDefault();
    entries.unshift({ date: $("logDate").value, object: $("logObject").value.trim(), sky: $("logSky").value, notes: $("logNotes").value.trim() });
    save(entries);
    $("logObject").value = "";
    $("logNotes").value = "";
    renderLog();
  });
  $("clearLog").addEventListener("click", () => {
    if (entries.length && confirm("Delete all observing log entries?")) {
      entries = [];
      save(entries);
      renderLog();
    }
  });
  $("exportLog").addEventListener("click", () => {
    const q = (s) => `"${String(s).replace(/"/g, '""')}"`;
    const csv = ["date,object,sky,notes", ...entries.map((e) => [e.date, e.object, e.sky, e.notes].map(q).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "observing-log.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  renderLog();
})();

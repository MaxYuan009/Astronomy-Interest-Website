// Lightweight twinkling starfield with a slow-drifting Milky Way band for the home page hero.
(function () {
  const canvas = document.getElementById("hero-sky");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let stars = [];
  let w = 0, h = 0, dpr = 1;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.floor((w * h) / 2200);
    stars = [];
    for (let i = 0; i < count; i++) {
      // Concentrate some stars along a diagonal "Milky Way" band.
      let x = Math.random() * w;
      let y = Math.random() * h;
      if (Math.random() < 0.45) {
        const t = Math.random();
        x = t * w;
        y = h * 0.85 - t * h * 0.7 + gauss() * h * 0.08;
      }
      const temp = Math.random();
      stars.push({
        x, y,
        r: Math.random() < 0.97 ? Math.random() * 1.1 + 0.2 : Math.random() * 1.8 + 1.0,
        phase: Math.random() * Math.PI * 2,
        speed: 0.5 + Math.random() * 2,
        color: temp < 0.15 ? "255,190,150" : temp < 0.35 ? "180,200,255" : "255,255,255",
      });
    }
  }

  function gauss() {
    return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    // Soft band glow
    const g = ctx.createLinearGradient(0, h, w, 0);
    g.addColorStop(0, "rgba(120,100,200,0)");
    g.addColorStop(0.5, "rgba(140,120,220,0.08)");
    g.addColorStop(1, "rgba(120,100,200,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const time = t / 1000;
    for (const s of stars) {
      const tw = reduceMotion ? 0.85 : 0.6 + 0.4 * Math.sin(time * s.speed + s.phase);
      ctx.beginPath();
      ctx.fillStyle = `rgba(${s.color},${tw})`;
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!reduceMotion) requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(draw);
})();

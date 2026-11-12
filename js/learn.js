// Latin glossary (searchable) and a multiple-choice quiz.
(function () {
  const $ = (id) => document.getElementById(id);

  // [word, language, meaning, English words it gave us, note]
  const GLOSSARY = [
    ["stella", "Latin", "star", "stellar, constellation", "Constellatio = “a set of stars together” (con- + stella)."],
    ["astrum / astra", "Latin (from Greek astron)", "star, stars", "astronomy, astrology, asterisk, disaster", "A dis-aster was an “ill-starred” event, blamed on unlucky stars."],
    ["sidus, sideris", "Latin", "star, constellation", "sidereal", "A sidereal day (23 h 56 min) is one turn of Earth measured against the stars."],
    ["sol", "Latin", "sun", "solar, solstice, parasol", "Solstitium = sol + sistere, “the Sun stands still,” when the Sun stops moving north or south."],
    ["luna", "Latin", "moon", "lunar, lunatic", "People once believed the full Moon could cause madness."],
    ["terra", "Latin", "earth, land", "terrestrial, terrain, territory", "Terrestrial planets (Mercury, Venus, Earth, Mars) are the rocky ones."],
    ["caelum", "Latin", "sky, heaven", "celestial", "Also the name of a small constellation, Caelum, “the Chisel” (a different word: caelum, an engraving tool)."],
    ["nebula", "Latin", "mist, fog, cloud", "nebula, nebulous", "Before telescopes could resolve them, galaxies were also called “nebulae.”"],
    ["nova", "Latin", "new (feminine)", "nova, supernova, novel, innovate", "Short for stella nova, “new star.” Tycho Brahe’s 1573 book De Nova Stella popularised it."],
    ["planētēs", "Greek", "wanderer", "planet", "Planets wander against the background of the “fixed” stars."],
    ["komētēs", "Greek", "long-haired (star)", "comet", "A comet’s tail looked like streaming hair."],
    ["orbis / orbita", "Latin", "circle, ring / wheel-track", "orbit, orb", "An orbit is the “track” a body follows."],
    ["aequinoctium", "Latin", "equal night", "equinox", "Around March 20 and September 22, day and night are roughly equal."],
    ["crescere", "Latin", "to grow", "crescent, increase, crescendo", "A “crescent” Moon is a growing Moon."],
    ["lux, lucis / lumen", "Latin", "light", "lucid, luminous, luminosity", "Luminosity is the total energy a star gives off each second."],
    ["radius", "Latin", "ray, spoke of a wheel", "radius, radiation, radiant", "A meteor shower’s “radiant” is the point its meteors seem to stream from."],
    ["gravitas", "Latin", "weight, heaviness, seriousness", "gravity, gravitation, grave", "Newton’s gravitas became the force that rules the cosmos."],
    ["galaxias", "Greek", "milky (from gala, milk)", "galaxy, lactose (via Latin lac)", "Galaxias kyklos = “milky circle.” Latin: Via Lactea."],
    ["meteōros", "Greek", "lifted up, high in the air", "meteor, meteorology", "Originally any phenomenon in the sky, including weather."],
    ["aurora", "Latin", "dawn (and the goddess of dawn)", "aurora borealis, aurora australis", "Borealis from Boreas, the North Wind. Australis from auster, the south wind."],
    ["zōidiakos", "Greek", "(circle) of little animals", "zodiac", "Most of the zodiac signs are animals."],
    ["ekleipsis", "Greek", "a failing, an abandoning", "eclipse, ecliptic", "Eclipses only happen when the Moon is near the ecliptic, the Sun’s path."],
    ["septentriones", "Latin", "the seven plough-oxen (the Big Dipper)", "septentrional (northern)", "The seven stars circle the pole like oxen treading a threshing floor."],
    ["universum", "Latin", "all things turned into one", "universe, universal, university", "From unus (one) + versus (turned)."],
    ["spatium", "Latin", "room, interval, distance", "space, spacious", ""],
    ["polus", "Latin (from Greek polos)", "pivot, axis", "pole, polar, Polaris", "Polaris, the Pole Star, marks the sky’s northern pivot."],
    ["considerare", "Latin", "to examine closely (possibly “with the stars”)", "consider", "One proposed origin is con- + sidus: to study the stars, perhaps to read omens."],
  ];

  const MOTTOES = [
    ["Per aspera ad astra", "Through hardships to the stars."],
    ["Sic itur ad astra", "Thus one goes to the stars. (Virgil, Aeneid IX.641)"],
    ["Ad astra", "To the stars."],
  ];

  function renderGlossary(filter = "") {
    const f = filter.trim().toLowerCase();
    const items = GLOSSARY.filter((g) => !f || g.join(" ").toLowerCase().includes(f));
    $("glossary").innerHTML =
      items
        .map(
          ([word, lang, meaning, english, note]) => `
        <div class="card">
          <h3 class="latin" style="font-family:var(--font-display)">${word}</h3>
          <span class="tag">${lang}</span>
          <p><b style="color:var(--text)">Meaning:</b> ${meaning}</p>
          <p><b style="color:var(--text)">English:</b> ${english}</p>
          ${note ? `<p style="font-size:0.85rem">${note}</p>` : ""}
        </div>`
        )
        .join("") +
      (f
        ? ""
        : MOTTOES.map(
            ([la, en]) => `<div class="card"><h3 class="latin">${la}</h3><span class="tag">Motto</span><p>${en}</p></div>`
          ).join("")) ||
      `<p style="color:var(--muted)">No matches. Try “star” or “sun.”</p>`;
  }
  $("glossarySearch").addEventListener("input", (e) => renderGlossary(e.target.value));
  renderGlossary();

  // ---------- Quiz ----------
  // [question, correct answer, [wrong answers], explanation, category]
  const QUESTIONS = [
    ["Which of Kepler’s laws says a planet sweeps out equal areas in equal times?", "The second law", ["The first law", "The third law", "Newton’s third law"], "Kepler’s 2nd law: planets move fastest when nearest the Sun.", "Astrophysics"],
    ["What is the Latin genitive of “Lyra,” used in star names like α ___ (Vega)?", "Lyrae", ["Lyri", "Lyris", "Lyrorum"], "First-declension nouns ending in -a take -ae in the genitive.", "Latin"],
    ["The star name Antares means…", "“Rival of Mars”", ["“Heart of the scorpion”", "“The red one”", "“Eye of the bull”"], "Greek anti-Arēs, because its red colour rivals the planet Mars (Ares).", "Etymology"],
    ["Which kind of galaxy is a ball of old stars on randomly tilted orbits, with little gas and no disk?", "Elliptical", ["Barred spiral", "Irregular", "Grand-design spiral"], "Ellipticals like M87 have used up their gas and form few new stars.", "Astrophysics"],
    ["In myth, who placed the nymph Callisto in the sky as the Great Bear?", "Zeus (Jupiter)", ["Hera (Juno)", "Poseidon (Neptune)", "Apollo"], "Zeus lifted Callisto and her son Arcas to the stars. Hera made sure the bear never sets.", "Mythology"],
    ["“Solstice” literally means…", "“The Sun stands still”", ["“The longest day”", "“The Sun returns”", "“Light and dark”"], "Latin sol + sistere: the Sun’s north–south motion seems to pause.", "Latin"],
    ["What powers a main-sequence star like the Sun?", "Fusion of hydrogen into helium", ["Burning coal-like fuel", "Gravitational collapse alone", "Radioactive decay of uranium"], "Fusion in the core converts mass into energy (E = mc²).", "Astrophysics"],
    ["Why don’t spiral arms wind up as a galaxy rotates?", "They are density waves, not fixed groups of stars", ["All stars orbit at the same angular speed", "Dark matter glues them in place", "They do wind up, in a few years"], "Stars pass through the arms like cars through a traffic jam. Try it in the Galaxy Explorer.", "Astrophysics"],
    ["Which planet is named after a Greek god rather than a Roman one?", "Uranus", ["Neptune", "Saturn", "Mars"], "Uranus is the Latin spelling of Ouranos, the Greek primordial sky.", "Mythology"],
    ["The light we see from the Andromeda Galaxy tonight left it about…", "2.5 million years ago", ["2,500 years ago", "250 years ago", "25 billion years ago"], "Andromeda is ~2.5 million light-years away.", "Astrophysics"],
    ["Algol, “the demon’s head,” represents the head of…", "Medusa", ["Cetus", "Typhon", "Cerberus"], "Perseus carries the Gorgon’s head. The star even “blinks” as an eclipsing binary.", "Mythology"],
    ["The “dog days” of summer are named after which star?", "Sirius", ["Procyon", "Polaris", "Betelgeuse"], "Sirius, in Canis Major (“the Greater Dog”), rose at dawn in the hottest weeks: diēs caniculārēs.", "Etymology"],
    ["Which hero strangled the Nemean Lion, now the constellation Leo?", "Heracles (Hercules)", ["Perseus", "Theseus", "Jason"], "It was the first of his Twelve Labours.", "Mythology"],
    ["What did the Romans call the Milky Way?", "Via Lactea", ["Via Appia", "Lux Aeterna", "Caelum Album"], "“The milky road,” from lac, lactis (milk).", "Latin"],
    ["Flat galaxy rotation curves, measured by Vera Rubin, are evidence for…", "Dark matter", ["Black holes in every star", "The Big Bang", "Planetary nebulae"], "Outer stars orbit too fast for the visible mass alone.", "Astrophysics"],
  ];

  const shuffle = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  let order, idx, score;
  const QUIZ_LEN = 10;

  function startQuiz() {
    order = shuffle(QUESTIONS).slice(0, QUIZ_LEN);
    idx = 0;
    score = 0;
    renderQuestion();
  }

  function renderQuestion() {
    const box = $("quiz");
    if (idx >= order.length) {
      const pct = Math.round((score / order.length) * 100);
      const verdict = pct >= 90 ? "Summa cum laude!" : pct >= 70 ? "Magna cum laude!" : pct >= 50 ? "Cum laude!" : "Per aspera ad astra. Try again!";
      let best = 0;
      try { best = Number(localStorage.getItem("adastra.quizBest") || 0); } catch (e) { /* storage unavailable */ }
      if (score > best) {
        best = score;
        try { localStorage.setItem("adastra.quizBest", String(score)); } catch (e) { /* ignore */ }
      }
      box.innerHTML = `
        <h3>${verdict}</h3>
        <p>You scored <b style="color:var(--gold)">${score} / ${order.length}</b>. Your best: ${best} / ${order.length}.</p>
        <button class="btn primary" id="again">Take another quiz</button>`;
      $("again").addEventListener("click", startQuiz);
      return;
    }
    const [q, correct, wrong, explain, cat] = order[idx];
    const opts = shuffle([correct, ...wrong]);
    box.innerHTML = `
      <div class="progress"><div style="width:${(idx / order.length) * 100}%"></div></div>
      <span class="tag">${cat}</span> <small style="color:var(--muted)">Question ${idx + 1} of ${order.length} · Score ${score}</small>
      <h3 style="margin-top:0.6rem;font-family:var(--font-body);letter-spacing:0">${q}</h3>
      <div>${opts.map((o) => `<button class="quiz-option">${o}</button>`).join("")}</div>
      <div id="feedback"></div>`;
    box.querySelectorAll(".quiz-option").forEach((btn) =>
      btn.addEventListener("click", () => {
        const right = btn.textContent === correct;
        if (right) score++;
        box.querySelectorAll(".quiz-option").forEach((b) => {
          b.disabled = true;
          if (b.textContent === correct) b.classList.add("correct");
          else if (b === btn) b.classList.add("wrong");
        });
        $("feedback").innerHTML = `
          <div class="callout">${right ? "✓ <b>Recte!</b> (Correct!)" : "✗ <b>Erratum.</b> (A mistake.)"} ${explain}</div>
          <button class="btn primary" id="next">${idx + 1 < order.length ? "Next →" : "See results"}</button>`;
        $("next").addEventListener("click", () => {
          idx++;
          renderQuestion();
        });
      })
    );
  }

  startQuiz();
})();

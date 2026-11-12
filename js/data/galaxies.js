// Galaxy presets: generation parameters + educational content.
// Distances and sizes are rounded, commonly cited values.
export const GALAXIES = [
  {
    id: "milkyway",
    name: "Milky Way",
    latin: "Via Lactea",
    hubble: "SBbc — barred spiral",
    type: "barred",
    params: { arms: 4, pitch: 17, bulge: 0.14, bulgeSize: 1.6, barLength: 2.6, thickness: 0.18, hii: 0.04, dust: true },
    view: { incl: 55 },
    sun: true,
    facts: [
      ["Diameter", "~100,000 light-years"],
      ["Stars", "100–400 billion"],
      ["Central black hole", "Sagittarius A*, ~4 million Suns"],
      ["Sun’s distance from centre", "~26,000 light-years"],
      ["One “galactic year”", "~230 million years"],
    ],
    text:
      "Our home galaxy. Seen from inside, its disk is the faint band of light that the Greeks called galaxias kyklos (the “milky circle”) and the Romans called Via Lactea. A central bar of old, yellow stars feeds into spiral arms full of young blue stars and pink star-forming nebulae. The gold marker shows roughly where the Sun is.",
    myth:
      "Greek myth says the Milky Way is milk spilled by Hera (Roman Juno) when she pulled the infant Heracles away from her breast. Many other cultures saw a river in the sky, among them the Chinese “Silver River” and the Hindu Akash Ganga (the heavenly Ganges).",
  },
  {
    id: "andromeda",
    name: "Andromeda (M31)",
    latin: "Andromedae Galaxia",
    hubble: "SA(s)b — spiral",
    type: "spiral",
    params: { arms: 2, pitch: 14, bulge: 0.2, bulgeSize: 1.9, barLength: 0, thickness: 0.15, hii: 0.025, dust: true },
    view: { incl: 77 },
    facts: [
      ["Distance", "~2.5 million light-years"],
      ["Diameter", "~150,000+ light-years"],
      ["Stars", "~1 trillion"],
      ["Approach speed", "~110 km/s towards us"],
    ],
    text:
      "The nearest large spiral galaxy, and the farthest object most people can see with the naked eye. It is moving towards the Milky Way, and the two will probably merge billions of years from now into a single giant elliptical galaxy (some have nicknamed it “Milkomeda”).",
    myth:
      "Named after the constellation it sits in. Andromeda was an Ethiopian princess chained to a sea rock as a sacrifice to the sea monster Cetus because her mother Cassiopeia had boasted about her beauty. Perseus rescued her.",
  },
  {
    id: "whirlpool",
    name: "Whirlpool (M51)",
    latin: "in Canibus Venaticis",
    hubble: "SA(s)bc pec — grand-design spiral",
    type: "spiral",
    params: { arms: 2, pitch: 18, bulge: 0.08, bulgeSize: 1.0, barLength: 0, thickness: 0.12, hii: 0.07, dust: true },
    view: { incl: 20 },
    facts: [
      ["Distance", "~31 million light-years"],
      ["Constellation", "Canes Venatici (“Hunting Dogs”)"],
      ["Companion", "NGC 5195, a small galaxy tugging on one arm"],
      ["First spiral seen", "Lord Rosse sketched its spiral form in 1845"],
    ],
    text:
      "A textbook “grand-design” spiral with two sharp, bright arms. Its arms are density waves: traffic jams in the disk where gas is squeezed together and new stars ignite. This is why the arms are lined with blue stars and pink nebulae.",
    myth:
      "Canes Venatici, Latin for “hunting dogs,” was created by Johannes Hevelius in 1687. The dogs, Asterion and Chara, are held on a leash by the herdsman Boötes as they chase the Great Bear around the pole.",
  },
  {
    id: "sombrero",
    name: "Sombrero (M104)",
    latin: "in Virgine",
    hubble: "SA(s)a — near-lenticular",
    type: "lenticular",
    params: { arms: 0, pitch: 0, bulge: 0.42, bulgeSize: 3.2, barLength: 0, thickness: 0.1, hii: 0, dust: true, ring: true },
    view: { incl: 84 },
    facts: [
      ["Distance", "~31 million light-years"],
      ["Constellation", "Virgo (“the Maiden”)"],
      ["Feature", "Huge bulge and a dark ring of dust"],
      ["Globular clusters", "~2,000"],
    ],
    text:
      "Seen almost edge-on, its very large, bright bulge and the dark lane of dust across it make it look like a broad-brimmed hat. Lenticular (“lens-shaped”) galaxies sit between spirals and ellipticals: they have a disk, but have used up most of the gas they would need to make new stars.",
    myth:
      "Virgo is usually identified with Astraea, goddess of justice, who was the last immortal to leave Earth when humanity fell into wickedness. She holds the ear of wheat (Spica, Latin for “ear of grain”).",
  },
  {
    id: "m87",
    name: "Messier 87",
    latin: "Virgo A",
    hubble: "E0–1 — giant elliptical",
    type: "elliptical",
    params: { arms: 0, pitch: 0, bulge: 1, bulgeSize: 9, barLength: 0, thickness: 0, hii: 0, dust: false, jet: true },
    view: { incl: 70 },
    facts: [
      ["Distance", "~54 million light-years"],
      ["Stars", "several trillion"],
      ["Black hole", "M87*, ~6.5 billion Suns (first ever imaged, 2019)"],
      ["Globular clusters", "~12,000"],
    ],
    text:
      "A giant ball of old, reddish stars on randomly tilted orbits. There is no disk and almost no star formation. At its heart is the first black hole ever photographed, by the Event Horizon Telescope. It launches a relativistic jet (shown in blue) thousands of light-years long.",
    myth:
      "Ellipticals have no mythology of their own: M87 is invisible to the naked eye. Its catalogue number comes from Charles Messier, who in 1781 listed “nebulae” so that comet hunters wouldn’t mistake them for comets.",
  },
  {
    id: "lmc",
    name: "Large Magellanic Cloud",
    latin: "Nubecula Major",
    hubble: "SB(s)m — Magellanic irregular",
    type: "irregular",
    params: { arms: 0, pitch: 0, bulge: 0, bulgeSize: 0, barLength: 2.4, thickness: 0.4, hii: 0.08, dust: false },
    view: { incl: 35 },
    facts: [
      ["Distance", "~160,000 light-years"],
      ["Relationship", "Satellite galaxy of the Milky Way"],
      ["Tarantula Nebula", "Most active star-forming region in the Local Group"],
      ["Supernova 1987A", "Nearest observed supernova since 1604"],
    ],
    text:
      "A lumpy, gas-rich dwarf galaxy with an off-centre bar, orbiting our own. Irregular galaxies have no tidy shape, often because gravity from bigger neighbours has stretched them. The big pink clump is the Tarantula Nebula.",
    myth:
      "Named after Ferdinand Magellan’s 1519–22 voyage, but recorded long before by the Persian astronomer al-Sufi (964 CE) and known to many Southern Hemisphere peoples. In some Aboriginal Australian traditions the Clouds are the camps of an old couple.",
  },
];

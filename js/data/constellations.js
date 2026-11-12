// Classical constellations: approximate J2000 positions (RA in hours, Dec in degrees), visual magnitudes,
// Latin names, mythology and star-name etymologies.
// star: [key, name, bayer, raHours, decDeg, mag, meaning]
window.CONSTELLATIONS = [
  {
    id: "ori",
    name: "Orion",
    genitive: "Orionis",
    meaning: "The Hunter",
    best: "January (evening)",
    stars: [
      ["bet", "Betelgeuse", "α Ori", 5.92, 7.41, 0.5, "From Arabic yad al-jawzāʾ, “hand of al-Jawzāʾ.” Medieval Latin scribes misread it as Bedalgeuze."],
      ["rig", "Rigel", "β Ori", 5.24, -8.2, 0.13, "Arabic rijl, “foot” (of the giant)."],
      ["bel", "Bellatrix", "γ Ori", 5.42, 6.35, 1.64, "Latin, “female warrior.”"],
      ["mnt", "Mintaka", "δ Ori", 5.53, -0.3, 2.23, "Arabic, “the belt.”"],
      ["aln", "Alnilam", "ε Ori", 5.6, -1.2, 1.69, "Arabic, “string of pearls.”"],
      ["alk", "Alnitak", "ζ Ori", 5.68, -1.94, 1.77, "Arabic, “the girdle.”"],
      ["sai", "Saiph", "κ Ori", 5.8, -9.67, 2.09, "Arabic, “sword.”"],
      ["mei", "Meissa", "λ Ori", 5.59, 9.93, 3.39, "Arabic, “the shining one.”"],
    ],
    lines: [["bet", "mei"], ["mei", "bel"], ["bet", "alk"], ["bel", "mnt"], ["mnt", "aln"], ["aln", "alk"], ["alk", "sai"], ["mnt", "rig"]],
    myth:
      "Orion was a giant hunter, a son of Poseidon (Neptune). In one version he boasted that he would kill every animal on Earth, so the Earth goddess Gaia sent a scorpion to sting him. The gods put both in the sky on opposite sides, which is why Orion sets in the west as Scorpius rises in the east. In another version Artemis (Diana), tricked by her brother Apollo, shot him by accident and set him among the stars in her grief.",
    science:
      "Below the belt hangs the Orion Nebula (M42), a stellar nursery about 1,340 light-years away where new stars are being born now. Betelgeuse is a red supergiant near the end of its life. It dimmed dramatically in 2019–20 and will one day explode as a supernova.",
  },
  {
    id: "uma",
    name: "Ursa Major",
    genitive: "Ursae Majoris",
    meaning: "The Greater She-Bear",
    best: "April (evening)",
    stars: [
      ["dub", "Dubhe", "α UMa", 11.06, 61.75, 1.79, "Arabic dubb, “bear.”"],
      ["mer", "Merak", "β UMa", 11.03, 56.38, 2.37, "Arabic, “loins” (of the bear)."],
      ["phe", "Phecda", "γ UMa", 11.9, 53.69, 2.44, "Arabic, “thigh.”"],
      ["meg", "Megrez", "δ UMa", 12.26, 57.03, 3.31, "Arabic, “root of the tail.”"],
      ["ali", "Alioth", "ε UMa", 12.9, 55.96, 1.77, "Possibly Arabic alyat, “fat tail of a sheep.”"],
      ["miz", "Mizar", "ζ UMa", 13.4, 54.93, 2.27, "Arabic, “apron” or “girdle.” With faint Alcor beside it, it made a traditional eyesight test."],
      ["alk", "Alkaid", "η UMa", 13.79, 49.31, 1.86, "Arabic, “the leader” (of the mourners following a bier)."],
    ],
    lines: [["dub", "mer"], ["mer", "phe"], ["phe", "meg"], ["meg", "dub"], ["meg", "ali"], ["ali", "miz"], ["miz", "alk"]],
    myth:
      "The nymph Callisto, a hunting companion of Artemis, was loved by Zeus (Jupiter). In jealousy Hera (Juno), or in some versions Artemis, turned her into a bear. Years later her own son Arcas nearly killed her while hunting, so Zeus lifted them both into the sky. Hera, still angry, persuaded the sea gods never to let the bear bathe in the ocean. That is why, from Greece, she never sets below the horizon.",
    science:
      "The seven bright stars form the Big Dipper (or Plough). The Romans called them Septentriones, “the seven plough-oxen,” which gives us the English word “septentrional,” meaning northern. Draw a line through Merak and Dubhe, the “Pointers,” and it leads to Polaris, the North Star.",
  },
  {
    id: "cas",
    name: "Cassiopeia",
    genitive: "Cassiopeiae",
    meaning: "The Seated Queen",
    best: "November (evening)",
    stars: [
      ["cap", "Caph", "β Cas", 0.15, 59.15, 2.28, "Arabic, “palm” (of a hand stained with henna)."],
      ["sch", "Schedar", "α Cas", 0.68, 56.54, 2.24, "Arabic ṣadr, “breast.”"],
      ["gam", "Navi", "γ Cas", 0.95, 60.72, 2.15, "A modern nickname: astronaut Gus Grissom’s middle name (Ivan) spelled backwards."],
      ["ruc", "Ruchbah", "δ Cas", 1.43, 60.24, 2.66, "Arabic, “knee.”"],
      ["seg", "Segin", "ε Cas", 1.91, 63.67, 3.35, "Origin uncertain."],
    ],
    lines: [["cap", "sch"], ["sch", "gam"], ["gam", "ruc"], ["ruc", "seg"]],
    myth:
      "Queen Cassiopeia of Aethiopia boasted that she (or her daughter Andromeda) was more beautiful than the Nereids, the sea nymphs. Poseidon sent the sea monster Cetus to ravage the coast. As punishment the queen was bound to her throne in the sky, and as she circles the pole she spends half of every night hanging upside down.",
    science:
      "In 1572 Tycho Brahe saw a brilliant “new star” here: a supernova. It showed that the heavens were not unchanging, as Aristotle had taught. The remnant of a later supernova, Cassiopeia A, is one of the strongest radio sources in the sky.",
  },
  {
    id: "cyg",
    name: "Cygnus",
    genitive: "Cygni",
    meaning: "The Swan",
    best: "September (evening)",
    stars: [
      ["den", "Deneb", "α Cyg", 20.69, 45.28, 1.25, "Arabic dhanab, “tail” (of the hen)."],
      ["sad", "Sadr", "γ Cyg", 20.37, 40.26, 2.23, "Arabic ṣadr, “breast.”"],
      ["gie", "Gienah", "ε Cyg", 20.77, 33.97, 2.48, "Arabic janāḥ, “wing.”"],
      ["del", "Fawaris", "δ Cyg", 19.75, 45.13, 2.87, "Arabic, “the horsemen.”"],
      ["alb", "Albireo", "β Cyg", 19.51, 27.96, 3.08, "A garbled Latin–Arabic name. In a small telescope it splits into a lovely gold-and-blue pair."],
    ],
    lines: [["den", "sad"], ["sad", "alb"], ["del", "sad"], ["sad", "gie"]],
    myth:
      "Zeus took the form of a swan to visit Queen Leda of Sparta, whose children included Helen of Troy and the twins Castor and Pollux. Another story tells of Cycnus, who dived again and again into the river Eridanus to gather the bones of his friend Phaethon after Phaethon crashed the Sun’s chariot. Apollo turned him into a swan.",
    science:
      "The brightest stars form the Northern Cross. Deneb is a supergiant thousands of times more luminous than the Sun, and with Vega and Altair it makes the Summer Triangle. Cygnus X-1, found in the early 1970s, was the first object widely accepted as a black hole.",
  },
  {
    id: "lyr",
    name: "Lyra",
    genitive: "Lyrae",
    meaning: "The Lyre",
    best: "August (evening)",
    stars: [
      ["veg", "Vega", "α Lyr", 18.62, 38.78, 0.03, "Arabic al-nasr al-wāqiʿ, “the swooping eagle.”"],
      ["zet", "ζ Lyrae", "ζ Lyr", 18.75, 37.6, 4.3, ""],
      ["she", "Sheliak", "β Lyr", 18.83, 33.36, 3.5, "Arabic, “harp.” It is an eclipsing binary star."],
      ["sul", "Sulafat", "γ Lyr", 18.98, 32.69, 3.25, "Arabic, “tortoise,” the shell Hermes made the first lyre from."],
      ["del", "δ Lyrae", "δ Lyr", 18.91, 36.9, 4.3, ""],
    ],
    lines: [["veg", "zet"], ["zet", "she"], ["she", "sul"], ["sul", "del"], ["del", "zet"]],
    myth:
      "The lyre was invented by the infant Hermes (Mercury) from a tortoise shell and given to Apollo, who passed it to Orpheus. Orpheus’s music was so moving that Hades let him lead his dead wife Eurydice out of the Underworld, on condition that he never look back. He looked back, and lost her forever. After Orpheus died, the Muses placed his lyre among the stars.",
    science:
      "Vega was the first star other than the Sun to be photographed (1850), and astronomers once used it to define magnitude zero on the brightness scale. Because Earth’s axis slowly wobbles (precession), Vega was the pole star about 14,000 years ago and will be again around the year 13,700. The Ring Nebula (M57) lies between Sheliak and Sulafat.",
  },
  {
    id: "sco",
    name: "Scorpius",
    genitive: "Scorpii",
    meaning: "The Scorpion",
    best: "July (evening)",
    stars: [
      ["gra", "Acrab", "β Sco", 16.09, -19.81, 2.62, "Arabic ʿaqrab, “scorpion.”"],
      ["dsc", "Dschubba", "δ Sco", 16.01, -22.62, 2.29, "Arabic, “forehead.”"],
      ["pi", "Fang", "π Sco", 15.98, -26.11, 2.89, "From Chinese astronomy: the “Room” lunar mansion."],
      ["sig", "Alniyat", "σ Sco", 16.35, -25.59, 2.88, "Arabic, “the arteries” (around the heart)."],
      ["ant", "Antares", "α Sco", 16.49, -26.43, 1.06, "Greek anti-Arēs, “rival of Mars,” for its red colour."],
      ["tau", "Paikauhale", "τ Sco", 16.6, -28.22, 2.82, "A Hawaiian star name."],
      ["eps", "Larawag", "ε Sco", 16.84, -34.29, 2.29, "From the Wardaman people of Australia."],
      ["mu", "Xamidimura", "μ Sco", 16.86, -38.05, 3.0, "From the Khoikhoi people of southern Africa."],
      ["zet", "ζ Scorpii", "ζ Sco", 16.9, -42.36, 3.6, ""],
      ["eta", "η Scorpii", "η Sco", 17.2, -43.24, 3.33, ""],
      ["the", "Sargas", "θ Sco", 17.62, -43.0, 1.86, "A Sumerian name."],
      ["iot", "ι Scorpii", "ι Sco", 17.79, -40.13, 3.0, ""],
      ["kap", "Girtab", "κ Sco", 17.71, -39.03, 2.39, "Sumerian, “scorpion.”"],
      ["sha", "Shaula", "λ Sco", 17.56, -37.1, 1.62, "Arabic, “the raised tail” (the sting)."],
    ],
    lines: [["gra", "dsc"], ["dsc", "pi"], ["dsc", "sig"], ["sig", "ant"], ["ant", "tau"], ["tau", "eps"], ["eps", "mu"], ["mu", "zet"], ["zet", "eta"], ["eta", "the"], ["the", "iot"], ["iot", "kap"], ["kap", "sha"]],
    myth:
      "This is the scorpion that killed Orion, sent either by Gaia or by Artemis to punish the hunter’s pride. To keep the old enemies apart, the gods placed them on opposite sides of the sky, so the two are never seen together. In Polynesian tradition the same stars form the magic fishhook of the demigod Māui, which he used to pull islands up from the sea.",
    science:
      "Antares is a red supergiant roughly 700 times wider than the Sun. Put in place of the Sun, it would swallow the orbit of Mars. Scorpius lies towards the centre of the Milky Way, so its tail is set against rich star clouds and clusters.",
  },
  {
    id: "leo",
    name: "Leo",
    genitive: "Leonis",
    meaning: "The Lion",
    best: "April (evening)",
    stars: [
      ["reg", "Regulus", "α Leo", 10.14, 11.97, 1.35, "Latin, “little king,” the name Copernicus gave it, translating the Greek Basiliskos."],
      ["eta", "η Leonis", "η Leo", 10.12, 16.76, 3.5, ""],
      ["alg", "Algieba", "γ Leo", 10.33, 19.84, 2.08, "From Arabic al-jabhah, “the forehead.”"],
      ["adh", "Adhafera", "ζ Leo", 10.28, 23.42, 3.44, "Arabic, “the curl” (of the mane)."],
      ["ras", "Rasalas", "μ Leo", 9.88, 26.01, 3.88, "Arabic, “head of the lion.”"],
      ["eps", "Algenubi", "ε Leo", 9.76, 23.77, 2.98, "Arabic, “the southern (star of the head).”"],
      ["zos", "Zosma", "δ Leo", 11.24, 20.52, 2.56, "Greek, “girdle.”"],
      ["che", "Chertan", "θ Leo", 11.24, 15.43, 3.33, "Arabic, “two small ribs.”"],
      ["den", "Denebola", "β Leo", 11.82, 14.57, 2.14, "Arabic dhanab al-asad, “tail of the lion.”"],
    ],
    lines: [["reg", "eta"], ["eta", "alg"], ["alg", "adh"], ["adh", "ras"], ["ras", "eps"], ["alg", "zos"], ["zos", "den"], ["den", "che"], ["che", "reg"]],
    myth:
      "The Nemean Lion had a hide no weapon could pierce. For the first of his Twelve Labours, Heracles (Hercules) trapped it in its cave and strangled it, then skinned it with its own claws and wore the pelt as armour. Hera, who had sent the lion, placed it among the stars.",
    science:
      "The lion’s head is the backwards-question-mark shape called the Sickle. Every November the Leonid meteor shower appears to radiate from here. It comes from dust left behind by Comet Tempel–Tuttle, and in some years (1833, 1966) it has produced meteor storms of thousands per hour.",
  },
  {
    id: "gem",
    name: "Gemini",
    genitive: "Geminorum",
    meaning: "The Twins",
    best: "February (evening)",
    stars: [
      ["cas", "Castor", "α Gem", 7.58, 31.89, 1.58, "Named after the mortal twin. It is really a system of six stars."],
      ["pol", "Pollux", "β Gem", 7.76, 28.03, 1.14, "Latin form of Polydeuces, the immortal twin. It has a known planet."],
      ["meb", "Mebsuta", "ε Gem", 6.73, 25.13, 2.98, "Arabic, “outstretched” (paw)."],
      ["tej", "Tejat", "μ Gem", 6.38, 22.51, 2.87, "Arabic, perhaps “foot.”"],
      ["was", "Wasat", "δ Gem", 7.34, 21.98, 3.53, "Arabic, “middle.”"],
      ["alh", "Alhena", "γ Gem", 6.63, 16.4, 1.93, "Arabic, “the brand” (on a camel’s neck)."],
    ],
    lines: [["cas", "meb"], ["meb", "tej"], ["pol", "was"], ["was", "alh"], ["cas", "pol"]],
    myth:
      "Castor and Pollux (Greek Polydeuces) were twin brothers born to Leda, but Pollux was a son of Zeus and immortal while Castor was mortal. When Castor was killed, Pollux begged to share his immortality, so the brothers now alternate between the heavens and the Underworld. As the Dioscuri they protected sailors, and the glow of St. Elmo’s fire on a ship’s mast was taken as a sign of their presence.",
    science:
      "William Herschel discovered Uranus in Gemini in 1781, and Clyde Tombaugh found Pluto here in 1930. The Geminid meteor shower, which peaks around December 13–14, is unusual because its parent body, 3200 Phaethon, is an asteroid rather than a comet.",
  },
  {
    id: "per",
    name: "Perseus",
    genitive: "Persei",
    meaning: "The Hero",
    best: "December (evening)",
    stars: [
      ["gam", "γ Persei", "γ Per", 3.08, 53.51, 2.9, ""],
      ["mir", "Mirfak", "α Per", 3.41, 49.86, 1.79, "Arabic, “elbow.”"],
      ["del", "δ Persei", "δ Per", 3.72, 47.79, 3.0, ""],
      ["eps", "ε Persei", "ε Per", 3.96, 40.01, 2.9, ""],
      ["zet", "ζ Persei", "ζ Per", 3.9, 31.88, 2.85, ""],
      ["alg", "Algol", "β Per", 3.14, 40.96, 2.1, "Arabic raʾs al-ghūl, “the demon’s head”: the head of Medusa that Perseus carries."],
    ],
    lines: [["gam", "mir"], ["mir", "del"], ["del", "eps"], ["eps", "zet"], ["mir", "alg"]],
    myth:
      "Perseus, son of Zeus and Danaë, was sent to fetch the head of the Gorgon Medusa, whose gaze turned people to stone. Using Athena’s polished shield as a mirror and Hermes’ winged sandals, he beheaded her. Flying home, he saw Andromeda chained to a rock, turned the monster Cetus to stone with Medusa’s head, and married her.",
    science:
      "Algol, the “Demon Star,” winks: every 2.87 days it fades to a third of its brightness for a few hours as a dimmer companion star passes in front of it. In 1783 John Goodricke, a deaf 18-year-old amateur, proposed this explanation. The Perseid meteors peak around August 12–13.",
  },
  {
    id: "and",
    name: "Andromeda",
    genitive: "Andromedae",
    meaning: "The Chained Princess",
    best: "November (evening)",
    stars: [
      ["alp", "Alpheratz", "α And", 0.14, 29.09, 2.06, "Arabic, “navel of the horse.” It was once shared with Pegasus."],
      ["del", "δ Andromedae", "δ And", 0.66, 30.86, 3.27, ""],
      ["mir", "Mirach", "β And", 1.16, 35.62, 2.05, "From Arabic, “loins” or “girdle.”"],
      ["alm", "Almach", "γ And", 2.07, 42.33, 2.1, "From Arabic ʿanāq al-arḍ, a desert lynx (caracal)."],
    ],
    lines: [["alp", "del"], ["del", "mir"], ["mir", "alm"]],
    myth:
      "Princess Andromeda was chained to a sea cliff as a sacrifice to the monster Cetus to make up for her mother Cassiopeia’s boast. Perseus, returning from slaying Medusa, rescued and married her. The whole family is in the sky together: Cepheus, Cassiopeia, Andromeda, Perseus, Cetus and Pegasus.",
    science:
      "From a dark site, look two stars up from Mirach and you’ll see a faint smudge: the Andromeda Galaxy (M31), 2.5 million light-years away. The light you see left it before modern humans existed. In 1923 Edwin Hubble measured stars in it and proved that it was a separate galaxy far outside our own.",
  },
  {
    id: "tau",
    name: "Taurus",
    genitive: "Tauri",
    meaning: "The Bull",
    best: "January (evening)",
    stars: [
      ["ald", "Aldebaran", "α Tau", 4.6, 16.51, 0.85, "Arabic al-dabarān, “the follower,” because it follows the Pleiades across the sky."],
      ["eln", "Elnath", "β Tau", 5.44, 28.61, 1.65, "Arabic, “the butting one” (the tip of the horn)."],
      ["zet", "Tianguan", "ζ Tau", 5.63, 21.14, 3.0, "Chinese, “Celestial Gate.”"],
      ["gam", "Prima Hyadum", "γ Tau", 4.33, 15.63, 3.65, "Latin, “first of the Hyades.”"],
      ["eps", "Ain", "ε Tau", 4.48, 19.18, 3.53, "Arabic, “eye.”"],
      ["alc", "Alcyone", "η Tau", 3.79, 24.11, 2.87, "The brightest of the Pleiades, named after one of the Seven Sisters."],
    ],
    lines: [["zet", "ald"], ["ald", "gam"], ["gam", "eps"], ["eps", "eln"]],
    myth:
      "Zeus disguised himself as a magnificent white bull to win the Phoenician princess Europa. When she climbed onto his back he swam across the sea with her to Crete, where she became the mother of King Minos. The continent of Europe is named after her. On the bull’s shoulder ride the Pleiades, seven daughters of the Titan Atlas, whom Orion chases across the sky forever.",
    science:
      "The V of the bull’s face is the Hyades, at about 150 light-years one of the nearest star clusters. Aldebaran only appears to belong to it: it is about half that distance away. Near the southern horn lies the Crab Nebula (M1), the remains of a supernova that Chinese astronomers recorded in 1054 CE. It was bright enough to see in daylight for weeks.",
  },
  {
    id: "cma",
    name: "Canis Major",
    genitive: "Canis Majoris",
    meaning: "The Greater Dog",
    best: "February (evening)",
    stars: [
      ["sir", "Sirius", "α CMa", 6.75, -16.72, -1.46, "Greek seirios, “scorching” or “glowing.” The Dog Star."],
      ["mir", "Mirzam", "β CMa", 6.38, -17.96, 1.98, "Arabic, “the herald,” because it rises just before Sirius."],
      ["wez", "Wezen", "δ CMa", 7.14, -26.39, 1.83, "Arabic, “weight.”"],
      ["adh", "Adhara", "ε CMa", 6.98, -28.97, 1.5, "Arabic, “the virgins.”"],
      ["alu", "Aludra", "η CMa", 7.4, -29.3, 2.45, "Arabic, “the virginity.”"],
    ],
    lines: [["mir", "sir"], ["sir", "wez"], ["wez", "adh"], ["wez", "alu"]],
    myth:
      "Often Orion’s faithful hunting dog, following at his heel. Another story makes it Laelaps, a dog fated to catch whatever it chased. It was set after the Teumessian Fox, which was fated never to be caught. Faced with this paradox, Zeus turned both to stone and set the dog among the stars.",
    science:
      "Sirius is the brightest star in the night sky, only 8.6 light-years away. In Roman times its dawn rising came in the hottest weeks of summer, the diēs caniculārēs or “dog days.” Its tiny companion, Sirius B, was one of the first white dwarfs ever identified: a dead stellar core about the size of Earth but almost as massive as the Sun.",
  },
];

# Ad Astra: Astronomy, Latin & Mythology

*Per aspera ad astra*: "through hardships to the stars."

Ad Astra is an interactive community-education website about the night sky, built around four themes: **astrophysics**, **Latin**, **mythology** and **community outreach**.

## Sections

| Page | What it does |
| --- | --- |
| `index.html` | Home page with an animated starfield and links to each section. |
| `galaxies.html` | **3D Galaxy Explorer**: drag, rotate and zoom procedurally generated galaxies (Milky Way, Andromeda, Whirlpool, Sombrero, M87, Large Magellanic Cloud). You can change the number of spiral arms, the pitch angle, the star count and the time speed, and turn on differential rotation to see the "winding problem." |
| `simulator.html` | **Stellar Motion Simulator (3D)**: a Three.js gravity simulator in real units (AU / years / solar masses; parsecs and kiloparsecs for clusters and galaxies). Scenarios: today's real Solar System with Pluto and Halley's Comet (from JPL elements), Kepler's 2nd law, binary stars, the figure-eight three-body orbit, the real Kepler-16 circumbinary system, Kozai–Lidov cycles (with a live eccentricity/tilt chart), a collapsing 3D star cluster, and a Toomre-style galaxy collision with tidal tails. Launch bodies by clicking the plane and dragging, with a tilt control for inclined orbits. Click any body for its orbital elements and a Kepler's-3rd-law check. Includes a gravity-well view, true-scale toggle and camera follow. Heavy scenarios scale down on phones, and a per-frame time budget slows the simulation rather than freezing slower devices. |
| `constellations.html` | **Myths & Constellations**: a planetarium-style sky map (stereographic projection) of **all 88 IAU constellations**, with ~5,000 real stars to magnitude 6 coloured by temperature, stick figures, official boundaries, the ecliptic and the Milky Way. Click inside any boundary to read its meaning, origin, myth, science highlight, size, best viewing month and the meanings of its brightest stars’ names. You can search and filter (zodiac, ancient vs. modern, north vs. south) and link straight to one constellation, e.g. `constellations.html#Cru`. |
| `tonight.html` | **Sky Tonight**: the real sky for any place and time as an all-sky dome. It uses your location or a city and shows constellations, ~5,000 stars, the Moon (with its phase) and all planets, plus twilight colours, light-pollution and moonlight dimming, and a time-lapse. The night summary gives sunset, darkness and sunrise, moonrise and moonset, and when each planet is visible. Click anything to identify it. Positions are computed in the browser (`js/ephemeris.js`) and agree with PyEphem to a few arcminutes. |
| `learn.html` | **Learn & Latin**: six lessons (from the scale of the universe to the Big Bang), the planets' Latin names and myths, the days of the week, a searchable Latin/Greek glossary, and a 10-question quiz. |
| `community.html` | **Community Sky**: the current Moon phase, constellations in season, a meteor-shower calendar, a personal observing log (saved in the browser, exportable to CSV) and outreach and classroom activity ideas. |

## Running locally

The site is plain HTML, CSS and JavaScript with no build step. The galaxy page uses ES modules, so serve the folder over HTTP instead of opening the files directly:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Publishing

Because the site is fully static, it can be published for free with **GitHub Pages**: Settings → Pages → Deploy from branch → choose the branch and the `/ (root)` folder.

## Project structure

```
css/style.css              Shared theme
js/nav.js                  Shared navigation and footer
js/hero.js                 Home-page starfield
js/galaxy.js               Three.js galaxy renderer (orbits are computed on the GPU)
js/nbody.js                3D N-body engine (adaptive leapfrog, orbital elements, Plummer model)
js/sim-scenarios.js        Simulator scenarios and their initial conditions
js/simulator.js            3D simulator renderer and controls (Three.js)
js/constellations.js       Star map
js/sky-core.js             Shared sky helpers (constellation lookup, star colours, reference curves)
js/ephemeris.js            Sun, Moon and planet positions, sidereal time, alt/az conversion
js/tonight.js              Sky Tonight dome view and night summary
js/learn.js                Glossary and quiz
js/community.js            Moon phase, meteor showers, observing log
js/data/galaxies.js        Galaxy presets and facts
js/data/sky-data.js        Generated: stars, constellation lines and boundaries (do not edit)
js/data/constellation-lore.js  Meanings, origins, myths, science and star-name etymologies for all 88
tools/build_sky_data.py    Regenerates sky-data.js from the d3-celestial data files
vendor/three/              Three.js r160 (MIT licence), bundled so the site works offline
```

## Ideas for next steps

- Add other sky cultures (Chinese, Polynesian, Aboriginal Australian, Lakota…) as alternative constellation sets
- Satellite and ISS passes, and eclipse predictions on Sky Tonight
- An HR-diagram explorer and a stellar life-cycle animation
- Translations, and Latin pronunciation audio for the glossary
- A shared community board for observations and events (this would need a backend)

## Regenerating the sky data

Star positions, constellation lines and boundaries come from [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3-Clause, licence in `js/data/LICENSE-d3-celestial.txt`), which is based on the Hipparcos catalogue and the IAU boundaries.

```bash
npm pack d3-celestial && tar xzf d3-celestial-*.tgz
python3 tools/build_sky_data.py package/data > js/data/sky-data.js
```

## Credits

Three.js © three.js authors (MIT). Sky data © Olaf Frohn, d3-celestial (BSD-3-Clause). Astronomical values are rounded, commonly cited figures intended for education.

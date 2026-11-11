# Ad Astra: Astronomy, Latin & Mythology

*Per aspera ad astra*: "through hardships to the stars."

Ad Astra is an interactive community-education website about the night sky, built around four themes: **astrophysics**, **Latin**, **mythology** and **community outreach**.

## Sections

| Page | What it does |
| --- | --- |
| `index.html` | Home page with an animated starfield and links to each section. |
| `galaxies.html` | **3D Galaxy Explorer**: drag, rotate and zoom procedurally generated galaxies (Milky Way, Andromeda, Whirlpool, Sombrero, M87, Large Magellanic Cloud). You can change the number of spiral arms, the pitch angle, the star count and the time speed, and turn on differential rotation to see the "winding problem." |
| `simulator.html` | **Stellar Motion Simulator**: a 2D N-body gravity sandbox using a leapfrog integrator. Scenarios include the Solar System, Kepler's 2nd law (equal-area wedges), binary stars, the figure-eight three-body orbit, a circumbinary planet and a star cluster. Drag on the canvas to launch new bodies; a dotted line previews the path. |
| `constellations.html` | **Myths & Constellations**: a draggable, zoomable star map showing 12 classical constellations, the ecliptic and the Milky Way. Each constellation has its myth, the science, and the meanings of its star names. Includes a short lesson on Latin genitives in star names. |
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
js/simulator.js            N-body simulator
js/constellations.js       Star map
js/learn.js                Glossary and quiz
js/community.js            Moon phase, meteor showers, observing log
js/data/galaxies.js        Galaxy presets and facts
js/data/constellations.js  Star positions (J2000), myths, etymologies
vendor/three/              Three.js r160 (MIT licence), bundled so the site works offline
```

## Ideas for next steps

- Add more constellations (all 88), including non-Greco-Roman sky traditions
- A "sky tonight" view using the visitor's location and time
- An HR-diagram explorer and a stellar life-cycle animation
- Translations, and Latin pronunciation audio for the glossary
- A shared community board for observations and events (this would need a backend)

## Credits

Three.js © three.js authors (MIT). Astronomical values are rounded, commonly cited figures intended for education.

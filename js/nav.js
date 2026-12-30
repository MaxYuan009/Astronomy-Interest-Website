// Shared navigation + footer, injected on every page so they stay consistent.
const PAGES = [
  { href: "index.html", label: "Home" },
  { href: "galaxies.html", label: "Galaxies" },
  { href: "simulator.html", label: "Stellar Motion" },
  { href: "constellations.html", label: "Constellations" },
  { href: "tonight.html", label: "Sky Tonight" },
  { href: "learn.html", label: "Learn & Latin" },
  { href: "community.html", label: "Community" },
  { href: "forum.html", label: "Star Forum" },
];

function currentPage() {
  const file = location.pathname.split("/").pop();
  return file === "" ? "index.html" : file;
}

function buildNav() {
  const nav = document.createElement("nav");
  nav.className = "site-nav";
  const here = currentPage();
  nav.innerHTML = `
    <a class="brand" href="index.html">AD <span>ASTRA</span></a>
    <button class="nav-toggle" aria-label="Toggle menu" aria-expanded="false">☰</button>
    <ul class="nav-links">
      ${PAGES.map(
        (p) =>
          `<li><a href="${p.href}" class="${p.href === here ? "active" : ""}">${p.label}</a></li>`
      ).join("")}
    </ul>`;
  document.body.prepend(nav);

  const toggle = nav.querySelector(".nav-toggle");
  const links = nav.querySelector(".nav-links");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
}

function buildFooter() {
  if (document.body.dataset.noFooter !== undefined) return;
  const footer = document.createElement("footer");
  footer.innerHTML = `
    <div class="container">
      <p class="latin">Per aspera ad astra — “Through hardships to the stars.”</p>
      <p>Ad Astra is a community astronomy-education project bringing together astrophysics, Latin and mythology.</p>
    </div>`;
  document.body.append(footer);
}

buildNav();
buildFooter();

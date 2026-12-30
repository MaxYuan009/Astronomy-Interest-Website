// Star Forum: class and public galleries of kids' creations, with stars, kind preset comments, reports and remixes.
import { getForum, ForumError } from "./forum/api.js";
import { PHRASES, REPORT_REASONS } from "./forum/words.js";
import { drawCreation, drawConstellation, drawSystem, esc, KIND_LABEL } from "./forum/render.js";
import { createGalaxyViewer } from "./galaxy-core.js";

const $ = (id) => document.getElementById(id);
const forum = getForum();
let me = null;
let tab = location.hash === "#mine" ? "mine" : location.hash === "#public" ? "public" : "class";
let kindFilter = "", sort = "new", classFilter = "";
let myStars = new Set();

// ---------------------------------------------------------------- account box
async function renderAccount() {
  me = await forum.me();
  const box = $("account");
  if (!me) {
    box.innerHTML = `
      <h3 style="margin-top:0">Join your class</h3>
      <p style="font-size:0.88rem">Your teacher will give you a class code. You’ll get a secret star name, and no email or real name is needed.</p>
      <div class="coord-row"><input type="text" id="joinCode" maxlength="8" placeholder="Class code, e.g. ABC234" autocomplete="off" /><button class="btn primary" id="joinBtn">Join</button></div>
      <details style="margin-top:0.8rem"><summary style="cursor:pointer;color:var(--blue)">I already have a star name</summary>
        <label class="control" for="loginCode">Class code</label><input type="text" id="loginCode" autocomplete="off" />
        <label class="control" for="loginName">Star name</label><input type="text" id="loginName" placeholder="e.g. Brave Comet 42" autocomplete="off" />
        <label class="control" for="loginSecret">Secret words</label><input type="text" id="loginSecret" placeholder="e.g. ruby-orbit-falcon-17" autocomplete="off" />
        <button class="btn primary" id="loginBtn" style="margin-top:0.6rem">Sign in</button>
      </details>
      <p style="font-size:0.8rem;margin-top:0.8rem">Teacher or parent? <a href="teacher.html">Sign in here</a>.</p>
      <p id="accountMsg" style="font-size:0.85rem"></p>`;
    $("joinBtn").onclick = join;
    $("loginBtn").onclick = login;
  } else {
    const roleText = me.role === "student" ? esc(me.className || "your class") : me.role === "teacher_pending" ? "teacher (waiting for approval)" : me.role;
    box.innerHTML = `
      <p style="margin:0">Signed in as <b style="color:var(--gold)">${esc(me.displayName)}</b><br><small>${roleText}</small></p>
      <div class="btn-row" style="margin-top:0.6rem">
        <a class="btn primary" href="create.html">✨ New creation</a>
        ${me.role !== "student" ? `<a class="btn" href="teacher.html">Teacher dashboard</a>` : ""}
        <button class="btn" id="signOut">Sign out</button>
      </div>
      ${me.role === "student" ? `<p style="font-size:0.78rem;margin-bottom:0">Remember your star name, class code and secret words so you can sign in again.</p>` : ""}`;
    $("signOut").onclick = async () => { await forum.signOut(); refreshAll(); };
  }
  if (forum.mode === "demo") renderDemoSwitcher();
}
async function join() {
  const msg = $("accountMsg");
  try {
    const r = await forum.joinClass($("joinCode").value);
    showSecret(r);
    refreshAll();
  } catch (e) { msg.innerHTML = `<span style="color:var(--rose)">${esc(e.message)}</span>`; }
}
async function login() {
  const msg = $("accountMsg");
  try {
    await forum.studentLogin($("loginCode").value, $("loginName").value, $("loginSecret").value);
    refreshAll();
  } catch (e) { msg.innerHTML = `<span style="color:var(--rose)">${esc(e.message)}</span>`; }
}
function showSecret(r) {
  openModal(`
    <h2>Welcome to ${esc(r.className)}! 🌟</h2>
    <p>Your star name is</p><div class="secret-box">${esc(r.starName)}</div>
    <p>and your secret words are</p><div class="secret-box">${esc(r.secret)}</div>
    <div class="callout"><b>Write these down now</b> (with your class code) and keep them somewhere safe, like the back of your notebook. You need them to sign in on another computer. Never share your secret words with anyone except your teacher or parent.</div>
    <label class="check"><input type="checkbox" id="wroteIt" /> I’ve written them down</label>
    <button class="btn primary" id="closeSecret" disabled style="margin-top:0.6rem">Let’s go!</button>`, { locked: true });
  $("wroteIt").onchange = () => ($("closeSecret").disabled = !$("wroteIt").checked);
  $("closeSecret").onclick = closeModal;
}

async function renderDemoSwitcher() {
  const box = $("demoBox");
  box.hidden = false;
  const accounts = await forum.demoAccounts();
  box.innerHTML = `
    <b>Demo mode.</b> The forum isn’t connected to a server yet, so everything stays in this browser. Try it as different people:
    <ol style="margin:0.4rem 0;padding-left:1.2rem;font-size:0.85rem">
      <li><a href="teacher.html">Make a teacher account</a> (in the demo, the first one is also the site admin) and create a class.</li>
      <li>Sign out, then join with the class code as a student and make something in the <a href="create.html">Creator Studio</a>.</li>
      <li>Switch back to the teacher to approve it.</li>
    </ol>
    ${accounts.length ? `<label class="control" for="demoSwitch">Switch to</label><select id="demoSwitch"><option value="">Choose an account…</option>${accounts.map((a) => `<option value="${a.id}">${esc(a.label)}</option>`).join("")}</select>` : ""}
    <button class="btn" id="demoReset" style="margin-top:0.5rem;font-size:0.78rem">Reset demo</button>`;
  if ($("demoSwitch")) $("demoSwitch").onchange = async (e) => { if (e.target.value) { await forum.demoSwitch(e.target.value); refreshAll(); } };
  $("demoReset").onclick = async () => { if (confirm("Delete all demo accounts and creations on this device?")) { await forum.resetDemo(); refreshAll(); } };
}

// ---------------------------------------------------------------- gallery
async function renderGallery() {
  document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll("[data-kindf]").forEach((b) => b.classList.toggle("active", b.dataset.kindf === kindFilter));
  const grid = $("gallery"), empty = $("empty");
  grid.innerHTML = "";
  if (tab !== "public" && !me) { empty.innerHTML = "Join your class to see your classmates’ creations."; empty.hidden = false; return; }
  // teachers (and the admin) see every class they look after, with a picker to narrow it to one class
  const adult = me && me.role !== "student";
  const picker = $("classFilter");
  let teacherClasses = [];
  if (adult && tab === "class") {
    teacherClasses = await forum.myClasses().catch(() => []);
    picker.innerHTML = `<option value="">All my classes</option>` + teacherClasses.map((k) => `<option value="${esc(k.id)}">${esc(k.name)}</option>`).join("");
    if (![...picker.options].some((o) => o.value === classFilter)) classFilter = "";
    picker.value = classFilter;
  }
  picker.hidden = !(adult && tab === "class" && teacherClasses.length > 1);
  let items = [];
  try { items = await forum.list({ scope: tab, kind: kindFilter, sort, classId: classFilter }); } catch (e) { empty.textContent = e.message; empty.hidden = false; return; }
  myStars = me ? await forum.myStars() : new Set();
  empty.hidden = items.length > 0;
  empty.innerHTML = tab === "mine" ? `You haven’t shared anything yet. <a href="create.html">Make your first creation!</a>`
    : tab === "public" ? "No creations in the public gallery yet."
    : adult && me.role === "teacher_pending" ? "Your teacher account is waiting for approval."
    : adult && !teacherClasses.length && me.role !== "admin" ? `You haven’t created a class yet. <a href="teacher.html">Create one in the Teacher dashboard</a>.`
    : adult ? `No approved creations in ${classFilter ? "this class" : "your classes"} yet. Creations appear here after you approve them in the <a href="teacher.html">Teacher dashboard</a>.`
    : "No approved creations in your class yet. Be the first!";
  for (const c of items) {
    const card = document.createElement("button");
    card.className = "card creation-card";
    card.innerHTML = `<canvas></canvas><div class="meta"><h3>${esc(c.title)}</h3>
      <small>${KIND_LABEL[c.kind]}${c.latin ? ` · <span class="latin">${esc(c.latin)}</span>` : ""}</small><br>
      <small>${tab === "mine" ? statusBadge(c) : `by ${esc(c.authorName)}`} · ⭐ ${c.starCount}</small>${adult && tab === "class" && c.className ? `<br><small>${esc(c.className)}</small>` : ""}</div>`;
    card.onclick = () => openCreation(c);
    grid.append(card);
    requestAnimationFrame(() => drawCreation(card.querySelector("canvas"), c, 3));
  }
}
function statusBadge(c) {
  const label = { pending: "waiting for teacher", approved: "shared with class", rejected: "needs changes", hidden: "being re-checked" }[c.status];
  return `<span class="status ${c.status}">${label}</span>${c.publicStatus === "approved" ? `<span class="status approved">public</span>` : c.publicStatus === "pending" ? `<span class="status pending">public: waiting</span>` : ""}`;
}

// ---------------------------------------------------------------- detail view
let viewer = null, sysAnim = null;
async function openCreation(c) {
  const mine = me && c.authorId === me.id || tab === "mine";
  const comments = c.status === "approved" ? await forum.comments(c.id).catch(() => []) : [];
  const starred = myStars.has(c.id);
  openModal(`
    <div class="modal-grid">
      <div><div class="modal-view" id="mView"></div>
        ${c.kind === "system" ? `<button class="btn" id="mOpen3d" style="margin-top:0.6rem">Open in 3D simulator ↗</button>` : ""}</div>
      <div>
        <h2 style="margin-bottom:0.2rem">${esc(c.title)}</h2>
        <p style="margin-top:0">${KIND_LABEL[c.kind]}${c.latin ? ` · <span class="latin">${esc(c.latin)}</span>` : ""} · by ${esc(c.authorName || me?.displayName || "")}</p>
        ${mine ? `<p>${statusBadge(c)}</p>${c.reviewNote ? `<p class="callout">Note from your teacher: ${esc(c.reviewNote)}</p>` : ""}` : ""}
        ${c.myth ? `<h3 style="color:var(--gold)">The myth</h3><p class="myth-text">${esc(c.myth)}</p>` : ""}
        ${c.status === "approved" && me ? `
          <div class="btn-row"><button class="btn ${starred ? "active" : ""}" id="mStar">⭐ ${starred ? "Starred" : "Give a star"} (${c.starCount})</button>
          <a class="btn" href="create.html?remix=${encodeURIComponent(c.id)}">🔁 Remix</a></div>
          <h3 style="color:var(--gold)">Say something kind</h3>
          <div class="btn-row">${PHRASES.map((p, i) => `<button class="btn phrase-btn" data-phrase="${i}">${esc(p)}</button>`).join("")}</div>` : ""}
        <ul class="fact-list" id="mComments">${comments.map((x) => `<li><b>${esc(x.authorName)}:</b> ${esc(PHRASES[x.phrase] || "")}</li>`).join("")}</ul>
        <div class="btn-row" style="margin-top:0.8rem">
          ${mine && c.status === "approved" && c.publicStatus !== "approved" && c.publicStatus !== "pending" ? `<button class="btn" id="mPublic">🌍 Ask to share with everyone</button>` : ""}
          ${mine ? `<button class="btn" id="mDelete">Delete</button>` : ""}
          ${!mine && me && c.status === "approved" ? `<button class="btn" id="mReport">🚩 Report</button>` : ""}
        </div>
        <p id="mMsg" style="font-size:0.85rem"></p>
      </div>
    </div>`);
  const view = $("mView");
  if (c.kind === "galaxy") { viewer = createGalaxyViewer(view, { stars: 30000 }); viewer.show({ ...c.data, seed: c.title }); }
  else {
    const canvas = document.createElement("canvas");
    view.append(canvas);
    if (c.kind === "constellation") requestAnimationFrame(() => drawConstellation(canvas, c));
    else {
      let t = 0, last = performance.now();
      const amax = Math.max(...c.data.planets.map((p) => p.a));
      (function anim(now) {
        t += Math.min(0.1, (now - last) / 1000) * Math.max(0.2, Math.sqrt(amax ** 3 / c.data.starMass) / 10);
        last = now;
        drawSystem(canvas, c, t);
        sysAnim = requestAnimationFrame(anim);
      })(last);
    }
  }
  const msg = (t, bad) => ($("mMsg").innerHTML = bad ? `<span style="color:var(--rose)">${esc(t)}</span>` : esc(t));
  const act = async (fn, ok) => { try { await fn(); if (ok) msg(ok); } catch (e) { msg(e.message, true); } };
  if ($("mOpen3d")) $("mOpen3d").onclick = () => { try { localStorage.setItem("adastra.customSystem", JSON.stringify({ title: c.title, data: c.data })); } catch { /* ignore */ } window.open("simulator.html?custom=1", "_blank"); };
  if ($("mStar")) $("mStar").onclick = () => act(async () => { await forum.star(c.id, !starred); closeModal(); await renderGallery(); const fresh = await forum.get(c.id); if (fresh) openCreation({ ...fresh, reviewNote: c.reviewNote }); });
  document.querySelectorAll("[data-phrase]").forEach((b) => (b.onclick = () => act(async () => {
    await forum.comment(c.id, Number(b.dataset.phrase));
    $("mComments").innerHTML = (await forum.comments(c.id)).map((x) => `<li><b>${esc(x.authorName)}:</b> ${esc(PHRASES[x.phrase] || "")}</li>`).join("");
  })));
  if ($("mPublic")) $("mPublic").onclick = () => act(async () => { await forum.requestPublic(c.id); $("mPublic").remove(); }, "Sent! The site’s grown-up moderator will check it before it appears in the public gallery.");
  if ($("mDelete")) $("mDelete").onclick = () => { if (confirm("Delete this creation? This can’t be undone.")) act(async () => { await forum.remove(c.id); closeModal(); renderGallery(); }); };
  if ($("mReport")) $("mReport").onclick = () => {
    $("mMsg").innerHTML = `What’s wrong? ${Object.entries(REPORT_REASONS).map(([k, v]) => `<button class="btn phrase-btn" data-reason="${k}">${esc(v)}</button>`).join(" ")}`;
    document.querySelectorAll("[data-reason]").forEach((b) => (b.onclick = () => act(() => forum.report(c.id, b.dataset.reason), "Thank you for telling us. A teacher will take a look. If something online ever upsets you, tell a grown-up you trust.")));
  };
}

// ---------------------------------------------------------------- modal
function openModal(html, { locked = false } = {}) {
  $("modalBody").innerHTML = html;
  $("modal").hidden = false;
  $("modalClose").hidden = locked;
  $("modal").dataset.locked = locked ? "1" : "";
}
function closeModal() {
  $("modal").hidden = true;
  if (viewer) { viewer.dispose(); viewer = null; }
  if (sysAnim) { cancelAnimationFrame(sysAnim); sysAnim = null; }
  $("modalBody").innerHTML = "";
}
$("modalClose").onclick = closeModal;
$("modal").addEventListener("click", (e) => { if (e.target.id === "modal" && !$("modal").dataset.locked) closeModal(); });
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("modal").hidden && !$("modal").dataset.locked) closeModal(); });

// ---------------------------------------------------------------- controls
document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; history.replaceState(null, "", `#${tab}`); renderGallery(); }));
document.querySelectorAll("[data-kindf]").forEach((b) => (b.onclick = () => { kindFilter = b.dataset.kindf; renderGallery(); }));
$("sort").onchange = () => { sort = $("sort").value; renderGallery(); };
$("classFilter").onchange = () => { classFilter = $("classFilter").value; renderGallery(); };

async function refreshAll() { await renderAccount(); await renderGallery(); }
refreshAll().catch((e) => { $("empty").hidden = false; $("empty").textContent = e instanceof ForumError ? e.message : "The forum couldn’t load. Please try again later."; });

window.__forum = { forum, refreshAll, openCreation };

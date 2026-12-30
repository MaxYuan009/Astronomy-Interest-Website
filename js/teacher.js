// Teacher & admin dashboard: classes and codes, student roster, review queue (with automatic flags and reports),
// and for the site admin: teacher approvals and the public gallery queue.
import { getForum } from "./forum/api.js";
import { REPORT_REASONS } from "./forum/words.js";
import { drawCreation, esc, KIND_LABEL } from "./forum/render.js";

const $ = (id) => document.getElementById(id);
const forum = getForum();
const REJECT_REASONS = [
  "Please remove personal information (names, places or contact details).",
  "Please use kinder words.",
  "This shape isn’t suitable. Please try a different design.",
  "Please add more to your myth and try again.",
];

async function render() {
  const me = await forum.me();
  const main = $("main");
  if (forum.mode === "demo") $("demoNote").hidden = false;
  if (!me || me.role === "student") {
    main.innerHTML = `
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
        <div class="card"><h2>Teacher sign in</h2>
          <label class="control" for="inEmail">Email</label><input type="text" id="inEmail" autocomplete="username" />
          <label class="control" for="inPass">Password</label><input type="password" id="inPass" autocomplete="current-password" />
          <button class="btn primary" id="signIn" style="margin-top:0.7rem">Sign in</button></div>
        <div class="card"><h2>New teacher account</h2>
          <p style="font-size:0.85rem">For teachers, parents and club leaders. ${forum.mode === "demo" ? "In demo mode the first account is approved automatically and is also the site admin." : "The site admin approves new accounts before you can create a class."}</p>
          <label class="control" for="upName">Name students will see (e.g. Ms Rivera)</label><input type="text" id="upName" maxlength="60" />
          <label class="control" for="upEmail">Email</label><input type="text" id="upEmail" autocomplete="username" />
          <label class="control" for="upPass">Password (at least 8 characters)</label><input type="password" id="upPass" autocomplete="new-password" />
          <label class="check"><input type="checkbox" id="upAdult" /> I’m an adult (18+) and will supervise the students I invite.</label>
          <button class="btn primary" id="signUp" style="margin-top:0.7rem">Create account</button></div>
      </div>
      <p id="msg"></p>`;
    $("signIn").onclick = () => act(() => forum.teacherSignIn($("inEmail").value.trim(), $("inPass").value));
    $("signUp").onclick = () => {
      if (!$("upAdult").checked) return say("Please confirm you’re an adult.", true);
      if ($("upPass").value.length < 8) return say("Please choose a password of at least 8 characters.", true);
      act(() => forum.teacherSignUp($("upEmail").value.trim(), $("upPass").value, $("upName").value.trim()), forum.mode === "demo" ? "" : "Check your email to confirm your address. The site admin will then approve your account.");
    };
    return;
  }
  if (me.role === "teacher_pending") {
    main.innerHTML = `<div class="card"><h2>Hello ${esc(me.displayName)}!</h2><p>Your teacher account is waiting for the site admin to approve it. Please check back soon.</p><button class="btn" id="out">Sign out</button></div>`;
    $("out").onclick = () => act(() => forum.signOut());
    return;
  }

  main.innerHTML = `
    <div class="forum-bar"><p style="margin:0">Signed in as <b style="color:var(--gold)">${esc(me.displayName)}</b> (${me.role})</p>
      <div class="btn-row"><a class="btn" href="create.html">✨ Creator Studio</a><a class="btn" href="forum.html">Star Forum</a><button class="btn" id="out">Sign out</button></div></div>
    <section><h2>Review queue</h2><div id="queue"></div></section>
    <section><h2>My classes</h2>
      <div class="card"><div class="coord-row"><input type="text" id="newClass" maxlength="60" placeholder="New class name, e.g. Year 6 Star Club" /><button class="btn primary" id="addClass">Create class</button></div></div>
      <div id="classes"></div></section>
    ${me.role === "admin" ? `<section><h2>Site admin</h2><h3>Teachers waiting for approval</h3><div id="teachers"></div><h3 style="margin-top:1.2rem">Requests for the public gallery</h3><div id="publicQueue"></div></section>` : ""}
    <p id="msg"></p>`;
  $("out").onclick = () => act(() => forum.signOut());
  $("addClass").onclick = () => act(async () => { if ($("newClass").value.trim()) await forum.createClass($("newClass").value.trim()); });
  await Promise.all([renderQueue(), renderClasses(), me.role === "admin" ? renderAdmin() : null]);
}

function flagsHtml(c) {
  const flags = (c.flags || []).map((f) => `<div class="flag ${f.level === "urgent" ? "urgent" : ""}">${f.level === "urgent" ? "⚠️ " : "🔎 "}${esc(f.field)}: ${esc(f.why)}${f.match ? ` (“${esc(f.match)}”)` : ""}</div>`).join("");
  const reports = (c.reports || []).length ? `<div class="flag urgent">🚩 Reported by students: ${c.reports.map((r) => esc(REPORT_REASONS[r] || r)).join("; ")}</div>` : "";
  return flags + reports || `<div class="flag" style="background:rgba(95,211,141,0.1);border-color:#5fd38d">✓ No automatic flags</div>`;
}

async function renderQueue() {
  const items = await forum.reviewQueue();
  const box = $("queue");
  if (!items.length) { box.innerHTML = `<p class="callout">Nothing to review right now. 🎉</p>`; return; }
  box.innerHTML = "";
  for (const c of items) {
    const card = document.createElement("div");
    card.className = "card review-card";
    card.style.marginBottom = "1rem";
    card.innerHTML = `<canvas></canvas><div>
      <h3 style="margin-bottom:0.2rem">${esc(c.title)} ${c.status === "hidden" ? `<span class="status hidden">hidden after reports</span>` : ""}</h3>
      <small>${KIND_LABEL[c.kind]} by <b>${esc(c.authorName)}</b> · ${esc(c.className || "")} · ${new Date(c.createdAt).toLocaleString()}</small>
      ${c.latin ? `<p style="margin:0.3rem 0">Latin name: <span class="latin">${esc(c.latin)}</span></p>` : ""}
      ${c.kind === "system" ? `<p style="margin:0.3rem 0;font-size:0.85rem">Planets: ${c.data.planets.map((p) => esc(p.name)).join(", ")}</p>` : ""}
      ${c.myth ? `<p class="myth-text" style="font-size:0.9rem">${esc(c.myth)}</p>` : `<p><small>(no myth)</small></p>`}
      ${flagsHtml(c)}
      <div class="btn-row" style="margin-top:0.6rem"><button class="btn primary" data-approve>✓ Approve for the class</button>
        <select data-reason style="width:auto">${REJECT_REASONS.map((r) => `<option>${esc(r)}</option>`).join("")}</select>
        <button class="btn" data-reject>Send back with this note</button></div></div>`;
    card.querySelector("[data-approve]").onclick = () => act(() => forum.review(c.id, "approved"));
    card.querySelector("[data-reject]").onclick = () => act(() => forum.review(c.id, "rejected", card.querySelector("[data-reason]").value));
    box.append(card);
    requestAnimationFrame(() => drawCreation(card.querySelector("canvas"), c, 2));
  }
}

async function renderClasses() {
  const classes = await forum.myClasses();
  const box = $("classes");
  if (!classes.length) { box.innerHTML = `<p style="color:var(--muted)">Create a class to get a code for your students.</p>`; return; }
  box.innerHTML = "";
  for (const k of classes) {
    const roster = await forum.roster(k.id);
    const card = document.createElement("div");
    card.className = "card";
    card.style.marginTop = "1rem";
    card.innerHTML = `<div class="forum-bar"><div><h3 style="margin:0">${esc(k.name)}</h3><p style="margin:0.3rem 0">Class code: <span class="class-code">${esc(k.code)}</span></p>
        <small>Students go to the Star Forum, choose “Join your class” and type this code.</small></div>
      <div><label class="check"><input type="checkbox" data-active ${k.active ? "checked" : ""} /> Open (students can join and post)</label>
        <label class="check"><input type="checkbox" data-public ${k.allow_public ? "checked" : ""} /> Students may ask to share in the public gallery</label></div></div>
      <h4 style="margin:1rem 0 0.4rem">Students (${roster.length})</h4>
      <table class="data"><thead><tr><th>Star name</th><th>Posts</th><th>Approved</th><th></th></tr></thead><tbody>
      ${roster.map((s) => `<tr><td>${esc(s.displayName)}</td><td>${s.posts}</td><td>${s.approved}</td><td><button class="btn phrase-btn" data-reset="${s.id}">New secret words</button> <button class="btn phrase-btn" data-remove="${s.id}">Remove</button></td></tr>`).join("") || `<tr><td colspan="4"><small>No students yet.</small></td></tr>`}
      </tbody></table><p data-out style="font-size:0.9rem"></p>
      <h4 style="margin:1rem 0 0.4rem">Shared with the class <span data-shared-count></span></h4>
      <div class="mini-gallery" data-shared><small style="color:var(--muted)">Loading…</small></div>`;
    const sync = () => act(() => forum.updateClass(k.id, card.querySelector("[data-active]").checked, card.querySelector("[data-public]").checked), "Saved.", false);
    card.querySelector("[data-active]").onchange = sync;
    card.querySelector("[data-public]").onchange = sync;
    card.querySelectorAll("[data-reset]").forEach((b) => (b.onclick = async () => {
      try { const r = await forum.manageStudent(b.dataset.reset, "reset"); card.querySelector("[data-out]").innerHTML = `New secret words for ${esc(b.closest("tr").firstChild.textContent)}: <span class="secret-box">${esc(r.secret)}</span> (give these to the student privately)`; }
      catch (e) { say(e.message, true); }
    }));
    card.querySelectorAll("[data-remove]").forEach((b) => (b.onclick = () => {
      if (confirm("Remove this student and delete everything they posted? This can’t be undone.")) act(() => forum.manageStudent(b.dataset.remove, "remove"));
    }));
    box.append(card);
    renderShared(k, card);
  }
}

// Creations already approved for a class: what students see in their class gallery.
async function renderShared(k, card) {
  const holder = card.querySelector("[data-shared]");
  const items = await forum.list({ scope: "class", classId: k.id }).catch(() => []);
  card.querySelector("[data-shared-count]").textContent = `(${items.length})`;
  if (!items.length) { holder.innerHTML = `<small style="color:var(--muted)">Nothing yet. Creations appear here after you approve them.</small>`; return; }
  holder.innerHTML = "";
  for (const c of items) {
    const tile = document.createElement("div");
    tile.className = "mini-tile";
    tile.innerHTML = `<canvas></canvas><div><b>${esc(c.title)}</b><br><small>${KIND_LABEL[c.kind]} by ${esc(c.authorName)} · ⭐ ${c.starCount}${c.publicStatus === "approved" ? " · public" : ""}</small><br>
      <a class="btn phrase-btn" href="forum.html#class">View in forum</a> <button class="btn phrase-btn" data-takedown>Take down</button></div>`;
    tile.querySelector("[data-takedown]").onclick = () => {
      if (confirm(`Take “${c.title}” down? It will go back to ${c.authorName} with a note, and your class won’t see it any more.`)) {
        act(() => forum.review(c.id, "rejected", "Taken down by your teacher. Ask them if you’d like to change it and share it again."));
      }
    };
    holder.append(tile);
    requestAnimationFrame(() => drawCreation(tile.querySelector("canvas"), c, 2));
  }
}

async function renderAdmin() {
  const teachers = await forum.pendingTeachers();
  $("teachers").innerHTML = teachers.length ? teachers.map((t) => `<div class="card" style="margin-top:0.6rem"><b>${esc(t.displayName)}</b> · ${esc(t.email || "")}
    <button class="btn primary phrase-btn" data-approve-teacher="${t.id}">Approve</button></div>`).join("") : `<p style="color:var(--muted)">None.</p>`;
  document.querySelectorAll("[data-approve-teacher]").forEach((b) => (b.onclick = () => act(() => forum.setTeacher(b.dataset.approveTeacher, true))));
  const items = await forum.publicQueue();
  const box = $("publicQueue");
  box.innerHTML = items.length ? "" : `<p style="color:var(--muted)">None.</p>`;
  for (const c of items) {
    const card = document.createElement("div");
    card.className = "card review-card";
    card.style.marginTop = "0.8rem";
    card.innerHTML = `<canvas></canvas><div><h3 style="margin:0">${esc(c.title)}</h3><small>${KIND_LABEL[c.kind]} by ${esc(c.authorName)} · ${esc(c.className || "")}</small>
      ${c.myth ? `<p class="myth-text" style="font-size:0.9rem">${esc(c.myth)}</p>` : ""}${flagsHtml(c)}
      <div class="btn-row" style="margin-top:0.6rem"><button class="btn primary" data-yes>Show in public gallery</button><button class="btn" data-no>Keep in class only</button></div></div>`;
    card.querySelector("[data-yes]").onclick = () => act(() => forum.reviewPublic(c.id, "approved"));
    card.querySelector("[data-no]").onclick = () => act(() => forum.reviewPublic(c.id, "rejected"));
    box.append(card);
    requestAnimationFrame(() => drawCreation(card.querySelector("canvas"), c, 2));
  }
}

function say(t, bad) { const m = $("msg"); if (m) m.innerHTML = bad ? `<span style="color:var(--rose)">${esc(t)}</span>` : esc(t); }
async function act(fn, ok = "", rerender = true) {
  try { await fn(); if (rerender) await render(); if (ok) say(ok); } catch (e) { say(e.message, true); }
}
render();
window.__teacher = { forum, render };

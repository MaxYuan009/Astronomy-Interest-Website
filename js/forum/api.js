// Star Forum data layer with two interchangeable backends:
//   • SupabaseForum — the real, shared forum (needs js/forum/config.js filled in; see supabase/README.md)
//   • DemoForum     — runs entirely in this browser so teachers and kids can try the whole flow before setup.
// Both run the same safety checks (js/safety) and expose the same methods.
import { FORUM_CONFIG } from "./config.js";
import { moderateCreation } from "../safety/index.js";
import { makeSecretWords, makeStarName, normaliseCode, normaliseSecret } from "./words.js";

export class ForumError extends Error {
  constructor(message, blocked = []) { super(message); this.blocked = blocked; }
}

const toCreation = (r) => ({
  id: r.id, kind: r.kind, title: r.title, latin: r.latin || "", myth: r.myth || "", data: r.data,
  authorName: r.author_name ?? r.authorName ?? "", authorId: r.author_id ?? r.authorId, classId: r.class_id ?? r.classId,
  className: r.class_name ?? r.className, status: r.status, publicStatus: r.public_status ?? r.publicStatus ?? "none",
  starCount: r.star_count ?? r.starCount ?? 0, createdAt: r.created_at ?? r.createdAt, remixOf: r.remix_of ?? r.remixOf ?? null,
  reviewNote: r.review_note ?? r.reviewNote ?? null, flags: r.auto_flags ?? r.flags ?? [], reports: r.reports ?? [], reportCount: r.report_count ?? r.reportCount ?? 0,
});

// =====================================================================================================
class SupabaseForum {
  mode = "supabase";
  constructor({ supabaseUrl, supabaseAnonKey }) {
    if (!window.supabase) throw new Error("vendor/supabase/supabase.js must be loaded first");
    this.sb = window.supabase.createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: true, storageKey: "adastra.forum.auth" } });
    this._me = undefined;
  }
  async fn(name, body) {
    const { data, error } = await this.sb.functions.invoke(name, { body });
    if (error) {
      let msg = "Something went wrong. Please try again.", blocked = [];
      try { const j = await error.context.json(); msg = j.error || msg; blocked = j.blocked || []; } catch { /* network error */ }
      throw new ForumError(msg, blocked);
    }
    return data;
  }
  check({ data, error }) { if (error) throw new ForumError(error.message); return data; }

  async me(force = false) {
    if (this._me !== undefined && !force) return this._me;
    const { data: { session } } = await this.sb.auth.getSession();
    if (!session) return (this._me = null);
    const { data: p } = await this.sb.from("profiles").select("id, role, display_name, class_id").eq("id", session.user.id).maybeSingle();
    if (!p) return (this._me = null);
    let className = null;
    if (p.class_id) className = (await this.sb.from("classes").select("name").eq("id", p.class_id).maybeSingle()).data?.name ?? null;
    return (this._me = { id: p.id, role: p.role, displayName: p.display_name, classId: p.class_id, className });
  }
  async joinClass(code) {
    const r = await this.fn("join-class", { code });
    await this.check(await this.sb.auth.signInWithPassword({ email: r.email, password: r.secret }));
    this._me = undefined;
    return { starName: r.starName, secret: r.secret, className: r.className };
  }
  async studentLogin(code, starName, secret) {
    const r = await this.fn("student-login", { code, starName });
    const { error } = await this.sb.auth.signInWithPassword({ email: r.email, password: normaliseSecret(secret) });
    if (error) throw new ForumError("Those secret words didn’t match. Check them, or ask your teacher to reset them.");
    this._me = undefined;
  }
  async teacherSignUp(email, password, displayName) {
    // the confirmation email links back to the teacher dashboard (allowed in Supabase's redirect URL list)
    const emailRedirectTo = new URL("teacher.html", location.href).href;
    this.check(await this.sb.auth.signUp({ email, password, options: { data: { display_name: displayName }, emailRedirectTo } }));
    this._me = undefined;
  }
  async teacherSignIn(email, password) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new ForumError("Email or password not recognised.");
    this._me = undefined;
  }
  async signOut() { await this.sb.auth.signOut(); this._me = null; }

  // scope "class": a student's own class; for teachers, the classes they teach (or one of them, with classId);
  // for the site admin, every class.
  async list({ scope = "class", kind = "", sort = "new", classId = "" } = {}) {
    if (scope === "mine") return (this.check(await this.sb.rpc("my_creations")) || []).map(toCreation).filter((c) => !kind || c.kind === kind);
    const me = await this.me();
    let q = this.sb.from("creations").select("id, author_id, author_name, class_id, kind, title, latin, myth, data, remix_of, status, public_status, star_count, created_at").eq("status", "approved");
    let names = {};
    if (scope === "public") q = q.eq("public_status", "approved");
    else if (me?.role === "student") q = q.eq("class_id", me.classId);
    else if (me?.role === "teacher" || me?.role === "admin") {
      const classes = me.role === "admin" ? this.check(await this.sb.from("classes").select("id, name")) || [] : await this.myClasses();
      names = Object.fromEntries(classes.map((k) => [k.id, k.name]));
      const ids = classId ? [classId].filter((id) => id in names) : Object.keys(names);
      if (!ids.length) return [];
      q = q.in("class_id", ids);
    } else return [];
    if (kind) q = q.eq("kind", kind);
    q = q.order(sort === "stars" ? "star_count" : "created_at", { ascending: false }).limit(60);
    return (this.check(await q) || []).map((r) => toCreation({ ...r, class_name: names[r.class_id] }));
  }
  async get(id) {
    const r = this.check(await this.sb.from("creations").select("id, author_id, author_name, class_id, kind, title, latin, myth, data, remix_of, status, public_status, star_count, created_at").eq("id", id).maybeSingle());
    return r ? toCreation(r) : null;
  }
  async submit(creation, { classId } = {}) {
    const local = moderateCreation(creation);
    if (!local.ok) throw new ForumError("Please fix a few things first.", local.blocked);
    return this.fn("submit-creation", { creation: local.value, classId });
  }
  async remove(id) { this.check(await this.sb.from("creations").delete().eq("id", id)); }
  async requestPublic(id) { this.check(await this.sb.rpc("request_public", { p_creation: id })); }
  async myStars() {
    const me = await this.me();
    if (!me) return new Set();
    return new Set((this.check(await this.sb.from("reactions").select("creation_id").eq("user_id", me.id)) || []).map((r) => r.creation_id));
  }
  async star(id, on) {
    const me = await this.me();
    if (on) this.check(await this.sb.from("reactions").insert({ creation_id: id, user_id: me.id }));
    else this.check(await this.sb.from("reactions").delete().eq("creation_id", id).eq("user_id", me.id));
  }
  async comments(id) {
    return (this.check(await this.sb.from("comments").select("author_name, phrase, created_at").eq("creation_id", id).order("created_at")) || [])
      .map((c) => ({ authorName: c.author_name, phrase: c.phrase, createdAt: c.created_at }));
  }
  async comment(id, phrase) { this.check(await this.sb.rpc("add_comment", { p_creation: id, p_phrase: phrase })); }
  async report(id, reason) { this.check(await this.sb.rpc("report_creation", { p_creation: id, p_reason: reason })); }

  // teachers
  async myClasses() { const me = await this.me(); return this.check(await this.sb.from("classes").select("*").eq("teacher_id", me.id).order("created_at")) || []; }
  async createClass(name) { return this.check(await this.sb.rpc("create_class", { p_name: name })); }
  async updateClass(id, active, allowPublic) { this.check(await this.sb.rpc("update_class", { p_class: id, p_active: active, p_allow_public: allowPublic })); }
  async roster(classId) { return (this.check(await this.sb.rpc("class_roster", { p_class: classId })) || []).map((r) => ({ id: r.id, displayName: r.display_name, createdAt: r.created_at, posts: Number(r.posts), approved: Number(r.approved) })); }
  async reviewQueue() { return (this.check(await this.sb.rpc("review_queue")) || []).map(toCreation); }
  async review(id, decision, note) { this.check(await this.sb.rpc("review_creation", { p_creation: id, p_decision: decision, p_note: note || null })); }
  async manageStudent(studentId, action) { return this.fn("manage-student", { studentId, action }); }
  // admin
  async publicQueue() { return (this.check(await this.sb.rpc("public_queue")) || []).map(toCreation); }
  async reviewPublic(id, decision) { this.check(await this.sb.rpc("review_public", { p_creation: id, p_decision: decision })); }
  async pendingTeachers() { return (this.check(await this.sb.rpc("pending_teachers")) || []).map((t) => ({ id: t.id, displayName: t.display_name, email: t.email, createdAt: t.created_at })); }
  async setTeacher(id, approve) { this.check(await this.sb.rpc("set_teacher", { p_user: id, p_approve: approve })); }
}

// =====================================================================================================
// Demo mode: the same rules, simulated in localStorage on one device. The first teacher account is also the admin,
// so one person can try every role. Nothing is shared with anyone else.
const DEMO_KEY = "adastra.forumDemo.v1";
class DemoForum {
  mode = "demo";
  load() {
    try { const s = JSON.parse(localStorage.getItem(DEMO_KEY)); if (s && s.users) return s; } catch { /* fall through */ }
    return { users: {}, classes: [], creations: [], reactions: [], comments: [], reports: [], session: null };
  }
  save(s) { try { localStorage.setItem(DEMO_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ } }
  tx(fn) { const s = this.load(); const out = fn(s); this.save(s); return out; }
  uid() { return (crypto.randomUUID && crypto.randomUUID()) || String(Math.random()).slice(2); }
  meSync(s) { const u = s.session && s.users[s.session]; return u || null; }
  visible(s, c, me) {
    return (c.status === "approved" && c.publicStatus === "approved") || (me && (c.authorId === me.id || (c.status === "approved" && c.classId === me.classId) ||
      s.classes.some((k) => k.id === c.classId && k.teacherId === me.id) || me.role === "admin"));
  }
  need(cond, msg) { if (!cond) throw new ForumError(msg); }

  async me() {
    const s = this.load(), u = this.meSync(s);
    if (!u) return null;
    return { id: u.id, role: u.role, displayName: u.displayName, classId: u.classId || null, className: s.classes.find((k) => k.id === u.classId)?.name ?? null };
  }
  async joinClass(code) {
    return this.tx((s) => {
      const k = s.classes.find((x) => x.code === normaliseCode(code) && x.active);
      this.need(k, "That class code didn’t work. Check it with your teacher.");
      let starName;
      do { starName = makeStarName(); } while (Object.values(s.users).some((u) => u.classId === k.id && u.displayName === starName));
      const id = this.uid(), secret = makeSecretWords();
      s.users[id] = { id, role: "student", displayName: starName, classId: k.id, secret };
      s.session = id;
      return { starName, secret, className: k.name };
    });
  }
  async studentLogin(code, starName, secret) {
    this.tx((s) => {
      const k = s.classes.find((x) => x.code === normaliseCode(code) && x.active);
      const u = k && Object.values(s.users).find((x) => x.classId === k.id && x.displayName.toLowerCase() === String(starName).trim().toLowerCase());
      this.need(u, "We couldn’t find that star name in that class.");
      this.need(u.secret === normaliseSecret(secret), "Those secret words didn’t match. Check them, or ask your teacher to reset them.");
      s.session = u.id;
    });
  }
  async teacherSignUp(email, password, displayName) {
    this.tx((s) => {
      this.need(!Object.values(s.users).some((u) => u.email === email), "That email already has an account here.");
      const first = !Object.values(s.users).some((u) => u.role === "admin");
      const id = this.uid();
      // demo only: the first adult is both admin and teacher so the whole flow can be tried on one device
      s.users[id] = { id, role: first ? "admin" : "teacher_pending", displayName: displayName || "Teacher", email, password };
      s.session = id;
    });
  }
  async teacherSignIn(email, password) {
    this.tx((s) => {
      const u = Object.values(s.users).find((x) => x.email === email && x.password === password);
      this.need(u, "Email or password not recognised.");
      s.session = u.id;
    });
  }
  async signOut() { this.tx((s) => { s.session = null; }); }
  async demoAccounts() { const s = this.load(); return Object.values(s.users).map((u) => ({ id: u.id, label: `${u.displayName} (${u.role.replace("_", " ")})` })); }
  async demoSwitch(id) { this.tx((s) => { if (s.users[id]) s.session = id; }); }

  async list({ scope = "class", kind = "", sort = "new", classId = "" } = {}) {
    const s = this.load(), me = this.meSync(s);
    // classes whose gallery this person sees: a student's own; a teacher's own classes; every class for the admin
    const mine = !me ? [] : me.role === "student" ? [me.classId] : me.role === "admin" ? s.classes.map((k) => k.id)
      : me.role === "teacher" ? s.classes.filter((k) => k.teacherId === me.id).map((k) => k.id) : [];
    const allowed = new Set(classId ? mine.filter((id) => id === classId) : mine);
    let rows = s.creations.filter((c) => {
      if (kind && c.kind !== kind) return false;
      if (scope === "mine") return me && c.authorId === me.id;
      if (scope === "public") return c.status === "approved" && c.publicStatus === "approved";
      return c.status === "approved" && allowed.has(c.classId);
    });
    rows = rows.sort((a, b) => (sort === "stars" ? b.starCount - a.starCount : 0) || b.createdAt.localeCompare(a.createdAt));
    const className = (id) => s.classes.find((k) => k.id === id)?.name;
    return rows.map((c) => toCreation(scope === "mine" ? { ...c, className: className(c.classId) } : { ...c, reviewNote: null, flags: [], className: className(c.classId) }));
  }
  async get(id) { const s = this.load(), c = s.creations.find((x) => x.id === id); return c && this.visible(s, c, this.meSync(s)) ? toCreation({ ...c, flags: [] }) : null; }
  async submit(creation, { classId } = {}) {
    const r = moderateCreation(creation);
    if (!r.ok) throw new ForumError("Please fix a few things first.", r.blocked);
    return this.tx((s) => {
      const me = this.meSync(s);
      this.need(me && ["student", "teacher", "admin"].includes(me.role), "Please sign in first.");
      const cls = me.role === "student" ? me.classId : s.classes.find((k) => k.id === classId && k.teacherId === me.id)?.id;
      this.need(cls, "Choose one of your classes to post to.");
      this.need(s.creations.filter((c) => c.authorId === me.id && c.status === "pending").length < 10, "You have 10 creations waiting for your teacher.");
      const id = this.uid();
      s.creations.push({ id, ...r.value, authorId: me.id, authorName: me.displayName, classId: cls, status: "pending", publicStatus: "none", flags: r.flags, starCount: 0, reportCount: 0, createdAt: new Date().toISOString(), reviewNote: null });
      return { id, status: "pending" };
    });
  }
  async remove(id) { this.tx((s) => { const me = this.meSync(s); s.creations = s.creations.filter((c) => !(c.id === id && me && c.authorId === me.id)); }); }
  async requestPublic(id) {
    this.tx((s) => {
      const me = this.meSync(s), c = s.creations.find((x) => x.id === id);
      const k = c && s.classes.find((x) => x.id === c.classId);
      this.need(c && me && c.authorId === me.id && c.status === "approved" && k?.allowPublic, "This creation can’t be shared publicly yet.");
      c.publicStatus = "pending";
    });
  }
  async myStars() { const s = this.load(), me = this.meSync(s); return new Set(me ? s.reactions.filter((r) => r.userId === me.id).map((r) => r.creationId) : []); }
  async star(id, on) {
    this.tx((s) => {
      const me = this.meSync(s), c = s.creations.find((x) => x.id === id);
      this.need(me && c && c.status === "approved" && this.visible(s, c, me), "Please sign in to give stars.");
      const has = s.reactions.some((r) => r.creationId === id && r.userId === me.id);
      if (on && !has) { s.reactions.push({ creationId: id, userId: me.id }); c.starCount++; }
      if (!on && has) { s.reactions = s.reactions.filter((r) => !(r.creationId === id && r.userId === me.id)); c.starCount = Math.max(0, c.starCount - 1); }
    });
  }
  async comments(id) { return this.load().comments.filter((c) => c.creationId === id).map((c) => ({ authorName: c.authorName, phrase: c.phrase, createdAt: c.createdAt })); }
  async comment(id, phrase) {
    this.tx((s) => {
      const me = this.meSync(s), c = s.creations.find((x) => x.id === id);
      this.need(me && c && c.status === "approved" && this.visible(s, c, me), "Please sign in to comment.");
      this.need(Number.isInteger(phrase) && phrase >= 0 && phrase <= 11, "Unknown comment.");
      if (!s.comments.some((x) => x.creationId === id && x.userId === me.id && x.phrase === phrase)) s.comments.push({ creationId: id, userId: me.id, authorName: me.displayName, phrase, createdAt: new Date().toISOString() });
    });
  }
  async report(id, reason) {
    this.tx((s) => {
      const me = this.meSync(s), c = s.creations.find((x) => x.id === id);
      this.need(me && c, "Please sign in to report.");
      if (s.reports.some((r) => r.creationId === id && r.reporterId === me.id)) return;
      s.reports.push({ creationId: id, reporterId: me.id, reason, resolved: false });
      c.reportCount++;
      if (c.reportCount >= 3 && c.status === "approved") c.status = "hidden";
    });
  }
  // teachers
  isTeacher(me) { return me && ["teacher", "admin"].includes(me.role); }
  async myClasses() { const s = this.load(), me = this.meSync(s); return s.classes.filter((k) => me && k.teacherId === me.id).map((k) => ({ ...k, allow_public: k.allowPublic })); }
  async createClass(name) {
    return this.tx((s) => {
      const me = this.meSync(s);
      this.need(this.isTeacher(me), "Only approved teachers can create classes.");
      const A = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      let code;
      do { code = Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join(""); } while (s.classes.some((k) => k.code === code));
      const k = { id: this.uid(), name: String(name).slice(0, 60), code, teacherId: me.id, active: true, allowPublic: true };
      s.classes.push(k);
      return { ...k, allow_public: true };
    });
  }
  async updateClass(id, active, allowPublic) { this.tx((s) => { const me = this.meSync(s), k = s.classes.find((x) => x.id === id && x.teacherId === me?.id); this.need(k, "Not your class."); k.active = active; k.allowPublic = allowPublic; }); }
  async roster(classId) {
    const s = this.load(), me = this.meSync(s);
    if (!s.classes.some((k) => k.id === classId && k.teacherId === me?.id)) return [];
    return Object.values(s.users).filter((u) => u.classId === classId).map((u) => ({ id: u.id, displayName: u.displayName, posts: s.creations.filter((c) => c.authorId === u.id).length, approved: s.creations.filter((c) => c.authorId === u.id && c.status === "approved").length }));
  }
  async reviewQueue() {
    const s = this.load(), me = this.meSync(s);
    return s.creations.filter((c) => (c.status === "pending" || c.status === "hidden" || s.reports.some((r) => r.creationId === c.id && !r.resolved)) &&
      (me?.role === "admin" || s.classes.some((k) => k.id === c.classId && k.teacherId === me?.id)))
      .map((c) => toCreation({ ...c, className: s.classes.find((k) => k.id === c.classId)?.name, reports: s.reports.filter((r) => r.creationId === c.id && !r.resolved).map((r) => r.reason) }));
  }
  async review(id, decision, note) {
    this.tx((s) => {
      const me = this.meSync(s), c = s.creations.find((x) => x.id === id);
      this.need(c && (me?.role === "admin" || s.classes.some((k) => k.id === c.classId && k.teacherId === me?.id)), "Not allowed.");
      c.status = decision; c.reviewNote = note || null;
      if (decision === "rejected") c.publicStatus = "none";
      s.reports.forEach((r) => { if (r.creationId === id) r.resolved = true; });
    });
  }
  async manageStudent(studentId, action) {
    return this.tx((s) => {
      const me = this.meSync(s), u = s.users[studentId];
      this.need(u && u.role === "student" && (me?.role === "admin" || s.classes.some((k) => k.id === u.classId && k.teacherId === me?.id)), "Not allowed.");
      if (action === "reset") { u.secret = makeSecretWords(); return { secret: u.secret }; }
      delete s.users[studentId];
      s.creations = s.creations.filter((c) => c.authorId !== studentId);
      return { removed: true };
    });
  }
  // admin
  async publicQueue() { const s = this.load(), me = this.meSync(s); return me?.role === "admin" ? s.creations.filter((c) => c.publicStatus === "pending" && c.status === "approved").map((c) => toCreation({ ...c, className: s.classes.find((k) => k.id === c.classId)?.name })) : []; }
  async reviewPublic(id, decision) { this.tx((s) => { this.need(this.meSync(s)?.role === "admin", "Admins only."); const c = s.creations.find((x) => x.id === id); if (c) c.publicStatus = decision; }); }
  async pendingTeachers() { const s = this.load(); return this.meSync(s)?.role === "admin" ? Object.values(s.users).filter((u) => u.role === "teacher_pending").map((u) => ({ id: u.id, displayName: u.displayName, email: u.email })) : []; }
  async setTeacher(id, approve) { this.tx((s) => { this.need(this.meSync(s)?.role === "admin", "Admins only."); if (s.users[id]) s.users[id].role = approve ? "teacher" : "teacher_pending"; }); }
  async resetDemo() { localStorage.removeItem(DEMO_KEY); }
}

let instance = null;
export function getForum() {
  if (!instance) instance = FORUM_CONFIG.supabaseUrl && FORUM_CONFIG.supabaseAnonKey ? new SupabaseForum(FORUM_CONFIG) : new DemoForum();
  return instance;
}

// Drafts saved only on this device (work in progress, or creations made without an account)
const DRAFT_KEY = "adastra.drafts.v1";
export const drafts = {
  all() { try { return JSON.parse(localStorage.getItem(DRAFT_KEY)) || []; } catch { return []; } },
  save(d) {
    const list = drafts.all().filter((x) => x.localId !== d.localId);
    list.unshift({ ...d, savedAt: new Date().toISOString() });
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(list.slice(0, 50))); } catch { /* storage unavailable */ }
  },
  get(id) { return drafts.all().find((x) => x.localId === id) || null; },
  remove(id) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts.all().filter((x) => x.localId !== id))); } catch { /* ignore */ } },
};

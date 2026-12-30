// Runs the Star Forum migration in PGlite (Postgres compiled to WebAssembly) with a stand-in for Supabase's auth
// schema, then checks the row-level security rules and review flow from each role's point of view.
// Run with: npm install && npm test
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PGlite } from "@electric-sql/pglite";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const migDir = path.join(root, "supabase/migrations");
const migrations = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort().map((f) => fs.readFileSync(path.join(migDir, f), "utf8"));

const SUPABASE_STUB = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public to anon, authenticated, service_role;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  -- Supabase's default privileges: new tables and functions are granted to these roles (the migration revokes them)
  -- (newer projects don't grant service_role table access by default, so neither does this stand-in)
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

let db;
const ids = {};
const uuid = () => crypto.randomUUID();

// run SQL as a given user (null = anonymous visitor)
async function as(user, sql, params = []) {
  await db.exec("reset role");
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [user ?? ""]);
  await db.exec(user ? "set role authenticated" : "set role anon");
  try { return (await db.query(sql, params)).rows; } finally { await db.exec("reset role"); }
}
const fails = async (p, re) => { try { await p; } catch (e) { if (re) assert.match(e.message, re); return; } assert.fail("expected an error"); };
async function superuser(sql, params = []) { await db.exec("reset role"); return (await db.query(sql, params)).rows; }

test.before(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const m of migrations) await db.exec(m);
  // admin + two teachers sign up through normal auth (trigger makes them teacher_pending)
  for (const who of ["admin", "teacher", "teacher2", "pending"]) {
    ids[who] = uuid();
    await superuser(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [ids[who], `${who}@school.example`, { display_name: `Ms ${who}` }]);
  }
  await superuser(`update public.profiles set role = 'admin' where id = $1`, [ids.admin]);
});

test("teacher sign-ups start as pending and need an admin", async () => {
  const [p] = await superuser(`select role from public.profiles where id = $1`, [ids.teacher]);
  assert.equal(p.role, "teacher_pending");
  await fails(as(ids.teacher, `select public.create_class('Year 6')`), /only approved teachers/);
  await fails(as(ids.teacher, `select public.set_teacher($1, true)`, [ids.teacher]), /admins only/);
  await as(ids.admin, `select public.set_teacher($1, true)`, [ids.teacher]);
  await as(ids.admin, `select public.set_teacher($1, true)`, [ids.teacher2]);
  const pending = await as(ids.admin, `select display_name from public.pending_teachers()`);
  assert.deepEqual(pending.map((r) => r.display_name), ["Ms pending"]);
});

test("teachers create classes with safe 6-character codes", async () => {
  const [c] = await as(ids.teacher, `select * from public.create_class('Star Gazers 6B')`);
  assert.match(c.code, /^[A-HJ-NP-Z2-9]{6}$/);
  ids.classA = c.id;
  const [c2] = await as(ids.teacher2, `select * from public.create_class('Other class')`);
  ids.classB = c2.id;
  // a student-style account can't be created by signing up: app_metadata comes only from the service role
  for (const [who, cls] of [["s1", ids.classA], ["s2", ids.classA], ["s3", ids.classA], ["s4", ids.classA], ["other", ids.classB]]) {
    ids[who] = uuid();
    await superuser(`insert into auth.users (id, email, raw_app_meta_data) values ($1, $2, '{"role":"student"}')`, [ids[who], `${ids[who]}@students.invalid`]);
    await superuser(`insert into public.profiles (id, role, display_name, class_id) values ($1, 'student', $2, $3)`, [ids[who], `Brave Comet ${who}`, cls]);
  }
  const roster = await as(ids.teacher, `select display_name from public.class_roster($1)`, [ids.classA]);
  assert.equal(roster.length, 4);
  assert.equal((await as(ids.teacher2, `select * from public.class_roster($1)`, [ids.classA])).length, 0, "other teachers can't see the roster");
});

test("students can't write creations directly; only the server function can", async () => {
  await fails(as(ids.s1, `insert into public.creations (author_id, author_name, class_id, kind, title, data) values ($1, 'x', $2, 'galaxy', 'Mine', '{}')`, [ids.s1, ids.classA]), /permission denied/);
  const [row] = await superuser(
    `insert into public.creations (author_id, author_name, class_id, kind, title, myth, data, auto_flags)
     values ($1, 'Brave Comet s1', $2, 'constellation', 'The Lantern', 'A story', '{"mode":"free"}', '[{"why":"test flag"}]') returning id`,
    [ids.s1, ids.classA]);
  ids.c1 = row.id;
});

test("pending creations are visible only to the author and their teacher", async () => {
  const see = async (who) => (await as(who, `select id from public.creations where id = $1`, [ids.c1])).length === 1;
  assert.equal(await see(ids.s1), true, "author");
  assert.equal(await see(ids.s2), false, "classmate before approval");
  assert.equal(await see(ids.teacher), true, "teacher");
  assert.equal(await see(ids.teacher2), false, "other teacher");
  assert.equal(await see(null), false, "anonymous");
  const queue = await as(ids.teacher, `select id, auto_flags from public.review_queue()`);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].auto_flags[0].why, "test flag");
  assert.equal((await as(ids.s2, `select * from public.review_queue()`)).length, 0);
});

test("students can't approve or read hidden columns", async () => {
  await fails(as(ids.s1, `select public.review_creation($1, 'approved')`, [ids.c1]), /not allowed/);
  await fails(as(ids.s1, `update public.creations set status = 'approved' where id = $1`, [ids.c1]), /permission denied/);
  await fails(as(ids.s1, `select auto_flags from public.creations where id = $1`, [ids.c1]), /permission denied/);
  await fails(as(null, `select review_note from public.creations`), /permission denied/);
});

test("approval by the teacher shares with the class only", async () => {
  await as(ids.teacher, `select public.review_creation($1, 'approved', 'Lovely myth!')`, [ids.c1]);
  const see = async (who) => (await as(who, `select id from public.creations where id = $1`, [ids.c1])).length === 1;
  assert.equal(await see(ids.s2), true, "classmate");
  assert.equal(await see(ids.other), false, "student in another class");
  assert.equal(await see(null), false, "public, before admin approval");
  const mine = await as(ids.s1, `select review_note from public.my_creations()`);
  assert.equal(mine[0].review_note, "Lovely myth!");
});

test("public sharing needs the author's request and an admin's approval", async () => {
  await fails(as(ids.s2, `select public.request_public($1)`, [ids.c1]), /cannot share/);
  await as(ids.s1, `select public.request_public($1)`, [ids.c1]);
  assert.equal((await as(null, `select id from public.creations`)).length, 0);
  await fails(as(ids.teacher, `select public.review_public($1, 'approved')`, [ids.c1]), /admins only/);
  assert.equal((await as(ids.admin, `select id from public.public_queue()`)).length, 1);
  await as(ids.admin, `select public.review_public($1, 'approved')`, [ids.c1]);
  const pub = await as(null, `select title, author_name from public.creations`);
  assert.deepEqual(pub, [{ title: "The Lantern", author_name: "Brave Comet s1" }]);
  assert.equal((await as(ids.other, `select id from public.creations where id = $1`, [ids.c1])).length, 1, "now visible to everyone");
});

test("stars and preset comments work; comments have no free text", async () => {
  await as(ids.s2, `insert into public.reactions (creation_id, user_id) values ($1, $2)`, [ids.c1, ids.s2]);
  await fails(as(ids.s2, `insert into public.reactions (creation_id, user_id) values ($1, $2)`, [ids.c1, ids.s3]), /row-level security/);
  await as(ids.s2, `select public.add_comment($1, 3::smallint)`, [ids.c1]);
  await fails(as(ids.s2, `select public.add_comment($1, 99::smallint)`, [ids.c1]), /check/);
  await fails(as(ids.s2, `insert into public.comments (creation_id, user_id, author_name, phrase) values ($1, $2, 'x', 1)`, [ids.c1, ids.s2]), /permission denied/);
  const [c] = await as(null, `select star_count from public.creations where id = $1`, [ids.c1]);
  assert.equal(c.star_count, 1);
  const comments = await as(null, `select author_name, phrase from public.comments`);
  assert.deepEqual(comments, [{ author_name: "Brave Comet s2", phrase: 3 }]);
});

test("three reports hide a creation until a teacher re-reviews it", async () => {
  for (const who of ["s2", "s3", "s2"]) await as(ids[who], `select public.report_creation($1, 'unkind')`, [ids.c1]); // duplicate ignored
  let [c] = await superuser(`select status, report_count from public.creations where id = $1`, [ids.c1]);
  assert.deepEqual(c, { status: "approved", report_count: 2 });
  await as(ids.s4, `select public.report_creation($1, 'scary')`, [ids.c1]);
  [c] = await superuser(`select status, report_count from public.creations where id = $1`, [ids.c1]);
  assert.equal(c.status, "hidden");
  assert.equal((await as(ids.s2, `select id from public.creations where id = $1`, [ids.c1])).length, 0, "hidden from classmates");
  assert.equal((await as(null, `select id from public.creations`)).length, 0, "hidden from public");
  const [q] = await as(ids.teacher, `select status, reports from public.review_queue()`);
  assert.equal(q.status, "hidden");
  assert.deepEqual(q.reports.sort(), ["scary", "unkind", "unkind"]);
  await as(ids.teacher, `select public.review_creation($1, 'approved', 'Checked, it is fine')`, [ids.c1]);
  assert.equal((await as(ids.s2, `select id from public.creations where id = $1`, [ids.c1])).length, 1);
  assert.equal((await as(ids.teacher, `select * from public.review_queue()`)).length, 0, "reports resolved");
});

test("students can delete only their own creations", async () => {
  await as(ids.s2, `delete from public.creations where id = $1`, [ids.c1]);
  assert.equal((await superuser(`select id from public.creations where id = $1`, [ids.c1])).length, 1);
  await as(ids.s1, `delete from public.creations where id = $1`, [ids.c1]);
  assert.equal((await superuser(`select id from public.creations where id = $1`, [ids.c1])).length, 0);
});

test("profiles stay private between students", async () => {
  const rows = await as(ids.s2, `select display_name from public.profiles`);
  assert.deepEqual(rows.map((r) => r.display_name), ["Brave Comet s2"]);
  await fails(as(ids.s2, `select email from auth.users`), /permission denied/);
});

test("the Edge Functions' service_role can read and write every forum table", async () => {
  for (const t of ["classes", "profiles", "creations", "reactions", "comments", "reports", "rate_limits"]) {
    const [r] = await superuser(`select has_table_privilege('service_role', 'public.${t}', 'SELECT') s, has_table_privilege('service_role', 'public.${t}', 'INSERT') i,
      has_table_privilege('service_role', 'public.${t}', 'UPDATE') u, has_table_privilege('service_role', 'public.${t}', 'DELETE') d`);
    assert.deepEqual(r, { s: true, i: true, u: true, d: true }, t);
  }
});

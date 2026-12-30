// deno test supabase/functions/tests/ (see supabase/README.md)
import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1";
import { FakeDb } from "./fake_supabase.ts";
import { handle as joinClass } from "../join-class/handler.ts";
import { handle as studentLogin } from "../student-login/handler.ts";
import { handle as submit } from "../submit-creation/handler.ts";
import { handle as manage } from "../manage-student/handler.ts";

const post = (body: unknown, ip = "1.2.3.4") => new Request("http://x", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip } });
function setup() {
  const db = new FakeDb();
  db.tables.classes = [
    { id: "classA", name: "Star Gazers", code: "ABC234", teacher_id: "t1", active: true, allow_public: true },
    { id: "classB", name: "Closed", code: "ZZZ999", teacher_id: "t2", active: false, allow_public: true },
  ];
  db.tables.profiles = [{ id: "t1", role: "teacher", display_name: "Ms T", class_id: null }, { id: "t2", role: "teacher", display_name: "Mr U", class_id: null }];
  let caller: string | null = null;
  const deps = { admin: db as any, callerOf: async () => (caller ? { user: { id: caller }, client: db as any } : null) };
  return { db, deps, signIn: (id: string | null) => (caller = id) };
}
const constellation = (over: Record<string, unknown> = {}) => ({
  kind: "constellation", title: "The Lantern", latin: "Lucerna", myth: "A lantern carried by a lost sailor.",
  data: { mode: "free", stars: [{ x: 0.2, y: 0.2, mag: 2 }, { x: 0.5, y: 0.3, mag: 3 }, { x: 0.7, y: 0.6, mag: 2 }], lines: [[0, 1], [1, 2]] },
  ...over,
});

Deno.test("join-class creates a student with a generated star name and no personal details", async () => {
  const { db, deps } = setup();
  const res = await joinClass(post({ code: " abc-234 " }), deps);
  assertEquals(res.status, 200);
  const body = await res.json();
  assertMatch(body.starName, /^[A-Z][a-z]+ [A-Z][a-z]+ \d{2}$/);
  assertMatch(body.secret, /^[a-z]+-[a-z]+-[a-z]+-\d{2}$/);
  assertMatch(body.email, /@students\.ad-astra\.invalid$/);
  const prof = db.tables.profiles.find((p) => p.display_name === body.starName)!;
  assertEquals(prof.role, "student");
  assertEquals(prof.class_id, "classA");
  assertEquals(db.users[prof.id].app_metadata.role, "student");
  assertEquals(db.tables.profiles.filter((p) => p.id === prof.id).length, 1, "the trigger's default profile is replaced, not duplicated");
});

Deno.test("join-class rejects wrong or closed codes and rate-limits guessing", async () => {
  const { deps } = setup();
  assertEquals((await joinClass(post({ code: "NOPE22" }), deps)).status, 404);
  assertEquals((await joinClass(post({ code: "ZZZ999" }), deps)).status, 404);
  let last = 0;
  for (let i = 0; i < 15; i++) last = (await joinClass(post({ code: "WRONG2" }, "9.9.9.9"), deps)).status;
  assertEquals(last, 429);
});

Deno.test("join-class removes the account again if the profile can't be saved", async () => {
  const { db, deps } = setup();
  db.failInsert = "profiles";
  assertEquals((await joinClass(post({ code: "ABC234" }), deps)).status, 500);
  assertEquals(Object.keys(db.users).length, 0);
});

Deno.test("student-login finds the account by class code and star name only", async () => {
  const { deps } = setup();
  const joined = await (await joinClass(post({ code: "ABC234" }), deps)).json();
  const ok = await studentLogin(post({ code: "abc234", starName: joined.starName.toUpperCase() }), deps);
  assertEquals((await ok.json()).email, joined.email);
  assertEquals((await studentLogin(post({ code: "ZZZ999", starName: joined.starName }), deps)).status, 404);
  assertEquals((await studentLogin(post({ code: "ABC234", starName: "Nobody Here 10" }), deps)).status, 404);
});

Deno.test("submit-creation stores safe creations as pending, with flags for the teacher", async () => {
  const { db, deps, signIn } = setup();
  const joined = await (await joinClass(post({ code: "ABC234" }), deps)).json();
  const sid = db.tables.profiles.find((p) => p.display_name === joined.starName)!.id;
  signIn(sid);
  const res = await submit(post({ creation: constellation({ myth: "A lantern. My brother is stupid." }) }), deps);
  assertEquals(res.status, 200);
  const row = db.tables.creations[0];
  assertEquals(row.status, "pending");
  assertEquals(row.class_id, "classA");
  assertEquals(row.author_name, joined.starName);
  assert(row.auto_flags.some((f: { why: string }) => /unkind/.test(f.why)));
});

Deno.test("submit-creation blocks unsafe text, personal info, hate-symbol shapes and bad data", async () => {
  const { db, deps, signIn } = setup();
  const joined = await (await joinClass(post({ code: "ABC234" }), deps)).json();
  signIn(db.tables.profiles.find((p) => p.display_name === joined.starName)!.id);
  const hooked = { mode: "free", stars: [[0.5, 0.5], [0.5, 0.2], [0.7, 0.2], [0.8, 0.5], [0.8, 0.7], [0.5, 0.8], [0.3, 0.8], [0.2, 0.5], [0.2, 0.3]].map(([x, y]) => ({ x, y, mag: 2 })), lines: [[0, 1], [1, 2], [0, 3], [3, 4], [0, 5], [5, 6], [0, 7], [7, 8]] };
  const cases: Record<string, unknown> = {
    profanity: constellation({ title: "sh1t star" }),
    email: constellation({ myth: "write to me at kid@example.com" }),
    shape: constellation({ data: hooked }),
    badData: constellation({ data: { mode: "free", stars: [{ x: 5, y: 0 }], lines: [] } }),
    unknownKind: { kind: "photo", title: "x", data: {} },
  };
  for (const [name, creation] of Object.entries(cases)) {
    const res = await submit(post({ creation }), deps);
    assertEquals(res.status, 422, name);
  }
  assertEquals(db.tables.creations ?? [], []);
});

Deno.test("submit-creation requires sign-in, an active class and limits spam", async () => {
  const { db, deps, signIn } = setup();
  assertEquals((await submit(post({ creation: constellation() }), deps)).status, 401);
  db.tables.profiles.push({ id: "pend", role: "teacher_pending", display_name: "New", class_id: null });
  signIn("pend");
  assertEquals((await submit(post({ creation: constellation() }), deps)).status, 403);
  signIn("t1");
  assertEquals((await submit(post({ creation: constellation() }), deps)).status, 400, "teacher must choose a class");
  assertEquals((await submit(post({ creation: constellation(), classId: "classB" }), deps)).status, 400, "not their class");
  assertEquals((await submit(post({ creation: constellation(), classId: "classA" }), deps)).status, 200);
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await submit(post({ creation: constellation(), classId: "classA" }), deps)).status;
  assertEquals(last, 429, "max 10 pending");
});

Deno.test("manage-student: only the student's own teacher can reset or remove", async () => {
  const { db, deps, signIn } = setup();
  const joined = await (await joinClass(post({ code: "ABC234" }), deps)).json();
  const sid = db.tables.profiles.find((p) => p.display_name === joined.starName)!.id;
  signIn("t2");
  assertEquals((await manage(post({ action: "reset", studentId: sid }), deps)).status, 403);
  signIn(sid);
  assertEquals((await manage(post({ action: "remove", studentId: sid }), deps)).status, 403);
  signIn("t1");
  const reset = await (await manage(post({ action: "reset", studentId: sid }), deps)).json();
  assert(reset.secret && reset.secret !== joined.secret);
  assertEquals(db.users[sid].password, reset.secret);
  assertEquals((await manage(post({ action: "remove", studentId: sid }), deps)).status, 200);
  assertEquals(db.users[sid], undefined);
  assertEquals(db.tables.profiles.some((p) => p.id === sid), false);
});

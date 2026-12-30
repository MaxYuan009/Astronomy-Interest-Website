// POST { code } → creates a student account in that class with a generated star name and secret words.
// No email, name or other personal information is collected from the child.
import { clientIp, type Deps, handleOptions, json, rateLimit } from "../_shared/http.ts";
import { makeSecretWords, makeStarName, normaliseCode } from "../_shared/words.js";

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const pre = handleOptions(req);
  if (pre) return pre;
  const admin = deps.admin;
  if (!(await rateLimit(admin, `join:${clientIp(req)}`, 12, 15))) {
    return json({ error: "Too many tries. Please wait a few minutes, or ask your teacher for help." }, 429);
  }
  const { code } = await req.json().catch(() => ({}));
  const { data: cls } = await admin.from("classes").select("id, name, active").eq("code", normaliseCode(code)).maybeSingle();
  if (!cls || !cls.active) return json({ error: "That class code didn’t work. Check it with your teacher." }, 404);

  // a star name nobody else in the class has
  let starName = "";
  for (let tries = 0; tries < 20; tries++) {
    const candidate = makeStarName();
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true }).eq("class_id", cls.id).eq("display_name", candidate);
    if (!count) { starName = candidate; break; }
  }
  if (!starName) return json({ error: "Please try again." }, 500);

  const secret = makeSecretWords();
  const email = `${crypto.randomUUID()}@students.ad-astra.invalid`;
  const { data: created, error } = await admin.auth.admin.createUser({ email, password: secret, email_confirm: true, app_metadata: { role: "student" } });
  if (error || !created.user) {
    console.error("join-class: createUser failed:", error?.message ?? "no user returned");
    return json({ error: "Could not create your account. Please try again." }, 500);
  }
  // Upsert, not insert: Supabase Auth saves the user before adding the app_metadata "student" marker, so the
  // sign-up trigger may already have made a default (teacher_pending) profile for this account. Overwrite it.
  const { error: pErr } = await admin.from("profiles").upsert({ id: created.user.id, role: "student", display_name: starName, class_id: cls.id }, { onConflict: "id" });
  if (pErr) {
    console.error("join-class: profile insert failed:", pErr.message);
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: "Could not create your account. Please try again." }, 500);
  }
  return json({ starName, secret, email, className: cls.name });
}

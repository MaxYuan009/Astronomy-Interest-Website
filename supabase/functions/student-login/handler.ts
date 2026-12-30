// POST { code, starName } → the account's sign-in address, so the browser can sign in with the secret words.
// The password check itself is done by Supabase Auth (which has its own rate limits).
import { clientIp, type Deps, handleOptions, json, rateLimit } from "../_shared/http.ts";
import { normaliseCode } from "../_shared/words.js";

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const pre = handleOptions(req);
  if (pre) return pre;
  const admin = deps.admin;
  if (!(await rateLimit(admin, `login:${clientIp(req)}`, 20, 15))) {
    return json({ error: "Too many tries. Please wait a few minutes, or ask your teacher for help." }, 429);
  }
  const { code, starName } = await req.json().catch(() => ({}));
  const { data: cls } = await admin.from("classes").select("id, active").eq("code", normaliseCode(code)).maybeSingle();
  const notFound = json({ error: "We couldn’t find that star name in that class. Check your spelling, or ask your teacher." }, 404);
  if (!cls || !cls.active) return notFound;
  const { data: prof } = await admin.from("profiles").select("id").eq("class_id", cls.id).ilike("display_name", String(starName || "").trim()).eq("role", "student").maybeSingle();
  if (!prof) return notFound;
  const { data } = await admin.auth.admin.getUserById(prof.id);
  if (!data?.user?.email) return notFound;
  return json({ email: data.user.email });
}

// POST { creation, classId? } (signed in) → runs the shared safety checks and stores the creation as 'pending'.
// Nothing reaches other children until a teacher approves it.
import { type Deps, handleOptions, json, rateLimit } from "../_shared/http.ts";
import { moderateCreation } from "../_shared/safety/index.js";

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const pre = handleOptions(req);
  if (pre) return pre;
  const caller = await deps.callerOf(req);
  if (!caller) return json({ error: "Please sign in first." }, 401);
  const admin = deps.admin;
  const { data: prof } = await admin.from("profiles").select("id, role, display_name, class_id").eq("id", caller.user.id).maybeSingle();
  if (!prof || !["student", "teacher", "admin"].includes(prof.role)) return json({ error: "Your account can’t post yet." }, 403);

  const body = await req.json().catch(() => ({}));
  let classId = prof.class_id;
  if (prof.role !== "student") {
    const { data: cls } = await admin.from("classes").select("id").eq("id", body.classId ?? "").eq("teacher_id", prof.id).maybeSingle();
    if (!cls) return json({ error: "Choose one of your classes to post to." }, 400);
    classId = cls.id;
  }
  const { data: cls } = await admin.from("classes").select("active").eq("id", classId).maybeSingle();
  if (!cls?.active) return json({ error: "Your class isn’t accepting new creations right now." }, 403);

  if (!(await rateLimit(admin, `submit:${prof.id}`, 15, 24 * 60))) return json({ error: "That’s a lot of creations today! Please try again tomorrow." }, 429);
  const { count: pending } = await admin.from("creations").select("id", { count: "exact", head: true }).eq("author_id", prof.id).eq("status", "pending");
  if ((pending ?? 0) >= 10) return json({ error: "You have 10 creations waiting for your teacher. Please wait until they’re reviewed." }, 429);

  const result = moderateCreation(body.creation);
  if (!result.ok) return json({ error: "Please fix a few things first.", blocked: result.blocked }, 422);
  const c = result.value;
  if (c.remixOf) {
    // only remix something this child is allowed to see
    const { data: visible } = await caller.client.from("creations").select("id").eq("id", c.remixOf).maybeSingle();
    if (!visible) c.remixOf = null;
  }
  const { data: row, error } = await admin.from("creations").insert({
    author_id: prof.id, author_name: prof.display_name, class_id: classId, kind: c.kind, title: c.title, latin: c.latin,
    myth: c.myth, data: c.data, remix_of: c.remixOf, status: "pending", auto_flags: result.flags,
  }).select("id").single();
  if (error) return json({ error: "Could not save your creation. Please try again." }, 500);
  return json({ id: row.id, status: "pending" });
}

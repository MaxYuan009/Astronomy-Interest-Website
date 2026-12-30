// POST { action: "reset" | "remove", studentId } (teacher) → new secret words for a student, or delete the
// student's account and everything they posted.
import { type Deps, handleOptions, json } from "../_shared/http.ts";
import { makeSecretWords } from "../_shared/words.js";

export async function handle(req: Request, deps: Deps): Promise<Response> {
  const pre = handleOptions(req);
  if (pre) return pre;
  const caller = await deps.callerOf(req);
  if (!caller) return json({ error: "Please sign in first." }, 401);
  const admin = deps.admin;
  const { action, studentId } = await req.json().catch(() => ({}));
  const { data: me } = await admin.from("profiles").select("role").eq("id", caller.user.id).maybeSingle();
  const { data: student } = await admin.from("profiles").select("id, role, class_id").eq("id", studentId ?? "").maybeSingle();
  if (!me || !["teacher", "admin"].includes(me.role) || !student || student.role !== "student") return json({ error: "Not allowed." }, 403);
  if (me.role !== "admin") {
    const { data: cls } = await admin.from("classes").select("id").eq("id", student.class_id).eq("teacher_id", caller.user.id).maybeSingle();
    if (!cls) return json({ error: "That student isn’t in one of your classes." }, 403);
  }
  if (action === "reset") {
    const secret = makeSecretWords();
    const { error } = await admin.auth.admin.updateUserById(student.id, { password: secret });
    if (error) return json({ error: "Could not reset." }, 500);
    return json({ secret });
  }
  if (action === "remove") {
    const { error } = await admin.auth.admin.deleteUser(student.id); // profile and creations cascade
    if (error) return json({ error: "Could not remove." }, 500);
    return json({ removed: true });
  }
  return json({ error: "Unknown action." }, 400);
}

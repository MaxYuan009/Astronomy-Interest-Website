// POST { action: "reset" | "remove", studentId } (teacher) → new secret words for a student, or delete the
// student's account and everything they posted.
import { liveDeps } from "../_shared/http.ts";
import { handle } from "./handler.ts";

Deno.serve((req) => handle(req, liveDeps()));

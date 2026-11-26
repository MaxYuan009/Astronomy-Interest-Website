// POST { creation, classId? } (signed in) → runs the shared safety checks and stores the creation as 'pending'.
// Nothing reaches other children until a teacher approves it.
import { liveDeps } from "../_shared/http.ts";
import { handle } from "./handler.ts";

Deno.serve((req) => handle(req, liveDeps()));

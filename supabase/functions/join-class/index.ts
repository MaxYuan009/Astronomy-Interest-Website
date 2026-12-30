// POST { code } → creates a student account in that class with a generated star name and secret words.
// No email, name or other personal information is collected from the child.
import { liveDeps } from "../_shared/http.ts";
import { handle } from "./handler.ts";

Deno.serve((req) => handle(req, liveDeps()));

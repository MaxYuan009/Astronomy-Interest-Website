// POST { code, starName } → the account's sign-in address, so the browser can sign in with the secret words.
// The password check itself is done by Supabase Auth (which has its own rate limits).
import { liveDeps } from "../_shared/http.ts";
import { handle } from "./handler.ts";

Deno.serve((req) => handle(req, liveDeps()));

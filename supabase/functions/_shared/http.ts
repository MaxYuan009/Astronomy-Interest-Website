// Helpers shared by the Star Forum Edge Functions.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";

// Set ALLOWED_ORIGIN (e.g. https://yourname.github.io) with `supabase secrets set` to lock calls to your site.
const origin = Deno.env.get("ALLOWED_ORIGIN") ?? "*";
export const corsHeaders = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

export const adminClient = (): SupabaseClient =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

// The signed-in user making the request (or null).
export async function callerOf(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } }, auth: { persistSession: false },
  });
  const { data, error } = await userClient.auth.getUser();
  if (error || !data.user) return null;
  return { user: data.user, client: userClient };
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

// Allow at most `max` events per `minutes` for a key (stored in public.rate_limits, service role only).
// Fails closed: if the attempt can't be counted or recorded, the request is refused.
export async function rateLimit(admin: SupabaseClient, key: string, max: number, minutes: number) {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const { count, error } = await admin.from("rate_limits").select("key", { count: "exact", head: true }).eq("key", key).gte("at", since);
  if (error || count === null || count === undefined || count >= max) return false;
  const { error: insertError } = await admin.from("rate_limits").insert({ key });
  if (insertError) return false;
  if (Math.random() < 0.02) await admin.from("rate_limits").delete().lt("at", new Date(Date.now() - 2 * 86_400_000).toISOString());
  return true;
}

// Everything a handler needs from the outside world (replaced by fakes in tests/handlers_test.ts).
export type Deps = {
  admin: SupabaseClient;
  callerOf: (req: Request) => Promise<{ user: { id: string }; client: SupabaseClient } | null>;
};
export const liveDeps = (): Deps => ({ admin: adminClient(), callerOf });

export const handleOptions = (req: Request) => (req.method === "OPTIONS" ? new Response("ok", { headers: corsHeaders }) : null);

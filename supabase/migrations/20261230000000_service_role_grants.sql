-- The Edge Functions use the service_role key. Newer Supabase projects don't grant service_role access to new
-- tables automatically, so grant exactly what the functions need: read/write on the forum tables (it bypasses
-- row-level security by design) and use of the identity sequences.
grant select, insert, update, delete on public.classes, public.profiles, public.creations, public.reactions,
  public.comments, public.reports, public.rate_limits to service_role;
grant usage, select on all sequences in schema public to service_role;

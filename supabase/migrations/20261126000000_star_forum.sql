-- Star Forum: classes, kids' creations, reactions, preset comments and reports.
-- Safety model:
--   * Students never type a username or email: they join with a teacher's class code and get a generated star name.
--   * Every creation is stored as 'pending' by the submit-creation Edge Function (which runs the safety checks)
--     and is only visible to classmates after a teacher approves it; the public gallery needs an admin's approval too.
--   * Comments are chosen from preset kind phrases (stored as a number), so there is no free text to moderate.
--   * Three reports hide a creation again until an adult re-reviews it.
-- Clients get read access through row-level security; every change goes through the functions below.


-- ---------------------------------------------------------------- tables
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  teacher_id uuid not null references auth.users (id) on delete cascade,
  active boolean not null default true,
  allow_public boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'teacher_pending' check (role in ('student', 'teacher_pending', 'teacher', 'admin')),
  display_name text not null check (char_length(display_name) between 1 and 60),
  class_id uuid references public.classes (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (role <> 'student' or class_id is not null)
);
create unique index profiles_unique_name_per_class on public.profiles (class_id, display_name) where class_id is not null;

create table public.creations (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null,
  class_id uuid not null references public.classes (id) on delete cascade,
  kind text not null check (kind in ('constellation', 'galaxy', 'system')),
  title text not null check (char_length(title) between 1 and 40),
  latin text not null default '' check (char_length(latin) <= 40),
  myth text not null default '' check (char_length(myth) <= 1500),
  data jsonb not null check (octet_length(data::text) <= 20000),
  remix_of uuid references public.creations (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  public_status text not null default 'none' check (public_status in ('none', 'pending', 'approved', 'rejected')),
  auto_flags jsonb not null default '[]',
  review_note text,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  star_count integer not null default 0,
  report_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index creations_class_status on public.creations (class_id, status, created_at desc);
create index creations_public on public.creations (public_status, status, created_at desc);
create index creations_author on public.creations (author_id, created_at desc);

create table public.reactions (
  creation_id uuid not null references public.creations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (creation_id, user_id)
);

create table public.comments (
  id bigint generated always as identity primary key,
  creation_id uuid not null references public.creations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null,
  phrase smallint not null check (phrase between 0 and 11),
  created_at timestamptz not null default now(),
  unique (creation_id, user_id, phrase)
);

create table public.reports (
  id bigint generated always as identity primary key,
  creation_id uuid not null references public.creations (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('unkind', 'rude', 'personal', 'scary', 'other')),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (creation_id, reporter_id)
);

-- used only by Edge Functions (service role) to slow down guessing of class codes
create table public.rate_limits (
  key text not null,
  at timestamptz not null default now()
);
create index rate_limits_key_at on public.rate_limits (key, at);

-- ---------------------------------------------------------------- helpers
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.my_class() returns uuid
language sql stable security definer set search_path = public as $$
  select class_id from public.profiles where id = auth.uid()
$$;

create or replace function public.teaches(p_class uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classes where id = p_class and teacher_id = auth.uid())
    and public.my_role() in ('teacher', 'admin')
$$;

create or replace function public.can_view_creation(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.creations c
    where c.id = p_id and (
      (c.status = 'approved' and c.public_status = 'approved')
      or c.author_id = auth.uid()
      or (c.status = 'approved' and c.class_id = public.my_class())
      or public.teaches(c.class_id)
      or public.my_role() = 'admin'
    )
  )
$$;

-- New sign-ups through the normal auth flow are adults asking to be teachers; an admin approves them.
-- Student accounts are created by the join-class Edge Function, which marks them in app_metadata
-- (only settable with the service role) and inserts their profile itself.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'role', '') = 'student' then
    return new;
  end if;
  insert into public.profiles (id, role, display_name)
  values (new.id, 'teacher_pending', left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'Teacher'), 60));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- row-level security
alter table public.classes enable row level security;
alter table public.profiles enable row level security;
alter table public.creations enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;
alter table public.reports enable row level security;
alter table public.rate_limits enable row level security;

create policy classes_read on public.classes for select to authenticated
  using (teacher_id = auth.uid() or id = public.my_class() or public.my_role() = 'admin');

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.teaches(class_id) or public.my_role() = 'admin');

create policy creations_read on public.creations for select to anon, authenticated
  using (
    (status = 'approved' and public_status = 'approved')
    or author_id = auth.uid()
    or (status = 'approved' and class_id = public.my_class())
    or public.teaches(class_id)
    or public.my_role() = 'admin'
  );
create policy creations_delete_own on public.creations for delete to authenticated using (author_id = auth.uid());

create policy reactions_read on public.reactions for select to anon, authenticated using (public.can_view_creation(creation_id));
create policy reactions_add on public.reactions for insert to authenticated
  with check (user_id = auth.uid() and public.my_role() in ('student', 'teacher', 'admin')
              and exists (select 1 from public.creations c where c.id = creation_id and c.status = 'approved')
              and public.can_view_creation(creation_id));
create policy reactions_remove on public.reactions for delete to authenticated using (user_id = auth.uid());

create policy comments_read on public.comments for select to anon, authenticated using (public.can_view_creation(creation_id));
create policy comments_remove on public.comments for delete to authenticated using (user_id = auth.uid());

create policy reports_read on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.my_role() = 'admin'
         or exists (select 1 from public.creations c where c.id = creation_id and public.teaches(c.class_id)));

-- Column privileges: review notes and automatic flags are only returned by the review functions.
revoke all on public.classes, public.profiles, public.creations, public.reactions, public.comments, public.reports, public.rate_limits from anon, authenticated;
grant select on public.classes to authenticated;
grant select (id, role, display_name, class_id, created_at) on public.profiles to authenticated;
grant select (id, author_id, author_name, class_id, kind, title, latin, myth, data, remix_of, status, public_status, star_count, created_at)
  on public.creations to anon, authenticated;
grant delete on public.creations to authenticated;
grant select on public.reactions to anon, authenticated;
grant insert (creation_id, user_id), delete on public.reactions to authenticated;
grant select (id, creation_id, author_name, phrase, created_at) on public.comments to anon, authenticated;
grant delete on public.comments to authenticated;
grant select (id, creation_id, reason, created_at) on public.reports to authenticated;

-- ---------------------------------------------------------------- counters
create or replace function public.bump_star_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update public.creations set star_count = star_count + 1 where id = new.creation_id;
  else update public.creations set star_count = greatest(0, star_count - 1) where id = old.creation_id; end if;
  return null;
end $$;
create trigger reactions_count after insert or delete on public.reactions for each row execute function public.bump_star_count();

-- ---------------------------------------------------------------- functions for kids
create or replace function public.add_comment(p_creation uuid, p_phrase smallint) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if public.my_role() not in ('student', 'teacher', 'admin') then raise exception 'not allowed'; end if;
  if not public.can_view_creation(p_creation) or not exists (select 1 from creations where id = p_creation and status = 'approved') then
    raise exception 'not found';
  end if;
  select display_name into v_name from profiles where id = auth.uid();
  insert into comments (creation_id, user_id, author_name, phrase) values (p_creation, auth.uid(), v_name, p_phrase)
  on conflict do nothing;
end $$;

create or replace function public.report_creation(p_creation uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.can_view_creation(p_creation) then raise exception 'not found'; end if;
  insert into reports (creation_id, reporter_id, reason) values (p_creation, auth.uid(), p_reason) on conflict do nothing;
  if found then
    update creations set report_count = report_count + 1,
      status = case when report_count + 1 >= 3 and status = 'approved' then 'hidden' else status end
    where id = p_creation;
  end if;
end $$;

-- Ask for an approved creation to appear in the public gallery (an admin then reviews it).
create or replace function public.request_public(p_creation uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update creations c set public_status = 'pending'
  where c.id = p_creation and c.author_id = auth.uid() and c.status = 'approved' and c.public_status in ('none', 'rejected')
    and exists (select 1 from classes k where k.id = c.class_id and k.allow_public);
  if not found then raise exception 'cannot share this creation publicly'; end if;
end $$;

create or replace function public.my_creations() returns table (
  id uuid, kind text, title text, latin text, myth text, data jsonb, status text, public_status text,
  review_note text, star_count integer, created_at timestamptz, remix_of uuid)
language sql stable security definer set search_path = public as $$
  select id, kind, title, latin, myth, data, status, public_status, review_note, star_count, created_at, remix_of
  from creations where author_id = auth.uid() order by created_at desc
$$;

-- ---------------------------------------------------------------- functions for teachers
create or replace function public.create_class(p_name text) returns public.classes
language plpgsql security definer set search_path = public as $$
declare v_code text; v_row classes;
begin
  if public.my_role() not in ('teacher', 'admin') then raise exception 'only approved teachers can create classes'; end if;
  loop
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') into v_code from generate_series(1, 6);
    exit when not exists (select 1 from classes where code = v_code);
  end loop;
  insert into classes (name, code, teacher_id) values (left(trim(p_name), 60), v_code, auth.uid()) returning * into v_row;
  return v_row;
end $$;

create or replace function public.update_class(p_class uuid, p_active boolean, p_allow_public boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.teaches(p_class) then raise exception 'not your class'; end if;
  update classes set active = p_active, allow_public = p_allow_public where id = p_class;
end $$;

create or replace function public.class_roster(p_class uuid) returns table (id uuid, display_name text, created_at timestamptz, posts bigint, approved bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.created_at,
    (select count(*) from creations c where c.author_id = p.id),
    (select count(*) from creations c where c.author_id = p.id and c.status = 'approved')
  from profiles p
  where p.class_id = p_class and p.role = 'student' and public.teaches(p_class)
  order by p.display_name
$$;

-- Pending, hidden (reported) and reported creations in the teacher's classes, newest first, with automatic flags.
create or replace function public.review_queue() returns table (
  id uuid, class_id uuid, class_name text, author_name text, kind text, title text, latin text, myth text, data jsonb,
  status text, auto_flags jsonb, report_count integer, reports jsonb, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.class_id, k.name, c.author_name, c.kind, c.title, c.latin, c.myth, c.data, c.status, c.auto_flags, c.report_count,
    coalesce((select jsonb_agg(r.reason) from reports r where r.creation_id = c.id and not r.resolved), '[]'::jsonb),
    c.created_at
  from creations c join classes k on k.id = c.class_id
  where (c.status in ('pending', 'hidden') or exists (select 1 from reports r where r.creation_id = c.id and not r.resolved))
    and (public.teaches(c.class_id) or public.my_role() = 'admin')
  order by (c.status = 'hidden') desc, c.created_at
$$;

create or replace function public.review_creation(p_creation uuid, p_decision text, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_class uuid;
begin
  select class_id into v_class from creations where id = p_creation;
  if v_class is null or not (public.teaches(v_class) or public.my_role() = 'admin') then raise exception 'not allowed'; end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'bad decision'; end if;
  update creations set status = p_decision, review_note = left(p_note, 300), reviewed_by = auth.uid(), reviewed_at = now(),
    public_status = case when p_decision = 'rejected' then 'none' else public_status end
  where id = p_creation;
  update reports set resolved = true where creation_id = p_creation;
end $$;

-- ---------------------------------------------------------------- functions for the site admin
create or replace function public.public_queue() returns table (
  id uuid, class_name text, author_name text, kind text, title text, latin text, myth text, data jsonb, auto_flags jsonb, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, k.name, c.author_name, c.kind, c.title, c.latin, c.myth, c.data, c.auto_flags, c.created_at
  from creations c join classes k on k.id = c.class_id
  where c.public_status = 'pending' and c.status = 'approved' and public.my_role() = 'admin'
  order by c.created_at
$$;

create or replace function public.review_public(p_creation uuid, p_decision text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'bad decision'; end if;
  update creations set public_status = p_decision where id = p_creation and public_status = 'pending';
end $$;

create or replace function public.pending_teachers() returns table (id uuid, display_name text, email text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, u.email::text, p.created_at
  from profiles p join auth.users u on u.id = p.id
  where p.role = 'teacher_pending' and public.my_role() = 'admin'
  order by p.created_at
$$;

create or replace function public.set_teacher(p_user uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() <> 'admin' then raise exception 'admins only'; end if;
  update profiles set role = case when p_approve then 'teacher' else 'teacher_pending' end where id = p_user and role in ('teacher_pending', 'teacher');
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.add_comment, public.report_creation, public.request_public, public.my_creations,
  public.create_class, public.update_class, public.class_roster, public.review_queue, public.review_creation,
  public.public_queue, public.review_public, public.pending_teachers, public.set_teacher,
  public.my_role, public.my_class, public.teaches, public.can_view_creation to authenticated;
grant execute on function public.my_role, public.my_class, public.teaches, public.can_view_creation to anon;

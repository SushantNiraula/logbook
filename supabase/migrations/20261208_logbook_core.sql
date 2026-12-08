-- Logbook schema. Applied to Supabase project `logbook` (rcyeupfoimxqtypauuth) on 2026-12-08.
-- Security model:
--   * only one account can exist, and only for the owner's email (trigger on auth.users)
--   * every table: rows belong to auth.uid(), AND a restrictive policy requires aal2 (2FA)
--   * anon has no table access; search runs as the caller so RLS applies
--   * private storage bucket `files`, folder = user id, also aal2-only

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.only_owner_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if lower(coalesce(new.email, '')) <> 'sushantniraula01@gmail.com' then
    raise exception 'Sign-ups are closed';
  end if;
  if exists (select 1 from auth.users) then
    raise exception 'Sign-ups are closed';
  end if;
  return new;
end $$;
drop trigger if exists only_owner_signup on auth.users;
create trigger only_owner_signup before insert on auth.users
  for each row execute function private.only_owner_signup();

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week_start date not null,
  deadline text not null default '',
  outcomes jsonb not null default '[]'::jsonb,
  not_this_week text not null default '',
  review_worked text not null default '',
  review_changed text not null default '',
  review_decisions text not null default '',
  review_checklist jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  top1 text not null default '',
  top1_done boolean not null default false,
  sleep_h numeric(3,1) check (sleep_h is null or (sleep_h >= 0 and sleep_h <= 24)),
  energy smallint check (energy is null or energy between 1 and 5),
  capture text not null default '',
  tomorrow text not null default '',
  notes text not null default '',
  shutdown jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('english', coalesce(top1,'') || ' ' || coalesce(capture,'') || ' ' ||
                           coalesce(tomorrow,'') || ' ' || coalesce(notes,''))) stored,
  unique (user_id, date)
);

create table public.slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  slot text not null check (slot in ('s1','s2','work','s3','s4')),
  planned_area text not null default '',
  planned_task text not null default '',
  area text not null default '',
  did text not null default '',
  proof text not null default '',
  proof_label text check (proof_label is null or proof_label in ('M','S','L','A')),
  next text not null default '',
  status text not null default 'open' check (status in ('open','done','partial','skipped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('english', coalesce(planned_area,'') || ' ' || coalesce(planned_task,'') || ' ' ||
      coalesce(area,'') || ' ' || coalesce(did,'') || ' ' || coalesce(proof,'') || ' ' || coalesce(next,''))) stored,
  unique (user_id, date, slot)
);

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '',
  area text not null default '',
  status text not null default 'later' check (status in ('later','promote','drop','done')),
  source text not null default '',
  idea text not null default '',
  problem text not null default '',
  know text not null default '',
  unknown text not null default '',
  smallest_test text not null default '',
  cost text not null default '',
  body text not null default '',
  decision_date date,
  decision_reason text not null default '',
  first_step text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('english', coalesce(title,'') || ' ' || coalesce(area,'') || ' ' || coalesce(source,'') || ' ' ||
      coalesce(idea,'') || ' ' || coalesce(problem,'') || ' ' || coalesce(know,'') || ' ' ||
      coalesce(unknown,'') || ' ' || coalesce(smallest_test,'') || ' ' || coalesce(cost,'') || ' ' ||
      coalesce(body,'') || ' ' || coalesce(decision_reason,'') || ' ' || coalesce(first_step,''))) stored
);

create table public.inks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  idea_id uuid references public.ideas on delete cascade,
  day_date date,
  title text not null default '',
  strokes jsonb not null default '[]'::jsonb,
  width int not null default 1000,
  height int not null default 700,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (idea_id is not null or day_date is not null)
);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  idea_id uuid references public.ideas on delete cascade,
  day_date date,
  path text not null,
  name text not null default '',
  mime text not null default '',
  size int not null default 0,
  caption text not null default '',
  created_at timestamptz not null default now(),
  fts tsvector generated always as (to_tsvector('english', coalesce(name,'') || ' ' || coalesce(caption,''))) stored,
  check (idea_id is not null or day_date is not null)
);

create index on public.weeks (user_id, week_start);
create index on public.days (user_id, date);
create index on public.slots (user_id, date);
create index on public.ideas (user_id, created_at desc);
create index on public.inks (user_id, idea_id);
create index on public.inks (user_id, day_date);
create index on public.files (user_id, idea_id);
create index on public.files (user_id, day_date);
create index on public.days using gin (fts);
create index on public.slots using gin (fts);
create index on public.ideas using gin (fts);
create index on public.files using gin (fts);

create trigger t_weeks before update on public.weeks for each row execute function private.touch_updated_at();
create trigger t_days  before update on public.days  for each row execute function private.touch_updated_at();
create trigger t_slots before update on public.slots for each row execute function private.touch_updated_at();
create trigger t_ideas before update on public.ideas for each row execute function private.touch_updated_at();
create trigger t_inks  before update on public.inks  for each row execute function private.touch_updated_at();

do $$
declare t text;
begin
  foreach t in array array['weeks','days','slots','ideas','inks','files'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, public', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format($p$create policy owner_rows on public.%I for all to authenticated
                      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$p$, t);
    execute format($p$create policy require_2fa on public.%I as restrictive for all to authenticated
                      using ((select auth.jwt()->>'aal') = 'aal2') with check ((select auth.jwt()->>'aal') = 'aal2')$p$, t);
  end loop;
end $$;

grant usage on sequence public.ideas_no_seq to authenticated;

create or replace function public.search_all(q text)
returns table (kind text, id uuid, ref_date date, title text, snippet text, rank real)
language sql stable security invoker set search_path = '' as $$
  with query as (select websearch_to_tsquery('english', q) as tq, '%' || q || '%' as pat)
  select 'idea', i.id, i.created_at::date, '#' || i.no || ' ' || i.title,
         left(concat_ws(' · ', nullif(i.idea,''), nullif(i.problem,''), nullif(i.body,'')), 220),
         ts_rank(i.fts, query.tq)
    from public.ideas i, query
   where i.fts @@ query.tq or concat_ws(' ', i.title, i.idea, i.problem, i.body, i.area) ilike query.pat
  union all
  select 'slot', s.id, s.date, upper(s.slot) || ' · ' || coalesce(nullif(s.area,''), s.planned_area),
         left(concat_ws(' · ', nullif(s.did,''), nullif(s.proof,''), nullif(s.next,''), nullif(s.planned_task,'')), 220),
         ts_rank(s.fts, query.tq)
    from public.slots s, query
   where s.fts @@ query.tq or concat_ws(' ', s.area, s.planned_area, s.planned_task, s.did, s.proof, s.next) ilike query.pat
  union all
  select 'day', d.id, d.date, 'Day · ' || coalesce(nullif(d.top1,''), 'no Top 1'),
         left(concat_ws(' · ', nullif(d.capture,''), nullif(d.notes,''), nullif(d.tomorrow,'')), 220),
         ts_rank(d.fts, query.tq)
    from public.days d, query
   where d.fts @@ query.tq or concat_ws(' ', d.top1, d.capture, d.notes, d.tomorrow) ilike query.pat
  union all
  select 'file', f.id, coalesce(f.day_date, f.created_at::date), f.name, f.caption, ts_rank(f.fts, query.tq)
    from public.files f, query
   where f.fts @@ query.tq or concat_ws(' ', f.name, f.caption) ilike query.pat
  order by 6 desc, 3 desc
  limit 60
$$;
revoke all on function public.search_all(text) from public, anon;
grant execute on function public.search_all(text) to authenticated;

create table private.heartbeat (id int primary key default 1, at timestamptz not null default now(), check (id = 1));
create or replace function public.heartbeat()
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  insert into private.heartbeat (id, at) values (1, now())
    on conflict (id) do update set at = excluded.at
    returning at into t;
  return t;
end $$;
revoke all on function public.heartbeat() from public;
grant execute on function public.heartbeat() to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 10485760,
        array['image/png','image/jpeg','image/webp','image/heic','image/gif','application/pdf'])
on conflict (id) do nothing;

create policy files_owner_folder on storage.objects for all to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy files_require_2fa on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'files' or (select auth.jwt()->>'aal') = 'aal2')
  with check (bucket_id <> 'files' or (select auth.jwt()->>'aal') = 'aal2');

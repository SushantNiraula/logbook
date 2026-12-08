-- Calendar events (exam, meeting, appointment, deadline, travel, other). Same owner + 2FA rules.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '',
  date date not null,
  start_time time,
  end_time time,
  kind text not null default 'other' check (kind in ('exam','meeting','appointment','deadline','travel','other')),
  location text not null default '',
  notes text not null default '',
  created_by text not null default 'me' check (created_by in ('me','ai')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('english', coalesce(title,'') || ' ' || coalesce(location,'') || ' ' || coalesce(notes,''))) stored
);
create index on public.events (user_id, date);
create index on public.events using gin (fts);
create trigger t_events before update on public.events for each row execute function private.touch_updated_at();

alter table public.events enable row level security;
alter table public.events force row level security;
revoke all on public.events from anon, public;
grant select, insert, update, delete on public.events to authenticated;
create policy owner_rows on public.events for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy require_2fa on public.events as restrictive for all to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2') with check ((select auth.jwt()->>'aal') = 'aal2');

-- search_all gains an 'event' branch (full definition applied with this migration; see 20261208c for the rest)

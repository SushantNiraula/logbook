-- Sketches become their own section: a sketch (public.inks) can stand alone and be
-- linked to any number of days and ideas through public.sketch_links.

alter table public.inks drop constraint if exists inks_check;
alter table public.inks add column if not exists bg text not null default 'dots'
  check (bg in ('dots', 'grid', 'lines', 'blank'));
alter table public.inks add column if not exists fts tsvector generated always as (
  to_tsvector('english', coalesce(title, '') || ' ' ||
    coalesce(jsonb_path_query_array(strokes, '$[*] ? (@.t == "text").text')::text, ''))) stored;
create index if not exists inks_fts_idx on public.inks using gin (fts);
create index if not exists inks_user_updated_idx on public.inks (user_id, updated_at desc);

create table public.sketch_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  ink_id uuid not null references public.inks on delete cascade,
  day_date date,
  idea_id uuid references public.ideas on delete cascade,
  created_at timestamptz not null default now(),
  check ((day_date is not null) <> (idea_id is not null))
);
create unique index sketch_links_day_uq on public.sketch_links (ink_id, day_date) where day_date is not null;
create unique index sketch_links_idea_uq on public.sketch_links (ink_id, idea_id) where idea_id is not null;
create index on public.sketch_links (user_id, day_date);
create index on public.sketch_links (user_id, idea_id);
create index on public.sketch_links (ink_id);

alter table public.sketch_links enable row level security;
alter table public.sketch_links force row level security;
revoke all on public.sketch_links from anon, public;
grant select, insert, update, delete on public.sketch_links to authenticated;
create policy owner_rows on public.sketch_links for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy require_2fa on public.sketch_links as restrictive for all to authenticated
  using ((select auth.jwt()->>'aal') = 'aal2') with check ((select auth.jwt()->>'aal') = 'aal2');

-- carry over links from the first version
insert into public.sketch_links (user_id, ink_id, day_date)
  select user_id, id, day_date from public.inks where day_date is not null
  on conflict do nothing;
insert into public.sketch_links (user_id, ink_id, idea_id)
  select user_id, id, idea_id from public.inks where idea_id is not null
  on conflict do nothing;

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
  select 'sketch', k.id, k.updated_at::date, coalesce(nullif(k.title,''), 'Untitled sketch'),
         left(coalesce(jsonb_path_query_array(k.strokes, '$[*] ? (@.t == "text").text')::text, ''), 220),
         ts_rank(k.fts, query.tq)
    from public.inks k, query
   where k.fts @@ query.tq or k.title ilike query.pat
  union all
  select 'file', f.id, coalesce(f.day_date, f.created_at::date), f.name, f.caption, ts_rank(f.fts, query.tq)
    from public.files f, query
   where f.fts @@ query.tq or concat_ws(' ', f.name, f.caption) ilike query.pat
  order by 6 desc, 3 desc
  limit 60
$$;
revoke all on function public.search_all(text) from public, anon;
grant execute on function public.search_all(text) to authenticated;

-- a link may only point at the caller's own sketch and idea
create policy link_own_targets on public.sketch_links as restrictive for all to authenticated
  using (true)
  with check (
    exists (select 1 from public.inks i where i.id = ink_id and i.user_id = (select auth.uid()))
    and (idea_id is null or exists (select 1 from public.ideas d where d.id = idea_id and d.user_id = (select auth.uid())))
  );

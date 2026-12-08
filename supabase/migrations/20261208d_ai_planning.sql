-- Week plans drafted by Claude are marked planned_by = 'ai' and shown with an AI badge.
alter table public.slots add column if not exists planned_by text not null default 'me'
  check (planned_by in ('me', 'ai'));

-- Claude writes week plans only through this function. It touches the plan fields
-- (planned_area, planned_task, planned_by) and never the log (area, did, proof, next, status).
-- Not exposed to the API: private schema, owner-only.
create or replace function private.ai_plan(p_plan jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  n int := 0;
  r jsonb;
begin
  select id into owner from auth.users limit 1;
  if owner is null then raise exception 'no owner account'; end if;
  for r in select * from jsonb_array_elements(p_plan) loop
    if (r->>'slot') not in ('s1','s2','s3','s4','work') then
      raise exception 'bad slot %', r->>'slot';
    end if;
    insert into public.slots (user_id, date, slot, planned_area, planned_task, planned_by)
    values (owner, (r->>'date')::date, r->>'slot', coalesce(r->>'area', ''), coalesce(r->>'task', ''), 'ai')
    on conflict (user_id, date, slot) do update
      set planned_area = excluded.planned_area,
          planned_task = excluded.planned_task,
          planned_by   = 'ai';
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.ai_plan(jsonb) from public, anon, authenticated;

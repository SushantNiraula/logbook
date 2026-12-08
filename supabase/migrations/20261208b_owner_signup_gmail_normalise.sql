-- Gmail ignores dots and +tags in the local part; match the owner address the same way.
-- Blocked attempts are written to the Postgres log so a failed sign-up can be diagnosed.
create or replace function private.norm_email(e text)
returns text language sql immutable set search_path = '' as $$
  select case
    when split_part(lower(trim(e)), '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(lower(trim(e)), '@', 1), '+', 1), '.', '') || '@gmail.com'
    else lower(trim(e))
  end
$$;

create or replace function private.only_owner_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.norm_email(coalesce(new.email, '')) <> 'sushantniraula01@gmail.com' then
    raise log 'logbook: blocked sign-up for %', new.email;
    raise exception 'Sign-ups are closed';
  end if;
  if exists (select 1 from auth.users) then
    raise log 'logbook: blocked second account for %', new.email;
    raise exception 'Sign-ups are closed';
  end if;
  return new;
end $$;

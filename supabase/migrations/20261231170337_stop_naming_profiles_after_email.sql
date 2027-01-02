-- A new account no longer shows the first part of its email address as its public name.
-- The site asks for a surname and given name after sign-in; until then the name is empty
-- and the site shows a neutral label. Run BEFORE deploying the matching code.
-- Existing profiles are not changed.
begin;
set local lock_timeout = '5s';

create or replace function public.handle_new_user_profile()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, email_verified)
  values (
    new.id,
    left(coalesce(trim(new.raw_user_meta_data ->> 'display_name'), ''), 100),
    new.email_confirmed_at is not null
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

commit;

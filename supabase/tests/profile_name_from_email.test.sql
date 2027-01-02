begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(4);

insert into auth.users(id,email,raw_user_meta_data) values
  (md5('profile-name-plain')::uuid,'private.person99@example.invalid','{"full_name":"Google Name"}'),
  (md5('profile-name-given')::uuid,'other.person@example.invalid','{"display_name":"  Бат Болд "}'),
  (md5('profile-name-phone')::uuid,null,null);

select is((select display_name from public.profiles where id=md5('profile-name-plain')::uuid),'','a new profile shows nothing taken from the email or Google name');
select is((select display_name from public.profiles where id=md5('profile-name-given')::uuid),'Бат Болд','a name given on purpose is kept');
select is((select display_name from public.profiles where id=md5('profile-name-phone')::uuid),'','an account without an email still gets a profile');
select ok((select prosecdef from pg_proc where oid='public.handle_new_user_profile()'::regprocedure),'the sign-up trigger can still write the profile');
select * from finish();
rollback;

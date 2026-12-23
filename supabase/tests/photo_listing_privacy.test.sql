begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(7);

insert into auth.users(id,email) values
  ('53000000-0000-4000-8000-000000000001','photo-listing-owner@example.invalid'),
  ('53000000-0000-4000-8000-000000000002','photo-listing-other@example.invalid');
insert into storage.objects(bucket_id,name,owner_id) values
  ('pet-photos','53000000-0000-4000-8000-000000000001/my-pets/private.jpg','53000000-0000-4000-8000-000000000001'),
  ('pet-photos','legacy/owned.jpg','53000000-0000-4000-8000-000000000001'),
  ('avatars','53000000-0000-4000-8000-000000000001/avatar.jpg','53000000-0000-4000-8000-000000000001');

select is((select count(*) from storage.buckets where id in ('pet-photos','avatars') and public), 2::bigint,
  'known photo URLs stay public');

set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select is((select count(*) from storage.objects where bucket_id='pet-photos'), 0::bigint, 'a visitor cannot list pet photos');
select is((select count(*) from storage.objects where bucket_id='avatars'), 0::bigint, 'a visitor cannot list avatars');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"53000000-0000-4000-8000-000000000002"}',true);
select is((select count(*) from storage.objects where bucket_id in ('pet-photos','avatars')), 0::bigint,
  'another account cannot list the owner''s photos');

select set_config('request.jwt.claims','{"role":"authenticated","sub":"53000000-0000-4000-8000-000000000001"}',true);
select is((select count(*) from storage.objects where bucket_id='pet-photos'), 2::bigint, 'the owner lists their folder and older uploads');
select is((select count(*) from storage.objects where bucket_id='avatars'), 1::bigint, 'the owner reads their avatar');
select lives_ok($$update storage.objects set metadata='{"size":1}' where bucket_id='avatars'
  and name='53000000-0000-4000-8000-000000000001/avatar.jpg'$$, 'the owner can replace their avatar');

reset role;
select * from finish();
rollback;

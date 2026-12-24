begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

insert into auth.users(id,email) values ('54000000-0000-4000-8000-000000000001','function-drift@example.invalid');
insert into public.sitting_listings(id,user_id,description,district,place,experience,availability,price)
values ('54000000-0000-4000-8000-000000000002','54000000-0000-4000-8000-000000000001','Pet care','Баянзүрх',
  repeat('а',500),repeat('б',500),repeat('в',500),100000000);
select pass('accepts a sitting listing at every limit');

select throws_like($$update public.sitting_listings set place=repeat('а',501) where id='54000000-0000-4000-8000-000000000002'$$,
  'Байршил хэт урт байна%', 'rejects a long place');
select throws_like($$update public.sitting_listings set experience=repeat('а',501) where id='54000000-0000-4000-8000-000000000002'$$,
  'Туршлагын мэдээлэл хэт урт байна%', 'rejects a long experience');
select throws_like($$update public.sitting_listings set availability=repeat('а',501) where id='54000000-0000-4000-8000-000000000002'$$,
  'Цагийн мэдээлэл хэт урт байна%', 'rejects a long availability');
select throws_like($$update public.sitting_listings set price=-1 where id='54000000-0000-4000-8000-000000000002'$$,
  'Үнийн дүн буруу байна', 'rejects a negative price');
select throws_like($$update public.sitting_listings set price=100000001 where id='54000000-0000-4000-8000-000000000002'$$,
  'Үнийн дүн буруу байна', 'rejects a price above the limit');

select ok(position('RATE_LIMIT: Хэт олон удаа мэдээлэл илгээлээ.' in pg_get_functiondef('public.check_pet_rate_limit()'::regprocedure)) > 0,
  'pet limit has readable error text');
select ok(position('RATE_LIMIT: Хэт олон удаа зар нийтлээ.' in pg_get_functiondef('public.check_adoption_rate_limit()'::regprocedure)) > 0,
  'adoption limit has readable error text');
select ok((select bool_and(prosecdef and proconfig @> array['search_path=pg_catalog, public']) from pg_proc
  where oid in ('public.check_pet_rate_limit()'::regprocedure,'public.check_adoption_rate_limit()'::regprocedure)),
  'limits keep their owner rights and fixed search path');

select is((select count(*)::integer from pg_proc where pronamespace='public'::regnamespace and proname='match_pets_hybrid'), 1,
  'photo search has one version');
select ok(has_function_privilege('anon','public.match_pets_hybrid(extensions.vector,text,text,text,text,text,text,double precision,double precision,integer,double precision)','execute'),
  'visitors can still search by photo');

select * from finish();
rollback;

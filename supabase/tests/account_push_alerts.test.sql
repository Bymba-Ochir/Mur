begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(13);

insert into auth.users(id,email) values
  ('57000000-0000-4000-8000-000000000001','push-owner@example.invalid'),
  ('57000000-0000-4000-8000-000000000002','push-visitor@example.invalid');
insert into public.pets(id,status,type,created_by)
values ('57000000-0000-4000-8000-000000000003','lost','Муур','57000000-0000-4000-8000-000000000001');
insert into public.conversations(id,pet_id,initiator_id,owner_id)
values ('57000000-0000-4000-8000-000000000004','57000000-0000-4000-8000-000000000003','57000000-0000-4000-8000-000000000002','57000000-0000-4000-8000-000000000001');

select ok(not has_table_privilege('authenticated','public.push_subscriptions','INSERT') and not has_table_privilege('authenticated','public.push_subscriptions','UPDATE'), 'a browser cannot register a device for another account');
select ok(not has_function_privilege('authenticated','public.queue_account_push()','EXECUTE'), 'a browser cannot queue a push');
select ok(not has_function_privilege('anon','public.claim_background_job()','EXECUTE') and has_function_privilege('service_role','public.claim_background_job()','EXECUTE'), 'only the server claims jobs');

create temporary view push_jobs as select * from public.background_jobs j
  where j.kind='account-push' and j.payload->>'notificationId' in
    (select id::text from public.notifications where user_id in ('57000000-0000-4000-8000-000000000001','57000000-0000-4000-8000-000000000002'));

insert into public.push_subscriptions(endpoint,keys,user_id) values ('https://fcm.googleapis.com/fcm/send/vaccine-only','{}','57000000-0000-4000-8000-000000000001');
insert into public.messages(conversation_id,sender_id,content)
values ('57000000-0000-4000-8000-000000000004','57000000-0000-4000-8000-000000000002','private one');
select is((select count(*)::integer from push_jobs), 0, 'vaccine reminders alone do not turn on chat alerts');

insert into public.push_subscriptions(endpoint,keys,alerts_user_id) values ('https://fcm.googleapis.com/fcm/send/alerts','{}','57000000-0000-4000-8000-000000000001');
insert into public.messages(conversation_id,sender_id,content)
values ('57000000-0000-4000-8000-000000000004','57000000-0000-4000-8000-000000000002','private two');
select is((select count(*)::integer from push_jobs), 1, 'a chat message queues one push for a recipient who opted in');
select ok((select payload = jsonb_build_object('notificationId', payload->>'notificationId') from push_jobs), 'the job carries no message text or sender');

insert into public.messages(conversation_id,sender_id,content)
values ('57000000-0000-4000-8000-000000000004','57000000-0000-4000-8000-000000000001','reply');
select is((select count(*)::integer from push_jobs), 1, 'the other person did not opt in and gets no push');

insert into public.notifications(user_id,type,title,body) values ('57000000-0000-4000-8000-000000000001','sighting','t','b');
select is((select count(*)::integer from push_jobs), 2, 'a sighting notification queues a push');
insert into public.notifications(user_id,type,title,body) values ('57000000-0000-4000-8000-000000000001','saved-search','t','b');
select is((select count(*)::integer from push_jobs), 2, 'other notification types stay in the app');

insert into public.profiles(id) values ('57000000-0000-4000-8000-000000000001') on conflict (id) do nothing;
update public.profiles set notification_preferences = coalesce(notification_preferences,'{}'::jsonb) || '{"messages":false}' where id='57000000-0000-4000-8000-000000000001';
insert into public.messages(conversation_id,sender_id,content)
values ('57000000-0000-4000-8000-000000000004','57000000-0000-4000-8000-000000000002','private three');
select is((select count(*)::integer from push_jobs), 2, 'turning message notifications off also stops the push');

update public.background_jobs set available_at = now() + interval '1 day' where kind <> 'account-push' and status = 'pending';
insert into public.background_jobs(dedupe_key,kind,payload,available_at) values ('test:old-cleanup','storage-cleanup','{}',now() - interval '1 day');
select is((select array_agg(kind) from (select (public.claim_background_job()).kind from generate_series(1,1)) first), array['account-push'], 'an alert goes before older cleanup work');
update public.background_jobs set available_at = now() + interval '1 day' where kind = 'account-push' and status = 'pending';
select is((select kind from public.claim_background_job()), 'storage-cleanup', 'cleanup work still runs when no alert waits');

delete from public.pets where id='57000000-0000-4000-8000-000000000003';
delete from auth.users where id='57000000-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.push_subscriptions where endpoint like '%/fcm/send/alerts'), 0, 'deleting the account removes the device registration');
select * from finish();
rollback;

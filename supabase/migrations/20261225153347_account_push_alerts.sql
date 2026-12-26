-- Listing owners can choose to receive "I saw this" reports and chat messages on
-- a device. Run BEFORE deploying the code that uses the new column.
begin;
set local lock_timeout = '5s';

-- plpgsql would accept a missing helper and then fail on every job, so stop here instead.
do $$
begin
  if to_regprocedure('public.claim_background_job_kinds(text[])') is null
    or to_regprocedure('public.enqueue_background_job(text,text,jsonb)') is null then
    raise exception 'Background job helpers are missing; nothing was changed';
  end if;
end;
$$;

-- user_id already means "vaccine reminders are on", so this choice is stored apart.
alter table public.push_subscriptions
  add column if not exists alerts_user_id uuid references auth.users(id) on delete cascade;
create index if not exists push_subscriptions_alerts_user_idx
  on public.push_subscriptions(alerts_user_id, id) where alerts_user_id is not null;

alter table public.background_jobs drop constraint if exists background_jobs_kind_check;
alter table public.background_jobs add constraint background_jobs_kind_check
  check (kind in ('nearby-push','sighting-notification','storage-cleanup','avatar-cleanup','pet-image-embedding','account-push'));

-- Jobs of the new kind only exist after someone turns alerts on in the new code.
-- One run handles few jobs, so news for a waiting owner goes before older cleanup work.
create or replace function public.claim_background_job()
returns setof public.background_jobs language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  return query select * from public.claim_background_job_kinds(array['sighting-notification','account-push']);
  if not found then
    return query select * from public.claim_background_job_kinds(array['nearby-push','storage-cleanup','avatar-cleanup']);
  end if;
end;
$$;

-- The in-app notification stays the source of truth. Its row already respects the
-- recipient's message preference, and its ID keeps the job unique.
create or replace function public.queue_account_push()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if exists (select 1 from public.push_subscriptions where alerts_user_id = new.user_id) then
    perform public.enqueue_background_job('account-push', 'account-push:' || new.id::text,
      jsonb_build_object('notificationId', new.id));
  end if;
  return new;
end;
$$;
drop trigger if exists account_push_job on public.notifications;
create trigger account_push_job after insert on public.notifications
  for each row when (new.type in ('sighting','message')) execute function public.queue_account_push();

revoke all on function public.queue_account_push() from public, anon, authenticated;
revoke all on function public.claim_background_job() from public, anon, authenticated;
grant execute on function public.claim_background_job() to service_role;

notify pgrst, 'reload schema';
commit;

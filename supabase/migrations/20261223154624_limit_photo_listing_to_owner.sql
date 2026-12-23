-- Public buckets serve known URLs without a policy. These policies only decide
-- who can list objects and read them through the API, so limit both to the owner.
begin;

drop policy if exists "Public photo read" on storage.objects;
drop policy if exists "Users read own pet photos" on storage.objects;
create policy "Users read own pet photos" on storage.objects for select to authenticated
  using (
    bucket_id = 'pet-photos'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or owner_id = (select auth.uid())::text
    )
  );

drop policy if exists "Public avatar read" on storage.objects;
drop policy if exists "Users read own avatar" on storage.objects;
create policy "Users read own avatar" on storage.objects for select to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

commit;

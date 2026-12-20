-- New private bucket. Never silently strand uploads from an earlier installation.
do $$
begin
  if exists(select from storage.objects where bucket_id='progress-photos') or
     exists(select from public.progress_photos where url like 'http%') then
    raise exception 'Migrate legacy photos with the Storage API before switching policies';
  end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('gym-progress-private','gym-progress-private',false,8388608,
  array['image/jpeg','image/png','image/webp','image/avif','image/heic','image/heif'])
on conflict(id) do nothing;
do $$
begin
  if not exists(select from storage.buckets where id='gym-progress-private' and public=false) then
    raise exception 'Private bucket unavailable';
  end if;
end $$;
-- These policies replace the old upload/read rules on the empty public bucket.
alter policy progress_photos_upload on storage.objects to authenticated with check(
 bucket_id='gym-progress-private' and (storage.foldername(name))[1]=auth.uid()::text);
alter policy progress_photos_delete on storage.objects to authenticated using(
 bucket_id='gym-progress-private' and (storage.foldername(name))[1]=auth.uid()::text);
-- progress_photos already permits only the owner and active coaches on explicitly shared rows.
alter policy progress_photos_read on storage.objects to authenticated using(
 bucket_id='gym-progress-private' and (
  (storage.foldername(name))[1]=auth.uid()::text or exists(
    select 1 from public.progress_photos p where p.path=storage.objects.name
      and p.user_id::text=(storage.foldername(storage.objects.name))[1]
      and p.shared_with_coach and exists(select from public.coach_clients c
        where c.coach_id=auth.uid() and c.status='active' and c.client_id=p.user_id)
  )
 ));

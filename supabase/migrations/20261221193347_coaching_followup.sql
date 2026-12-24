-- An invitation must be accepted by the athlete. Only its status and grants are editable.
alter table public.coach_clients
 add column share_metrics boolean not null default false,
 add column share_photos boolean not null default false;
alter policy coach_clients_insert on public.coach_clients with check (
 coach_id=(select auth.uid()) and coach_id<>client_id and status='pending'
 and not share_metrics and not share_photos
);
alter policy coach_clients_update on public.coach_clients
 using (client_id=(select auth.uid()))
 with check (client_id=(select auth.uid()) and status='active');
revoke update on public.coach_clients from public,anon,authenticated;
grant update(status,share_metrics,share_photos) on public.coach_clients to authenticated;

alter policy body_metrics_coach on public.body_metrics using (
 user_id in (select client_id from public.coach_clients
 where coach_id=(select auth.uid()) and status='active' and share_metrics));
alter policy progress_photos_coach on public.progress_photos using (
 shared_with_coach and user_id in (select client_id from public.coach_clients
 where coach_id=(select auth.uid()) and status='active' and share_photos));
alter policy progress_photos_read on storage.objects to authenticated using (
 bucket_id='gym-progress-private' and (
  (storage.foldername(name))[1]=auth.uid()::text or exists(
   select from public.progress_photos p where p.path=storage.objects.name
   and p.user_id::text=(storage.foldername(storage.objects.name))[1]
   and p.shared_with_coach and exists(select from public.coach_clients c
    where c.client_id=p.user_id and c.coach_id=auth.uid() and c.status='active' and c.share_photos)
  )
 ));
-- A coach may compare the snapshot only for a finished workout on their own assignment.
create policy coach_assigned_target on public.workout_targets for select to authenticated using (
 exists(select from public.workout_sessions s join public.routines r on r.id=s.routine_id and s.user_id=r.user_id
 join public.coach_clients c on c.client_id=s.user_id and c.coach_id=r.assigned_by
 where s.id=session_id and s.completed_at is not null and c.status='active' and c.coach_id=(select auth.uid())));

create table public.training_reviews (
 session_id uuid primary key references public.workout_sessions(id) on delete cascade,
 client_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 relation_id uuid references public.coach_clients(id) on delete set null,
 feeling text not null check(feeling in ('light','right','heavy')),
 comment text not null default '' check(length(comment)<=600),
 wants_reply boolean not null default false,
 updated_at timestamptz not null default now()
);
create index reviews_relation on public.training_reviews(relation_id,updated_at desc);
create index reviews_client on public.training_reviews(client_id);
alter table public.training_reviews enable row level security;
revoke all on public.training_reviews from public,anon,authenticated;
grant select,insert,update,delete on public.training_reviews to authenticated;
create policy manage_review on public.training_reviews for all to authenticated
 using (client_id=(select auth.uid()))
 with check (client_id=(select auth.uid()) and exists(select from public.workout_sessions s
   where s.id=session_id and s.user_id=(select auth.uid()) and s.completed_at is not null)
   and (relation_id is null or exists(select from public.coach_clients c where c.id=relation_id
     and c.client_id=(select auth.uid()) and c.status='active')));
create policy chosen_reviewer on public.training_reviews for select to authenticated using (
 exists(select from public.coach_clients c where c.id=relation_id and c.status='active'
 and c.client_id=training_reviews.client_id and c.coach_id=(select auth.uid())));
create function public.stamp_review() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 new.updated_at:=now();
 if new.relation_id is null then new.wants_reply:=false; end if;
 return new;
end $$;
create trigger stamp_review before insert or update on public.training_reviews for each row execute function public.stamp_review();

-- Snapshot the reference so re-saving sets (delete + reinsert) cannot redirect feedback.
create table public.coach_feedback (
 id uuid primary key default gen_random_uuid(),
 relation_id uuid not null references public.coach_clients(id) on delete cascade,
 session_id uuid not null references public.workout_sessions(id) on delete cascade,
 exercise_id text not null,
 exercise_name text not null,
 exercise_position integer not null,
 set_number integer,
 original jsonb,
 body text not null check(length(btrim(body)) between 1 and 700),
 created_at timestamptz not null default now(),
 seen boolean not null default false
);
create index feedback_relation on public.coach_feedback(relation_id,created_at desc);
create index feedback_session on public.coach_feedback(session_id);
alter table public.coach_feedback enable row level security;
revoke all on public.coach_feedback from public,anon,authenticated;
grant select,insert on public.coach_feedback to authenticated;
grant update(seen) on public.coach_feedback to authenticated;
create policy feedback_read on public.coach_feedback for select to authenticated using (
 exists(select from public.coach_clients c where c.id=relation_id and c.status='active'
 and (select auth.uid()) in (c.coach_id,c.client_id)));
create policy feedback_seen on public.coach_feedback for update to authenticated using (
 exists(select from public.coach_clients c where c.id=relation_id and c.status='active' and c.client_id=(select auth.uid())))
 with check (seen and exists(select from public.coach_clients c where c.id=relation_id and c.status='active' and c.client_id=(select auth.uid())));
create policy feedback_write on public.coach_feedback for insert to authenticated with check (
 exists(select from public.coach_clients c join public.workout_sessions s on s.user_id=c.client_id
 where c.id=relation_id and c.status='active' and c.coach_id=(select auth.uid())
 and s.id=session_id and s.completed_at is not null));
create function public.capture_feedback() returns trigger language plpgsql security invoker set search_path='' as $$
declare item public.workout_sets;
begin
 select * into strict item from public.workout_sets w where w.session_id=new.session_id
 and w.exercise_id=new.exercise_id and w.position=new.exercise_position and w.completed
 and (new.set_number is null or new.set_number=w.set_number) order by w.set_number limit 1;
 new.exercise_name:=coalesce(item.exercise_name,item.exercise_id);
 new.original:=case when new.set_number is null then null else jsonb_build_object(
   'measurement',item.measurement,'weight',item.weight,'reps',item.reps,'unilateral',item.unilateral,
   'left_reps',item.left_reps,'right_reps',item.right_reps,'elapsed_s',item.elapsed_s,'distance_m',item.distance_m) end;
 new.seen:=false; new.created_at:=now();
 return new;
end $$;
create trigger capture_feedback before insert on public.coach_feedback for each row execute function public.capture_feedback();

create table public.coach_checks (
 relation_id uuid not null references public.coach_clients(id) on delete cascade,
 session_id uuid not null references public.workout_sessions(id) on delete cascade,
 checked_at timestamptz not null default now(), primary key(relation_id,session_id)
);
create index checks_session on public.coach_checks(session_id);
alter table public.coach_checks enable row level security;
revoke all on public.coach_checks from public,anon,authenticated;
grant select,insert,update,delete on public.coach_checks to authenticated;
create policy coach_triage on public.coach_checks for all to authenticated using (
 exists(select from public.coach_clients c join public.workout_sessions s on s.user_id=c.client_id
 where c.id=relation_id and c.coach_id=(select auth.uid()) and c.status='active'
 and s.id=session_id and s.completed_at is not null));
create function public.stamp_check() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.checked_at:=now(); return new; end $$;
create trigger stamp_check before insert or update on public.coach_checks for each row execute function public.stamp_check();

-- Retain assignment history for the athlete even when the relationship ends.
create table public.coach_changes (
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references auth.users(id) on delete cascade,
 relation_id uuid references public.coach_clients(id) on delete set null,
 routine_id uuid not null, routine_name text not null, day_name text not null,
 exercise_name text, prior jsonb, current_plan jsonb,
 changed_at timestamptz not null default now(), seen boolean not null default false
);
create index changes_client on public.coach_changes(client_id,changed_at desc);
create index changes_relation on public.coach_changes(relation_id);
alter table public.coach_changes enable row level security;
revoke all on public.coach_changes from public,anon,authenticated;
grant select,insert on public.coach_changes to authenticated;
grant update(seen) on public.coach_changes to authenticated;
create policy read_changes on public.coach_changes for select to authenticated using (client_id=(select auth.uid()) or
 exists(select from public.coach_clients c where c.id=relation_id and c.status='active' and c.coach_id=(select auth.uid())));
create policy acknowledge_changes on public.coach_changes for update to authenticated using(client_id=(select auth.uid())) with check(client_id=(select auth.uid()) and seen);
create policy record_changes on public.coach_changes for insert to authenticated with check (
 pg_trigger_depth()>0 and exists(select from public.coach_clients c where c.id=relation_id
 and c.client_id=coach_changes.client_id and c.coach_id=(select auth.uid()) and c.status='active'));
create function public.log_assignment_change() returns trigger language plpgsql security invoker set search_path='' as $$
declare
 prev jsonb:=to_jsonb(old); nxt jsonb:=to_jsonb(new);
 rowdata jsonb:=coalesce(nxt,prev);
 day_label text; rid uuid; exercise_label text;
begin
 if tg_table_name='routine_exercises' then
   select d.routine_id,d.name into rid,day_label from public.routine_days d where d.id=(rowdata->>'day_id')::uuid;
   select name into exercise_label from public.exercises where id=rowdata->>'exercise_id';
   exercise_label:=coalesce(exercise_label,rowdata->>'exercise_id');
 else
   rid:=(rowdata->>'routine_id')::uuid; day_label:=rowdata->>'name';
 end if;
 if rid is null or prev is not distinct from nxt then return null; end if;
 insert into public.coach_changes(client_id,relation_id,routine_id,routine_name,day_name,exercise_name,prior,current_plan)
 select r.user_id,c.id,r.id,r.name,day_label,exercise_label,prev,nxt
 from public.routines r join public.coach_clients c on c.client_id=r.user_id and c.coach_id=r.assigned_by
 where r.id=rid and r.assigned_by=auth.uid() and c.status='active';
 return null;
end $$;
create trigger track_coach_exercise after insert or update or delete on public.routine_exercises for each row execute function public.log_assignment_change();
create trigger track_coach_day after insert or update or delete on public.routine_days for each row execute function public.log_assignment_change();

revoke execute on function public.log_assignment_change(),public.stamp_check(),public.capture_feedback(),public.stamp_review() from public,anon,authenticated;

-- Small pilot only. One short clip per athlete/exercise, seven days, no public URLs.
-- List views select metadata only. The video itself is fetched on explicit play.
create table public.coach_clips (
 id uuid primary key default gen_random_uuid(),
 relation_id uuid not null references public.coach_clients(id) on delete cascade,
 client_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 session_id uuid not null references public.workout_sessions(id) on delete cascade,
 exercise_id text not null,
 mime text not null check(mime in ('video/mp4','video/quicktime','video/webm')),
 content text not null check(octet_length(content) between 4 and 4194304),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '7 days',
 unique(client_id,exercise_id)
);
create index clips_relation on public.coach_clips(relation_id);
create index clips_session on public.coach_clips(session_id);
create index clips_expiry on public.coach_clips(expires_at);
alter table public.coach_clips enable row level security;
revoke all on public.coach_clips from public,anon,authenticated;
grant select,delete on public.coach_clips to authenticated;
grant insert(relation_id,session_id,exercise_id,mime,content) on public.coach_clips to authenticated;
grant select,delete on public.coach_clips to service_role;
create policy clip_create on public.coach_clips for insert to authenticated with check (
 client_id=(select auth.uid()) and exists(select from public.coach_clients c where c.id=relation_id
 and c.client_id=(select auth.uid()) and c.status='active')
 and exists(select from public.workout_sets w join public.workout_sessions s on s.id=w.session_id
 where w.session_id=coach_clips.session_id and w.exercise_id=coach_clips.exercise_id and w.completed
 and s.user_id=(select auth.uid()) and s.completed_at is not null));
create policy clip_view on public.coach_clips for select to authenticated using (
 expires_at>now() and exists(select from public.coach_clients c where c.id=relation_id
 and c.status='active' and (select auth.uid()) in (c.coach_id,c.client_id)));
create policy clip_remove on public.coach_clips for delete to authenticated using (client_id=(select auth.uid()));
-- Remove expired rows daily. RLS denies reads immediately at expiry.
create function public.sweep_coach_clips() returns bigint language sql security invoker set search_path='' as $$
 with removed as (delete from public.coach_clips where expires_at<=now() returning 1)
 select count(*) from removed;
$$;
revoke execute on function public.sweep_coach_clips() from public,anon,authenticated;
grant execute on function public.sweep_coach_clips() to service_role;

-- An overdue daily job must not prevent a new clip for the same exercise.
-- A trigger needs this narrowly scoped privilege because expired clips are invisible.
create function public.release_expired_clip() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 delete from public.coach_clips
 where client_id=auth.uid() and exercise_id=new.exercise_id and expires_at<=now();
 return new;
end $$;
revoke execute on function public.release_expired_clip() from public,anon,authenticated;
create trigger release_expired_clip before insert on public.coach_clips
 for each row execute function public.release_expired_clip();

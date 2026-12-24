-- Private labels for one exercise in one workout. Never included in the social feed.
create table public.exercise_contexts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id text not null,
  place text not null check(length(btrim(place)) between 1 and 50),
  station text not null default '' check(length(station)<=50),
  variation text not null default '' check(length(variation)<=50),
  primary key(user_id, session_id, exercise_id)
);
create index exercise_contexts_session_idx on public.exercise_contexts(session_id);
alter table public.exercise_contexts enable row level security;
revoke all on public.exercise_contexts from public,anon,authenticated;
grant select,insert,update,delete on public.exercise_contexts to authenticated;
create policy own_context on public.exercise_contexts for all to authenticated
 using (user_id=(select auth.uid())) with check (
 user_id=(select auth.uid()) and exists (
 select from public.workout_sessions s join public.workout_sets w on s.id=w.session_id
 where s.user_id=(select auth.uid()) and s.id=exercise_contexts.session_id
 and w.exercise_id=exercise_contexts.exercise_id and s.completed_at is not null
 ));

-- Validation and insertion use the same path. Serialize simultaneous imports per owner.
create function public.import_training_csv(p_rows jsonb, p_save boolean default false)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 me uuid:=auth.uid();
 item jsonb; sid uuid; started timestamptz; duration int; title text; n int;
 seen timestamptz[]:='{}'; skipped int[]:='{}'; i int:=0; written int:=0;
begin
 if me is null or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 5000 then raise exception 'Invalid import'; end if;
 if p_save then perform pg_advisory_xact_lock(hashtextextended(me::text,37)); end if;
 for item in select value from jsonb_array_elements(p_rows) loop
   started:=(item->>'time')::timestamptz;
   title:=item->>'name';
   duration:=(item->>'seconds')::int;
   if started is null or not isfinite(started) or duration<0 or title is null or length(title)>250
      or jsonb_typeof(item->'sets') is distinct from 'array' or jsonb_array_length(item->'sets') not between 1 and 2000
   then raise exception 'Invalid session'; end if;
   if started=any(seen) or exists(select from public.workout_sessions s where s.user_id=me and
      (s.performed_at=started or s.id::text=item->>'source' or
       ((item->>'dateOnly')::boolean and (s.performed_at at time zone 'Europe/Brussels')::date=(started at time zone 'Europe/Brussels')::date
         and lower(s.day_name)=lower(title)))) then
     skipped:=array_append(skipped,i);
   else
     if exists (
       select from jsonb_populate_recordset(null::public.workout_sets,item->'sets') w
       left join public.exercises e on e.id=w.exercise_id and (e.owner_id is null or e.owner_id=me)
       where e.id is null or w.set_number is null or w.set_number<1 or w.position is null or w.position<0
       or w.set_type is null or w.set_type not in ('normal','drop','warmup','failure')
       or w.weight<0 or w.one_rep_max<0 or w.rir<0 or w.unilateral is null or w.measurement is null
       or (w.measurement not in ('time','distance') and coalesce(w.reps,0)<1)
     ) then raise exception 'Invalid set'; end if;
     if p_save then
       insert into public.workout_sessions(user_id,day_name,performed_at,completed_at,duration_seconds,shared)
       values(me,title,started,started+coalesce(duration,0)*interval '1 second',duration,false) returning id into sid;
       insert into public.workout_sets(session_id,exercise_id,exercise_name,set_number,reps,weight,one_rep_max,rir,set_type,
         completed,unilateral,position,input_unit,measurement,elapsed_s,distance_m,left_reps,right_reps)
       select sid,e.id,e.name,w.set_number,w.reps,w.weight,w.one_rep_max,w.rir,w.set_type,
         true,w.unilateral,w.position,w.input_unit,w.measurement,w.elapsed_s,w.distance_m,w.left_reps,w.right_reps
       from jsonb_populate_recordset(null::public.workout_sets,item->'sets') w join public.exercises e on e.id=w.exercise_id;
       get diagnostics n = row_count;
       if n<>jsonb_array_length(item->'sets') then raise exception 'Incomplete import';end if;
       written:=written+1;
     end if;
   end if;
   seen:=array_append(seen,started); i:=i+1;
 end loop;
 return jsonb_build_object('duplicates',skipped,'saved',written);
end $$;

-- One consistent snapshot. Never export credentials, device tokens, sharing or coach privileges.
create function public.training_archive() returns jsonb
language sql stable security invoker set search_path=''
as $$
 with plans as (select id from public.routines where user_id=auth.uid()),
 days as (select id from public.routine_days where routine_id in (select id from plans)),
 sessions as (select id from public.workout_sessions where user_id=auth.uid())
 select jsonb_build_object(
   'format','gymapp-v1','account',auth.uid(),'created',now(),
   'preferences',(select jsonb_build_object('weight_unit',weight_unit,'lang',lang,
      'legacy_kg_confirmed',legacy_kg_confirmed,'calorie_goal',calorie_goal,'protein_goal',protein_goal)
      from public.profiles where id=auth.uid()),
   'exercises',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.name,x.category,x.level,x.mechanic,x.force,x.equipment,x.primary_muscles,x.secondary_muscles,x.instructions,x.image_urls
      from public.exercises x where x.owner_id=auth.uid()
   ) t),'[]'::jsonb),
   'routine_folders',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.name,x.position,x.created_at
      from public.routine_folders x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'routines',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.name,x.description,x.created_at,x.folder_id,x.position,x.rotate_days
      from public.routines x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'routine_days',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.routine_id,x.name,x.day_type,x.day_order,x.weekday
      from public.routine_days x where x.routine_id in (select id from plans)
   ) t),'[]'::jsonb),
   'routine_exercises',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.day_id,x.exercise_id,x.position,x.sets,x.reps,x.weight,x.one_rep_max,x.rir,x.notes,x.rest_seconds,x.superset_group,x.reps_max,x.rest,x.rir_max,x.unilateral,x.warmup_sets,x.input_unit,x.use_target_weight
      from public.routine_exercises x where x.day_id in (select id from days)
   ) t),'[]'::jsonb),
   'routine_calendar',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.routine_id,x.revision,x.moves,x.previous
      from public.routine_calendar x where x.routine_id in (select id from plans)
   ) t),'[]'::jsonb),
   'routine_programs',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.routine_id,x.start_day,x.weeks,x.revision
      from public.routine_programs x where x.routine_id in (select id from plans)
   ) t),'[]'::jsonb),
   'workout_sessions',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.routine_id,x.day_id,x.day_name,x.performed_at,x.notes,x.duration_seconds,x.completed_at,x.pr_count
      from public.workout_sessions x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'workout_sets',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.session_id,x.exercise_id,x.exercise_name,x.set_number,x.reps,x.weight,x.one_rep_max,x.rir,x.set_type,x.completed,x.unilateral,x.position,x.input_unit,x.measurement,x.elapsed_s,x.distance_m,x.left_reps,x.right_reps
      from public.workout_sets x where x.session_id in (select id from sessions)
   ) t),'[]'::jsonb),
   'workout_targets',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.session_id,x.plan
      from public.workout_targets x where x.session_id in (select id from sessions)
   ) t),'[]'::jsonb),
   'exercise_aliases',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.exercise_id,x.alias
      from public.exercise_aliases x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'exercise_favorites',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.exercise_id
      from public.exercise_favorites x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'exercise_contexts',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.session_id,x.exercise_id,x.place,x.station,x.variation
      from public.exercise_contexts x where x.user_id=auth.uid() and exists(select from public.workout_sets w where w.session_id=x.session_id and w.exercise_id=x.exercise_id)
   ) t),'[]'::jsonb),
   'goals',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.kind,x.exercise_id,x.target,x.created_at,x.input_unit,x.target_reps
      from public.goals x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'body_metrics',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.measured_at,x.weight,x.body_fat,x.chest,x.waist,x.arms,x.thighs,x.notes,x.input_unit
      from public.body_metrics x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'nutrition_logs',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.log_date,x.calories,x.protein,x.carbs,x.fat,x.updated_at
      from public.nutrition_logs x where x.user_id=auth.uid()
   ) t),'[]'::jsonb),
   'progress_photos',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select x.id,x.path,x.taken_on,x.created_at
      from public.progress_photos x where x.user_id=auth.uid()
   ) t),'[]'::jsonb)
 ) where auth.uid() is not null;
$$;

-- Only insert explicitly listed fields. All existing primary keys are protected.
create function public.restore_training_archive(p_data jsonb, p_preferences boolean default false)
returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 me uuid:=auth.uid(); n int; result jsonb:='{}'; pref jsonb:=p_data->'preferences';
begin
 if me is null or p_data->>'format' is distinct from 'gymapp-v1' or p_data->>'account' is distinct from me::text
    or exists(select from unnest(array['exercises','routine_folders','routines','routine_days','routine_exercises','routine_calendar','routine_programs','workout_sessions','workout_sets','workout_targets','exercise_aliases','exercise_favorites','exercise_contexts','goals','body_metrics','nutrition_logs','progress_photos']) k
      where jsonb_typeof(p_data->k) is distinct from 'array')
 then raise exception 'Invalid backup';end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,37));
 insert into public.exercises(id,name,category,level,mechanic,force,equipment,primary_muscles,secondary_muscles,instructions,image_urls,owner_id)
 select x.id,x.name,x.category,x.level,x.mechanic,x.force,x.equipment,x.primary_muscles,x.secondary_muscles,x.instructions,x.image_urls,me
 from jsonb_populate_recordset(null::public.exercises,p_data->'exercises') x where x.id like 'custom\_%' and not exists(select from unnest(x.image_urls) u where u !~ '^https://[a-z0-9.-]+\.supabase\.co/storage/v1/object/public/exercise-images/');
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'exercises') then raise exception 'Invalid exercises';end if;
 result:=result||jsonb_build_object('exercises',n);
 insert into public.routine_folders(id,user_id,name,position,created_at)
 select x.id,me,x.name,x.position,x.created_at
 from jsonb_populate_recordset(null::public.routine_folders,p_data->'routine_folders') x;
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'routine_folders') then raise exception 'Invalid routine_folders';end if;
 result:=result||jsonb_build_object('routine_folders',n);
 insert into public.routines(id,user_id,name,description,created_at,folder_id,position,assigned_by,rotate_days)
 select x.id,me,x.name,x.description,x.created_at,x.folder_id,x.position,null,x.rotate_days
 from jsonb_populate_recordset(null::public.routines,p_data->'routines') x where x.folder_id is null or exists(select from public.routine_folders f where f.id=x.folder_id and f.user_id=me);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'routines') then raise exception 'Invalid routines';end if;
 result:=result||jsonb_build_object('routines',n);
 insert into public.routine_days(id,routine_id,name,day_type,day_order,weekday)
 select x.id,x.routine_id,x.name,x.day_type,x.day_order,x.weekday
 from jsonb_populate_recordset(null::public.routine_days,p_data->'routine_days') x where x.routine_id::text in (select p->>'id' from jsonb_array_elements(p_data->'routines') p);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'routine_days') then raise exception 'Invalid routine_days';end if;
 result:=result||jsonb_build_object('routine_days',n);
 insert into public.routine_exercises(id,day_id,exercise_id,position,sets,reps,weight,one_rep_max,rir,notes,rest_seconds,superset_group,reps_max,rest,rir_max,unilateral,warmup_sets,input_unit,use_target_weight)
 select x.id,x.day_id,x.exercise_id,x.position,x.sets,x.reps,x.weight,x.one_rep_max,x.rir,x.notes,x.rest_seconds,x.superset_group,x.reps_max,x.rest,x.rir_max,x.unilateral,x.warmup_sets,x.input_unit,x.use_target_weight
 from jsonb_populate_recordset(null::public.routine_exercises,p_data->'routine_exercises') x where x.day_id::text in (select p->>'id' from jsonb_array_elements(p_data->'routine_days') p);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'routine_exercises') then raise exception 'Invalid routine_exercises';end if;
 result:=result||jsonb_build_object('routine_exercises',n);
 insert into public.routine_calendar(routine_id,revision,moves,previous)
 select x.routine_id,x.revision,x.moves,x.previous
 from jsonb_populate_recordset(null::public.routine_calendar,p_data->'routine_calendar') x where x.routine_id::text in (select p->>'id' from jsonb_array_elements(p_data->'routines') p);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'routine_calendar') then raise exception 'Invalid routine_calendar';end if;
 result:=result||jsonb_build_object('routine_calendar',n);
 insert into public.routine_programs(routine_id,start_day,weeks,revision)
 select x.routine_id,x.start_day,x.weeks,x.revision
 from jsonb_populate_recordset(null::public.routine_programs,p_data->'routine_programs') x where x.routine_id::text in (select p->>'id' from jsonb_array_elements(p_data->'routines') p);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'routine_programs') then raise exception 'Invalid routine_programs';end if;
 result:=result||jsonb_build_object('routine_programs',n);
 insert into public.workout_sessions(id,user_id,routine_id,day_id,day_name,performed_at,notes,duration_seconds,shared,completed_at,pr_count,sync_receipt)
 select x.id,me,x.routine_id,x.day_id,x.day_name,x.performed_at,x.notes,x.duration_seconds,false,x.completed_at,x.pr_count,null
 from jsonb_populate_recordset(null::public.workout_sessions,p_data->'workout_sessions') x where (x.routine_id is null or exists(select from public.routines r where r.id=x.routine_id and r.user_id=me))
 and (x.day_id is null or exists(select from public.routine_days d join public.routines r on r.id=d.routine_id where d.id=x.day_id and r.user_id=me));
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'workout_sessions') then raise exception 'Invalid workout_sessions';end if;
 result:=result||jsonb_build_object('workout_sessions',n);
 insert into public.workout_sets(id,session_id,exercise_id,exercise_name,set_number,reps,weight,one_rep_max,rir,set_type,completed,unilateral,position,input_unit,measurement,elapsed_s,distance_m,left_reps,right_reps)
 select x.id,x.session_id,x.exercise_id,x.exercise_name,x.set_number,x.reps,x.weight,x.one_rep_max,x.rir,x.set_type,x.completed,x.unilateral,x.position,x.input_unit,x.measurement,x.elapsed_s,x.distance_m,x.left_reps,x.right_reps
 from jsonb_populate_recordset(null::public.workout_sets,p_data->'workout_sets') x where x.session_id::text in (select p->>'id' from jsonb_array_elements(p_data->'workout_sessions') p);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'workout_sets') then raise exception 'Invalid workout_sets';end if;
 result:=result||jsonb_build_object('workout_sets',n);
 insert into public.workout_targets(session_id,plan)
 select x.session_id,x.plan
 from jsonb_populate_recordset(null::public.workout_targets,p_data->'workout_targets') x where x.session_id::text in (select p->>'id' from jsonb_array_elements(p_data->'workout_sessions') p);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'workout_targets') then raise exception 'Invalid workout_targets';end if;
 result:=result||jsonb_build_object('workout_targets',n);
 insert into public.exercise_aliases(user_id,exercise_id,alias)
 select me,x.exercise_id,x.alias
 from jsonb_populate_recordset(null::public.exercise_aliases,p_data->'exercise_aliases') x;
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'exercise_aliases') then raise exception 'Invalid exercise_aliases';end if;
 result:=result||jsonb_build_object('exercise_aliases',n);
 insert into public.exercise_favorites(user_id,exercise_id)
 select me,x.exercise_id
 from jsonb_populate_recordset(null::public.exercise_favorites,p_data->'exercise_favorites') x;
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'exercise_favorites') then raise exception 'Invalid exercise_favorites';end if;
 result:=result||jsonb_build_object('exercise_favorites',n);
 insert into public.exercise_contexts(user_id,session_id,exercise_id,place,station,variation)
 select me,x.session_id,x.exercise_id,x.place,x.station,x.variation
 from jsonb_populate_recordset(null::public.exercise_contexts,p_data->'exercise_contexts') x where x.session_id::text in (select p->>'id' from jsonb_array_elements(p_data->'workout_sessions') p);
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'exercise_contexts') then raise exception 'Invalid exercise_contexts';end if;
 result:=result||jsonb_build_object('exercise_contexts',n);
 insert into public.goals(id,user_id,kind,exercise_id,target,created_at,input_unit,target_reps)
 select x.id,me,x.kind,x.exercise_id,x.target,x.created_at,x.input_unit,x.target_reps
 from jsonb_populate_recordset(null::public.goals,p_data->'goals') x;
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'goals') then raise exception 'Invalid goals';end if;
 result:=result||jsonb_build_object('goals',n);
 insert into public.body_metrics(id,user_id,measured_at,weight,body_fat,chest,waist,arms,thighs,notes,input_unit)
 select x.id,me,x.measured_at,x.weight,x.body_fat,x.chest,x.waist,x.arms,x.thighs,x.notes,x.input_unit
 from jsonb_populate_recordset(null::public.body_metrics,p_data->'body_metrics') x;
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'body_metrics') then raise exception 'Invalid body_metrics';end if;
 result:=result||jsonb_build_object('body_metrics',n);
 insert into public.nutrition_logs(user_id,log_date,calories,protein,carbs,fat,updated_at)
 select me,x.log_date,x.calories,x.protein,x.carbs,x.fat,x.updated_at
 from jsonb_populate_recordset(null::public.nutrition_logs,p_data->'nutrition_logs') x;
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'nutrition_logs') then raise exception 'Invalid nutrition_logs';end if;
 result:=result||jsonb_build_object('nutrition_logs',n);
 insert into public.progress_photos(id,user_id,url,path,taken_on,shared_with_coach,created_at)
 select x.id,me,'/api/progress-photo/'||x.id::text,x.path,x.taken_on,false,x.created_at
 from jsonb_populate_recordset(null::public.progress_photos,p_data->'progress_photos') x where split_part(x.path,'/',1)=me::text and x.path ~ '^[a-f0-9-]+/[a-f0-9-]+\.(jpg|jpeg|png|webp|heic|heif|avif)$';
 get diagnostics n = row_count;
 if n<>jsonb_array_length(p_data->'progress_photos') then raise exception 'Invalid progress_photos';end if;
 result:=result||jsonb_build_object('progress_photos',n);
 if p_preferences then
  update public.profiles set weight_unit=pref->>'weight_unit',lang=pref->>'lang',
    legacy_kg_confirmed=(pref->>'legacy_kg_confirmed')::boolean,
    calorie_goal=(pref->>'calorie_goal')::int,protein_goal=(pref->>'protein_goal')::int where id=me;
  if not found then raise exception 'Missing profile';end if;
 end if;
 return result;
end $$;
revoke all on function public.training_archive(),public.restore_training_archive(jsonb,boolean),public.import_training_csv(jsonb,boolean) from public,anon;
grant execute on function public.training_archive(),public.restore_training_archive(jsonb,boolean),public.import_training_csv(jsonb,boolean) to authenticated;

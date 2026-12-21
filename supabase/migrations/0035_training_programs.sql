-- Optional weekly changes. Routine edits and finished workouts keep separate lifetimes.
alter table public.routine_exercises add column use_target_weight boolean not null default false;
create table public.routine_programs (
 routine_id uuid primary key references public.routines(id) on delete cascade,
 start_day date not null check (extract(isodow from start_day)=1),
 weeks jsonb not null check(jsonb_typeof(weeks)='array' and jsonb_array_length(weeks) between 1 and 12 and octet_length(weeks::text)<500000),
 revision uuid not null default gen_random_uuid()
);
create table public.workout_targets (
 session_id uuid primary key references public.workout_sessions(id) on delete cascade,
 plan jsonb not null check(jsonb_typeof(plan->'entries')='array' and octet_length(plan::text)<500000)
);
alter table public.routine_programs enable row level security;
alter table public.workout_targets enable row level security;
revoke all on public.routine_programs,public.workout_targets from public,anon,authenticated;
grant select,insert,update on public.routine_programs to authenticated;
grant select,insert on public.workout_targets to authenticated;
create policy manage_own_program on public.routine_programs for all to authenticated
 using (exists(select from public.routines r where r.id=routine_id and r.user_id=(select auth.uid())))
 with check (exists(select from public.routines r where r.id=routine_id and r.user_id=(select auth.uid())));
create policy private_targets on public.workout_targets for all to authenticated
 using (exists(select from public.workout_sessions w where w.id=session_id and w.user_id=(select auth.uid())))
 with check (exists(select from public.workout_sessions w where w.id=session_id and w.user_id=(select auth.uid())));

create function public.create_starter_plan(p_id uuid,p_name text,p_days jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 d jsonb;
 day_ref uuid;
 step integer:=0;
begin
 if auth.uid() is null or p_id is null or nullif(trim(p_name),'') is null or
    jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days) not between 1 and 4 then
   raise exception 'Invalid starter plan';
 end if;
 insert into public.routines(id,user_id,name) values(p_id,auth.uid(),p_name) on conflict(id) do nothing;
 if not found then
   if exists(select from public.routines where id=p_id and user_id=auth.uid()) then return p_id; end if;
   raise exception 'Plan unavailable';
 end if;
 for d in select value from jsonb_array_elements(p_days) loop
   if jsonb_typeof(d->'items') is distinct from 'array' or jsonb_array_length(d->'items') not between 1 and 8 or
      coalesce((d->>'weekday')::integer,-1) not between 0 and 6 then raise exception 'Invalid day'; end if;
   insert into public.routine_days(routine_id,name,day_type,day_order,weekday)
    values(p_id,d->>'name','full_body',step,(d->>'weekday')::integer) returning id into day_ref;
   insert into public.routine_exercises(day_id,exercise_id,position,sets,reps,rest)
    select day_ref,e.id,ord-1,(x->>'sets')::integer,(x->>'reps')::integer,'90 sec'
    from jsonb_array_elements(d->'items') with ordinality as a(x,ord)
    join public.exercises e on e.id=x->>'id' and e.owner_id is null
    where (x->>'sets')::integer between 1 and 5 and (x->>'reps')::integer between 1 and 30;
   if (select count(*) from public.routine_exercises where day_id=day_ref)<>jsonb_array_length(d->'items') then
    raise exception 'Exercise unavailable';
   end if;
   step:=step+1;
 end loop;
 return p_id;
end;
$$;

-- Save starting targets and draft sets together, even if the request fails halfway.
create function public.begin_program_session(p_day uuid,p_routine uuid,p_started timestamptz,p_targets jsonb,p_sets jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare sid uuid;
begin
 insert into public.workout_sessions(user_id,routine_id,day_id,day_name,performed_at)
 select r.user_id,r.id,d.id,d.name,p_started from public.routines r join public.routine_days d on d.routine_id=r.id
 where r.user_id=auth.uid() and r.id=p_routine and d.id=p_day returning id into sid;
 if not found then raise exception 'Plan unavailable'; end if;
 insert into public.workout_targets(session_id,plan) values(sid,p_targets);
 perform public.store_training(sid,p_sets,null,0,false,false);
 return sid;
end;
$$;

-- A retried offline submission returns the original receipt and leaves its targets intact.
create function public.finish_planned_once(p_session uuid,p_receipt uuid,p_new boolean,p_started timestamptz,p_finished timestamptz,
 p_name text,p_day uuid,p_routine uuid,p_sets jsonb,p_notes text,p_seconds integer,p_targets jsonb)
returns text language plpgsql security invoker set search_path='' as $$
declare result text;
begin
 result:=public.finish_training_once(p_session,p_receipt,p_new,p_started,p_finished,p_name,p_day,p_routine,p_sets,p_notes,p_seconds);
 if result='saved' and p_new and p_targets is not null then
  insert into public.workout_targets(session_id,plan) values(p_session,p_targets);
 end if;
 return result;
end;
$$;

-- Only the explicitly selected fields change. Reject stale or unrelated plan rows atomically.
create function public.apply_training_changes(p_session uuid,p_changes jsonb)
returns void language plpgsql security invoker set search_path='' as $$
declare
 day_ref uuid;
 targets jsonb;
 change jsonb;
 goal jsonb;
 val numeric;
 field_name text;
begin
 select w.day_id,t.plan->'entries' into strict day_ref,targets
 from public.workout_sessions w join public.workout_targets t on t.session_id=w.id
 join public.routine_days d on d.id=w.day_id join public.routines r on r.id=d.routine_id
 where w.id=p_session and w.user_id=auth.uid() and w.completed_at is not null and r.user_id=auth.uid();
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 300 then raise exception 'Invalid selection';end if;
 for change in select value from jsonb_array_elements(p_changes) loop
  select value into strict goal from jsonb_array_elements(targets) where value->>'id'=change->>'id';
  val:=(change->>'actual')::numeric;
  field_name:=change->>'field';
  if val is null or val<=0 or field_name is null or field_name not in ('sets','weight','reps') or
   (field_name='sets' and val>50) or (field_name='weight' and val>5000) or (field_name='reps' and val>999) or
   (field_name<>'weight' and val<>trunc(val)) then raise exception 'Invalid value';end if;
  update public.routine_exercises e set
   sets=case when field_name='sets' then val::int else e.sets end,
   weight=case when field_name='weight' then val else e.weight end,
   input_unit=case when field_name='weight' then 'kg' else e.input_unit end,
   use_target_weight=case when field_name='weight' then true else e.use_target_weight end,
   reps=case when field_name='reps' then val::int else e.reps end,
   reps_max=case when field_name='reps' then null else e.reps_max end
  where e.id=(goal->>'id')::uuid and e.day_id=day_ref and e.exercise_id=goal->>'exercise_id'
   and e.unilateral is not distinct from (goal->>'unilateral')::boolean
   and case field_name
    when 'sets' then e.sets=(goal->'original'->>'sets')::int
    when 'weight' then e.weight is not distinct from (goal->'original'->>'weight')::numeric
    when 'reps' then e.reps=(goal->'original'->>'reps')::int and e.reps_max is not distinct from (goal->'original'->>'reps_max')::int
   end;
  if not found then raise exception 'Plan changed';end if;
 end loop;
end;
$$;
revoke all on function public.create_starter_plan(uuid,text,jsonb),public.begin_program_session(uuid,uuid,timestamptz,jsonb,jsonb),
 public.finish_planned_once(uuid,uuid,boolean,timestamptz,timestamptz,text,uuid,uuid,jsonb,text,integer,jsonb),public.apply_training_changes(uuid,jsonb) from public,anon;
grant execute on function public.create_starter_plan(uuid,text,jsonb),public.begin_program_session(uuid,uuid,timestamptz,jsonb,jsonb),
 public.finish_planned_once(uuid,uuid,boolean,timestamptz,timestamptz,text,uuid,uuid,jsonb,text,integer,jsonb),public.apply_training_changes(uuid,jsonb) to authenticated;

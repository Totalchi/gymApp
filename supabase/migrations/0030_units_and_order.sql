-- Quantities stay in kg. NULL means a legacy row whose original label was not recorded.
-- No rewrites of existing weights or routines.
alter table public.workout_sets add column if not exists input_unit text check(input_unit in ('kg','lb'));
alter table public.routine_exercises add column if not exists input_unit text check(input_unit in ('kg','lb'));
alter table public.body_metrics add column if not exists input_unit text check(input_unit in ('kg','lb'));
alter table public.goals add column if not exists input_unit text check(input_unit in ('kg','lb'));
alter table public.profiles add column if not exists legacy_kg_confirmed boolean not null default false;
create or replace function public.store_training(
  p_session uuid, p_sets jsonb, p_notes text, p_seconds integer,
  p_finish boolean, p_edit boolean
) returns void language plpgsql security invoker set search_path = ''
as $$
declare
  finished timestamptz;
begin
  select completed_at into finished from public.workout_sessions
    where id = p_session and user_id = auth.uid() for update;
  if not found or (finished is not null) is distinct from p_edit or
      (p_edit and p_finish is not true) then
    raise exception 'Workout unavailable or state changed';
  end if;
  if jsonb_typeof(p_sets) is distinct from 'array' or
      (p_finish and jsonb_array_length(p_sets) = 0) then
    raise exception 'Invalid workout';
  end if;
  delete from public.workout_sets where session_id = p_session;
  insert into public.workout_sets
    (session_id, exercise_id, exercise_name, set_number, reps, weight, input_unit, one_rep_max, rir,
     set_type, completed, unilateral, position)
  select p_session, s.exercise_id, s.exercise_name, s.set_number, s.reps, s.weight, s.input_unit,
    s.one_rep_max, s.rir, s.set_type, s.completed, s.unilateral, s.position
  from jsonb_populate_recordset(null::public.workout_sets, p_sets) s;
  if p_finish and exists (select 1 from public.workout_sets where session_id = p_session
    and (not completed or coalesce(reps,0) < 1 or weight < 0 or rir < 0)) then
    raise exception 'Incomplete set';
  end if;
  update public.workout_sessions
    set notes = p_notes,
      duration_seconds = case when p_finish and not p_edit then p_seconds else duration_seconds end,
      completed_at = case when p_finish then coalesce(finished,now()) else null end
    where id = p_session and user_id = auth.uid();
end;
$$;
revoke all on function public.store_training(uuid,jsonb,text,integer,boolean,boolean) from public, anon;
grant execute on function public.store_training(uuid,jsonb,text,integer,boolean,boolean) to authenticated;

-- Both drag and tap use one transaction. Reject stale lists or an incomplete update.
create or replace function public.arrange_routine(p_routine uuid, p_day uuid, p_ids uuid[],p_previous uuid[])
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  actual uuid[];
  affected integer;
begin
  perform 1 from public.routines where id=p_routine for update;
  if not found or auth.uid() is null or array_length(p_ids,1) is null then raise exception 'Routine unavailable'; end if;
  if p_day is null then
    select array_agg(id order by day_order,id) into actual from public.routine_days where routine_id=p_routine;
  else
    perform 1 from public.routine_days where id=p_day and routine_id=p_routine for update;
    if not found then raise exception 'Day unavailable'; end if;
    select array_agg(id order by position,id) into actual from public.routine_exercises where day_id=p_day;
  end if;
  if actual is null or actual is distinct from p_previous or cardinality(actual)<>cardinality(p_ids)
    or not (actual <@ p_ids and p_ids <@ actual) then raise exception 'Refresh routine'; end if;
  if p_day is null then
    update public.routine_days d set day_order=v.n-1
      from unnest(p_ids) with ordinality as v(id,n) where d.id=v.id and d.routine_id=p_routine;
  else
    update public.routine_exercises e set position=v.n-1
      from unnest(p_ids) with ordinality as v(id,n) where e.id=v.id and e.day_id=p_day;
  end if;
  get diagnostics affected = row_count;
  if affected<>cardinality(actual) then raise exception 'Reorder incomplete'; end if;
end;
$$;
revoke all on function public.arrange_routine(uuid,uuid,uuid[],uuid[]) from public,anon;
grant execute on function public.arrange_routine(uuid,uuid,uuid[],uuid[]) to authenticated;

-- Copy only selected working lifts and counts from a completed session, never personal notes.
create or replace function public.plan_from_session(p_session uuid,p_name text,p_items jsonb,p_new uuid)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  day_ref uuid;
  session_name text;
  added integer;
begin
  if auth.uid() is null or p_new is null or coalesce(length(trim(p_name)),0) not between 1 and 90 or
    jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 100
    then raise exception 'Invalid plan'; end if;
  select day_name into session_name from public.workout_sessions
    where id=p_session and user_id=auth.uid() and completed_at is not null for share;
  if not found then raise exception 'Workout unavailable'; end if;
  insert into public.routines(id,user_id,name) values(p_new,auth.uid(),trim(p_name))
    on conflict(id) do nothing;
  if not found then
    perform 1 from public.routines where id=p_new and user_id=auth.uid();
    if not found then raise exception 'Invalid plan'; end if;
    return p_new;
  end if;
  insert into public.routine_days(routine_id,name,day_type,day_order)
    values(p_new,coalesce(nullif(session_name,''),trim(p_name)),'custom',0) returning id into day_ref;
  insert into public.routine_exercises(day_id,exercise_id,position,sets,reps,unilateral)
  select day_ref,w.exercise_id,items.ord-1,(items.obj->>'sets')::integer,
      (items.obj->>'reps')::integer,w.unilateral
    from jsonb_array_elements(p_items) with ordinality as items(obj,ord)
    join lateral (select exercise_id,unilateral from public.workout_sets
      where session_id=p_session and exercise_id=items.obj->>'id' and completed and set_type<>'warmup'
        and position=(items.obj->>'position')::integer order by set_number limit 1) w on true
    where (items.obj->>'sets')::integer between 1 and 50 and (items.obj->>'reps')::integer between 1 and 999;
  get diagnostics added=row_count;
  if added<>jsonb_array_length(p_items) then raise exception 'Invalid selection'; end if;
  return p_new;
end;
$$;
revoke all on function public.plan_from_session(uuid,text,jsonb,uuid) from public,anon;
grant execute on function public.plan_from_session(uuid,text,jsonb,uuid) to authenticated;

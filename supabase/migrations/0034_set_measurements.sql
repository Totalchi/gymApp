-- Nullable measurements preserve old clients and existing records. No session is rewritten.
alter table public.workout_sets
 add column measurement text default 'standard',
 add column elapsed_s integer,
 add column distance_m integer,
 add column left_reps integer,
 add column right_reps integer,
 add constraint workout_measurement check (
   coalesce(measurement,'standard') in ('standard','assisted','added','per_hand','combined','sides','time','distance')
   and (coalesce(measurement,'standard')='standard' or not unilateral)
   and (coalesce(measurement,'standard') in ('distance','time') or elapsed_s is null)
   and (coalesce(measurement,'standard')='distance' or distance_m is null)
   and (coalesce(measurement,'standard')='sides' or (left_reps is null and right_reps is null))
   and (not completed or case
    when measurement='time' then coalesce(elapsed_s,0) between 1 and 1000000 and reps is null and weight is null and rir is null and one_rep_max is null
    when measurement='distance' then coalesce(distance_m,0) between 1 and 1000000 and (elapsed_s is null or elapsed_s between 1 and 1000000) and reps is null and weight is null and rir is null and one_rep_max is null
    when measurement='sides' then coalesce(left_reps,-1) between 0 and 1000000 and coalesce(right_reps,-1) between 0 and 1000000 and coalesce(reps,0)>0 and reps::bigint=left_reps::bigint+right_reps::bigint and coalesce(weight,0)>=0
    when measurement in ('per_hand','combined','assisted','added') then coalesce(weight,0)>0 and coalesce(reps,0)>0
    else true end)
 );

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
  -- A pre-upgrade client cannot silently turn a measured exercise into ordinary reps.
  if exists(select from public.workout_sets where session_id=p_session and measurement<>'standard')
    and exists(select from jsonb_array_elements(p_sets) r where not (r ? 'measurement')) then
    raise exception 'Refresh the app to edit measured sets';
  end if;
  delete from public.workout_sets where session_id = p_session;
  insert into public.workout_sets
    (session_id, exercise_id, exercise_name, set_number, reps, weight, input_unit, one_rep_max, rir,
     set_type, completed, unilateral, position, measurement, elapsed_s, distance_m, left_reps, right_reps)
  select p_session, s.exercise_id, s.exercise_name, s.set_number, s.reps, s.weight, s.input_unit,
    s.one_rep_max, s.rir, s.set_type, s.completed, s.unilateral, s.position,coalesce(s.measurement,'standard'),s.elapsed_s,s.distance_m,s.left_reps,s.right_reps
  from jsonb_populate_recordset(null::public.workout_sets, p_sets) s;
  if p_finish and exists (select 1 from public.workout_sets where session_id = p_session
    and (not completed or (measurement not in ('time','distance') and coalesce(reps,0) < 1) or weight < 0 or rir < 0)) then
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

create or replace function public.user_workout_totals()
returns table (workouts bigint, sets bigint, volume numeric)
language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select id as sid from public.workout_sessions
    where user_id = auth.uid() and completed_at is not null
  )
  select
    (select count(*) from mine),
    count(ws.*),
    coalesce(sum(
      coalesce(ws.weight, 0) * coalesce(ws.reps, 0)
      * (case when ws.measurement in ('assisted','time','distance') then 0 when ws.measurement='per_hand' or ws.unilateral then 2 else 1 end)
    ), 0)
  from public.workout_sets ws
  where ws.completed and ws.session_id in (select sid from mine);
$$;

create or replace function public.user_daily_volume()
returns table (day date, volume numeric)
language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select id as sid, (performed_at at time zone 'Europe/Brussels')::date as day
    from public.workout_sessions
    where user_id = auth.uid() and completed_at is not null
  )
  select m.day, coalesce(sum(
    coalesce(ws.weight, 0) * coalesce(ws.reps, 0)
    * (case when ws.measurement in ('assisted','time','distance') then 0 when ws.measurement='per_hand' or ws.unilateral then 2 else 1 end)
  ), 0)
  from mine m
  left join public.workout_sets ws on ws.session_id = m.sid and ws.completed
  group by m.day;
$$;

create or replace function public.user_muscle_volume(p_since timestamptz)
returns table (muscle text, volume numeric)
language sql stable security invoker set search_path = ''
as $$
  with my_sets as (
    select exercise_id,
      coalesce(weight, 0) * coalesce(reps, 0)
      * (case when measurement in ('assisted','time','distance') then 0 when measurement='per_hand' or unilateral then 2 else 1 end) as vol
    from public.workout_sets
    where completed and session_id in (
      select id from public.workout_sessions
      where user_id = auth.uid()
        and completed_at is not null
        and (p_since is null or performed_at >= p_since)
    )
  ),
  ex as (select id as eid, primary_muscles from public.exercises)
  select m as muscle, sum(s.vol) as volume
  from my_sets s
  join ex on ex.eid = s.exercise_id
  cross join lateral unnest(ex.primary_muscles) as m
  where s.vol > 0
  group by m;
$$;

revoke execute on function public.user_workout_totals(),public.user_daily_volume(),public.user_muscle_volume(timestamptz) from public,anon;
grant execute on function public.user_workout_totals() to authenticated;
grant execute on function public.user_daily_volume() to authenticated;
grant execute on function public.user_muscle_volume(timestamptz) to authenticated;

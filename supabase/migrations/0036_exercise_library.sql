-- Personal search labels never enter shared routines, history or the public catalog.
create table public.exercise_aliases (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id text not null references public.exercises(id) on delete cascade,
  alias text not null check (char_length(btrim(alias)) between 1 and 60),
  primary key(user_id, exercise_id)
);
create index exercise_aliases_exercise_idx on public.exercise_aliases(exercise_id);
alter table public.exercise_aliases enable row level security;
revoke all on public.exercise_aliases from public, anon, authenticated;
grant select,insert,update,delete on public.exercise_aliases to authenticated;
create policy personal_labels on public.exercise_aliases for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.exercises e where e.id = exercise_id
    and (e.owner_id is null or e.owner_id = (select auth.uid()))
  ));

-- Count duration once per session, including sessions with no weighted work.
create function public.training_summary(p_since timestamptz)
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select id, (performed_at at time zone 'Europe/Brussels')::date as day, duration_seconds
    from public.workout_sessions
    where user_id = (select auth.uid()) and completed_at is not null
      and (p_since is null or performed_at >= p_since)
  ), work as (
    select s.exercise_id, s.exercise_name, s.session_id, s.distance_m, s.elapsed_s,
      case when s.measurement in ('time','distance') then 0
           when s.measurement = 'sides' then coalesce(s.left_reps,0)+coalesce(s.right_reps,0)
           when s.unilateral then 2*s.reps else s.reps end as reps,
      case when s.measurement = 'assisted' then 0 when s.measurement = 'per_hand' then 2*s.weight
           else s.weight end as load
    from public.workout_sets s join mine m on s.session_id = m.id
    where s.completed and s.set_type is distinct from 'warmup'
  ), top_moves as (
    select exercise_id, max(exercise_name) as name, count(*) as sets, count(distinct session_id) as sessions
    from work where exercise_id is not null group by exercise_id
    order by sets desc, sessions desc, exercise_id limit 5
  )
  select jsonb_build_object(
    'sessions', (select count(*) from mine), 'days', (select count(distinct day) from mine),
    'duration', (select coalesce(sum(duration_seconds),0) from mine),
    'sets', count(*), 'reps', coalesce(sum(reps),0), 'volume', coalesce(sum(load*reps),0),
    'distance', coalesce(sum(distance_m),0), 'timer', coalesce(sum(elapsed_s),0),
    'moves', coalesce((select jsonb_agg(t order by sets desc,sessions desc,exercise_id) from top_moves t),'[]'::jsonb)
  ) from work;
$$;
revoke execute on function public.training_summary(timestamptz) from public,anon;
grant execute on function public.training_summary(timestamptz) to authenticated;

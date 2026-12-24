-- Account-bound shortcuts. Coaches and followers never inherit favorites.
create table public.exercise_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  exercise_id text not null references public.exercises(id) on delete cascade,
  primary key(user_id, exercise_id)
);
create index exercise_favorites_exercise_idx on public.exercise_favorites(exercise_id);
alter table public.exercise_favorites enable row level security;
revoke all on public.exercise_favorites from anon, public, authenticated;
grant select,insert,delete on public.exercise_favorites to authenticated;
create policy favorites_self on public.exercise_favorites for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.exercises e where e.id = exercise_id
  ));

create function public.recent_training_exercises()
returns table(exercise_id text)
language sql stable security invoker set search_path = ''
as $$
  select ws.exercise_id
  from public.workout_sessions s
  join public.workout_sets ws on ws.session_id = s.id
  where s.user_id = (select auth.uid()) and s.completed_at is not null and ws.completed
  group by ws.exercise_id
  order by max(s.performed_at) desc, ws.exercise_id
  limit 20;
$$;
revoke all on function public.recent_training_exercises() from public,anon;
grant execute on function public.recent_training_exercises() to authenticated;

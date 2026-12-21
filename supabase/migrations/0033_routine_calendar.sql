-- One versioned set of dated exceptions per routine, independent of weekly templates.
create table public.routine_calendar (
  routine_id uuid primary key references public.routines(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  moves jsonb not null default '[]'::jsonb,
  previous jsonb,
  constraint valid_moves check (jsonb_typeof(moves) = 'array' and jsonb_array_length(moves) <= 256),
  constraint valid_previous check (previous is null or (jsonb_typeof(previous) = 'array' and jsonb_array_length(previous) <= 256))
);
alter table public.routine_calendar enable row level security;
revoke all on public.routine_calendar from public, anon, authenticated;
grant select,insert,update on public.routine_calendar to authenticated;
create policy manage_own_calendar on public.routine_calendar for all to authenticated
using (exists(select 1 from public.routines r where r.id=routine_id and r.user_id=(select auth.uid())))
with check (exists(select 1 from public.routines r where r.id=routine_id and r.user_id=(select auth.uid())));

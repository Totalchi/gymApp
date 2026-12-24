alter table public.routines add column if not exists rotate_days boolean not null default false;
alter table public.goals add column if not exists target_reps integer check(target_reps between 1 and 999);
-- Widen the existing check atomically, retaining both original types.
alter table public.goals drop constraint if exists goals_kind_check,
  add constraint goals_kind_check check (kind in ('bodyweight','lift','reps','weekly','load_reps'));

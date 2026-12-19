-- A receipt distinguishes a lost response from an unrelated completion on another device.
alter table public.workout_sessions add column if not exists sync_receipt uuid;

create or replace function public.finish_training_once(
  p_session uuid, p_receipt uuid, p_new boolean, p_started timestamptz, p_finished timestamptz,
  p_name text, p_day uuid, p_routine uuid, p_sets jsonb, p_notes text, p_seconds integer
) returns text language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved public.workout_sessions%rowtype;
  routine uuid;
  day_ref uuid;
begin
  if owner_id is null or p_receipt is null or p_session is null or p_new is null
    or p_seconds is null or p_seconds < 0 or p_started is null or p_finished is null
    or not isfinite(p_started) or not isfinite(p_finished)
    or jsonb_typeof(p_sets) is distinct from 'array' or jsonb_array_length(p_sets) < 1 then
    raise exception 'Invalid workout';
  end if;
  if p_new then
    -- A plan might have been deleted while offline. Keep the actual training.
    select r.id,d.id into routine,day_ref from public.routines r
      join public.routine_days d on d.routine_id=r.id
      where r.user_id=owner_id and r.id=p_routine and d.id=p_day;
    insert into public.workout_sessions(id,user_id,day_name,performed_at,routine_id,day_id,sync_receipt)
      values(p_session,owner_id,p_name,p_started,routine,day_ref,p_receipt)
      on conflict (id) do nothing;
  end if;
  select s.* into saved from public.workout_sessions s
    where s.id=p_session and s.user_id=owner_id for update;
  if not found then return 'conflict'; end if;
  if saved.completed_at is not null then
    if saved.sync_receipt=p_receipt then return 'replay'; end if;
    return 'conflict';
  end if;
  if p_new and saved.sync_receipt is distinct from p_receipt then return 'conflict'; end if;
  perform public.store_training(p_session,p_sets,p_notes,p_seconds,true,false);
  update public.workout_sessions set sync_receipt=p_receipt,
    completed_at=greatest(saved.performed_at,p_finished)
    where id=p_session and user_id=owner_id;
  return 'saved';
end;
$$;
revoke all on function public.finish_training_once(uuid,uuid,boolean,timestamptz,timestamptz,text,uuid,uuid,jsonb,text,integer) from public,anon;
grant execute on function public.finish_training_once(uuid,uuid,boolean,timestamptz,timestamptz,text,uuid,uuid,jsonb,text,integer) to authenticated;

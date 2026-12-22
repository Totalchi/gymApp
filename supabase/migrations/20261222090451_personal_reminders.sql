-- Owner-only schedules replace the former daily rule for users who opt in.
create table public.reminder_plans (
 user_id uuid primary key default auth.uid() references auth.users on delete cascade,
 enabled boolean not null default false,
 weekdays smallint[] not null default '{1,3,5}',
 at_minute integer not null default 1080 check(at_minute between 0 and 1439),
 quiet_start integer not null default 1320 check(quiet_start between 0 and 1439),
 quiet_end integer not null default 480 check(quiet_end between 0 and 1439),
 check (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[] and array_position(weekdays,null) is null),
 check(not enabled or quiet_start=quiet_end or
   case when quiet_start<quiet_end then at_minute<quiet_start or at_minute>=quiet_end
   else at_minute>=quiet_end and at_minute<quiet_start end)
);
alter table public.reminder_plans enable row level security;
revoke all on public.reminder_plans from public,anon,authenticated;
grant select,insert,update on public.reminder_plans to authenticated;
grant select on public.reminder_plans to service_role;
create policy manage_my_reminders on public.reminder_plans for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create table public.reminder_dispatch (
 user_id uuid references auth.users on delete cascade,
 local_day date not null,
 ticket uuid not null unique default gen_random_uuid(),
 issued_at timestamptz not null default now(),
 consumed boolean not null default false,
 primary key(user_id,local_day)
);
alter table public.reminder_dispatch enable row level security;
revoke all on public.reminder_dispatch from public,anon,authenticated;
grant select,update(consumed) on public.reminder_dispatch to service_role;
create index if not exists notifications_by_user_time on public.notifications(user_id,created_at desc,id desc);
create index if not exists completed_by_time on public.workout_sessions(user_id,completed_at) where completed_at is not null;

-- Brussels wall time. During the spring gap, 02:xx shifts to 03:xx. In autumn
-- the first occurrence wins. The unique date also guards concurrent invocations.
create function public.plan_reminders(instant timestamptz)
returns table(dispatch_id uuid,has_push boolean)
language sql security invoker set search_path='' as $$
 with wall as (
   select instant at time zone 'Europe/Brussels' as local_ts
 ), clock as (
   select local_ts::date as d,extract(isodow from local_ts)::int as weekday,
    extract(hour from local_ts)::int*60 + extract(minute from local_ts)::int as m
    from wall
 ), due as (
   select p.user_id,c.d from public.reminder_plans p cross join clock c
   where p.enabled and c.weekday=any(p.weekdays)
    and (c.m=p.at_minute or
     (p.at_minute between 120 and 179 and c.m=p.at_minute+60 and
      ((c.d+time '02:00') at time zone 'Europe/Brussels' at time zone 'Europe/Brussels')::time=time '03:00'))
    and (p.quiet_start=p.quiet_end or case when p.quiet_start<p.quiet_end
      then c.m<p.quiet_start or c.m>=p.quiet_end
      else c.m>=p.quiet_end and c.m<p.quiet_start end)
    and not exists(select from public.workout_sessions s where s.user_id=p.user_id
      and s.completed_at>= (c.d::timestamp at time zone 'Europe/Brussels') and s.completed_at<=instant)
 ), booked as (
   insert into public.reminder_dispatch(user_id,local_day,issued_at)
    select user_id,d,instant from due on conflict(user_id,local_day) do nothing returning user_id,ticket
 ), logged as (
   insert into public.notifications(user_id,type,data,created_at)
    select user_id,'reminder_personal','{}'::jsonb,instant from booked returning user_id
 )
 select b.ticket,exists(select from public.push_subscriptions s where s.user_id=b.user_id)
 from booked b join logged l using(user_id)
$$;
revoke execute on function public.plan_reminders(timestamptz) from public,anon,authenticated;

-- Scheduler. The outbound request carries only a short-lived single-use reference.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create function public.tick_personal_reminders() returns void
language plpgsql security invoker set search_path='' as $$
declare item record;
begin
 for item in select * from public.plan_reminders(now()) where has_push loop
   begin
     perform net.http_post(
       url:='https://gymtotalchi.vercel.app/api/cron/personal',
       body:=jsonb_build_object('ticket',item.dispatch_id), timeout_milliseconds:=10000
     );
   exception when others then
     raise warning 'Personal reminder push unavailable';
   end;
 end loop;
end $$;
revoke execute on function public.tick_personal_reminders() from public,anon,authenticated;
select cron.schedule('gym-personal-minute','* * * * *','select public.tick_personal_reminders()');
select cron.schedule('gym-expired-media','17 * * * *',
  $$select public.sweep_coach_clips(); delete from public.reminder_dispatch where issued_at < now()-interval '2 days'$$);

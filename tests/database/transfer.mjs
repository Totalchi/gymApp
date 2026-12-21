import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite(),
  a = "10000000-0000-0000-0000-000000000001",
  b = "10000000-0000-0000-0000-000000000002";
const migration = readFileSync("supabase/migrations/0037_training_transfer.sql", "utf8");
const init = `create role authenticated;create role anon;create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.uid')::uuid $$;
create table auth.users(id uuid primary key);
insert into auth.users values('${a}'),('${b}');
create table public.body_metrics("id" uuid primary key default gen_random_uuid() not null,"user_id" uuid not null,"measured_at" date not null,"weight" numeric,"body_fat" numeric,"chest" numeric,"waist" numeric,"arms" numeric,"thighs" numeric,"notes" text,"input_unit" text);
create table public.exercises("id" text primary key not null,"name" text not null,"category" text,"level" text,"mechanic" text,"force" text,"equipment" text,"primary_muscles" text[] not null,"secondary_muscles" text[] not null,"instructions" text[] not null,"image_urls" text[] not null,"owner_id" uuid);
create table public.goals("id" uuid primary key default gen_random_uuid() not null,"user_id" uuid not null,"kind" text not null,"exercise_id" text,"target" numeric not null,"created_at" timestamptz not null,"input_unit" text,"target_reps" int4);
create table public.nutrition_logs("user_id" uuid not null,"log_date" date not null,"calories" int4,"protein" int4,"carbs" int4,"fat" int4,"updated_at" timestamptz not null);
create table public.profiles("id" uuid primary key default gen_random_uuid() not null,"display_name" text,"weight_unit" text not null,"created_at" timestamptz not null,"username" text,"bio" text,"lang" text not null,"reminders_enabled" bool not null,"calorie_goal" int4,"protein_goal" int4,"role" text not null,"legacy_kg_confirmed" bool not null);
create table public.progress_photos("id" uuid primary key default gen_random_uuid() not null,"user_id" uuid not null,"url" text not null,"path" text not null,"taken_on" date not null,"shared_with_coach" bool not null,"created_at" timestamptz not null);
create table public.routine_calendar("routine_id" uuid not null,"revision" uuid not null,"moves" jsonb not null,"previous" jsonb);
create table public.routine_days("id" uuid primary key default gen_random_uuid() not null,"routine_id" uuid not null,"name" text not null,"day_type" text not null,"day_order" int4 not null,"weekday" int4);
create table public.routine_exercises("id" uuid primary key default gen_random_uuid() not null,"day_id" uuid not null,"exercise_id" text not null,"position" int4 not null,"sets" int4 not null,"reps" int4 not null,"weight" numeric,"one_rep_max" numeric,"rir" numeric,"notes" text,"rest_seconds" int4,"superset_group" int4,"reps_max" int4,"rest" text,"rir_max" numeric,"unilateral" bool not null,"warmup_sets" int4 not null,"input_unit" text,"use_target_weight" bool not null);
create table public.routine_folders("id" uuid primary key default gen_random_uuid() not null,"user_id" uuid not null,"name" text not null,"position" int4 not null,"created_at" timestamptz not null);
create table public.routine_programs("routine_id" uuid not null,"start_day" date not null,"weeks" jsonb not null,"revision" uuid not null);
create table public.routines("id" uuid primary key default gen_random_uuid() not null,"user_id" uuid not null,"name" text not null,"description" text,"created_at" timestamptz not null,"folder_id" uuid,"position" int4 not null,"assigned_by" uuid,"rotate_days" bool not null);
create table public.workout_sessions("id" uuid primary key default gen_random_uuid() not null,"user_id" uuid not null,"routine_id" uuid,"day_id" uuid,"day_name" text,"performed_at" timestamptz not null,"notes" text,"duration_seconds" int4,"shared" bool not null,"completed_at" timestamptz,"pr_count" int4 not null default 0,"sync_receipt" uuid);
create table public.workout_sets("id" uuid primary key default gen_random_uuid() not null,"session_id" uuid not null,"exercise_id" text not null,"exercise_name" text,"set_number" int4 not null,"reps" int4,"weight" numeric,"one_rep_max" numeric,"rir" numeric,"set_type" text not null,"completed" bool not null,"unilateral" bool not null,"position" int4 not null,"input_unit" text,"measurement" text,"elapsed_s" int4,"distance_m" int4,"left_reps" int4,"right_reps" int4);
create table public.workout_targets("session_id" uuid not null,"plan" jsonb not null);
create table exercise_aliases(user_id uuid,exercise_id text,alias text);
create table exercise_favorites(user_id uuid,exercise_id text);
insert into public.exercises(id,name,primary_muscles,secondary_muscles,instructions,image_urls) values('bench','Bench','{}','{}','{}','{}');
insert into public.profiles(id,weight_unit,created_at,lang,reminders_enabled,role,legacy_kg_confirmed)
values ('${a}','kg',now(),'nl',false,'athlete',true),('${b}','lb',now(),'en',false,'athlete',true);
grant usage on schema auth to authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
`;
const query = async (q, args = []) => (await db.query(q, args)).rows[0]?.result;
const archive = () => query("select training_archive() result");
const set = {
  exercise_id: "bench",
  weight: 50,
  reps: 10,
  set_number: 1,
  position: 0,
  set_type: "normal",
  measurement: "standard",
  unilateral: false,
};
const session = { time: "2026-03-01T10:12:00Z", name: "Push", sets: [set] };
const csv = (groups, save) =>
  query("select import_training_csv($1,$2) result", [JSON.stringify(groups), save]);
try {
  await db.exec(init + migration + `set role authenticated;set request.uid='${a}'`);
  assert.deepEqual(await csv([session, session], false), { saved: 0, duplicates: [1] });
  assert.equal((await archive()).workout_sessions.length, 0);
  await assert.rejects(
    csv(
      [session, { ...session, time: "2026-04-04T12:00:00Z", sets: [{ ...set, reps: -2 }] }],
      true,
    ),
  );
  assert.equal((await archive()).workout_sessions.length, 0);
  assert.deepEqual(await csv([session], true), { saved: 1, duplicates: [] });
  assert.deepEqual(await csv([session], true), { saved: 0, duplicates: [0] });
  await db.exec(`insert into exercise_contexts(session_id,exercise_id,place,station) select id,'bench','Gent','B3' from workout_sessions;
insert into routine_folders(user_id,name,position,created_at) values(auth.uid(),'Folder',0,now());
insert into routines(user_id,name,position,folder_id,created_at,rotate_days) select auth.uid(),'Push',0,id,now(),false from routine_folders;
insert into routine_days(routine_id,name,day_order,day_type) select id,'Monday',1,'push' from routines;
insert into routine_exercises(day_id,exercise_id,position,sets,reps,unilateral,warmup_sets,use_target_weight,notes) select id,'bench',1,3,8,false,0,false,'slow' from routine_days;
insert into routine_calendar select id,gen_random_uuid(),'[]',null from routines;
insert into routine_programs select id,'2026-12-21','[{}]',gen_random_uuid() from routines;
insert into workout_targets select id,'{"week":1,"entries":[]}' from workout_sessions;
insert into exercise_aliases values(auth.uid(),'bench','Red');
insert into exercise_favorites values(auth.uid(),'bench');
insert into goals(user_id,kind,exercise_id,target,created_at) values(auth.uid(),'lift','bench',80,now());
insert into body_metrics(user_id,measured_at,weight,notes) values(auth.uid(),'2026-01-03',70,'check');
insert into nutrition_logs(user_id,log_date,updated_at,protein) values(auth.uid(),'2026-01-03',now(),80);
insert into exercises(id,name,primary_muscles,secondary_muscles,instructions,image_urls,owner_id) values('custom_1','Press','{}','{}','{}','{}',auth.uid());
insert into progress_photos(user_id,url,path,taken_on,shared_with_coach,created_at) values(auth.uid(),'local','${a}/abcd.jpg','2026-01-03',true,now());
update workout_sessions set notes='saved',shared=true;`);
  const original = await archive();
  await db.exec(`set request.uid='${b}'`);
  const blank = await archive();
  assert.equal(blank.exercise_contexts.length, 0);
  for (const key of Object.keys(blank))
    if (Array.isArray(blank[key])) assert.equal(blank[key].length, 0, key);
  await assert.rejects(query("select restore_training_archive($1,true) result", [original]));
  // Reset a disposable database to model a restore to an empty account.
  await db.exec(
    `reset role;truncate table exercises,routine_folders,routines,routine_days,routine_exercises,routine_calendar,routine_programs,workout_sessions,workout_sets,workout_targets,exercise_aliases,exercise_favorites,exercise_contexts,goals,body_metrics,nutrition_logs,progress_photos cascade;insert into exercises(id,name,primary_muscles,secondary_muscles,instructions,image_urls) values('bench','Bench','{}','{}','{}','{}');set role authenticated;set request.uid='${a}';`,
  );
  const restored = await query("select restore_training_archive($1,true) result", [original]);
  const next = await archive();
  for (const k of Object.keys(restored)) {
    assert.equal(restored[k], 1, k);
    assert.deepEqual(next[k], original[k], k);
  }
  assert.equal(await query("select shared as result from workout_sessions"), false);
  assert.equal(await query("select shared_with_coach as result from progress_photos"), false);
  await assert.rejects(query("select restore_training_archive($1,true) result", [original]));
  await db.exec("set role anon");
  await assert.rejects(archive(), /permission denied/);
  console.log("Passed: preview, duplicate, rollback, private archive and 17-table round trip");
} catch (e) {
  console.error(e.message, e.position, e.detail, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}

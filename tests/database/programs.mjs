import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const a = "10000000-0000-0000-0000-000000000001",
  b = "10000000-0000-0000-0000-000000000002",
  c = "10000000-0000-0000-0000-000000000003",
  d = "10000000-0000-0000-0000-000000000004";
const migration = (name) => readFileSync("supabase/migrations/" + name + ".sql", "utf8");
const init = migration("0001_init");
await db.exec(`create role authenticated;create role anon;create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.uid')::uuid $$;
create table auth.users(id uuid primary key);
insert into auth.users values('${a}'),('${c}');
create table public.exercises(id text primary key,owner_id uuid,primary_muscles text[]);
insert into public.exercises values('bench',null,array['chest']);
${init.slice(init.indexOf("create table if not exists public.routines ("), init.indexOf("create index if not exists routine_exercises_day_id_idx"))}
alter table routine_days add column weekday int;
alter table routine_exercises add column unilateral boolean not null default false, add column input_unit text,add column reps_max int,add column rest text;
create table workout_sessions(id uuid primary key default gen_random_uuid(),user_id uuid,day_name text,performed_at timestamptz,routine_id uuid,day_id uuid,notes text,duration_seconds integer,completed_at timestamptz);
create table workout_sets(id uuid primary key default gen_random_uuid(),session_id uuid,exercise_id text not null,exercise_name text,set_number integer not null,reps integer,weight numeric,rir numeric,one_rep_max numeric,set_type text,completed boolean,unilateral boolean,position int,input_unit text);
grant usage on schema auth to authenticated;
grant select,insert,update,delete on all tables in schema public to authenticated;
set request.uid='${a}';`);
await db.exec(migration("0029_offline_training"));
await db.exec(migration("0034_set_measurements"));
await db.exec(migration("0035_training_programs"));
await db.exec("set role authenticated");
const query = async (sql, values = []) => (await db.query(sql, values)).rows;
const start = async (id) =>
  query(`select public.create_starter_plan('${b}','Demo',$1::jsonb) as id`, [
    JSON.stringify([{ name: "A", weekday: 0, items: [{ id, sets: 3, reps: 8 }] }]),
  ]);
await assert.rejects(start("unknown"));
assert.equal((await query("select * from routines")).length, 0);
await start("bench");
await start("bench");
const [e] = await query("select * from routine_exercises");
assert.equal(e.sets, 3);
assert.equal((await query("select * from routines")).length, 1);
await db.exec(
  `insert into routine_programs(routine_id,start_day,weeks) values('${b}','2026-12-21','[{},{}]');`,
);
const plan = JSON.stringify({ entries: [{ ...e, original: e }] });
const sets = JSON.stringify([
  {
    exercise_id: "bench",
    exercise_name: "Bench",
    position: 0,
    set_number: 1,
    reps: 10,
    weight: 12,
    set_type: "normal",
    unilateral: false,
    completed: true,
  },
]);
const [s] = await query(
  `select public.begin_program_session('${e.day_id}','${b}',now(),$1::jsonb,$2::jsonb) as id`,
  [plan, sets],
);
const patch = async (changes) =>
  query(`select public.apply_training_changes('${s.id}',$1::jsonb)`, [JSON.stringify(changes)]);
const edit = { id: e.id, field: "sets", actual: 4 },
  load = { id: e.id, field: "weight", actual: 12 };
await assert.rejects(patch([edit]));
await query(`select public.store_training('${s.id}',$1::jsonb,null,60,true,false)`, [sets]);
await patch([edit]);
await assert.rejects(patch([load, edit]));
assert.equal((await query("select * from routine_exercises"))[0].weight, null);
await patch([load]);
assert.equal((await query("select * from routine_exercises"))[0].use_target_weight, true);
const finish = () =>
  query(
    `select public.finish_planned_once('${d}','${a}',true,now(),now(),'A','${e.day_id}','${b}',$1::jsonb,null,60,$2::jsonb) as status`,
    [sets, plan],
  );
assert.equal((await finish())[0].status, "saved");
assert.equal((await finish())[0].status, "replay");
assert.equal((await query("select * from workout_targets")).length, 2);
await db.exec(`set request.uid='${c}'`);
for (const table of ["workout_targets", "routine_programs"])
  assert.equal((await query("select * from " + table)).length, 0);
await assert.rejects(patch([edit]));
await assert.rejects(start("bench"));
console.log(
  "Passed plan creation, rollback, idempotency, weekly settings, immutable snapshot, explicit updates, stale changes, offline replay, cross-account isolation",
);
await db.close();

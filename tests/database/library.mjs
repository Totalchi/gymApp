import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const a = "10000000-0000-0000-0000-000000000001",
  b = "10000000-0000-0000-0000-000000000002";
const migration = readFileSync("supabase/migrations/0036_exercise_library.sql", "utf8");
await db.exec(`create role authenticated;create role anon;create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.uid')::uuid $$;
create table auth.users(id uuid primary key);
insert into auth.users values('${a}'),('${b}');
create table public.exercises(id text primary key,owner_id uuid);
insert into public.exercises values('bench',null),('personal','${b}');
create table workout_sessions(id int,user_id uuid,performed_at timestamptz,completed_at timestamptz,duration_seconds int);
insert into workout_sessions values(1,'${a}','2026-10-11 23:30+00',now(),100),(2,'${a}','2026-10-12 02:00+00',now(),240),(3,'${b}',now(),now(),600),(4,'${a}',now(),null,400);
create table workout_sets(session_id int,exercise_id text, exercise_name text,measurement text,weight numeric,reps int,left_reps int,right_reps int,unilateral boolean,elapsed_s int,distance_m int,completed boolean,set_type text);
insert into workout_sets values
(1,'bench','Bench','standard',5,4,null,null,true,null,null,true,'normal'),
(1,'bench','Bench','per_hand',5,4,null,null,false,null,null,true,'normal'),
(1,'bench','Bench','sides',5,9,4,5,false,null,null,true,'normal'),
(1,'bench','Bench','assisted',55,2,null,null,false,null,null,true,'normal'),
(1,'bench','Bench','standard',100,1,null,null,false,null,null,true,'warmup'),
(1,'bench','Bench','standard',100,1,null,null,false,null,null,false,'normal'),
(2,'run','Run','distance',null,null,null,null,false,120,500,true,'normal'),
(3,'bench','Bench','standard',100,1,null,null,false,null,null,true,'normal'),
(4,'bench','Bench','standard',100,1,null,null,false,null,null,true,'normal');
grant usage on schema auth to authenticated;
grant select on public.exercises,workout_sessions,workout_sets to authenticated;
${migration}
set role authenticated;
set request.uid='${a}';
insert into exercise_aliases(exercise_id,alias) values ('bench','Rood');
insert into exercise_aliases(exercise_id,alias) values ('bench','Groen') on conflict(user_id,exercise_id) do update set alias=excluded.alias;
`);
const summary = async (since = null) =>
  (await db.query("select public.training_summary($1) as data", [since])).rows[0].data;
assert.deepEqual(await summary(), {
  sessions: 2,
  days: 1,
  duration: 340,
  sets: 5,
  reps: 23,
  volume: 125,
  distance: 500,
  timer: 120,
  moves: [
    { exercise_id: "bench", name: "Bench", sets: 4, sessions: 1 },
    { exercise_id: "run", name: "Run", sets: 1, sessions: 1 },
  ],
});
assert.equal((await summary("2026-10-12 00:00+00")).duration, 240);
await assert.rejects(
  db.exec("insert into exercise_aliases(exercise_id,alias) values('personal','bad')"),
  /row-level security/,
);
await assert.rejects(db.exec(`update exercise_aliases set user_id='${b}'`), /row-level security/);
await db.exec(`set request.uid='${b}'`);
assert.equal((await summary()).volume, 100);
assert.equal((await db.query("delete from exercise_aliases returning *")).rows.length, 0);
assert.equal((await db.query("select * from exercise_aliases")).rows.length, 0);
await db.exec(`set request.uid='${a}'`);
assert.equal((await db.query("select alias from exercise_aliases")).rows[0].alias, "Groen");
await db.exec("set role anon");
await assert.rejects(db.query("select * from exercise_aliases"), /permission denied/);
await assert.rejects(summary(), /permission denied/);
await db.close();
console.log(
  "Passed: private alias lifecycle, denied cross-account and anonymous access, summary counts, units and period.",
);

import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const [client, coach, other, session, routine, day, link, link2, photo] = Array.from(
  { length: 9 },
  (_, i) => "10000000-0000-0000-0000-00000000000" + (i + 1),
);
const sql = readFileSync("supabase/migrations/20261221193347_coaching_followup.sql", "utf8");
const run = (q) => db.exec(q);
const who = (id) => run(`reset role;set role authenticated;set request.uid='${id}'`);
const count = async (table) =>
  Number((await db.query("select count(*) n from " + table)).rows[0].n);
const visible = async (expected) => {
  for (const [table, n] of Object.entries(expected)) assert.equal(await count(table), n, table);
};
try {
  await run(
    `create role authenticated; create role anon; create role service_role bypassrls;
create schema auth;create schema storage;
create function auth.uid() returns uuid language sql stable as $$select current_setting('request.uid')::uuid$$;
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
create table auth.users(id uuid primary key);insert into auth.users values('${client}'),('${coach}'),('${other}');
create table coach_clients(id uuid primary key,coach_id uuid,client_id uuid,status text default 'pending');
alter table coach_clients enable row level security;
create policy coach_clients_select on coach_clients for select to authenticated using(auth.uid() in (coach_id,client_id));
create policy coach_clients_insert on coach_clients for insert to authenticated with check(coach_id=auth.uid());
create policy coach_clients_update on coach_clients for update to authenticated using(client_id=auth.uid());
create policy coach_clients_delete on coach_clients for delete to authenticated using(auth.uid() in (client_id,coach_id));
create table body_metrics(user_id uuid,notes text);
create table progress_photos(id uuid,user_id uuid,path text,shared_with_coach bool);
create table storage.objects(name text,bucket_id text);
alter table body_metrics enable row level security;alter table progress_photos enable row level security;alter table storage.objects enable row level security;
create policy body_metrics_coach on body_metrics for select to authenticated using(false);
create policy progress_photos_coach on progress_photos for select to authenticated using(false);
create policy progress_photos_read on storage.objects for select to authenticated using(false);
create table routines(id uuid primary key,user_id uuid,name text,assigned_by uuid);
create table routine_days(id uuid primary key,routine_id uuid,name text);
create table routine_exercises(id uuid primary key default gen_random_uuid(),day_id uuid,exercise_id text,sets integer,notes text);
create table exercises(id text primary key,name text);
create table workout_sessions(id uuid primary key,user_id uuid,routine_id uuid,completed_at timestamptz);
create table workout_targets(session_id uuid,plan jsonb);
alter table workout_targets enable row level security;
create table workout_sets(session_id uuid,exercise_id text,position integer,set_number integer,completed boolean,exercise_name text,weight numeric,reps integer,unilateral boolean,measurement text,left_reps int,right_reps int,distance_m int,elapsed_s int);
insert into exercises values('bench','Bench');
insert into routines values('${routine}','${client}','Push','${coach}');
insert into routine_days values('${day}','${routine}','A');
insert into workout_sessions values('${session}','${client}','${routine}',now());
insert into workout_targets values('${session}','{}');
insert into workout_sets(session_id,exercise_id,position,set_number,completed,exercise_name,weight,reps) values('${session}','bench',0,1,true,'Bench',80,8);
insert into body_metrics values('${client}','private metric');
insert into progress_photos values('${photo}','${client}','${client}/1.jpg',true), (gen_random_uuid(),'${client}','${client}/2.jpg',false);
insert into storage.objects values('${client}/1.jpg','gym-progress-private'),('${client}/2.jpg','gym-progress-private');
grant usage on schema auth,storage to authenticated;
grant select,insert,update,delete on all tables in schema public,storage to authenticated;
` + sql,
  );
  await who(coach);
  await assert.rejects(
    run(
      `insert into coach_clients(id,coach_id,client_id,status) values('${link}','${coach}','${client}','active')`,
    ),
    /row-level/,
  );
  await run(
    `insert into coach_clients(id,coach_id,client_id) values('${link}','${coach}','${client}')`,
  );
  await visible({ workout_targets: 0, body_metrics: 0, progress_photos: 0 });
  await who(other);
  await run(
    `insert into coach_clients(id,coach_id,client_id) values('${link2}','${other}','${client}')`,
  );
  await who(client);
  await run("update coach_clients set status='active'");
  await assert.rejects(run(`update coach_clients set coach_id='${client}'`), /permission/);
  await run(
    `insert into training_reviews(session_id,feeling,comment) values('${session}','heavy','private note')`,
  );
  await who(coach);
  await visible({
    workout_targets: 1,
    body_metrics: 0,
    progress_photos: 0,
    training_reviews: 0,
    "storage.objects": 0,
  });
  await who(client);
  await run(`update coach_clients set share_metrics=true,share_photos=true where id='${link}';
update training_reviews set relation_id='${link}',wants_reply=true;
insert into coach_clips(relation_id,session_id,exercise_id,mime,content) values('${link}','${session}','bench','video/mp4','YWFh')`);
  await who(other);
  await visible({
    coach_clips: 0,
    training_reviews: 0,
    progress_photos: 0,
    body_metrics: 0,
    "storage.objects": 0,
    workout_targets: 0,
  });
  await who(coach);
  await visible({
    coach_clips: 1,
    training_reviews: 1,
    progress_photos: 1,
    body_metrics: 1,
    "storage.objects": 1,
  });
  const feedback = (n) =>
    run(
      `insert into coach_feedback(relation_id,session_id,exercise_id,exercise_position,set_number,body) values('${link}','${session}','bench',0,${n},'Pause')`,
    );
  await assert.rejects(feedback(2));
  await feedback(1);
  await run(`insert into coach_checks(relation_id,session_id) values('${link}','${session}');
insert into routine_exercises(day_id,exercise_id,sets)values('${day}','bench',3);update routine_exercises set sets=4`);
  await visible({ coach_changes: 2, coach_checks: 1 });
  await who(other);
  await visible({ coach_feedback: 0, coach_changes: 0 });
  await who(client);
  await run(
    "update workout_sets set weight=90;update coach_feedback set seen=true;update coach_changes set seen=true",
  );
  assert.equal(
    (await db.query("select original->>'weight' as kg from coach_feedback")).rows[0].kg,
    "80",
  );
  await assert.rejects(run("update coach_feedback set body='rewritten'"), /permission/);
  await run(`update coach_clients set share_metrics=false,share_photos=false where id='${link}'`);
  await who(coach);
  await visible({ body_metrics: 0, progress_photos: 0, "storage.objects": 0 });
  await run("reset role;update coach_clips set expires_at=now()-interval '1 minute'");
  await who(client);
  await visible({ coach_clips: 0 });
  const upload = `insert into coach_clips(relation_id,session_id,exercise_id,mime,content)
    values('${link}','${session}','bench','video/mp4','YWFh') returning id`;
  await run(upload);
  await visible({ coach_clips: 1 });
  await assert.rejects(run(upload), /duplicate key/);
  await run("reset role;update coach_clips set expires_at=now()-interval '1 minute'");
  await run("set role service_role;select sweep_coach_clips()");
  await visible({ coach_clips: 0 });
  await who(client);
  await run(`delete from coach_clients where id='${link}'`);
  await visible({ training_reviews: 1, coach_changes: 2, coach_feedback: 0 });
  assert.equal(
    (await db.query("select relation_id,wants_reply from training_reviews")).rows[0].wants_reply,
    false,
  );
  await who(coach);
  await visible({
    training_reviews: 0,
    body_metrics: 0,
    progress_photos: 0,
    "storage.objects": 0,
    coach_feedback: 0,
    coach_checks: 0,
    coach_changes: 0,
    workout_targets: 0,
  });
  await run("reset role;set role anon");
  await assert.rejects(count("training_reviews"), /permission/);
  console.log(
    "Passed: invitations, private review, two coaches, scoped media, expiry, snapshot and revocation",
  );
} catch (e) {
  console.error(e.message, e.detail, e.where, e.stack?.slice(0, 370));
  process.exitCode = 1;
} finally {
  await db.close();
}

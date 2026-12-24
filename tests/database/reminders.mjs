import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const sql = readFileSync("supabase/migrations/20261222090451_personal_reminders.sql", "utf8").split(
  "-- Scheduler.",
)[0];
const db = new PGlite();
const id = "00000000-0000-0000-0000-000000000001";
const foreign = "00000000-0000-0000-0000-000000000002";
await db.exec(
  `create role anon;create role authenticated;create role service_role;
create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select '${id}'::uuid$$;
grant usage on schema auth to authenticated;
insert into auth.users values('${id}'),('${foreign}');
create table notifications(id serial,user_id uuid,created_at timestamptz,type text,data jsonb);
create table push_subscriptions(user_id uuid);
create table workout_sessions(user_id uuid,completed_at timestamptz);
` + sql,
);
const tick = async (date) =>
  (await db.query("select * from plan_reminders($1)", [date])).rows.length;
await db.exec(`insert into reminder_plans(user_id) values('${foreign}');set role authenticated;
insert into reminder_plans(enabled,weekdays,at_minute,quiet_start,quiet_end)values(true,'{7}',150,0,0)`);
assert.equal((await db.query("select * from reminder_plans")).rows.length, 1);
await assert.rejects(db.exec("select * from plan_reminders(now())"), /permission/);
await assert.rejects(
  db.exec("update reminder_plans set quiet_start=1320,quiet_end=420"),
  /constraint/,
);
await db.exec("reset role");
assert.equal(await tick("2026-03-29T01:30:00Z"), 1);
assert.equal(await tick("2026-10-25T00:30:00Z"), 1);
assert.equal(await tick("2026-10-25T01:30:00Z"), 0);
assert.equal(await tick("2026-10-26T01:30:00Z"), 0);
await db.exec(`insert into workout_sessions values('${id}','2026-11-07T23:01:00Z')`);
assert.equal(await tick("2026-11-08T01:30:00Z"), 0);
await db.exec("update reminder_plans set quiet_start=180,quiet_end=480");
assert.equal(await tick("2027-03-28T01:30:00Z"), 0);
await db.exec("update reminder_plans set enabled=false");
assert.equal(await tick("2027-01-03T01:30:00Z"), 0);
assert.equal((await db.query("select * from notifications")).rows.length, 2);
await db.close();
console.log(
  "Reminder privacy, quiet hours, calendar day, opt-out, spring gap and autumn replay passed",
);

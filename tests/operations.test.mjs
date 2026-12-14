import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("Time overlap, snapshots, review lock, correction and client acceptance", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const id = (n) =>
    "'00000000-0000-4000-8000-" + String(n).padStart(12, "0") + "'";
  const [
    org,
    owner,
    worker,
    client,
    person,
    project,
    entry,
    deliverable,
    version,
  ] = Array.from({ length: 9 }, (_, i) => id(i + 1));
  await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$;
 grant usage on schema auth to authenticated;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into organizations values(${org},'A');
 insert into auth.users values(${owner},'o@example.org',now()),(${worker},'w@example.org',now()),(${client},'c@example.org',now());
 insert into memberships(org_id,user_id,roles) values(${org},${owner},'{Owner}'),(${org},${worker},'{Collaborator}'),(${org},${client},'{Client}');
 insert into people(org_id,id,name,kind,email) values(${org},${person},'W','consultant','w@example.org');
 insert into projects(org_id,id,name,kind,status,priority) values(${org},${project},'P','internal','active','normal');
 insert into project_participants(org_id,project_id,person_id,user_id) values(${org},${project},${person},${worker});
 insert into operations_rates(org_id,person_id,valid_from,hourly_cost,currency) values(${org},${person},'2020-01-01',20,'USD');`);
  const as = (user) =>
    db.exec("reset role;set role authenticated;set test.uid=" + user);
  await as(worker);
  const add = (identifier, start, end) =>
    db.exec(`insert into time_entries(org_id,id,person_id,project_id,started_at,ended_at,classification)
 values(${org},${identifier},${person},${project},'2026-12-07 ${start}+00','2026-12-07 ${end}+00','billable')`);
  await add(entry, "09:00", "10:00");
  await assert.rejects(add(id(99), "09:30", "10:30"), /Overlapping/);
  assert.equal(
    (await db.query("select count(*)::int as n from time_cost_snapshots"))
      .rows[0].n,
    0,
  );
  await db.exec(
    `select timesheet_command(${org},${person},'2026-12-07',${project},'submit','');`,
  );
  await assert.rejects(
    db.exec(`update time_entries set ended_at='2026-12-07 11:00+00'`),
    /locked/,
  );
  await as(owner);
  await db.exec(
    `select timesheet_command(${org},${person},'2026-12-07',${project},'approve','');update operations_rates set hourly_cost=30;`,
  );
  assert.equal(
    Number(
      (await db.query("select hourly_cost from time_cost_snapshots")).rows[0]
        .hourly_cost,
    ),
    20,
  );
  await as(worker);
  await assert.rejects(add(id(98), "11:00", "12:00"), /Reopen approved/);
  await as(owner);
  await db.exec(
    `select timesheet_command(${org},${person},'2026-12-07',${project},'reopen','Corregir horario');`,
  );
  await as(worker);
  await db.exec(`update time_entries set ended_at='2026-12-07 10:30+00';`);
  await as(owner);
  await db.exec(`insert into deliverables(org_id,id,project_id,name) values(${org},${deliverable},${project},'D');
 insert into delivery_versions(org_id,id,project_id,deliverable_id,version,name,status)
 values(${org},${version},${project},${deliverable},1,'V','ready');
 insert into delivery_qa(org_id,project_id,version_id,name,passed) values(${org},${project},${version},'QA',true);`);
  await db.exec(`reset role;
 insert into people(org_id,id,name,kind,email) values(${org},${id(70)},'Client','consultant','c@example.org');
 insert into project_participants(org_id,project_id,person_id,user_id) values(${org},${project},${id(70)},${client});`);
  await as(owner);
  await assert.rejects(db.exec(`select accept_delivery(${org},${version});`), {
    code: "42501",
  });
  await as(client);
  await db.exec(
    `select accept_delivery(${org},${version});select accept_delivery(${org},${version});`,
  );
  assert.equal(
    (await db.query("select count(*)::int as n from delivery_acceptances"))
      .rows[0].n,
    1,
  );
  await as(worker);
  await assert.rejects(
    db.exec("update delivery_qa set passed=false"),
    /immutable/,
  );
});

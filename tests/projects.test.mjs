import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("Opportunity → proposal → immutable acceptance → project → task with scoped access", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const identifier = (n) =>
    "'00000000-0000-4000-8000-" + String(n).padStart(12, "0") + "'";
  const [
    org,
    other,
    owner,
    client,
    worker,
    outsider,
    company,
    lead,
    proposal,
    company2,
    person,
    taskA,
    taskB,
  ] = Array.from({ length: 13 }, (_, i) => identifier(i + 1));
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$;
    grant usage on schema auth to authenticated;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into organizations values (${org},'A'),(${other},'B');
    insert into auth.users values (${owner},'owner@example.org',now()),(${client},'client@example.org',now()),
      (${worker},'worker@example.org',now()),(${outsider},'outsider@example.org',now());
    insert into memberships(org_id,user_id,roles) values
      (${org},${owner},'{Owner}'),(${org},${client},'{Client}'),(${org},${worker},'{Collaborator}'),(${other},${outsider},'{Owner}');`);
  const as = (user) =>
    db.exec("reset role; set role authenticated; set test.uid=" + user);
  const results = async (query) => (await db.query(query)).rows;
  const count = async (table) =>
    (await results("select count(*)::int as n from " + table))[0].n;
  await as(owner);
  await db.exec(`insert into people(org_id,id,name,kind,email) values (${org},${person},'Colaborador','consultant','worker@example.org');
    insert into companies(org_id,id,name) values(${org},${company},'Cliente'),(${org},${company2},'Otro cliente');
    insert into opportunities(org_id,id,company_id,name,stage,currency,probability) values
      (${org},${lead},${company},'CRM','proposal','USD',50);
    insert into proposals(org_id,id,opportunity_id,name,version,modality,currency,scope)
      values(${org},${proposal},${lead},'ERP',1,'fixed','USD','Alcance pactado');`);
  await assert.rejects(
    db.exec(`update proposals set status='accepted' where id=${proposal}`),
    /Invalid proposal transition/,
  );
  await db.exec(`insert into proposal_lines(org_id,proposal_id,name,quantity,unit_price) values (${org},${proposal},'Implementación',2,200);
    insert into proposal_documents(org_id,proposal_id,name,kind,file_name,payload) values (${org},${proposal},'Contrato','contract','c.txt','aGk=');
    select proposal_command(${org},${proposal},'template');
    update proposals set status='review' where id=${proposal};
    update proposals set status='sent' where id=${proposal};`);
  await assert.rejects(
    db.exec(
      `update proposal_lines set unit_price=999 where proposal_id=${proposal}`,
    ),
    /content is frozen/,
  );
  await db.exec(`update proposals set status='accepted' where id=${proposal};`);
  await assert.rejects(
    db.exec(`update proposals set scope='otro' where id=${proposal}`),
    /immutable/,
  );
  await assert.rejects(db.exec("delete from proposal_snapshots"), {
    code: "42501",
  });
  const snap = (await results("select snapshot from proposal_snapshots"))[0]
    .snapshot;
  assert.equal(snap.proposal.scope, "Alcance pactado");
  assert.equal(snap.lines[0].unit_price, 200);
  assert.equal(
    snap.milestones.reduce((a, b) => a + b.percentage, 0),
    100,
  );
  assert.equal(snap.documents[0].payload, undefined);
  const convert = async () =>
    (
      await results(
        `select proposal_command(${org},${proposal},'convert') as id`,
      )
    )[0].id;
  const converted = await convert();
  assert.equal(await convert(), converted);
  assert.equal(await count("projects"), 1);
  assert.equal(
    (await results("select amount from project_budgets"))[0].amount,
    "400.00",
  );
  const p = "'" + converted + "'";
  await db.exec(`select proposal_command(${org},${proposal},'version');
    insert into project_participants(org_id,project_id,person_id) values(${org},${p},${person});
    insert into projects(org_id,name,kind,company_id,status,priority) values(${org},'Otro','client',${company2},'planned','normal');
    insert into tasks(org_id,id,project_id,name,priority,status,assignee_id) values
      (${org},${taskA},${p},'Primera','normal','todo',${person}),(${org},${taskB},${p},'Segunda','normal','todo',null);
    insert into task_dependencies(org_id,project_id,task_id,depends_on_id) values(${org},${p},${taskA},${taskB});`);
  assert.equal(await count("proposals"), 2);
  await assert.rejects(
    db.exec(
      `insert into task_dependencies(org_id,project_id,task_id,depends_on_id) values(${org},${p},${taskB},${taskA});`,
    ),
    { code: "PM001" },
  );
  await assert.rejects(
    db.exec(`update tasks set parent_id=${taskA} where id=${taskB};`),
    { code: "PM001" },
  );
  await as(worker);
  assert.equal(await count("projects"), 1);
  assert.equal(await count("project_budgets"), 0);
  await db.exec(`update tasks set status='done' where id=${taskA}`);
  assert.equal(
    (
      await results(
        "select count(*)::int as n from project_activity where after_status='done'",
      )
    )[0].n,
    1,
  );
  await db.exec(
    `reset role; insert into client_access(org_id,user_id,client_id) values(${org},${client},${company});`,
  );
  await as(client);
  assert.equal(await count("projects"), 1);
  assert.equal(await count("tasks"), 2);
  assert.equal(await count("proposal_snapshots"), 0);
  assert.equal(await count("project_budgets"), 0);
  assert.equal(
    (
      await results(
        `update tasks set status='done' where id=${taskB} returning id`,
      )
    ).length,
    0,
  );
  await as(outsider);
  for (const table of [
    "projects",
    "tasks",
    "project_activity",
    "proposal_documents",
  ])
    assert.equal(await count(table), 0);
});

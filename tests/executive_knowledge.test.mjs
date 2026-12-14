import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("Executive report scopes finance and Knowledge versions/search follow roles", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const id = (n) =>
    "'00000000-0000-4000-8000-" + String(n).padStart(12, "0") + "'";
  const [
    org,
    secondOrg,
    owner,
    admin,
    colleague,
    client,
    company,
    project,
    opportunity,
    task,
    milestone,
    document,
  ] = Array.from({ length: 12 }, (_, i) => id(i + 1));
  await db.exec(
    `create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz); create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$; grant usage on schema auth to authenticated;`,
  );
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into organizations values(${org},'A'),(${secondOrg},'B');
    insert into auth.users values(${owner},'owner@x.test',now()),(${admin},'admin@x.test',now()),(${colleague},'colleague@x.test',now()),(${client},'client@x.test',now());
    insert into memberships(org_id,user_id,roles) values(${org},${owner},'{Owner}'),(${org},${admin},'{Administrator}'),(${org},${colleague},'{Collaborator}'),(${org},${client},'{Client}'),(${secondOrg},${owner},'{Owner}');
    insert into companies(org_id,id,name) values(${org},${company},'Customer');
    insert into projects(org_id,id,name,kind,company_id,status,priority) values(${org},${project},'Delivery','client',${company},'active','high');
    insert into opportunities(org_id,id,company_id,name,stage,estimated_value,currency,probability) values(${org},${opportunity},${company},'Automation','won',1000,'USD',80);
    insert into tasks(org_id,id,project_id,name,status,priority,due_date) values(${org},${task},${project},'Overdue','blocked','high',current_date-1);
    insert into project_milestones(org_id,id,project_id,name,due_date) values(${org},${milestone},${project},'Upcoming',current_date+7);
    insert into fin_invoices(org_id,company_id,project_id,reference,currency,issued_on,due_on,status) values(${org},${company},${project},'INV-1','USD',current_date,current_date,'issued');
    insert into fin_invoice_snapshots(org_id,id,net,tax,commission_base,snapshot) select org_id,id,1000,210,1000,'{}' from fin_invoices where org_id=${org};`);
  const as = (user) =>
    db.exec("reset role;set role authenticated;set test.uid=" + user);
  await as(owner);
  const ownerReport = (
    await db.query(
      `select executive_report(${org},current_date-30,current_date,null,null) as report`,
    )
  ).rows[0].report;
  assert.equal(ownerReport.pipeline[0].value, "1000.00");
  assert.equal(ownerReport.operations.active, 1);
  assert.equal(ownerReport.operations.blocked_tasks, 1);
  assert.equal(ownerReport.operations.overdue_tasks, 1);
  assert.equal(ownerReport.finance.profitability[0].invoiced, "1000.00");
  assert.equal(ownerReport.finance.revenue[0].invoiced, "1000.00");
  assert.equal(ownerReport.finance.revenue[0].contracted, "0");
  assert.equal(ownerReport.finance.overdue_invoices, 0);
  const created = await db.query(
    `select knowledge_save(${org},${document},0,'Runbook','procedure',array['ops'],'Private project readiness checklist','Useful internal notes') as version`,
  );
  assert.equal(created.rows[0].version, 1);
  assert.equal(
    (
      await db.query(
        `select knowledge_save(${org},${document},1,'Runbook','procedure',array['ops'],'Private project readiness checklist','Useful internal notes') as version`,
      )
    ).rows[0].version,
    1,
    "retries do not create duplicate versions",
  );
  await db.query(
    `select knowledge_save(${org},${document},1,'Runbook','procedure',array['ops'],'Updated project readiness checklist','Useful internal notes')`,
  );
  const hits = (
    await db.query(
      `select knowledge_search(${org},'readiness',null,false) as hits`,
    )
  ).rows[0].hits;
  assert.equal(hits.length, 1);
  assert.equal(hits[0].version, 2);
  assert.equal(
    (
      await db.query(
        `select count(*)::int n from knowledge_versions where document_id=${document}`,
      )
    ).rows[0].n,
    2,
  );
  await as(admin);
  const adminReport = (
    await db.query(
      `select executive_report(${org},current_date-30,current_date,null,null) report`,
    )
  ).rows[0].report;
  assert.equal(
    adminReport.finance,
    null,
    "Administrator without Finance must not see economic data",
  );
  assert.equal(
    (
      await db.query(
        `select knowledge_search(${org},'readiness',null,false) hits`,
      )
    ).rows[0].hits.length,
    1,
  );
  await as(colleague);
  await assert.rejects(
    db.query(
      `select knowledge_save(${org},${id(99)},0,'Not allowed','other',array[]::text[],'Forbidden content',null)`,
    ),
    { code: "42501" },
  );
  await as(client);
  await assert.rejects(
    db.query(`select knowledge_search(${org},'',null,false)`),
    { code: "42501" },
  );
  await assert.rejects(
    db.query(
      `select executive_report(${org},current_date-30,current_date,null,null)`,
    ),
    { code: "42501" },
  );
  await as(owner);
  await assert.rejects(
    db.query(
      `select executive_report(${org},current_date-400,current_date,null,null)`,
    ),
    /Invalid report period/,
  );
  await assert.rejects(
    db.query(
      `select executive_report(${org},current_date,current_date,${id(88)},null)`,
    ),
    /Invalid client/,
  );
});

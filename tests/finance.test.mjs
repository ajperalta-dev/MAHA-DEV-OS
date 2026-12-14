import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
test("Financial partial receipts, rounding, commissions, idempotency and reversals", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
  const [org, owner, seller, company, person, project, lead, proposal] =
    Array.from({ length: 8 }, (_, i) => id(i + 1));
  await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$;
 grant usage on schema auth to authenticated;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into organizations values('${org}','A');insert into auth.users(id) values('${owner}'),('${seller}');
 insert into memberships(org_id,user_id,roles) values('${org}','${owner}','{Owner}'),('${org}','${seller}','{Sales Partner}');
 insert into people(org_id,id,name,kind) values('${org}','${person}','Seller','sales');
 insert into companies(org_id,id,name) values('${org}','${company}','Client');
 insert into projects(org_id,id,name,kind,company_id,status,priority) values('${org}','${project}','Project','client','${company}','active','normal');
 set role authenticated;set test.uid='${owner}';`);
  const rpc = async (command, payload) =>
    (
      await db.query("select fin_event($1,$2,$3::jsonb) as id", [
        org,
        command,
        JSON.stringify(payload),
      ])
    ).rows[0].id;
  const rows = async (table) => (await db.query("select * from " + table)).rows;
  const invoice = await rpc("invoice", {
    company_id: company,
    project_id: project,
    reference: "I-001",
    currency: "USD",
    issued_on: "2026-12-01",
    due_on: "2026-12-10",
  });
  const noProject = await rpc("invoice", {
    company_id: company,
    project_id: "",
    reference: "I-OPTIONAL",
    currency: "EUR",
    issued_on: "2026-12-01",
    due_on: "2026-12-10",
  });
  assert(noProject);
  await rpc("line", {
    invoice_id: invoice,
    name: "Work",
    quantity: "1",
    unit_price: "1000",
    discount: "100",
    tax_percent: "21",
    pass_through: "false",
  });
  await rpc("line", {
    invoice_id: invoice,
    name: "Recharged",
    quantity: "1",
    unit_price: "100",
    discount: "0",
    tax_percent: "21",
    pass_through: "true",
  });
  await rpc("issue", { id: invoice });
  await rpc("issue", { id: invoice });
  const frozen = (await rows("fin_invoice_snapshots"))[0];
  assert.equal(Number(frozen.net), 1000);
  assert.equal(Number(frozen.tax), 210);
  assert.equal(Number(frozen.commission_base), 900);
  await assert.rejects(
    rpc("line", {
      invoice_id: invoice,
      name: "Extra",
      quantity: "1",
      unit_price: "1",
    }),
    /immutable/,
  );
  const agreement = await rpc("agreement", {
    project_id: project,
    person_id: person,
    model: "revenue_share",
    category: "other",
    currency: "USD",
    percentage: "10",
    contract_reference: "SIGNED-01",
  });
  await rpc("approve_agreement", { id: agreement });
  const receipt = await rpc("cash", {
    kind: "receipt",
    company_id: company,
    project_id: project,
    currency: "USD",
    amount: "605",
    occurred_on: "2026-12-10",
    reference: "R1",
    source_key: "R1",
  });
  assert.equal(
    await rpc("cash", { kind: "receipt", source_key: "R1" }),
    receipt,
  );
  const a = await rpc("allocate", {
    receipt_id: receipt,
    invoice_id: invoice,
    amount: "605",
    due_on: "2026-12-20",
  });
  assert.equal(
    await rpc("allocate", {
      receipt_id: receipt,
      invoice_id: invoice,
      amount: "605",
      due_on: "2026-12-20",
    }),
    a,
  );
  let obligations = await rows("fin_obligations");
  assert.equal(obligations.length, 1);
  assert.equal(Number(obligations[0].amount), 45);
  await assert.rejects(
    rpc("cash", {
      kind: "payment",
      obligation_id: obligations[0].id,
      currency: "USD",
      amount: "45",
      occurred_on: "2026-12-10",
      reference: "P1",
      source_key: "P1",
    }),
    /not payable/,
  );
  await rpc("obligation_state", { id: obligations[0].id, status: "approved" });
  await rpc("obligation_state", { id: obligations[0].id, status: "payable" });
  const payment = await rpc("cash", {
    kind: "payment",
    obligation_id: obligations[0].id,
    currency: "USD",
    amount: "45",
    occurred_on: "2026-12-10",
    reference: "P1",
    source_key: "P1",
  });
  await assert.rejects(
    rpc("reverse_cash", {
      id: receipt,
      occurred_on: "2026-12-11",
      reference: "Refund",
    }),
    /payments first/,
  );
  await rpc("reverse_cash", {
    id: payment,
    occurred_on: "2026-12-11",
    reference: "Undo manual payment",
  });
  await rpc("reverse_cash", {
    id: receipt,
    occurred_on: "2026-12-11",
    reference: "Refund",
  });
  assert.equal((await rows("fin_obligations"))[0].status, "reversed");
  const report = (await db.query("select fin_report($1) as report", [org]))
    .rows[0].report;
  assert.equal(report.receivables[0].balance, "1210.00");
  assert.equal(report.cashflow[0].net, "0.00");
  await db.query(
    "insert into project_budgets(org_id,id,amount,currency) values($1,$2,1000,'USD')",
    [org, project],
  );
  await rpc("approve_budget", { id: project });
  await db.query(
    "update project_budgets set amount=9999 where org_id=$1 and id=$2",
    [org, project],
  );
  const refreshed = (await db.query("select fin_report($1) as report", [org]))
    .rows[0].report;
  assert.equal(refreshed.projects[0].contracted, "1000.00");
  const fx = await rpc("fx", {
    from_currency: "USD",
    to_currency: "EUR",
    rate: "0.9123456789",
    effective_on: "2026-12-14",
    reference: "Explicit QA quote",
  });
  await db.query("select fin_convert($1,$2,100.01,'QA')", [org, fx]);
  assert.equal((await rows("fin_conversions"))[0].converted, "91.24");
  await db.exec("reset role");
  await db.query(
    "insert into operations_rates(org_id,person_id,valid_from,hourly_cost,currency) values($1,$2,'2020-01-01',20,'USD')",
    [org, person],
  );
  const time = (
    await db.query(
      "insert into time_entries(org_id,person_id,project_id,started_at,ended_at,classification,submitted) values($1,$2,$3,'2026-12-07 09:00Z','2026-12-07 10:00Z','billable',true) returning id",
      [org, person, project],
    )
  ).rows[0].id;
  await db.query("insert into approved_time(org_id,id) values($1,$2)", [
    org,
    time,
  ]);
  await db.exec(`set role authenticated;set test.uid='${owner}'`);
  const hourly = await rpc("agreement", {
    project_id: project,
    person_id: person,
    model: "hourly",
    category: "founder_professional",
    currency: "USD",
    fixed_amount: "0",
    contract_reference: "HOURS",
  });
  await rpc("approve_agreement", { id: hourly });
  await rpc("generate", { id: hourly, due_on: "2026-12-20" });
  await rpc("generate", { id: hourly, due_on: "2026-12-20" });
  const oldHourly = (await rows("fin_obligations")).filter((r) =>
    r.source_key.startsWith("time:"),
  );
  assert.equal(oldHourly.length, 1);
  assert.equal(Number(oldHourly[0].amount), 20);
  await assert.rejects(
    db.query(
      "select timesheet_command($1,$2,'2026-12-07',$3,'reopen','Correct hours')",
      [org, person, project],
    ),
    /Reverse the time compensation/,
  );
  await rpc("obligation_state", { id: oldHourly[0].id, status: "reversed" });
  await db.query(
    "select timesheet_command($1,$2,'2026-12-07',$3,'reopen','Correct hours')",
    [org, person, project],
  );
  await db.exec("reset role");
  await db.query(
    "update time_entries set ended_at='2026-12-07 11:00Z' where org_id=$1 and id=$2",
    [org, time],
  );
  await db.query("insert into approved_time(org_id,id) values($1,$2)", [
    org,
    time,
  ]);
  await db.exec(`set role authenticated;set test.uid='${owner}'`);
  await rpc("generate", { id: hourly, due_on: "2026-12-20" });
  const newHourly = (await rows("fin_obligations")).filter((r) =>
    r.source_key.startsWith("time:"),
  );
  assert.equal(newHourly.length, 2);
  assert.equal(
    Number(newHourly.find((r) => r.status !== "reversed").amount),
    40,
  );
  await db.exec(`reset role;set role authenticated;set test.uid='${seller}';`);
  assert.equal((await rows("fin_invoices")).length, 0);
  await assert.rejects(rpc("supplier", { name: "Denied" }), { code: "42501" });
});

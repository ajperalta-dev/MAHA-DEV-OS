import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";

test("Business Development permissions, scoped relations and change history", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const id = (n) =>
    "'00000000-0000-4000-8000-" + String(n).padStart(12, "0") + "'";
  const [
    a,
    b,
    owner,
    seller,
    customer,
    admin,
    person,
    manager,
    other,
    company,
    opportunity,
    offer,
    participant,
    agreement,
    team,
    secondTeam,
  ] = Array.from({ length: 16 }, (_, i) => id(i + 1));
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$;
    grant usage on schema auth to authenticated;`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.exec(`insert into organizations values (${a},'A'),(${b},'B');
    insert into auth.users(id) values (${owner}),(${seller}),(${customer}),(${admin});
    insert into memberships(org_id,user_id,roles) values
    (${a},${owner},'{Owner}'),(${a},${seller},'{Sales Partner}'),(${a},${customer},'{Client}'),
    (${a},${admin},'{Administrator}'),(${b},${owner},'{Owner}');
    insert into people(org_id,id,name,kind) values (${b},${other},'Otro','employee');`);
  const as = (user) =>
    db.exec("reset role; set role authenticated; set test.uid=" + user);
  const count = async (table) =>
    (await db.query("select count(*)::int as count from " + table)).rows[0]
      .count;
  await as(owner);
  await db.exec(`insert into people(org_id,id,name,kind) values
    (${a},${person},'Consultora','consultant'),(${a},${manager},'Coordinador','employee');
    update people set manager_id=${manager} where id=${person};
    insert into person_compensation(org_id,person_id,rate,currency,basis) values (${a},${person},100,'USD','hour');
    insert into teams(org_id,id,name) values (${a},${team},'BI'),(${a},${secondTeam},'AI');
    insert into team_members(org_id,team_id,person_id) values (${a},${team},${person}),(${a},${secondTeam},${person});
    insert into offers(org_id,id,name,category,currency,billing_model) values (${a},${offer},'Datos','data','USD','fixed');
    insert into offer_economics(org_id,offer_id,estimated_cost,target_margin) values (${a},${offer},50,30);`);
  await assert.rejects(
    db.exec(`update people set manager_id=${person} where id=${manager}`),
    { code: "BD001" },
  );
  await assert.rejects(
    db.exec(`update people set org_id=${b} where id=${person}`),
    { code: "42501" },
  );
  assert.equal(await count("team_members"), 2);
  await as(seller);
  assert.equal(await count("people"), 2);
  assert.equal(await count("person_compensation"), 0);
  assert.equal(await count("offer_economics"), 0);
  await db.exec(`insert into companies(org_id,id,name) values (${a},${company},'Cliente');
    insert into opportunities(org_id,id,company_id,name,stage,currency,probability)
      values (${a},${opportunity},${company},'ERP','lead','USD',20);
    update opportunities set stage='qualified' where id=${opportunity};
    insert into sales_participants(org_id,id,opportunity_id,person_id,collaboration)
      values (${a},${participant},${opportunity},${person},'closer');`);
  assert.equal(await count("opportunity_history"), 2);
  assert.equal(
    (
      await db.query(
        "select before_stage,after_stage from opportunity_history where event='UPDATE'",
      )
    ).rows[0].after_stage,
    "qualified",
  );
  await assert.rejects(
    db.exec(`insert into sales_participants(org_id,opportunity_id,person_id,collaboration)
      values (${a},${opportunity},${other},'referrer')`),
    { code: "23503" },
  );
  const award = (status) =>
    db.exec(`insert into sales_agreements(org_id,id,participant_id,percentage,agreement_reference,status)
      values (${a},${agreement},${participant},12,'Acuerdo de prueba','${status}')`);
  await assert.rejects(award("approved"), { code: "42501" });
  await assert.rejects(
    db.exec(`insert into opportunity_history(org_id,opportunity_id,company_id,opportunity_name,event)
    values (${a},${opportunity},${company},'ERP','UPDATE')`),
    { code: "42501" },
  );
  await as(owner);
  await award("draft");
  assert.equal(
    (await db.query("select approved_at from sales_agreements")).rows[0]
      .approved_at,
    null,
  );
  await db.exec(
    `update sales_agreements set status='approved' where id=${agreement}`,
  );
  assert.equal(
    (await db.query("select approved_by from sales_agreements")).rows[0]
      .approved_by,
    owner.slice(1, -1),
  );
  await assert.rejects(
    db.exec(
      `update sales_participants set collaboration='prospector' where id=${participant}`,
    ),
    { code: "42501" },
  );
  await as(admin);
  assert.equal(await count("person_compensation"), 0);
  assert.equal(await count("sales_agreements"), 0);
  await as(customer);
  for (const table of [
    "people",
    "companies",
    "offers",
    "opportunities",
    "opportunity_history",
    "sales_goals",
  ])
    assert.equal(await count(table), 0);
});

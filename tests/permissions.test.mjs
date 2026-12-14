import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
test("Organizaciones, asignaciones, roles, invitaciones y revocación", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const id = (n) =>
    "'00000000-0000-4000-8000-" + String(n).padStart(12, "0") + "'";
  const [a, b, u, v, w, c, d, p, q] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id);
  await db.exec(`create role authenticated;create role anon;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
 grant usage on schema auth to authenticated;`);
  for (const f of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + f, "utf8"));
  await db.exec(`insert into auth.users values (${u},'a@example.org',now()),(${v},'b@example.org',now()),(${w},'c@example.org',null);
 insert into organizations values (${a},'A'),(${b},'B');
 insert into memberships(org_id,user_id,roles) values (${a},${u},'{Owner}'),(${a},${v},'{Client,Consultant}'),(${b},${u},'{Administrator}');
 insert into client_scopes values (${a},${c}),(${a},${d}),(${b},${c});
 insert into project_scopes values (${a},${p},${c}),(${a},${q},${c}),(${b},${p},${c});
 insert into client_access values (${a},${v},${c});
 insert into project_access values (${a},${v},${p}); set role anon;`);
  const denied = (sql) => assert.rejects(db.exec(sql), { code: "42501" });
  const value = async (sql) =>
    Object.values((await db.query("select " + sql)).rows[0])[0];
  const as = (uid) =>
    db.exec("reset role; set role authenticated; set test.uid=" + uid);
  await denied("select * from organizations");
  await denied("select accept_invites()");
  await as(v);
  for (const table of [
    "organizations",
    "memberships",
    "client_scopes",
    "project_scopes",
  ])
    assert.equal(await value("count(*)::int from " + table), 1);
  assert.equal(await value("can_access(" + a + ",'finance')"), false);
  await denied("update memberships set roles='{Owner}'");
  const invite = (org, role) =>
    db.exec(
      `insert into invitations(org_id,email,role) values(${org},'c@example.org','${role}')`,
    );
  await assert.rejects(invite(a, "Consultant"), { code: "42501" });
  await as(u);
  assert.equal(await value("can_access(" + a + ",'finance')"), true);
  assert.equal(await value("can_access(" + b + ",'finance')"), false);
  await assert.rejects(invite(b, "Finance Manager"), { code: "42501" });
  await invite(a, "Finance Manager");
  await as(v);
  await db.exec("select accept_invites()");
  await as(w);
  await db.exec("select accept_invites()");
  assert.equal(await value("count(*)::int from memberships"), 0);
  await db.exec("reset role;update auth.users set email_confirmed_at=now()");
  await as(w);
  await db.exec("select accept_invites();select accept_invites()");
  assert.equal(await value("can_access(" + a + ",'finance')"), true);
  await db.exec(
    "reset role; update memberships set active=false where user_id=" + v,
  );
  await as(v);
  for (const table of [
    "organizations",
    "memberships",
    "client_scopes",
    "project_scopes",
  ])
    assert.equal(await value("count(*)::int from " + table), 0);
});

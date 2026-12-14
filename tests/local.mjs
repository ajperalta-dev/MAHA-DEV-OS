import { chromium } from "playwright-core";
import { spawn, execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
if (!process.env.SUPABASE_URL) process.loadEnvFile(".env.local");
const {
  SUPABASE_URL: API_URL,
  SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: SECRET_KEY,
} = process.env;
assert(PUBLISHABLE_KEY && SECRET_KEY);
assert.equal(API_URL, "http://127.0.0.1:54321");
const root = "http://127.0.0.1:3000",
  mail = "http://127.0.0.1:54324/api/v1/";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1"],
  {
    env: {
      ...process.env,
      SUPABASE_URL: API_URL,
      SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: SECRET_KEY,
    },
    stdio: "inherit",
  },
);
let browser, page;
const pass = randomUUID() + "A1!",
  suffix = Date.now(),
  email = "owner" + suffix + "@example.org",
  guest = "guest" + suffix + "@example.org";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function link(type) {
  for (let i = 0; i < 10; i++) {
    const inbox = await (await fetch(mail + "messages")).json();
    for (const m of inbox.messages.filter((m) =>
      m.To.some((x) => x.Address === guest),
    )) {
      const body = (await (await fetch(mail + "message/" + m.ID)).json()).HTML;
      if (body.includes("type=" + type))
        return body.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&");
    }
    await wait(400);
  }
  throw Error("missing " + type);
}
async function signIn(email, password) {
  await page.goto(root + "/login");
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", password);
  await page.click("text=Ingresar");
  await page.waitForURL(root + "/app");
}
async function update(type, newpass) {
  const url = await link(type);
  assert.equal(new URL(url).origin, root);
  await page.goto(url);
  await page.fill("[name=password]", newpass);
  await page.click("text=Guardar y continuar");
  await page.waitForURL(root + "/app");
}
try {
  const db = createClient(API_URL, SECRET_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: pass,
    email_confirm: true,
  });
  if (error) throw error;
  const uid = data.user.id;
  execFileSync("docker", [
    "exec",
    "supabase_db_maha-dev-os",
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    `with org as (insert into public.organizations(name) values ('MAHA QA') returning id) insert into public.memberships(org_id,user_id,roles) select id,'${uid}','{Owner,Consultant}' from org`,
  ]);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.log(e.message.slice(0, 150)));
  await wait(1200);
  await page.goto(root + "/demo");
  await page.waitForTimeout(700);
  await page.click('[aria-label="Alternar barra lateral"]');
  assert(await page.locator(".compact").count());
  await page.click('[aria-label="Alternar barra lateral"]');
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").locator("input").fill("sales");
  await page.getByRole("dialog").getByText("Sales").waitFor();
  await page.keyboard.press("Escape");
  await page.selectOption("[aria-label=Período]", "1");
  await page.getByText("$32,800").waitFor();
  const file = page.waitForEvent("download");
  await page.click("text=Exportar");
  assert.equal((await file).suggestedFilename(), "maha-demo.csv");
  await page.selectOption("[aria-label=Período]", "0");
  console.log("OK collapse, search, filter, CSV");
  if(process.env.PREVIEW) await page.screenshot({path:"docs/overview.png",fullPage:true});
  await page.click("[aria-label=Tema]");
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.click("[aria-label=Menú]");
  await page.getByRole("dialog").getByText("Projects").click();
  await page.waitForURL("**/demo/projects");
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(root + "/app/settings");
  assert.equal(page.url(), root + "/login");
  console.log("OK mobile, route guard");
  await signIn(email, pass);
  await page.reload();
  await page.getByText("MAHA QA").last().waitFor();
  console.log("OK SSR");
  await page.goto(root + "/app/settings");
  await page.fill("[name=email]", guest);
  await page.click('button:text-is("Invitar")');
  await page.waitForURL("**&msg=ok");
  await page.click('[aria-label="Mi cuenta"]');
  await page.click("text=Cerrar sesión");
  await page.waitForURL("**/login");
  console.log("OK invitation, signout");
  await update("invite", pass);
  assert.equal((await page.goto(root + "/app/finance")).status(), 404);
  console.log("OK accepted, finance denied");
  await page.context().clearCookies();
  await page.goto(root + "/login?reset=1");
  await page.fill("[name=email]", guest);
  await page.click("text=Enviar enlace");
  await page.waitForURL("**msg=sent");
  const nextPass = randomUUID() + "A2!";
  await update("recovery", nextPass);
  await page.context().clearCookies();
  await signIn(guest, nextPass);
  console.log("OK password recovery");
} catch (e) {
  console.error(
    e.message.replace(/token_hash=[^\s"]+/g, "redacted").slice(0, 320),
  );
  if (page) console.error("Page:", new URL(page.url()).pathname);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}


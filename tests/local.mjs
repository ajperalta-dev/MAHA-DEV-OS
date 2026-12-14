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
async function createRecord(module, view, fields) {
  await page.goto(root + "/app/" + module + "?view=" + view + "&edit=new");
  const form = page
    .getByRole("button", { name: "Guardar", exact: true })
    .locator("xpath=ancestor::form");
  for (const [name, value] of Object.entries(fields)) {
    const field = form.locator('[name="' + name + '"]');
    if (await field.evaluate((element) => element.tagName === "SELECT"))
      await field.selectOption(
        typeof value === "object" ? value : String(value),
      );
    else await field.fill(String(value));
  }
  await form.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.getByRole("status").getByText("Cambios guardados.").waitFor();
}
async function checkBusinessDevelopment() {
  await createRecord("people", "people", {
    name: "Consultora QA",
    kind: "consultant",
    weekly_hours: 32,
    timezone: "America/Argentina/Buenos_Aires",
  });
  await page.getByRole("heading", { name: "Organigrama funcional" }).waitFor();
  await createRecord("teams", "teams", {
    name: "Equipo QA",
    lead_id: { label: "Consultora QA" },
  });
  await createRecord("teams", "team_members", {
    team_id: { label: "Equipo QA" },
    person_id: { label: "Consultora QA" },
  });
  await createRecord("catalog", "offers", {
    name: "Datos QA",
    category: "data",
    currency: "USD",
    billing_model: "fixed",
    indicative_price: 1000,
  });
  await createRecord("crm", "companies", {
    name: "Empresa QA",
    size: "small",
    needs: "Unificar fuentes",
  });
  await page.getByRole("link", { name: "Ficha", exact: true }).click();
  await page.getByText("Unificar fuentes", { exact: true }).waitFor();
  await createRecord("crm", "opportunities", {
    name: "Oportunidad QA",
    company_id: { label: "Empresa QA" },
    stage: "lead",
    currency: "USD",
    estimated_value: 1000,
    probability: 50,
    offer_id: { label: "Datos QA" },
  });
  const card = page.getByRole("article").filter({ hasText: "Oportunidad QA" });
  await card
    .getByRole("combobox", { name: "Mover Oportunidad QA" })
    .selectOption("won");
  await card.getByRole("button", { name: "Mover", exact: true }).click();
  await page.getByRole("status").getByText("Cambios guardados.").waitFor();
  await page.reload();
  await page
    .getByRole("row")
    .filter({ hasText: "Edición" })
    .getByText("Won", { exact: true })
    .waitFor();
  await createRecord("crm", "reminders", {
    subject: "Llamar QA",
    company_id: { label: "Empresa QA" },
    due_at: "2026-12-01T12:00",
    status: "open",
  });
  await page.getByText("1 recordatorios vencidos.").waitFor();
  await createRecord("sales", "sales_participants", {
    opportunity_id: { label: "Oportunidad QA" },
    person_id: { label: "Consultora QA" },
    collaboration: "closer",
  });
  await createRecord("sales", "sales_agreements", {
    participant_id: {
      label: "Consultora QA · Oportunidad QA · Closer · 10–15%",
    },
    percentage: 12,
    agreement_reference: "QA-001",
    status: "approved",
  });
  await page.getByText("USD 120,00", { exact: true }).waitFor();
  await page.goto(root + "/app/people?view=people&q=inexistente");
  await page.getByText("No hay registros para estos filtros.").waitFor();
  console.log("OK People, Teams, Catalog, CRM, Sales, filters and commissions");
}
async function checkProjectManagement() {
  async function save(area, section, scope, values, attachment = false) {
    const query = new URLSearchParams({ ...scope, section, editPM: "new" });
    await page.goto(root + "/app/" + area + "?" + query);
    const form = page
      .getByRole("button", { name: "Guardar", exact: true })
      .locator("xpath=ancestor::form");
    for (const [key, value] of Object.entries(values)) {
      const field = form.locator('[name="' + key + '"]');
      if (await field.evaluate((el) => el.tagName === "SELECT"))
        await field.selectOption(
          typeof value === "object" ? value : String(value),
        );
      else await field.fill(String(value));
    }
    if (attachment)
      await form.locator('[name="attachment"]').setInputFiles({
        name: "qa.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Contrato QA"),
      });
    await form.getByRole("button", { name: "Guardar", exact: true }).click();
    await page.getByText("Cambios guardados.", { exact: true }).waitFor();
    return Object.fromEntries(new URL(page.url()).searchParams);
  }
  async function command(name) {
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === "/app/projects",
      ),
      page.getByRole("button", { name, exact: true }).click(),
    ]);
    await page.getByText("Cambios guardados.", { exact: true }).waitFor();
  }
  const opportunity = { label: "Oportunidad QA" };
  await save(
    "projects",
    "discoveries",
    {},
    {
      name: "Diagnóstico QA",
      opportunity_id: opportunity,
      diagnosis: "Proceso manual",
      hours: 20,
    },
  );
  const { proposal } = await save(
    "projects",
    "proposals",
    {},
    {
      name: "Implementación QA",
      opportunity_id: opportunity,
      discovery_id: { label: "Diagnóstico QA" },
      version: 1,
      modality: "fixed",
      currency: "USD",
      scope: "Integrar fuentes",
    },
  );
  assert(proposal);
  await save(
    "projects",
    "proposal_lines",
    { proposal },
    { name: "Implementación", quantity: 2, unit_price: 750 },
  );
  await command("Aplicar 40/30/30");
  await save(
    "projects",
    "proposal_documents",
    { proposal },
    { name: "Contrato", kind: "contract" },
    true,
  );
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Descargar", exact: true }).click();
  assert.equal((await download).suggestedFilename(), "qa.txt");
  await command("Review");
  await command("Sent");
  await command("Accepted");
  await page.getByText("Snapshot de aceptación", { exact: false }).waitFor();
  await command("Convertir en proyecto");
  await page.waitForURL(
    (url) =>
      url.searchParams.has("project") && !url.searchParams.has("proposal"),
  );
  const project = new URL(page.url()).searchParams.get("project");
  assert(project);
  await page.goto(
    root + "/app/projects?section=proposals&proposal=" + proposal,
  );
  await command("Convertir en proyecto");
  await page.waitForURL((url) => url.searchParams.get("project") === project);
  assert.equal(new URL(page.url()).searchParams.get("project"), project);
  await page.goto(
    root + "/app/projects?section=project_budgets&project=" + project,
  );
  await page.getByRole("cell", { name: /1500/ }).waitFor();
  await save(
    "projects",
    "project_phases",
    { project },
    { name: "Construcción", position: 1 },
  );
  await save(
    "projects",
    "project_milestones",
    { project },
    {
      name: "Entrega QA",
      phase_id: { label: "Construcción" },
      due_date: "2026-12-20",
      completed: "false",
    },
  );
  const { task } = await save(
    "tasks",
    "tasks",
    { project },
    {
      name: "Integración QA",
      phase_id: { label: "Construcción" },
      assignee_id: { label: "Consultora QA" },
      priority: "normal",
      due_date: "2026-12-20",
      status: "todo",
      effort: 8,
    },
  );
  assert(task);
  await save(
    "tasks",
    "task_checklist",
    { project, task },
    { name: "Verificar fuentes", completed: "false" },
  );
  await page.goto(root + "/app/tasks?mode=board&project=" + project);
  const board = page.getByRole("region", { name: "Kanban de tareas" });
  const card = board.getByRole("article").filter({ hasText: "Integración QA" });
  const target = board.getByRole("heading", { name: "Done · 0", exact: true });
  await card.dragTo(target, {
    sourcePosition: { x: 10, y: 10 },
    targetPosition: { x: 20, y: 10 },
  });
  await board.getByRole("heading", { name: "Done · 1", exact: true }).waitFor();
  await page.goto(
    root + "/app/tasks?mode=calendar&month=2026-12&project=" + project,
  );
  await page
    .getByRole("link", { name: "Integración QA", exact: true })
    .waitFor();
  await page.goto(root + "/app/projects?project=" + project);
  await page.getByText("Avance · 50%", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Timeline", exact: true }).click();
  await page.getByText("Entrega QA", { exact: true }).waitFor();
  console.log(
    "OK opportunity → proposal → document → acceptance → idempotent project → task, drag and drop, progress and calendar",
  );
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
    process.env.MAHA_TEST_DB_CONTAINER || "supabase_db_maha-dev-os",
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
  if (process.env.PREVIEW)
    await page.screenshot({ path: "docs/overview.png", fullPage: true });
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
  await checkBusinessDevelopment();
  await checkProjectManagement();
  async function financeOperation(command, values) {
    await page.goto(root + "/app/finance?command=" + command);
    const form = page
      .getByRole("button", { name: "Registrar", exact: true })
      .locator("xpath=ancestor::form");
    for (const [key, value] of Object.entries(values)) {
      const field = form.locator('[name="' + key + '"]');
      if (await field.evaluate((el) => el.tagName === "SELECT"))
        await field.selectOption(
          typeof value === "object" ? value : String(value),
        );
      else await field.fill(String(value));
    }
    await form.getByRole("button", { name: "Registrar", exact: true }).click();
    await page.getByRole("status").getByText("Operación registrada.").waitFor();
  }
  await financeOperation("invoice", {
    company_id: { label: "Empresa QA" },
    reference: "INV-" + suffix,
    currency: "USD",
    issued_on: "2026-12-01",
    due_on: "2026-12-31",
  });
  await page.goto(root + "/app/finance?command=line");
  const invoiceId = await page
    .locator("[name=invoice_id] option")
    .filter({ hasText: "INV-" + suffix })
    .getAttribute("value");
  await financeOperation("line", {
    invoice_id: invoiceId,
    name: "Consultoría",
    quantity: "1",
    unit_price: "1000",
    discount: "0",
    tax_percent: "21",
    pass_through: "false",
  });
  await financeOperation("issue", { id: invoiceId });
  await page
    .getByRole("cell", { name: "1210.00", exact: true })
    .first()
    .waitFor();
  await financeOperation("cash", {
    kind: "receipt",
    company_id: { label: "Empresa QA" },
    currency: "USD",
    amount: "605",
    occurred_on: "2026-12-14",
    reference: "QA receipt",
    source_key: "RECEIPT-" + suffix,
  });
  await page.goto(root + "/app/finance?command=allocate");
  const cashId = await page
    .locator("[name=receipt_id] option")
    .filter({ hasText: "QA receipt" })
    .getAttribute("value");
  await financeOperation("allocate", {
    receipt_id: cashId,
    invoice_id: invoiceId,
    amount: "605",
    due_on: "2026-12-31",
  });
  await page
    .getByRole("cell", { name: "605.00", exact: true })
    .first()
    .waitFor();
  console.log(
    "OK Finance invoice, tax, confirmed partial receipt and allocation",
  );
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
  assert.equal((await page.goto(root + "/app/crm")).status(), 404);
  await page.goto(root + "/app/people?view=person_compensation");
  assert.equal(
    await page
      .getByRole("link", { name: "Remuneraciones", exact: true })
      .count(),
    0,
  );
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
  if (page) {
    const at=new URL(page.url());
    console.error("Page:",at.pathname,"Operation:",at.searchParams.get("command"));
    console.error("Status:",await page.getByRole("status").allTextContents());
  }
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}

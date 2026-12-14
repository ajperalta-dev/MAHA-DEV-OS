"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { businessAccess } from "@/lib/business/access";
import {
  definitions,
  immutable,
  modules,
  stages,
  type BusinessModule,
  type Resource,
} from "@/lib/business/schema";

const inputSchema = z.object({
  org: z.uuid(),
  resource: z.string(),
  module: z.string(),
  id: z.preprocess((x) => x || undefined, z.uuid().optional()),
  intent: z.enum(["save", "delete", "stage"]),
});

export async function generateRecurringForecast(form: FormData) {
  const parsed = z.object({ org: z.uuid(), through: z.iso.date() }).safeParse({ org: form.get("org"), through: form.get("through") });
  if (!parsed.success) redirect("/app/recurring?notice=invalid");
  const { db, allowed } = await businessAccess(parsed.data.org);
  if (!allowed.has("recurring")) redirect("/app");
  const result = await db.rpc("recurring_forecast", { o: parsed.data.org, through_date: parsed.data.through });
  redirect("/app/recurring?notice=" + (result.error ? "failed" : "forecast"));
}
export async function approvePartnerTerms(form: FormData) {
  const parsed = z.object({ org: z.uuid(), id: z.uuid() }).safeParse({ org: form.get("org"), id: form.get("id") });
  if (!parsed.success) redirect("/app/partners?view=partner_terms&notice=invalid");
  const { db, finance } = await businessAccess(parsed.data.org);
  if (!finance) redirect("/app");
  const result = await db.rpc("approve_partner_terms", { o: parsed.data.org, term: parsed.data.id });
  redirect("/app/partners?view=partner_terms&notice=" + (result.error ? "failed" : "approved"));
}

export async function mutateBusiness(form: FormData) {
  const input = inputSchema.safeParse(Object.fromEntries(form));
  if (!input.success) redirect("/app");
  const { org, resource, module, id, intent } = input.data;
  if (!Object.hasOwn(modules, module) || !Object.hasOwn(definitions, resource))
    redirect("/app");
  const table = resource as Resource;
  if (!(modules[module as BusinessModule] as Resource[]).includes(table))
    redirect("/app");
  const { db, allowed } = await businessAccess(org);
  const def = definitions[table];
  const params = new URLSearchParams({ org, view: table });
  const company = z.uuid().safeParse(form.get("context_company"));
  if (company.success) params.set("company", company.data);
  const person = z.uuid().safeParse(form.get("context_person"));
  if (person.success) params.set("person", person.data);
  const returnTo = (message: string, editing = false) => {
    params.set("notice", message);
    if (editing) params.set("edit", id ?? "new");
    redirect("/app/" + module.toLowerCase() + "?" + params);
  };
  if (!allowed.has(def.write)) returnTo("denied");
  if (intent === "delete") {
    if (!id) returnTo("invalid");
    const result = await db
      .from(table)
      .delete()
      .eq("org_id", org)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    returnTo(
      result.error?.code === "23503"
        ? "related"
        : result.data
          ? "deleted"
          : "failed",
    );
  }
  if (intent === "stage") {
    const stage = form.get("stage");
    if (
      !id ||
      table !== "opportunities" ||
      typeof stage !== "string" ||
      !Object.hasOwn(stages, stage)
    )
      returnTo("invalid");
    const current = form.get("previous_stage");
    if (typeof current !== "string" || !Object.hasOwn(stages, current))
      returnTo("invalid");
    const result = await db
      .from("opportunities")
      .update({ stage })
      .eq("org_id", org)
      .eq("id", id)
      .eq("stage", current)
      .select("id")
      .maybeSingle();
    returnTo(result.data ? "saved" : "conflict");
  }
  const fields = Object.entries(def.fields).filter(
    ([key]) => !id || !immutable[table]?.includes(key),
  );
  const parsed = z
    .object(
      Object.fromEntries(fields.map(([key, field]) => [key, field.schema])),
    )
    .safeParse(Object.fromEntries(fields.map(([key]) => [key, form.get(key)])));
  if (!parsed.success) return returnTo("invalid", true);
  const data = parsed.data;
  if (
    table === "sales_goals" &&
    String(data.period_start) > String(data.period_end)
  )
    returnTo("invalid", true);
  if (table === "people" && id && data.manager_id === id)
    returnTo("cycle", true);
  const request = id
    ? db.from(table).update(data).eq("org_id", org).eq("id", id)
    : db.from(table).insert({ ...data, org_id: org });
  const result = await request.select("id").maybeSingle();
  if (result.error)
    returnTo(
      result.error.code === "23505"
        ? "duplicate"
        : result.error.code === "23503"
          ? "related"
          : result.error.code === "BD001"
            ? "cycle"
            : "failed",
      true,
    );
  returnTo(result.data ? "saved" : "failed");
}

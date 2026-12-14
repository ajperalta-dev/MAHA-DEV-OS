"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { workspace } from "@/lib/auth";
import { ops } from "@/lib/operations/schema";
export async function operationsAction(form: FormData) {
  const org = z.uuid().parse(form.get("org"));
  const { db } = await workspace(org);
  const table = String(form.get("table"));
  const params = new URLSearchParams({ org, op: table });
  const done = (message: string): never => {
    params.set("opsNotice", message);
    redirect("/app/resources?" + params);
  };
  const intent = String(form.get("intent"));
  if (intent === "sheet") {
    const input = z
      .object({
        person: z.uuid(),
        week: z.iso.date(),
        p: z.uuid(),
        command: z.enum(["submit", "approve", "reopen"]),
        reason: z.string().max(1000),
      })
      .safeParse(
        Object.fromEntries(
          ["person", "week", "p", "command", "reason"].map((k) => [
            k,
            form.get(k) ?? "",
          ]),
        ),
      );
    if (!input.success) done("invalid");
    const result = await db.rpc("timesheet_command", { o: org, ...input.data });
    done(result.error ? "failed" : "saved");
  }
  if (intent === "accept") {
    const version = z.uuid().safeParse(form.get("id"));
    if (!version.success) done("invalid");
    const result = await db.rpc("accept_delivery", { o: org, v: version.data });
    done(result.error ? "failed" : "saved");
  }
  if (!Object.hasOwn(ops, table)) done("invalid");
  const id = z.uuid().safeParse(form.get("id"));
  if (intent === "stop") {
    if (!id.success) done("invalid");
    const result = await db
      .from("time_entries")
      .update({ ended_at: new Date().toISOString() })
      .eq("org_id", org)
      .eq("id", id.data)
      .is("ended_at", null)
      .select("id");
    done(result.error || !result.data?.length ? "failed" : "saved");
  }
  const immutable = [
    "person_id",
    "project_id",
    "version_id",
    "deliverable_id",
    "version",
    "started_at",
  ];
  const fields = Object.entries(ops[table].fields).filter(
    ([key]) => !id.success || !immutable.includes(key),
  );
  const data = z
    .object(Object.fromEntries(fields.map(([key, f]) => [key, f.schema])))
    .safeParse(Object.fromEntries(fields.map(([key]) => [key, form.get(key)])));
  if (!data.success) return done("invalid");
  const result = id.success
    ? await db
        .from(table)
        .update(data.data)
        .eq("org_id", org)
        .eq("id", id.data)
        .select("id")
    : await db
        .from(table)
        .insert({ ...data.data, org_id: org })
        .select("id");
  done(result.error || !result.data?.length ? "failed" : "saved");
}

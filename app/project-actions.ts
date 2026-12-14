"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { workspace } from "@/lib/auth";
import {
  pm,
  commercialTabs,
  scopedProposal,
  scopedProject,
  scopedTask,
  fixedOnEdit,
  taskStates,
  proposalStates,
  type PMTable,
} from "@/lib/projects/schema";

const formContext = z.object({
  org: z.uuid(),
  table: z.string(),
  area: z.enum(["projects", "tasks"]),
  id: z.uuid().optional(),
  project: z.uuid().optional(),
  proposal: z.uuid().optional(),
  task: z.uuid().optional(),
  intent: z.enum([
    "save",
    "delete",
    "move",
    "transition",
    "template",
    "version",
    "convert",
  ]),
});
const optional = (form: FormData, key: string) => form.get(key) || undefined;

export async function projectAction(form: FormData) {
  const parsed = formContext.safeParse({
    org: form.get("org"),
    table: form.get("table"),
    area: form.get("area"),
    intent: form.get("intent"),
    id: optional(form, "id"),
    project: optional(form, "project"),
    proposal: optional(form, "proposal"),
    task: optional(form, "task"),
  });
  if (!parsed.success || !Object.hasOwn(pm, parsed.data.table))
    redirect("/app/projects");
  const { org, area, intent, id, project, proposal, task } = parsed.data;
  const table = parsed.data.table as PMTable;
  const { db, user, finance } = await workspace(org);
  const params = new URLSearchParams({ org, section: table });
  if (intent === "move") params.set("mode", "board");
  if (project) params.set("project", project);
  if (proposal) params.set("proposal", proposal);
  if (task) params.set("task", task);
  const finish = (notice: string): never => {
    params.set("pmNotice", notice);
    redirect("/app/" + area + "?" + params);
  };
  const allows = async (capability: string, p: string | null = null) =>
    (await db.rpc("project_permission", { o: org, p, capability })).data ===
    true;
  const isCommercial = commercialTabs.includes(table);
  const scope = scopedProject.includes(table) ? project : undefined;
  const budget = table === "project_budgets";
  const creatingProject = table === "projects" && !id && intent === "save";
  const canWrite = isCommercial
    ? await allows("proposal")
    : creatingProject
      ? await allows("create")
      : budget
        ? !!project && (finance || (await allows("manage", project)))
        : ["tasks", ...scopedTask].includes(table)
          ? !!project && (await allows("work", project))
          : await allows(
              "manage",
              (table === "projects" ? id : project) ?? null,
            );
  if (!canWrite) finish("denied");

  if (intent === "template" || intent === "version" || intent === "convert") {
    if (table !== "proposals" || !proposal) finish("invalid");
    const result = await db.rpc("proposal_command", {
      o: org,
      p: proposal,
      command: intent,
    });
    if (result.error)
      finish(intent === "template" ? "template_failed" : "proposal_failed");
    if (intent === "version") params.set("proposal", String(result.data));
    if (intent === "convert") {
      params.delete("proposal");
      params.set("section", "projects");
      params.set("project", String(result.data));
    }
    finish("saved");
  }

  function match<T extends { eq: (column: string, value: string) => T }>(
    request: T,
  ): T {
    let query = request.eq("org_id", org).eq("id", id ?? project ?? "");
    if (scope) query = query.eq("project_id", scope);
    if (proposal && scopedProposal.includes(table))
      query = query.eq("proposal_id", proposal);
    if (task && scopedTask.includes(table)) query = query.eq("task_id", task);
    if (table === "task_comments") query = query.eq("author_id", user.id);
    return query;
  }
  if (intent === "move" || intent === "transition") {
    const next = form.get("status"),
      previous = form.get("previous");
    const states = intent === "move" ? taskStates : proposalStates;
    if (
      !id ||
      (intent === "move" ? table !== "tasks" : table !== "proposals") ||
      typeof next !== "string" ||
      typeof previous !== "string" ||
      !Object.hasOwn(states, next) ||
      !Object.hasOwn(states, previous)
    )
      finish("invalid");
    const result = await match(db.from(table).update({ status: next }))
      .eq("status", String(previous))
      .select("id")
      .maybeSingle();
    finish(
      result.error ? "transition_failed" : result.data ? "saved" : "conflict",
    );
  }
  if (intent === "delete") {
    if (!id) finish("invalid");
    const result = await match(db.from(table).delete())
      .select("id")
      .maybeSingle();
    finish(result.data ? "deleted" : "delete_failed");
  }
  if (
    (scopedProposal.includes(table) && !proposal) ||
    (scopedTask.includes(table) && !task) ||
    (scopedProject.includes(table) && !project) ||
    (budget && !project)
  )
    finish("invalid");
  const fields = Object.entries(pm[table].fields).filter(
    ([key]) => !id || !fixedOnEdit[table]?.includes(key),
  );
  const values = z
    .object(Object.fromEntries(fields.map(([key, f]) => [key, f.schema])))
    .safeParse(Object.fromEntries(fields.map(([key]) => [key, form.get(key)])));
  if (!values.success) return finish("invalid");
  const data = values.data;
  if (!id) {
    data.org_id = org;
    if (scope) data.project_id = scope;
    if (scopedProposal.includes(table)) data.proposal_id = proposal;
    if (scopedTask.includes(table)) data.task_id = task;
    if (table === "proposal_documents") {
      const file = form.get("attachment");
      if (
        !(file instanceof File) ||
        file.size < 1 ||
        file.size > 2 * 1024 * 1024 ||
        file.name.length > 255
      )
        return finish("file");
      data.file_name = file.name;
      data.payload = Buffer.from(await file.arrayBuffer()).toString("base64");
    }
  }
  const newId = budget ? project! : crypto.randomUUID();
  const result = id
    ? await match(db.from(table).update(data)).select("id").maybeSingle()
    : await db.from(table).insert({ ...data, id: newId });
  if (result.error)
    finish(
      result.error.code === "PM001"
        ? "cycle"
        : result.error.code === "23505"
          ? "duplicate"
          : result.error.code === "23503"
            ? "related"
            : "failed",
    );
  if (id && "data" in result && !result.data) finish("denied");
  if (!id) {
    if (table === "projects") params.set("project", newId);
    if (table === "proposals") params.set("proposal", newId);
    if (table === "tasks") params.set("task", newId);
  }
  finish("saved");
}

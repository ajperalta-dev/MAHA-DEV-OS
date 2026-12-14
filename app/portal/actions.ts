"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { workspace } from "@/lib/auth";

export async function createPortalTicket(form: FormData) {
  const parsed = z.object({ org: z.uuid(), company_id: z.uuid(), project_id: z.union([z.uuid(), z.literal("")]), subject: z.string().trim().min(1).max(160), description: z.string().trim().min(1).max(4000), priority: z.enum(["low", "normal", "high", "urgent"]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/portal/client?notice=invalid");
  const { db, user } = await workspace(parsed.data.org);
  const { data: access } = await db.from("client_access").select("client_id").eq("org_id", parsed.data.org).eq("user_id", user.id).eq("client_id", parsed.data.company_id).maybeSingle();
  if (!access) redirect("/portal/client?org=" + parsed.data.org);
  const result = await db.from("support_tickets").insert({ org_id: parsed.data.org, company_id: parsed.data.company_id, project_id: parsed.data.project_id || null, subject: parsed.data.subject, description: parsed.data.description, priority: parsed.data.priority }).select("id").maybeSingle();
  redirect("/portal/client?org=" + parsed.data.org + "&notice=" + (result.error ? "failed" : "created"));
}

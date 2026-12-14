"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { workspace } from "@/lib/auth";

const categories = [
  "methodology",
  "sales_playbook",
  "procedure",
  "technical_standard",
  "lesson",
  "proposal_template",
  "project_template",
  "task_template",
  "other",
] as const;
export async function saveKnowledge(form: FormData) {
  const parsed = z
    .object({
      org: z.uuid(),
      id: z.uuid(),
      expected: z.coerce.number().int().min(0),
      title: z.string().trim().min(1).max(180),
      category: z.enum(categories),
      tags: z.string().max(500),
      summary: z.string().max(1000),
      content: z.string().min(1).max(250000),
    })
    .safeParse(Object.fromEntries(form));
  const org = z.uuid().safeParse(form.get("org")).data;
  if (!org) redirect("/app");
  if (!parsed.success) redirect(`/app/knowledge?org=${org}&notice=invalid`);
  const { db } = await workspace(org);
  const tags = [
    ...new Set(
      parsed.data.tags
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 15);
  if (tags.some((tag) => tag.length > 32))
    redirect(`/app/knowledge?org=${org}&notice=invalid`);
  const result = await db.rpc("knowledge_save", {
    o: org,
    doc: parsed.data.id,
    expected: parsed.data.expected,
    p_title: parsed.data.title,
    p_category: parsed.data.category,
    p_tags: tags,
    p_content: parsed.data.content,
    p_summary: parsed.data.summary || null,
  });
  if (result.error)
    redirect(
      `/app/knowledge?org=${org}&doc=${parsed.data.id}&notice=${result.error.message.toLowerCase().includes("stale") ? "conflict" : "failed"}`,
    );
  revalidatePath("/app/knowledge");
  redirect(`/app/knowledge?org=${org}&doc=${parsed.data.id}&notice=saved`);
}

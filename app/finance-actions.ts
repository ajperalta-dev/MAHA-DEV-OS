"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { workspace } from "@/lib/auth";
import { financeForms } from "@/lib/finance/schema";
export async function financeAction(form: FormData) {
  const org = z.uuid().parse(form.get("org"));
  const { db, finance } = await workspace(org);
  if (!finance) redirect("/app");
  const command = String(form.get("command"));
  const finish = (notice: string): never =>
    redirect("/app/finance?" + new URLSearchParams({ org, command, notice }));
  if (!Object.hasOwn(financeForms, command)) finish("invalid");
  const fields = financeForms[command].fields;
  const parsed = z
    .object(
      Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, f.schema])),
    )
    .safeParse(
      Object.fromEntries(
        Object.keys(fields).map((k) => [k, form.get(k) ?? ""]),
      ),
    );
  if (!parsed.success) return finish("invalid");
  const result =
    command === "convert"
      ? await db.rpc("fin_convert", { o: org, ...parsed.data })
      : await db.rpc("fin_event", { o: org, command, payload: parsed.data });
  finish(result.error ? "failed" : "saved");
}

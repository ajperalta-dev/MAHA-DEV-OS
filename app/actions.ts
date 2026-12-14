"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { client, workspace } from "@/lib/auth";
import { assignable, roles } from "@/lib/roles";
const email = z.string().trim().toLowerCase().email().max(254);
export async function login(form: FormData) {
  const db = await client();
  const input = z
    .object({ email, password: z.string().min(1).max(1024) })
    .safeParse(Object.fromEntries(form));
  if (!input.success || (await db.auth.signInWithPassword(input.data)).error)
    redirect("/login?msg=invalid");
  if ((await db.rpc("accept_invites")).error) redirect("/login?msg=error");
  redirect("/app");
}
export async function logout() {
  const db = await client();
  if ((await db.auth.signOut({ scope: "local" })).error)
    redirect("/login?msg=error");
  redirect("/login");
}
export async function recover(form: FormData) {
  const db = await client();
  const result = email.safeParse(form.get("email"));
  if (result.success) await db.auth.resetPasswordForEmail(result.data);
  redirect("/login?msg=sent");
}
export async function password(form: FormData) {
  const db = await client();
  const input = z
    .object({
      type: z.enum(["invite", "recovery"]),
      token_hash: z.string().min(16).max(512),
      password: z.string().min(12).max(128),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) redirect("/login?msg=link");
  const { type, token_hash, password } = input.data;
  const { error } = await db.auth.verifyOtp({ type, token_hash });
  if (error) redirect("/login?msg=link");
  if ((await db.auth.updateUser({ password })).error) {
    await db.auth.signOut({ scope: "local" });
    redirect("/login?msg=retry");
  }
  if ((await db.rpc("accept_invites")).error) redirect("/login?msg=error");
  redirect("/app");
}
export async function invite(form: FormData) {
  const parsed = z
    .object({ org: z.uuid(), email, role: z.enum(roles) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) redirect("/app/settings?msg=invalid");
  const { org, email: address, role } = parsed.data;
  const { db, admin, owner } = await workspace(org);
  const back = "/app/settings?org=" + org + "&msg=";
  if (
    !admin ||
    !assignable(owner).includes(role) ||
    !process.env.SUPABASE_SECRET_KEY
  )
    redirect(back + "invalid");
  const { error } = await db
    .from("invitations")
    .insert({ org_id: org, email: address, role });
  if (error) redirect(back + "duplicate");
  const auth = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const result = await auth.auth.admin.inviteUserByEmail(address);
  if (
    result.error &&
    result.error.code !== "email_exists" &&
    result.error.code !== "user_already_exists"
  ) {
    await db
      .from("invitations")
      .delete()
      .eq("org_id", org)
      .eq("email", address);
    redirect(back + "failed");
  }
  redirect(back + "ok");
}
export async function revoke(form: FormData) {
  const org = z.uuid().parse(form.get("org"));
  const { db, admin } = await workspace(org);
  if (!admin) redirect("/app");
  const { error } = await db
    .from("invitations")
    .delete()
    .eq("org_id", org)
    .eq("email", email.parse(form.get("email")));
  redirect("/app/settings?org=" + org + (error ? "&msg=failed" : ""));
}

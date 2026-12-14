import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
export const configured = Boolean(
  process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY,
);
export async function client() {
  if (!configured) redirect("/login?msg=config");
  const jar = await cookies();
  return createServerClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll(values) {
          try {
            values.forEach(({ name, value, options }) =>
              jar.set(name, value, { ...options, httpOnly: true }),
            );
          } catch {
            /* Proxy refreshes read-only server component cookies. */
          }
        },
      },
    },
  );
}
export async function session() {
  const db = await client();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  return { db, user };
}
export async function workspace(requested?: string) {
  const { db, user } = await session();
  const { data, error } = await db
    .from("memberships")
    .select("org_id,roles,organizations!inner(name)")
    .eq("user_id", user.id)
    .eq("active", true)
    .order("joined_at");
  if (error) throw Error("No se pudieron cargar las membresías");
  const orgs = data.map((row) => ({
    id: String(row.org_id),
    name: (row.organizations as unknown as { name: string }).name,
    roles: row.roles as string[],
  }));
  const org = requested ? orgs.find((o) => o.id === requested) : orgs[0];
  if (!org) redirect(requested ? "/app" : "/login?msg=membership");
  const permission = async (capability: string) =>
    (await db.rpc("can_access", { o: org.id, capability })).data === true;
  const [admin, finance, owner] = await Promise.all(
    ["admin", "finance", "owner"].map(permission),
  );
  return { db, user, orgs, org, admin, finance, owner };
}

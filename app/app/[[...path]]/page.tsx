import { Overview } from "@/components/overview";
import { workspace } from "@/lib/auth";
import { pageFor } from "@/lib/nav";
import { notFound } from "next/navigation";
import Shell from "@/components/shell";
import { Table, Field, Submit, Badge } from "@/components/ui/shared";
import { assignable } from "@/lib/roles";
import { invite, revoke } from "@/app/actions";
const messages = {
  ok: "Invitación registrada por 24 horas. Si la cuenta ya existe, debe volver a iniciar sesión.",
  invalid: "Revisá los permisos, la configuración y los campos.",
  duplicate: "No se pudo registrar. Revisá si ya existe una invitación.",
  failed: "No se pudo completar la solicitud.",
};
export default async function Private({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<{ org?: string; msg?: keyof typeof messages }>;
}) {
  const query = await searchParams;
  const { db, user, org, orgs, admin, finance, owner } = await workspace(
    query.org,
  );
  const page = pageFor((await params).path);
  if (!page || (page === "Finance" && !finance)) notFound();
  const settings = page === "Settings";
  const invites =
    settings && admin
      ? await db
          .from("invitations")
          .select("email,role,expires_at")
          .eq("org_id", org.id)
      : null;
  const counts =
    page === "Overview"
      ? await Promise.all(
          ["client_scopes", "project_scopes", "memberships"].map(async (t) => {
            const result = await db
              .from(t)
              .select("*", { count: "exact", head: true })
              .eq("org_id", org.id);
            return result.count ?? "—";
          }),
        )
      : [];
  return (
    <Shell
      page={page}
      org={org}
      orgs={orgs}
      email={user.email!}
      finance={finance}
    >
      {!settings && page === "Overview" ? (
        <Overview
          org={org}
          counts={counts}
          email={user.email!}
          finance={finance}
          admin={admin}
        />
      ) : (
        settings && (
          <div className="grid gap-5">
            <h1>{settings ? "Settings" : "Overview"}</h1>
            <section className="panel p-6 grid gap-3">
              <h2>{org.name}</h2>
              <p className="break-all">{user.email}</p>
              <div className="flex flex-wrap gap-2">
                {org.roles.map((r) => (
                  <Badge key={r}>{r}</Badge>
                ))}
              </div>
            </section>

            {settings && admin && (
              <>
                <section className="panel p-6 grid gap-4">
                  <h2>Invitar a la organización</h2>
                  {query.msg && Object.hasOwn(messages, query.msg) && (
                    <p role="status">{messages[query.msg]}</p>
                  )}
                  <form
                    action={invite}
                    className="grid items-end gap-4 md:grid-cols-3"
                  >
                    <input type="hidden" name="org" value={org.id} />
                    <Field
                      label="Correo electrónico"
                      type="email"
                      name="email"
                    />
                    <label className="grid gap-2">
                      Rol
                      <select
                        className="control"
                        name="role"
                        defaultValue="Collaborator"
                      >
                        {assignable(owner).map((role) => (
                          <option key={role}>{role}</option>
                        ))}
                      </select>
                    </label>
                    <Submit>Invitar</Submit>
                  </form>
                </section>
                <section className="panel overflow-hidden">
                  <h2 className="p-5">Invitaciones</h2>
                  {invites?.data?.length ? (
                    <Table heads={["Correo", "Rol", "Vence (UTC)", ""]}>
                      {invites.data.map((i) => (
                        <tr key={i.email}>
                          <td>{i.email}</td>
                          <td>{i.role}</td>
                          <td>
                            {new Date(i.expires_at).toISOString().slice(0, 16)}
                          </td>
                          <td>
                            <form action={revoke}>
                              <input type="hidden" name="org" value={org.id} />
                              <input
                                type="hidden"
                                name="email"
                                value={i.email}
                              />
                              <button>Revocar</button>
                            </form>
                          </td>
                        </tr>
                      ))}
                    </Table>
                  ) : (
                    <p className="px-5 pb-5">
                      {invites?.error
                        ? "Error de lectura"
                        : "Sin invitaciones pendientes"}
                    </p>
                  )}
                </section>
              </>
            )}
          </div>
        )
      )}
    </Shell>
  );
}

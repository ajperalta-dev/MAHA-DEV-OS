import Link from "next/link";
import { workspace } from "@/lib/auth";
import { Table, Badge } from "@/components/ui/shared";
import { Button } from "@/components/ui/button";
import { operationsAction } from "@/app/operations-actions";
import { ops, hours } from "@/lib/operations/schema";
import type { PMRow } from "@/lib/projects/schema";
import { z } from "zod";

export type OpsQuery = {
  op?: string;
  week?: string;
  opsProject?: string;
  opsPerson?: string;
  opsTeam?: string;
  opsNotice?: string;
  opsEdit?: string;
};
export default async function Operations({
  org,
  query,
  embedded = false,
}: {
  org: string;
  query: OpsQuery;
  embedded?: boolean;
}) {
  const { db, finance, admin } = await workspace(org);
  const table = Object.hasOwn(ops, query.op ?? "")
    ? query.op!
    : "resource_allocations";
  const now = new Date();
  const dow = (now.getUTCDay() + 6) % 7;
  now.setUTCDate(now.getUTCDate() - dow);
  const valid = z.iso.date().safeParse(query.week);
  const week = valid.success ? valid.data : now.toISOString().slice(0, 10);
  const start = new Date(week + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const monday = start.toISOString().slice(0, 10);
  const days = Array.from({ length: 5 }, (_, i) =>
    new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10),
  );
  const end = new Date(start.getTime() + 7 * 86400000).toISOString();
  const read = async (name: string) => {
    const rows: PMRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await db
        .from(name)
        .select("*")
        .eq("org_id", org)
        .order("id")
        .range(offset, offset + 499);
      if (result.error) throw new Error("No se pudo cargar " + name);
      rows.push(...(result.data as PMRow[]));
      if (result.data.length < 500) return rows;
    }
  };
  const names = [
    "people",
    "teams",
    "team_members",
    "projects",
    "tasks",
    "deliverables",
    "project_milestones",
    "time_entries",
    "approved_time",
    "resource_allocations",
    "resource_absences",
    "resource_needs",
    "delivery_versions",
    "delivery_qa",
    "delivery_issues",
    "timesheet_audit",
    ...(finance ? ["operations_rates", "time_cost_snapshots"] : []),
  ];
  const entries = await Promise.all(
    names.map(async (name) => [name, await read(name)] as const),
  );
  const data: Record<string, PMRow[]> = Object.fromEntries(entries);
  data.billing_milestones = [];
  const selected = query.opsProject;
  if (selected && !data.projects.some((p) => p.id === selected))
    return <p>Proyecto fuera de tu alcance.</p>;
  const filteredPeople = data.people.filter(
    (p) =>
      (!query.opsPerson || p.id === query.opsPerson) &&
      (!query.opsTeam ||
        data.team_members.some(
          (m) => m.team_id === query.opsTeam && m.person_id === p.id,
        )),
  );
  const within = (r: PMRow) => !selected || r.project_id === selected;
  const actual = data.time_entries.filter(
    (r) =>
      within(r) &&
      String(r.started_at) >= start.toISOString() &&
      String(r.started_at) < end,
  );
  const approved = new Set(data.approved_time.map((r) => r.id));
  const allocations = data.resource_allocations.filter(within);
  const activeDays = (r: PMRow) =>
    days.filter((d) => String(r.starts_on) <= d && String(r.ends_on) >= d);
  const label = (source: string, id: unknown) =>
    String(data[source]?.find((r) => r.id === id)?.name ?? id ?? "—");
  const url = (changes: Record<string, string | undefined> = {}) =>
    "/app/resources?" +
    new URLSearchParams(
      Object.entries({
        org,
        op: table,
        week: monday,
        opsProject: selected,
        opsPerson: query.opsPerson,
        opsTeam: query.opsTeam,
        ...changes,
      }).filter((p): p is [string, string] => !!p[1]),
    );
  const own = z.uuid().safeParse(query.opsEdit);
  const row = own.success
    ? data[table]?.find((r) => r.id === own.data)
    : undefined;
  const scope = { org, table };
  const hidden = (intent: string, id?: string) => (
    <>
      {Object.entries({ ...scope, intent, id }).map(([k, v]) =>
        v ? <input key={k} type="hidden" name={k} value={v} /> : null,
      )}
    </>
  );
  const fmt = (value: number) =>
    value.toLocaleString("es-AR", { maximumFractionDigits: 2 });
  const mineResult = await db.rpc("my_project_people", { o: org });
  if (mineResult.error) throw new Error("No se pudo consultar el perfil");
  const mine = (mineResult.data as string[]) ?? [];
  return (
    <div className="grid gap-5">
      <div className="heading">
        <h1>{embedded ? "Indicadores operativos" : "Operations & Delivery"}</h1>
      </div>
      {!embedded && (
        <nav className="flex flex-wrap gap-1" aria-label="Operaciones">
          {Object.entries(ops)
            .filter(([key]) => finance || key !== "operations_rates")
            .map(([key, def]) => (
              <Link
                key={key}
                href={url({ op: key })}
                aria-current={table === key ? "page" : undefined}
              >
                {def.title}
              </Link>
            ))}
        </nav>
      )}
      <form
        action="/app/resources"
        className="panel p-4 flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="org" value={org} />
        <input type="hidden" name="op" value={table} />
        <label className="grid gap-1">
          Semana UTC
          <input
            className="control"
            type="date"
            name="week"
            defaultValue={monday}
          />
        </label>
        {Object.entries({
          opsProject: ["Proyecto", "projects"],
          opsPerson: ["Persona", "people"],
          opsTeam: ["Equipo", "teams"],
        }).map(([key, [caption, source]]) => (
          <label key={key} className="grid gap-1">
            {caption}
            <select
              className="control"
              name={key}
              defaultValue={
                key === "opsProject"
                  ? selected
                  : key === "opsPerson"
                    ? query.opsPerson
                    : query.opsTeam
              }
            >
              <option value="">Todos</option>
              {data[source].map((r) => (
                <option key={r.id} value={r.id}>
                  {String(r.name)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <Button>Aplicar</Button>
      </form>
      {query.opsNotice && (
        <p role="status">
          {query.opsNotice === "saved"
            ? "Cambios guardados."
            : query.opsNotice === "invalid"
              ? "Revisá los campos."
              : "No se pudo completar. Revisá permisos, fechas, superposiciones y bloqueos."}
        </p>
      )}
      <section className="panel overflow-hidden">
        <h2 className="p-5">Workload · {monday}</h2>
        <Table
          heads={[
            "Persona",
            "Capacidad h",
            "Ausencia h",
            "Disponible h",
            "Asignada h",
            "Estimada h",
            "Real h",
            "Utilización",
            "Conflictos",
          ]}
        >
          {filteredPeople.map((person) => {
            const capacity = Number(person.weekly_hours ?? 0);
            const lost = days.reduce(
              (total, day) =>
                total +
                Math.min(
                  capacity / 5,
                  data.resource_absences
                    .filter(
                      (a) =>
                        a.person_id === person.id &&
                        String(a.starts_on) <= day &&
                        String(a.ends_on) >= day,
                    )
                    .reduce((sum, a) => sum + Number(a.daily_hours), 0),
                ),
              0,
            );
            const available = Math.max(0, capacity - lost);
            const plans = allocations.filter((a) => a.person_id === person.id);
            const allocated = plans.reduce(
              (sum, a) =>
                sum + (Number(a.weekly_hours) * activeDays(a).length) / 5,
              0,
            );
            const booked = actual
              .filter((a) => a.person_id === person.id)
              .reduce((sum, a) => sum + hours(a), 0);
            const estimated = data.tasks
              .filter(
                (t) =>
                  within(t) &&
                  t.assignee_id === person.id &&
                  t.due_date &&
                  String(t.due_date) >= monday &&
                  String(t.due_date) < end.slice(0, 10),
              )
              .reduce((sum, t) => sum + Number(t.effort ?? 0), 0);
            const conflicts = days.filter((day) => {
              const hoursAssigned = plans
                .filter(
                  (a) => String(a.starts_on) <= day && String(a.ends_on) >= day,
                )
                .reduce((sum, a) => sum + Number(a.weekly_hours) / 5, 0);
              const absent = data.resource_absences
                .filter(
                  (a) =>
                    a.person_id === person.id &&
                    String(a.starts_on) <= day &&
                    String(a.ends_on) >= day,
                )
                .reduce((sum, a) => sum + Number(a.daily_hours), 0);
              return hoursAssigned > Math.max(0, capacity / 5 - absent);
            }).length;
            return (
              <tr key={person.id}>
                <td>{String(person.name)}</td>
                {[capacity, lost, available, allocated, estimated, booked].map(
                  (n, i) => (
                    <td key={i}>{fmt(n)}</td>
                  ),
                )}
                <td>
                  {available ? fmt((booked / available) * 100) + "%" : "—"}
                </td>
                <td>
                  {conflicts ? (
                    <Badge color="var(--red)">
                      {conflicts} días sobrecargados
                    </Badge>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            );
          })}
        </Table>
      </section>
      <section className="panel overflow-hidden">
        <h2 className="p-5">Team Capacity</h2>
        <Table heads={["Equipo", "Personas", "Capacidad semanal h"]}>
          {data.teams
            .filter((t) => !query.opsTeam || t.id === query.opsTeam)
            .map((team) => {
              const ids = new Set(
                data.team_members
                  .filter((m) => m.team_id === team.id)
                  .map((m) => m.person_id),
              );
              const people = filteredPeople.filter((p) => ids.has(p.id));
              return (
                <tr key={team.id}>
                  <td>{String(team.name)}</td>
                  <td>{people.length}</td>
                  <td>
                    {fmt(
                      people.reduce(
                        (sum, p) => sum + Number(p.weekly_hours ?? 0),
                        0,
                      ),
                    )}
                  </td>
                </tr>
              );
            })}
        </Table>
      </section>
      <section className="panel overflow-hidden">
        <h2 className="p-5">Matriz Personas / Proyectos · horas asignadas</h2>
        <Table
          heads={[
            "Persona",
            ...data.projects
              .filter(
                (withinProject) => !selected || withinProject.id === selected,
              )
              .map((p) => String(p.name)),
          ]}
        >
          {filteredPeople.map((person) => (
            <tr key={person.id}>
              <td>{String(person.name)}</td>
              {data.projects
                .filter((p) => !selected || p.id === selected)
                .map((project) => (
                  <td key={project.id}>
                    {fmt(
                      allocations
                        .filter(
                          (a) =>
                            a.person_id === person.id &&
                            a.project_id === project.id,
                        )
                        .reduce(
                          (sum, a) =>
                            sum +
                            (Number(a.weekly_hours) * activeDays(a).length) / 5,
                          0,
                        ),
                    )}
                  </td>
                ))}
            </tr>
          ))}
        </Table>
      </section>
      <section className="panel p-5 grid gap-3">
        <h2>Resource Timeline</h2>
        {allocations
          .filter((a) => filteredPeople.some((p) => p.id === a.person_id))
          .map((a) => (
            <div key={a.id} className="border-l-4 border-blue-600 pl-3">
              <strong>
                {label("people", a.person_id)} ·{" "}
                {label("projects", a.project_id)}
              </strong>
              <p>
                {String(a.starts_on)} → {String(a.ends_on)} ·{" "}
                {String(a.weekly_hours)} h/semana
              </p>
            </div>
          ))}
      </section>
      <section className="panel overflow-hidden">
        <h2 className="p-5">Horas estimadas vs reales · proyectos</h2>
        <Table
          heads={[
            "Proyecto",
            "Estimación total h",
            "Real registrada h",
            "Desviación h",
          ]}
        >
          {data.projects
            .filter((p) => !selected || p.id === selected)
            .map((p) => {
              const estimate = data.tasks
                .filter((t) => t.project_id === p.id)
                .reduce((s, t) => s + Number(t.effort ?? 0), 0);
              const real = data.time_entries
                .filter((t) => t.project_id === p.id)
                .reduce((s, t) => s + hours(t), 0);
              return (
                <tr key={p.id}>
                  <td>{String(p.name)}</td>
                  <td>{fmt(estimate)}</td>
                  <td>{fmt(real)}</td>
                  <td>{fmt(real - estimate)}</td>
                </tr>
              );
            })}
        </Table>
      </section>
      {finance && (
        <section className="panel p-5 grid gap-2">
          <h2>Coste de ejecución · semana seleccionada</h2>
          {Object.entries(
            actual.reduce<Record<string, number>>((sum, entry) => {
              const rate = data.time_cost_snapshots.find(
                (r) => r.id === entry.id,
              );
              const key = String(rate?.currency ?? "Sin tarifa");
              sum[key] =
                (sum[key] ?? 0) + hours(entry) * Number(rate?.hourly_cost ?? 0);
              return sum;
            }, {}),
          ).map(([currency, value]) => (
            <p key={currency}>
              {currency} · {fmt(value)}
            </p>
          ))}
          <p>
            {
              actual.filter(
                (e) =>
                  !data.time_cost_snapshots.find((s) => s.id === e.id)
                    ?.currency,
              ).length
            }{" "}
            registros sin tarifa histórica.
          </p>
        </section>
      )}
      {!embedded && (
        <>
          <section className="panel p-5">
            <h2 className="mb-4">
              {ops[table].title} · {row ? "Editar" : "Nuevo registro"}
            </h2>
            <form
              action={operationsAction}
              className="grid md:grid-cols-2 gap-4"
            >
              {hidden("save", row?.id)}
              {Object.entries(ops[table].fields).map(([key, f]) => {
                const val = String(
                  row?.[key] ?? (key === "project_id" ? selected : "") ?? "",
                );
                const choices = f.source
                  ? Object.fromEntries(
                      (data[f.source] ?? []).map((r) => [
                        r.id,
                        String(r.name ?? r.id),
                      ]),
                    )
                  : f.options;
                const locked =
                  !!row &&
                  [
                    "person_id",
                    "project_id",
                    "version_id",
                    "deliverable_id",
                    "version",
                    "started_at",
                  ].includes(key);
                return (
                  <label className="grid gap-1.5" key={key}>
                    {f.label}
                    {choices ? (
                      <select
                        name={key}
                        className="control"
                        required={f.required}
                        disabled={locked}
                        defaultValue={val}
                      >
                        <option value="">Elegir…</option>
                        {Object.entries(choices).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea
                        className="control min-h-24"
                        name={key}
                        defaultValue={val}
                        maxLength={4000}
                      />
                    ) : (
                      <input
                        className="control"
                        name={key}
                        disabled={locked}
                        type={f.type === "integer" ? "number" : f.type}
                        required={f.required}
                        min={f.min}
                        max={
                          f.type === "number" || f.type === "integer"
                            ? f.max
                            : undefined
                        }
                        step={
                          f.type === "integer"
                            ? 1
                            : f.type === "number"
                              ? 0.01
                              : undefined
                        }
                        defaultValue={
                          f.type === "datetime-local" && val
                            ? new Date(val).toISOString().slice(0, 16)
                            : val
                        }
                      />
                    )}
                  </label>
                );
              })}
              <div>
                <Button>Guardar</Button>
              </div>
            </form>
          </section>
          <section className="panel overflow-hidden">
            <Table
              heads={[
                ...Object.values(ops[table].fields).map((f) => f.label),
                "Acciones",
              ]}
            >
              {(data[table] ?? [])
                .filter(
                  (r) =>
                    (!selected || !r.project_id || r.project_id === selected) &&
                    (!query.opsPerson ||
                      !r.person_id ||
                      r.person_id === query.opsPerson),
                )
                .map((r) => (
                  <tr key={r.id}>
                    {Object.entries(ops[table].fields).map(([key, f]) => (
                      <td key={key}>
                        {f.source
                          ? label(f.source, r[key])
                          : (f.options?.[String(r[key])] ??
                            String(r[key] ?? "—"))}
                      </td>
                    ))}
                    <td>
                      <div className="grid gap-2">
                        <Link
                          className="blueLink"
                          href={url({ opsEdit: r.id })}
                        >
                          Editar
                        </Link>
                        {table === "time_entries" && (
                          <>
                            {approved.has(r.id) ? (
                              <Badge>Aprobada</Badge>
                            ) : r.submitted ? (
                              <Badge>Enviada</Badge>
                            ) : (
                              !r.ended_at && (
                                <form action={operationsAction}>
                                  {hidden("stop", r.id)}
                                  <Button>Detener temporizador</Button>
                                </form>
                              )
                            )}
                          </>
                        )}
                        {table === "delivery_versions" &&
                          r.status === "ready" && (
                            <form action={operationsAction}>
                              {hidden("accept", r.id)}
                              <Button>Aceptar como cliente</Button>
                            </form>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
            </Table>
          </section>
          <section className="panel p-5 grid gap-4">
            <h2>Timesheet semanal · {monday}</h2>
            <p>
              Registrá el inicio y dejá el fin vacío para iniciar un
              temporizador. Detenerlo guarda un único intervalo.
            </p>
            <Table heads={["Persona", "Proyecto", "Horas", "Aprobadas h"]}>
              {filteredPeople.flatMap((person) =>
                data.projects
                  .filter((p) =>
                    actual.some(
                      (t) => t.person_id === person.id && t.project_id === p.id,
                    ),
                  )
                  .map((p) => {
                    const entries = actual.filter(
                      (t) => t.person_id === person.id && t.project_id === p.id,
                    );
                    return (
                      <tr key={person.id + p.id}>
                        <td>{String(person.name)}</td>
                        <td>{String(p.name)}</td>
                        <td>
                          {fmt(entries.reduce((s, e) => s + hours(e), 0))}
                        </td>
                        <td>
                          {fmt(
                            entries
                              .filter((e) => approved.has(e.id))
                              .reduce((s, e) => s + hours(e), 0),
                          )}
                        </td>
                      </tr>
                    );
                  }),
              )}
            </Table>
            <form
              action={operationsAction}
              className="grid md:grid-cols-3 gap-3"
            >
              {hidden("sheet")}
              <input name="week" type="hidden" value={monday} />
              <label>
                Persona
                <select name="person" className="control" required>
                  {filteredPeople.map((p) => (
                    <option key={p.id} value={p.id}>
                      {String(p.name)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Proyecto
                <select name="p" className="control" required>
                  {data.projects
                    .filter((p) => !selected || p.id === selected)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {String(p.name)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Acción
                <select name="command" className="control">
                  <option value="submit">Enviar</option>
                  <option value="approve">Aprobar</option>
                  <option value="reopen">Autorizar corrección</option>
                </select>
              </label>
              <label className="md:col-span-3">
                Motivo de corrección
                <input className="control" name="reason" maxLength={1000} />
              </label>
              <Button>Procesar timesheet</Button>
            </form>
            <Table heads={["Fecha UTC", "Persona", "Acción", "Motivo"]}>
              {data.timesheet_audit.filter(within).map((a) => (
                <tr key={a.id}>
                  <td>{String(a.happened_at)}</td>
                  <td>{label("people", a.person_id)}</td>
                  <td>{String(a.action)}</td>
                  <td>{String(a.reason ?? "—")}</td>
                </tr>
              ))}
            </Table>
          </section>
        </>
      )}
    </div>
  );
}

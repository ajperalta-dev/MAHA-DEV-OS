import Link from "next/link";
import { notFound } from "next/navigation";
import { Table, Badge } from "@/components/ui/shared";
import { Button } from "@/components/ui/button";
import { businessAccess } from "@/lib/business/access";
import {
  definitions,
  modules,
  stages,
  type Resource,
  type RecordRow,
  type BusinessModule,
} from "@/lib/business/schema";
import { mutateBusiness } from "@/app/business-actions";
import { approvePartnerTerms, generateRecurringForecast } from "@/app/business-actions";
import { BusinessForm, FieldsHidden, type Context, type Options } from "./form";
import {
  OrganizationChart,
  SalesSummary,
  OpportunityHistory,
} from "./summaries";

export type BusinessQuery = {
  org?: string;
  view?: string;
  company?: string;
  edit?: string;
  q?: string;
  filter?: string;
  person?: string;
  notice?: string;
};
const messages: Record<string, string> = {
  saved: "Cambios guardados.",
  deleted: "Registro eliminado.",
  invalid: "Revisá los campos y el formato.",
  denied: "Tu rol no permite esta operación.",
  related:
    "Revisá las relaciones con otros registros antes de guardar o eliminar.",
  duplicate: "Ya existe un registro con esos datos.",
  failed: "No se pudo completar la operación.",
  conflict: "La etapa cambió. Volvé a intentar desde el tablero actualizado.",
  cycle: "La relación de responsables formaría un ciclo.",
};

export default async function Business({
  module,
  query,
}: {
  module: BusinessModule;
  query: BusinessQuery;
}) {
  const { org, db, allowed, admin } = await businessAccess(query.org);
  const resources = modules[module].filter((t) =>
    allowed.has(definitions[t].read),
  );
  if (!resources.length) notFound();
  const resource = resources.find((t) => t === query.view) ?? resources[0];
  const def = definitions[resource];
  const writable = allowed.has(def.write);
  const company = module === "CRM" ? query.company : undefined;
  const base = "/app/" + module.toLowerCase();
  const url = (changes: Record<string, string | undefined> = {}) => {
    const entries = {
      org: org.id,
      view: resource,
      company,
      person: query.person,
      q: query.q,
      filter: query.filter,
      ...changes,
    };
    return (
      base +
      "?" +
      new URLSearchParams(
        Object.entries(entries).filter(
          (entry): entry is [string, string] => !!entry[1],
        ),
      )
    );
  };
  async function read(table: Resource | "opportunity_history") {
    const rows: RecordRow[] = [];
    const size = 500;
    for (let start = 0; ; start += size) {
      const result = await db
        .from(table)
        .select("*")
        .eq("org_id", org.id)
        .order("id")
        .range(start, start + size - 1);
      if (result.error) throw Error("No se pudo cargar " + table);
      const batch = result.data as unknown as RecordRow[];
      rows.push(...batch);
      if (batch.length < size) return rows;
    }
  }
  const required = new Set<Resource>([resource]);
  for (const field of Object.values(def.fields))
    if (field.reference) required.add(field.reference);
  if (module === "CRM" && company)
    for (const t of [
      "companies",
      "contacts",
      "opportunities",
      "interactions",
      "reminders",
      "people",
    ] as const)
      required.add(t);
  if (module === "Sales")
    for (const t of [
      "sales_participants",
      "sales_goals",
      "opportunities",
      "people",
    ] as const)
      required.add(t);
  if (resource === "teams") required.add("team_members");
  if (required.has("sales_participants")) {
    required.add("people");
    required.add("opportunities");
  }
  const [entries, history] = await Promise.all([
    Promise.all([...required].map(async (t) => [t, await read(t)] as const)),
    module === "CRM" || module === "Sales"
      ? read("opportunity_history")
      : Promise.resolve([]),
  ]);
  const records = Object.fromEntries(entries) as Partial<
    Record<Resource, RecordRow[]>
  >;
  const list = (table: Resource) => records[table] ?? [];
  const options: Options = {};
  for (const [table, rows] of entries)
    options[table] = Object.fromEntries(
      rows.map((row) => [row.id, String(row.name ?? row.subject ?? row.id)]),
    );
  options.sales_participants = Object.fromEntries(
    list("sales_participants").map((p) => [
      p.id,
      [
        options.people?.[String(p.person_id)],
        options.opportunities?.[String(p.opportunity_id)],
        definitions.sales_participants.fields.collaboration.options?.[
          String(p.collaboration)
        ],
      ]
        .filter(Boolean)
        .join(" · "),
    ]),
  );
  const label = (row: RecordRow, key: string) => {
    const value = row[key];
    const field = def.fields[key];
    if (value === null || value === undefined) return "—";
    if (field?.type === "datetime-local" || key === "approved_at")
      return (
        new Date(value).toISOString().slice(0, 16).replace("T", " ") + " UTC"
      );
    return (
      (field?.reference
        ? options[field.reference]?.[String(value)]
        : field?.options?.[String(value)]) ?? String(value)
    );
  };
  const rows = list(resource);
  const normalized = query.q?.trim().toLocaleLowerCase("es").slice(0, 150);
  const filter = def.filter;
  const visible = rows
    .filter((row) => {
      if (
        company &&
        (resource === "companies"
          ? row.id !== company
          : row.company_id !== company)
      )
        return false;
      if (query.person && row.person_id !== query.person) return false;
      if (filter && query.filter && row[filter] !== query.filter) return false;
      return (
        !normalized ||
        Object.keys(def.fields).some((key) =>
          label(row, key).toLocaleLowerCase("es").includes(normalized),
        )
      );
    })
    .sort((a, b) =>
      def.sort
        ? String(a[def.sort] ?? "").localeCompare(String(b[def.sort] ?? "")) *
          (resource === "interactions" ? -1 : 1)
        : String(a.name ?? a.subject ?? "").localeCompare(
            String(b.name ?? b.subject ?? ""),
            "es",
          ),
    );
  const item =
    query.edit && query.edit !== "new"
      ? rows.find((row) => row.id === query.edit)
      : undefined;
  const companyRow = company
    ? list("companies").find((row) => row.id === company)
    : undefined;
  if (company && !companyRow) notFound();
  const context: Context = {
    org: org.id,
    module,
    resource,
    company,
    person: query.person,
  };
  const now = new Date().toISOString();
  const due = list("reminders").filter(
    (r) =>
      r.status === "open" &&
      String(r.due_at) <= now &&
      (!company || r.company_id === company),
  );
  const recurring = module === "Recurring" ? list("recurring_contracts").filter((c) => c.status === "active") : [];
  const monthly = Object.fromEntries(["EUR", "USD", "ARS"].map((currency) => [currency, recurring.filter((c) => c.currency === currency).reduce((sum, c) => {
    const [whole, fraction = ""] = String(c.price ?? "0").split(".");
    const cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
    const divisor = BigInt(c.interval_unit === "year" ? 12 : c.interval_unit === "quarter" ? 3 : 1);
    return sum + (cents + divisor / 2n) / divisor;
  }, 0n)]));
  const moneyText = (cents: bigint) => `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
  const renewals = recurring.filter((c) => c.renews_on && String(c.renews_on) >= new Date().toISOString().slice(0, 10) && String(c.renews_on) <= new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10));
  return (
    <div className="grid gap-5">
      <div className="heading">
        <div>
          <h1>{companyRow?.name ?? module}</h1>
          <p>{companyRow ? "Ficha integral del cliente" : def.title}</p>
        </div>
        {writable && (
          <Button asChild>
            <Link href={url({ edit: "new" })}>Nuevo registro</Link>
          </Button>
        )}
      </div>
      <nav aria-label="Secciones del módulo" className="flex flex-wrap gap-2">
        {resources.map((t) => (
          <Link
            key={t}
            aria-current={resource === t ? "page" : undefined}
            href={url({
              view: t,
              q: undefined,
              filter: undefined,
              person: undefined,
            })}
          >
            {definitions[t].title}
          </Link>
        ))}
        {companyRow && (
          <Link href={url({ company: undefined })}>Salir de la ficha</Link>
        )}
      </nav>
      {query.notice && Object.hasOwn(messages, query.notice) && (
        <p role="status" className="panel p-3">
          {messages[query.notice]}
        </p>
      )}
      {module === "Partners" && resource === "partner_terms" && query.notice === "approved" && <p role="status" className="panel p-3">Acuerdo aprobado y congelado.</p>}
      {module === "Partners" && resource === "partner_terms" && allowed.has("finance") && rows.map((term) => !term.approved && <form key={term.id} action={approvePartnerTerms} className="panel p-3 flex items-center justify-between gap-4"><span>{options.partners?.[String(term.partner_id)] ?? "Socio"} · {String(term.mode)} · {String(term.agreement_reference ?? "Sin referencia")}</span><input type="hidden" name="org" value={org.id}/><input type="hidden" name="id" value={term.id}/><Button variant="outline">Aprobar condiciones</Button></form>)}
      {companyRow && (
        <section className="panel p-5 grid gap-2">
          <h2>{companyRow.name}</h2>
          <p>
            {[
              companyRow.sector,
              definitions.companies.fields.size.options?.[
                String(companyRow.size)
              ],
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="whitespace-pre-wrap">
            {companyRow.needs || "Sin necesidades registradas"}
          </div>
          <p>
            Comercial ·{" "}
            {options.people?.[String(companyRow.sales_owner_id)] ??
              "Sin asignar"}{" "}
            | Cuenta ·{" "}
            {options.people?.[String(companyRow.account_owner_id)] ??
              "Sin asignar"}
          </p>
          <div className="flex flex-wrap gap-3">
            {(
              [
                "contacts",
                "opportunities",
                "interactions",
                "reminders",
              ] as const
            ).map((t) => (
              <Link
                key={t}
                className="blueLink"
                href={url({ view: t, filter: undefined, q: undefined })}
              >
                {definitions[t].title} (
                {list(t).filter((r) => r.company_id === company).length})
              </Link>
            ))}
          </div>
        </section>
      )}
      {resource === "reminders" && (
        <p className="panel p-4">{due.length} recordatorios vencidos.</p>
      )}
      {module === "Recurring" && resource === "recurring_contracts" && (
        <section className="grid gap-3 md:grid-cols-3">
          <div className="panel p-4"><p>Contratos activos</p><strong>{recurring.length}</strong></div>
          <div className="panel p-4"><p>MRR · por moneda</p>{Object.entries(monthly).map(([c, value]) => <strong key={c} className="block">{c} {moneyText(value)}</strong>)}</div>
          <div className="panel p-4"><p>ARR · por moneda</p>{Object.entries(monthly).map(([c, value]) => <strong key={c} className="block">{c} {moneyText(value * 12n)}</strong>)}</div>
        </section>
      )}
      {module === "Recurring" && resource === "recurring_contracts" && renewals.length > 0 && <p className="panel p-4">{renewals.length} renovación(es) durante los próximos 90 días.</p>}
      {module === "Recurring" && query.notice === "forecast" && <p role="status" className="panel p-3">Previsión generada. Los períodos ya existentes se conservaron sin duplicar.</p>}
      {module === "Recurring" && resource === "recurring_forecasts" && allowed.has("recurring") && (
        <form action={generateRecurringForecast} className="panel p-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="org" value={org.id} />
          <label className="grid gap-1">Prever hasta<input className="control" type="date" name="through" required defaultValue={new Date().toISOString().slice(0, 10)} /></label>
          <Button>Generar previsión (24 meses máx.)</Button>
        </form>
      )}
      {(item || (query.edit === "new" && writable)) && (
        <>
          <Link href={url()} className="blueLink">
            Cerrar detalle
          </Link>
          <BusinessForm
            key={item?.id ?? "new"}
            context={context}
            row={item}
            options={options}
            writable={writable}
          />
          {writable && item && (
            <details className="panel p-4">
              <summary className="cursor-pointer">Eliminar registro</summary>
              <form action={mutateBusiness} className="mt-3">
                <FieldsHidden context={context} id={item.id} intent="delete" />
                <Button type="submit" variant="outline">
                  Confirmar eliminación
                </Button>
              </form>
            </details>
          )}
        </>
      )}
      <form
        action={base}
        method="get"
        className="panel p-4 flex items-end flex-wrap gap-3"
      >
        <input type="hidden" name="org" value={org.id} />
        <input type="hidden" name="view" value={resource} />
        {company && <input type="hidden" name="company" value={company} />}
        {query.person && (
          <input type="hidden" name="person" value={query.person} />
        )}
        <label className="grid gap-1">
          Buscar
          <input
            className="control"
            name="q"
            type="search"
            defaultValue={query.q}
            maxLength={150}
          />
        </label>
        {filter && (
          <label className="grid gap-1">
            {def.fields[filter].label}
            <select
              className="control"
              name="filter"
              defaultValue={query.filter}
            >
              <option value="">Todos</option>
              {Object.entries(def.fields[filter].options ?? {}).map(
                ([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ),
              )}
            </select>
          </label>
        )}
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
        {(query.q || query.filter || query.person) && (
          <Button asChild variant="ghost">
            <Link
              href={url({ q: undefined, filter: undefined, person: undefined })}
            >
              Limpiar
            </Link>
          </Button>
        )}
      </form>
      {resource === "opportunities" && (
        <section aria-label="Pipeline Kanban" className="overflow-x-auto pb-2">
          <div className="grid grid-flow-col auto-cols-[minmax(205px,1fr)] gap-3">
            {Object.entries(stages)
              .filter(([stage]) => !query.filter || query.filter === stage)
              .map(([stage, name]) => {
                const cards = visible.filter((row) => row.stage === stage);
                return (
                  <section key={stage} className="panel p-3">
                    <div className="flex justify-between mb-3">
                      <h2>{name}</h2>
                      <Badge>{cards.length}</Badge>
                    </div>
                    {cards.map((row) => (
                      <article
                        key={row.id}
                        className="border rounded-lg p-3 mb-2 grid gap-2"
                      >
                        <Link
                          className="font-semibold"
                          href={url({ edit: row.id })}
                        >
                          {row.name}
                        </Link>
                        <p>{label(row, "company_id")}</p>
                        <p>
                          {row.estimated_value !== null
                            ? row.currency + " " + row.estimated_value
                            : "Sin valoración"}{" "}
                          · {row.probability}%
                        </p>
                        {row.next_action && <p>{row.next_action}</p>}
                        {writable && (
                          <form action={mutateBusiness} className="grid gap-2">
                            <FieldsHidden
                              context={context}
                              intent="stage"
                              id={row.id}
                            />
                            <input
                              type="hidden"
                              name="previous_stage"
                              value={stage}
                            />
                            <select
                              className="control"
                              name="stage"
                              defaultValue={stage}
                              aria-label={"Mover " + row.name}
                            >
                              {Object.entries(stages).map(([s, title]) => (
                                <option key={s} value={s}>
                                  {title}
                                </option>
                              ))}
                            </select>
                            <Button type="submit" variant="outline">
                              Mover
                            </Button>
                          </form>
                        )}
                      </article>
                    ))}
                  </section>
                );
              })}
          </div>
        </section>
      )}
      <section className="panel overflow-hidden">
        {visible.length ? (
          <Table
            heads={[
              ...def.columns.map(
                (key) => def.fields[key]?.label ?? "Aprobado (UTC)",
              ),
              "Acciones",
            ]}
          >
            {visible.map((row) => (
              <tr key={row.id}>
                {def.columns.map((key) => (
                  <td key={key} className="max-w-64 truncate">
                    {label(row, key)}
                  </td>
                ))}
                <td>
                  <div className="flex gap-3 justify-end">
                    {resource === "companies" && (
                      <Link
                        className="blueLink"
                        href={url({
                          company: row.id,
                          q: undefined,
                          filter: undefined,
                        })}
                      >
                        Ficha
                      </Link>
                    )}
                    <Link className="blueLink" href={url({ edit: row.id })}>
                      {writable ? "Editar" : "Ver"}
                    </Link>
                    {resource === "opportunities" && writable && (
                      <Link
                        className="blueLink"
                        href={
                          "/app/projects?" +
                          new URLSearchParams({
                            org: org.id,
                            section: "discoveries",
                            opportunity: row.id,
                          })
                        }
                      >
                        Discovery y propuestas
                      </Link>
                    )}
                    {resource === "people" && admin && row.email && (
                      <Link
                        className="blueLink"
                        href={
                          "/app/settings?" +
                          new URLSearchParams({
                            org: org.id,
                            inviteEmail: String(row.email),
                          })
                        }
                      >
                        Invitar
                      </Link>
                    )}
                    {resource === "people" && (
                      <Link
                        className="blueLink"
                        href={
                          "/app/resources?" +
                          new URLSearchParams({
                            org: org.id,
                            opsPerson: row.id,
                          })
                        }
                      >
                        Operaciones
                      </Link>
                    )}
                    {resource === "people" && allowed.has("finance") && (
                      <Link
                        className="blueLink"
                        href={url({
                          view: "person_compensation",
                          person: row.id,
                          q: undefined,
                          filter: undefined,
                        })}
                      >
                        Remuneración
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="p-5">No hay registros para estos filtros.</p>
        )}
      </section>
      {resource === "people" && <OrganizationChart people={rows} />}
      {resource === "teams" && (
        <section className="panel p-5 grid gap-3">
          <h2>Composición de equipos</h2>
          {visible.map((team) => (
            <div key={team.id}>
              <strong>{team.name}</strong>
              <p>
                {list("team_members")
                  .filter((m) => m.team_id === team.id)
                  .map(
                    (m) => options.people?.[String(m.person_id)] ?? m.person_id,
                  )
                  .join(", ") || "Sin integrantes"}
              </p>
            </div>
          ))}
        </section>
      )}
      {module === "CRM" && (resource === "opportunities" || company) && (
        <OpportunityHistory history={history} company={company} />
      )}
      {module === "Sales" && (
        <SalesSummary
          records={records}
          history={history}
          options={options}
          agreements={resource === "sales_agreements" ? visible : undefined}
        />
      )}
    </div>
  );
}

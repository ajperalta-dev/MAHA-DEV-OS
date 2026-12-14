import Link from "next/link";
import { z } from "zod";
import { Badge, Table } from "@/components/ui/shared";
import { Button } from "@/components/ui/button";
import { cents, formatMoney } from "@/lib/finance/schema";

type Row = Record<string, unknown>;
type Report = {
  pipeline: Row[];
  sales: Row[];
  conversion: Row;
  operations: Row;
  people: Row;
  finance: null | {
    revenue: Row[];
    profitability: Row[];
    cashflow: Row[];
    obligations: Row[];
    overdue_invoices: number;
  };
  recurring: { mrr: Row[]; active: number; clients: number; renewals: number };
  partners: {
    count: number;
    attributed_wins: number;
    quality_notes: Row[];
    pending_payments: number | null;
  };
  decisions: {
    proposals_review: number;
    urgent_tickets: number;
    renewals: number;
  };
};
const arr = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const n = (v: unknown) => Number(v ?? 0);
const text = (v: unknown) => String(v ?? "—");
const grouped = (rows: Row[], fields: string[]) =>
  fields.map((key) => ({
    key,
    value: rows.reduce((sum, row) => sum + cents(String(row[key] ?? "0")), 0n),
  }));
const stateLabels: Record<string, string> = {
  planned: "Planificado",
  active: "Activo",
  on_hold: "En pausa",
  completed: "Completado",
  cancelled: "Cancelado",
};

export default async function Executive({
  db,
  org,
  query,
}: {
  db: Awaited<ReturnType<(typeof import("@/lib/auth"))["client"]>>;
  org: { id: string; name: string };
  query: { from?: string; to?: string; company?: string; currency?: string };
}) {
  const today = new Date().toISOString().slice(0, 10);
  const fromDefault = new Date(Date.now() - 89 * 86400000)
    .toISOString()
    .slice(0, 10);
  const submittedFrom = z.iso.date().safeParse(query.from).data;
  const submittedTo = z.iso.date().safeParse(query.to).data;
  const validPeriod =
    !!submittedFrom && !!submittedTo && submittedFrom <= submittedTo;
  const from = validPeriod ? submittedFrom : fromDefault;
  const to = validPeriod ? submittedTo : today;
  const company = z.uuid().safeParse(query.company).data;
  const currency = z.enum(["EUR", "USD", "ARS"]).safeParse(query.currency).data;
  const [reportResult, clientsResult] = await Promise.all([
    db.rpc("executive_report", {
      o: org.id,
      from_date: from,
      to_date: to,
      company_filter: company ?? null,
      currency_filter: currency ?? null,
    }),
    db
      .from("companies")
      .select("id,name")
      .eq("org_id", org.id)
      .order("name")
      .limit(250),
  ]);
  if (reportResult.error)
    throw Error(
      "No se pudo cargar el centro ejecutivo. Comprueba que la migración de Fase 7 esté aplicada.",
    );
  const data = reportResult.data as Report;
  const operations = data.operations as Row;
  const people = data.people as Row;
  const projectRows = arr(operations.portfolio);
  const milestoneRows = arr(operations.milestones);
  const pipeline = arr(data.pipeline);
  const revenue = data.finance;
  const currencies = ["EUR", "USD", "ARS"].filter(
    (code) => !currency || code === currency,
  );
  const header = (title: string, description: string, href: string) => (
    <div className="panelHead">
      <div>
        <h2>{title}</h2>
        <p className="text-sm text-[var(--muted)]">{description}</p>
      </div>
      <Link className="blueLink" href={href}>
        Abrir módulo →
      </Link>
    </div>
  );
  const amounts = (rows: Row[], field: string) =>
    currencies.map((code) => {
      const value = rows
        .filter((r) => r.currency === code)
        .reduce((sum, r) => sum + cents(String(r[field] ?? "0")), 0n);
      return (
        <div key={code} className="flex justify-between gap-4">
          <span>{code}</span>
          <b>{formatMoney(value)}</b>
        </div>
      );
    });
  const kpi = (
    label: string,
    value: string | number,
    href: string,
    note?: string,
  ) => (
    <Link href={href} className="panel metric block">
      <span>{label}</span>
      <b>{value}</b>
      {note && <small>{note}</small>}
    </Link>
  );
  const cashRows = arr(revenue?.cashflow);
  const chartCash = cashRows.slice(-8);
  const maxCash = Math.max(
    1,
    ...chartCash.map((r) => Number(r.collected ?? 0)),
    ...chartCash.map((r) => Number(r.paid ?? 0)),
  );
  const companies = clientsResult.data ?? [];
  const financeHref = "/app/finance?org=" + org.id;
  return (
    <div className="dashboard grid gap-5">
      <div className="heading">
        <div>
          <h1>Executive Command Center</h1>
          <p>
            {org.name} · indicadores guardados · finanzas agrupadas por moneda
          </p>
        </div>
      </div>
      <form
        method="get"
        action="/app"
        className="panel p-4 flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="org" value={org.id} />
        <label className="grid gap-1 text-sm">
          Desde
          <input
            className="control"
            type="date"
            name="from"
            defaultValue={from}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Hasta
          <input className="control" type="date" name="to" defaultValue={to} />
        </label>
        <label className="grid gap-1 text-sm">
          Cliente
          <select
            className="control"
            name="company"
            defaultValue={company ?? ""}
          >
            <option value="">Todos</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Moneda
          <select
            className="control"
            name="currency"
            defaultValue={currency ?? ""}
          >
            <option value="">Todas</option>
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <Button variant="outline">Aplicar filtros</Button>
      </form>
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {kpi(
          "Oportunidades del período",
          pipeline.reduce((sum, r) => sum + n(r.count), 0),
          "/app/crm?org=" + org.id,
          `Conversión de cierre ${text(data.conversion.rate)}%`,
        )}
        {kpi(
          "Proyectos activos",
          n(operations.active),
          "/app/projects?org=" + org.id,
          `${n(operations.blocked_tasks)} tareas bloqueadas`,
        )}
        {kpi(
          "Capacidad · período",
          `${text(people.assigned_hours)} / ${text(people.available_hours)} h`,
          "/app/resources?org=" + org.id,
          `Utilización ${text(people.utilization)}% · ${text(people.actual_hours)} h reales`,
        )}
        {kpi(
          "MRR activo",
          data.recurring.mrr
            .map((r) => `${text(r.currency)} ${text(r.amount)}`)
            .join(" · ") || "—",
          "/app/recurring?org=" + org.id,
          `ARR ${data.recurring.mrr.map((r) => `${text(r.currency)} ${text(r.arr)}`).join(" · ") || "—"} · ${n(data.recurring.clients)} clientes activos`,
        )}
      </section>
      <section className="panel overflow-hidden">
        {header(
          "Pipeline comercial",
          "Importe estimado y forecast ponderado según la probabilidad registrada",
          "/app/crm?org=" + org.id,
        )}
        <Table
          heads={["Etapa", "Moneda", "Oportunidades", "Valor", "Ponderado"]}
        >
          {pipeline.map((r, i) => (
            <tr key={i}>
              <td className="capitalize">{text(r.stage)}</td>
              <td>{text(r.currency)}</td>
              <td>{text(r.count)}</td>
              <td>{text(r.value)}</td>
              <td>{text(r.weighted)}</td>
            </tr>
          ))}
        </Table>
        {!pipeline.length && (
          <p className="p-5">Sin oportunidades para los filtros elegidos.</p>
        )}
        {arr(data.sales).length > 0 && (
          <div className="p-5">
            <h3 className="font-semibold mb-2">
              Ventas ganadas por responsable
            </h3>
            <div className="grid gap-2 md:grid-cols-3">
              {arr(data.sales).map((r) => (
                <div className="panel p-3" key={String(r.person_id)}>
                  {text(r.name)} · {text(r.wins)} ganadas · {text(r.value)}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      <section className="grid gap-5 xl:grid-cols-2">
        <div className="panel overflow-hidden">
          {header(
            "Operaciones y entrega",
            "Avance ponderado por tareas y hitos, igual que la cartera de proyectos",
            "/app/projects?org=" + org.id,
          )}
          <div className="grid grid-cols-2 gap-3 p-5">
            <div className="panel p-3">
              Atrasos · {text(operations.overdue_tasks)}
            </div>
            <div className="panel p-3">
              Bloqueos · {text(operations.blocked_tasks)}
            </div>
            <div className="panel p-3">
              En pausa · {text(operations.on_hold)}
            </div>
            <div className="panel p-3">
              Hitos próximos · {milestoneRows.length}
            </div>
          </div>
          <Table heads={["Proyecto", "Estado", "Avance", "Alertas"]}>
            {projectRows.map((r) => (
              <tr key={String(r.id)}>
                <td>
                  <Link
                    className="blueLink"
                    href={`/app/projects?org=${org.id}&project=${r.id}`}
                  >
                    {text(r.name)}
                  </Link>
                </td>
                <td>
                  <Badge>{stateLabels[text(r.status)] ?? text(r.status)}</Badge>
                </td>
                <td>{text(r.progress)}%</td>
                <td>
                  {n(r.blocked)} bloqueo(s) · {n(r.overdue)} atraso(s)
                </td>
              </tr>
            ))}
          </Table>
          {milestoneRows.slice(0, 4).map((r, i) => (
            <p className="px-5 py-2 text-sm" key={i}>
              Hito próximo · {text(r.name)} · {text(r.due_date)}
            </p>
          ))}
        </div>
        <section className="panel p-5 grid gap-4">
          {header(
            "Personas y capacidad",
            "Capacidad semanal, asignaciones y horas registradas",
            "/app/resources?org=" + org.id,
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="panel p-3">Personas · {text(people.people)}</div>
            <div className="panel p-3">Equipos · {text(people.teams)}</div>
            <div className="panel p-3">
              Capacidad del período · {text(people.available_hours)} h
            </div>
            <div className="panel p-3">
              Asignadas · {text(people.assigned_hours)} h
            </div>
            <div className="panel p-3">
              Horas reales · {text(people.actual_hours)} h
            </div>
            <div className="panel p-3">
              Utilización · {text(people.utilization)}%
            </div>
          </div>
          <div>
            <p>Horas reales en el período · {text(people.actual_hours)} h</p>
            <p className="text-sm text-[var(--muted)]">
              Las horas y la capacidad no se agregan con tarifas ni costes.
            </p>
          </div>
        </section>
      </section>
      <section className="grid gap-5 xl:grid-cols-2">
        <section className="panel p-5 grid gap-3">
          {header(
            "Finance",
            "Ingresos, caja y rentabilidad; acceso por permiso financiero",
            financeHref,
          )}
          {revenue ? (
            <>
              <div className="grid gap-2 md:grid-cols-3">
                <div>
                  <h3 className="font-semibold">Contratado · período</h3>
                  {amounts(revenue.revenue, "contracted")}
                </div>
                <div>
                  <h3 className="font-semibold">Facturado neto · período</h3>
                  {amounts(revenue.revenue, "invoiced")}
                </div>
                <div>
                  <h3 className="font-semibold">
                    Cobros menos devoluciones · período
                  </h3>
                  {amounts(revenue.revenue, "collected")}
                </div>
                <div>
                  <h3 className="font-semibold">Costes directos · acumulado</h3>
                  {amounts(revenue.profitability, "direct_cost")}
                </div>
                <div>
                  <h3 className="font-semibold">
                    Costes generales · acumulado
                  </h3>
                  {amounts(revenue.profitability, "overhead")}
                </div>
                <div>
                  <h3 className="font-semibold">
                    Margen contribución · acumulado
                  </h3>
                  {amounts(revenue.profitability, "contribution")}
                </div>
                <div>
                  <h3 className="font-semibold">
                    Resultado operativo · acumulado
                  </h3>
                  {amounts(revenue.profitability, "operating")}
                </div>
                <div>
                  <h3 className="font-semibold">Obligaciones pendientes</h3>
                  {amounts(revenue.obligations, "balance")}
                </div>
              </div>
              <h3 className="font-semibold mt-2">
                Flujo de caja mensual · cobros frente a pagos
              </h3>
              <div className="flex items-end gap-2 h-36">
                {chartCash.map((r, i) => (
                  <div
                    className="flex-1 grid gap-1 text-center text-xs"
                    key={i}
                    title={`${text(r.month)} · ${text(r.currency)} · cobros ${text(r.collected)} · pagos ${text(r.paid)}`}
                  >
                    <div className="flex items-end justify-center gap-1 h-24">
                      <i
                        className="w-3 rounded-t bg-[var(--blue)]"
                        style={{
                          height: `${Math.max(2, (Number(r.collected) * 90) / maxCash)}%`,
                        }}
                      />
                      <i
                        className="w-3 rounded-t bg-[var(--muted)]"
                        style={{
                          height: `${Math.max(2, (Number(r.paid) * 90) / maxCash)}%`,
                        }}
                      />
                    </div>
                    {text(r.month)}
                    <small>{text(r.currency)}</small>
                  </div>
                ))}
              </div>
              <p className="text-sm text-[var(--muted)]">
                Contratado, facturado y cobrado siguen las fechas del filtro.
                Costes y rentabilidad reflejan el acumulado registrado. El flujo
                mensual usa cobros y pagos. No se convierten monedas.
              </p>
            </>
          ) : (
            <div className="panel p-4">
              Tu rol no tiene permiso financiero. Las métricas de costes, caja y
              obligaciones permanecen ocultas.
            </div>
          )}
        </section>
        <section className="grid gap-5">
          <section className="panel p-5 grid gap-3">
            {header(
              "Recurring y partners",
              "Retención, renovaciones, atribución y evaluaciones",
              "/app/recurring?org=" + org.id,
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="panel p-3">
                Contratos activos · {n(data.recurring.active)}
              </div>
              <div className="panel p-3">
                Clientes recurrentes · {n(data.recurring.clients)}
              </div>
              <div className="panel p-3">
                Renovaciones 90 días · {n(data.recurring.renewals)}
              </div>
              <div className="panel p-3">
                Partners · {n(data.partners.count)}
              </div>
              <div className="panel p-3">
                Ventas atribuidas · {n(data.partners.attributed_wins)}
              </div>
              {data.partners.pending_payments !== null && (
                <div className="panel p-3">
                  Pagos partner pendientes · {n(data.partners.pending_payments)}
                </div>
              )}
            </div>
            {arr(data.partners.quality_notes)
              .slice(0, 4)
              .map((r, i) => (
                <p key={i} className="text-sm">
                  {text(r.name)} · {text(r.evaluation)}
                </p>
              ))}
          </section>
          <section className="panel p-5 grid gap-3">
            {header(
              "Alertas y decisiones pendientes",
              "Acciones abiertas registradas en los dominios",
              "/app/crm?org=" + org.id,
            )}
            <ul className="grid gap-2">
              <li>
                <Link
                  className="blueLink"
                  href={`/app/projects?section=proposals&org=${org.id}`}
                >
                  Propuestas para revisión ·{" "}
                  {n(data.decisions.proposals_review)}
                </Link>
              </li>
              <li>
                <Link
                  className="blueLink"
                  href={`/app/recurring?org=${org.id}`}
                >
                  Renovaciones en 30 días · {n(data.decisions.renewals)}
                </Link>
              </li>
              <li>
                <Link
                  className="blueLink"
                  href={`/app/recurring?view=support_tickets&org=${org.id}`}
                >
                  Tickets urgentes · {n(data.decisions.urgent_tickets)}
                </Link>
              </li>
              {revenue && (
                <li>
                  <Link className="blueLink" href={financeHref}>
                    Facturas vencidas · {n(revenue.overdue_invoices)}
                  </Link>
                </li>
              )}
            </ul>
          </section>
        </section>
      </section>
    </div>
  );
}

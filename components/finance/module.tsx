import Link from "next/link";
import { workspace } from "@/lib/auth";
import { notFound } from "next/navigation";
import { financeForms, cents, formatMoney } from "@/lib/finance/schema";
import { financeAction } from "@/app/finance-actions";
import { Table, Badge } from "@/components/ui/shared";
import { Button } from "@/components/ui/button";
import Simulator from "./simulator";

type Row = Record<string, unknown>;
type Report = {
  receivables: Row[];
  projects: Row[];
  cashflow: Row[];
  payables: Row[];
  unpriced_hours: number;
};
export default async function Finance({
  org,
  query,
}: {
  org: string;
  query: {
    command?: string;
    notice?: string;
    finPerson?: string;
    finProject?: string;
    finCurrency?: string;
    finGroup?: string;
  };
}) {
  const { db, finance } = await workspace(org);
  if (!finance) notFound();
  const command = Object.hasOwn(financeForms, query.command ?? "")
    ? query.command!
    : "invoice";
  const read = async (table: string) => {
    const rows: Row[] = [];
    for (let start = 0; ; start += 500) {
      const result = await db
        .from(table)
        .select("*")
        .eq("org_id", org)
        .order("id")
        .range(start, start + 499);
      if (result.error) throw Error("No se pudo leer " + table);
      rows.push(...result.data);
      if (result.data.length < 500) return rows;
    }
  };
  const tables = [
    "companies",
    "people",
    "projects",
    "offers",
    "fin_invoices",
    "fin_invoice_lines",
    "fin_invoice_snapshots",
    "fin_cash",
    "fin_agreements",
    "sales_agreements",
    "sales_participants",
    "fin_obligations",
    "fin_suppliers",
    "fin_fx",
    "fin_conversions",
    "fin_reconciliations",
    "fin_audit",
    "billing_milestones",
    "delivery_acceptances",
    "project_budgets",
  ];
  const [pairs, result] = await Promise.all([
    Promise.all(
      tables.map(async (table) => [table, await read(table)] as const),
    ),
    db.rpc("fin_report", { o: org }),
  ]);
  if (result.error)
    throw Error("No se pudieron calcular los informes financieros");
  const data: Record<string, Row[]> = Object.fromEntries(pairs);
  const report = result.data as Report;
  const name = (table: string, id: unknown) => {
    const row = data[table]?.find((r) => r.id === id);
    return String(
      row?.name ?? row?.reference ?? row?.contract_reference ?? row?.id ?? "—",
    );
  };
  const link = (next: string) =>
    "/app/finance?" + new URLSearchParams({ org, command: next });
  const currency = query.finCurrency;
  const project = query.finProject;
  const person = query.finPerson;
  const selected = (row: Row) => !currency || row.currency === currency;
  const projectRows = report.projects.filter(
    (r) => selected(r) && (!project || r.id === project),
  );
  const group = query.finGroup ?? "project";
  const grouped = new Map<string, Row>();
  for (const row of projectRows) {
    if (group === "product" && row.kind !== "product") continue;
    const key =
      String(
        group === "client"
          ? row.company_id
          : group === "service"
            ? row.offer_id
            : group === "product"
              ? row.kind === "product"
                ? (row.offer_id ?? row.id)
                : "Sin producto"
              : row.id,
      ) +
      "|" +
      row.currency;
    if (!grouped.has(key))
      grouped.set(key, {
        name:
          group === "client"
            ? name("companies", row.company_id)
            : group === "service" || group === "product"
              ? name("offers", row.offer_id)
              : row.name,
        currency: row.currency,
        contracted: "0",
        net: "0",
        direct_cost: "0",
        overhead: "0",
        contribution: "0",
        operating: "0",
      });
    const total = grouped.get(key)!;
    for (const field of [
      "contracted",
      "net",
      "direct_cost",
      "overhead",
      "contribution",
      "operating",
    ])
      total[field] = formatMoney(
        cents(String(total[field])) + cents(String(row[field])),
      );
  }
  const generic = (title: string, rows: Row[], columns: string[]) => (
    <section className="panel overflow-hidden">
      <h2 className="p-5">{title}</h2>
      <Table heads={columns}>
        {rows.map((r, i) => (
          <tr key={String(r.id ?? i)}>
            {columns.map((k) => (
              <td key={k} className="max-w-80 truncate">
                {typeof r[k] === "object"
                  ? JSON.stringify(r[k])
                  : String(r[k] ?? "—")}
              </td>
            ))}
          </tr>
        ))}
      </Table>
      {!rows.length && <p className="p-5">Sin registros.</p>}
    </section>
  );
  const overdue = report.receivables.filter(
    (r) =>
      selected(r) && cents(String(r.balance)) > 0n && r.aging !== "current",
  );
  const unreconciled = data.fin_cash.filter(
    (c) => !data.fin_reconciliations.some((r) => r.cash_id === c.id),
  );
  const payables = report.payables.filter(
    (r) => selected(r) && (!person || r.person_id === person),
  );
  const forecast = new Map<string, Row>();
  for (const [rows, field] of [
    [report.receivables, "receipts"],
    [report.payables, "payments"],
  ] as const) {
    for (const row of rows.filter(selected)) {
      if (cents(String(row.balance)) <= 0n) continue;
      const month = String(row.due_on).slice(0, 7),
        key = month + "|" + row.currency;
      if (!forecast.has(key))
        forecast.set(key, {
          month,
          currency: row.currency,
          receipts: "0",
          payments: "0",
        });
      const current = forecast.get(key)!;
      current[field] = formatMoney(
        cents(String(current[field])) + cents(String(row.balance)),
      );
    }
  }
  return (
    <div className="grid gap-5">
      <h1>Finance</h1>
      <p>
        Gestión financiera interna y registro manual de movimientos. La
        validación fiscal de documentos corresponde a los procesos contables de
        la empresa.
      </p>
      <nav className="flex flex-wrap gap-1">
        {Object.entries(financeForms).map(([key, f]) => (
          <Link
            key={key}
            aria-current={command === key ? "page" : undefined}
            href={link(key)}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {query.notice && (
        <p role="status" className="panel p-4">
          {query.notice === "saved"
            ? "Operación registrada."
            : query.notice === "invalid"
              ? "Revisá los campos y usá punto decimal."
              : "No se pudo registrar. Revisá autorización, estado, moneda, saldos y relaciones."}
        </p>
      )}
      <section className="panel p-5">
        <h2 className="mb-4">{financeForms[command].label}</h2>
        <form action={financeAction} className="grid md:grid-cols-2 gap-4">
          <input type="hidden" name="org" value={org} />
          <input type="hidden" name="command" value={command} />
          {Object.entries(financeForms[command].fields).map(([key, f]) => (
            <label className="grid gap-1.5" key={key}>
              {f.label}
              {f.source ? (
                <select
                  className="control"
                  name={key}
                  required={!f.schema.safeParse("").success}
                >
                  <option value="">Elegir…</option>
                  {data[f.source]?.map((row) => (
                    <option key={String(row.id)} value={String(row.id)}>
                      {name(f.source!, row.id)}
                      {row.status ? " · " + row.status : ""}
                      {row.currency ? " · " + row.currency : ""}
                    </option>
                  ))}
                </select>
              ) : f.options ? (
                <select className="control" name={key}>
                  {Object.entries(f.options).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className="control"
                  name={key}
                  type={f.type ?? "text"}
                  required={!f.schema.safeParse("").success}
                  maxLength={500}
                />
              )}
            </label>
          ))}
          <div>
            <Button>Registrar</Button>
          </div>
        </form>
      </section>
      <form
        className="panel p-4 flex flex-wrap gap-3 items-end"
        action="/app/finance"
      >
        <input type="hidden" name="org" value={org} />
        <input type="hidden" name="command" value={command} />
        {Object.entries({
          finCurrency: [
            "Moneda",
            [
              { id: "EUR", name: "EUR" },
              { id: "USD", name: "USD" },
              { id: "ARS", name: "ARS" },
            ],
          ],
          finProject: ["Proyecto", data.projects],
          finPerson: ["Beneficiario", data.people],
        }).map(([key, [caption, options]]) => (
          <label key={key}>
            {String(caption)}
            <select
              className="control"
              name={key}
              defaultValue={
                key === "finCurrency"
                  ? currency
                  : key === "finProject"
                    ? project
                    : person
              }
            >
              <option value="">Todos</option>
              {(options as Row[]).map((r) => (
                <option key={String(r.id)} value={String(r.id)}>
                  {String(r.name)}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Agrupar rentabilidad
          <select className="control" name="finGroup" defaultValue={group}>
            <option value="project">Proyecto</option>
            <option value="client">Cliente</option>
            <option value="service">Servicio</option>
            <option value="product">Producto</option>
          </select>
        </label>
        <Button>Filtrar</Button>
      </form>
      <div className="flex flex-wrap gap-3">
        <Badge color="var(--red)">
          {overdue.length} facturas vencidas con saldo
        </Badge>
        <Badge>{unreconciled.length} movimientos sin conciliar</Badge>
        <Badge>{report.unpriced_hours} horas aprobadas sin tarifa</Badge>
      </div>
      {generic(
        "Ingresos contratados y rentabilidad estimada",
        Array.from(grouped.values()),
        [
          "name",
          "currency",
          "contracted",
          "net",
          "direct_cost",
          "contribution",
          "overhead",
          "operating",
        ],
      )}
      {generic(
        "Facturado, cobrado aplicado y cuentas por cobrar",
        report.receivables.filter(selected),
        [
          "reference",
          "currency",
          "billed",
          "collected",
          "balance",
          "due_on",
          "aging",
        ],
      )}
      {generic(
        "Estado de cuenta de colaboradores y cuentas por pagar",
        payables.map((r) => ({
          ...r,
          beneficiary: r.person_id
            ? name("people", r.person_id)
            : name("fin_suppliers", r.supplier_id),
        })),
        [
          "name",
          "beneficiary",
          "currency",
          "status",
          "amount",
          "balance",
          "due_on",
        ],
      )}
      {generic("Flujo de caja mensual", report.cashflow.filter(selected), [
        "month",
        "currency",
        "incoming",
        "outgoing",
        "net",
      ])}
      {generic(
        "Forecast por vencimiento",
        Array.from(forecast.values()).sort((a, b) =>
          String(a.month).localeCompare(String(b.month)),
        ),
        ["month", "currency", "receipts", "payments"],
      )}
      {generic("Presupuesto vs ingresos netos reales", projectRows, [
        "name",
        "currency",
        "contracted",
        "net",
        "budget_variance",
        "breakdown",
      ])}
      {generic("Acuerdos económicos", data.fin_agreements.filter(selected), [
        "id",
        "person_id",
        "model",
        "currency",
        "fixed_amount",
        "percentage",
        "status",
        "contract_reference",
      ])}
      {generic(
        "Obligaciones revisables",
        data.fin_obligations.filter(selected),
        [
          "id",
          "name",
          "category",
          "currency",
          "amount",
          "status",
          "due_on",
          "source_key",
        ],
      )}
      {generic("Movimientos de caja", data.fin_cash.filter(selected), [
        "id",
        "kind",
        "currency",
        "amount",
        "occurred_on",
        "reference",
        "reverses_id",
      ])}
      {generic("Conversiones explícitas", data.fin_conversions, [
        "id",
        "fx_id",
        "amount",
        "converted",
        "rate_snapshot",
        "reference",
      ])}
      <Simulator />
      {generic("Trazabilidad financiera", data.fin_audit.slice(-50).reverse(), [
        "created_at",
        "action",
        "entity_id",
        "actor_id",
        "details",
      ])}
    </div>
  );
}

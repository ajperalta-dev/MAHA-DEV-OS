import { notFound } from "next/navigation";
import Link from "next/link";
import { workspace } from "@/lib/auth";
import { createPortalTicket } from "@/app/portal/actions";
import { Button } from "@/components/ui/button";

type Item = Record<string, string | number | boolean | null>;
type PortalData = Record<string, Item[]>;
const titles = { client: "Portal de cliente", collaborator: "Portal de colaborador", sales: "Portal comercial" } as const;
const sections: Record<keyof typeof titles, string[]> = {
  client: ["projects", "milestones", "deliverables", "invoices", "tickets"],
  collaborator: ["projects", "tasks", "deliverables", "hours", "remuneration"],
  sales: ["opportunities", "followups", "catalog", "commissions"],
};
const labels: Record<string, string> = { projects: "Proyectos", milestones: "Hitos", deliverables: "Entregables", invoices: "Facturas emitidas", tickets: "Solicitudes de soporte", tasks: "Tareas asignadas", hours: "Mis horas", remuneration: "Mi estado de cuenta", opportunities: "Mis oportunidades", followups: "Seguimiento", catalog: "Catálogo comercial", commissions: "Mis comisiones" };
export default async function Portal({ params, searchParams }: { params: Promise<{ type: string }>; searchParams: Promise<{ org?: string; notice?: string }> }) {
  const { type } = await params;
  if (!(type in titles)) notFound();
  const portal = type as keyof typeof titles;
  const query = await searchParams;
  const { org, db } = await workspace(query.org);
  const { data, error } = await db.rpc("portal_summary", { o: org.id, portal });
  if (error) return <main className="content"><h1>{titles[portal]}</h1><section className="panel p-6 mt-5">Este portal no está habilitado para tu rol o no hay un perfil vinculado.</section><Link className="blueLink" href="/app">Volver a MAHA DEV OS</Link></main>;
  const rows = (data ?? {}) as PortalData;
  const columns: Record<string, string[]> = {
    projects: ["name", "status", "progress", "starts_on", "ends_on"], milestones: ["project", "name", "due_date", "completed"], deliverables: ["project", "name", "status", "version", "evidence"], invoices: ["reference", "currency", "total", "issued_on", "due_on"], tickets: ["subject", "status", "priority", "created_at"], tasks: ["name", "status", "due_date"], hours: ["started_at", "ended_at", "classification", "description"], remuneration: ["name", "amount", "currency", "due_on", "status"], opportunities: ["name", "stage", "estimated_value", "currency", "close_date"], followups: ["subject", "due_at", "status"], catalog: ["name", "category", "indicative_price", "currency", "billing_model"], commissions: ["name", "amount", "currency", "due_on", "status"],
  };
  const names = (rows.clients ?? []).map((c) => ({ id: String(c.id), name: String(c.name) }));
  return <main className="content grid gap-5"><div className="heading"><div><h1>{titles[portal]}</h1><p>{org.name} · acceso personal y limitado</p></div><Link className="blueLink" href="/app">MAHA DEV OS</Link></div>
    {query.notice === "created" && <p role="status" className="panel p-3">Solicitud enviada.</p>}
    {sections[portal].map((key) => <section className="panel p-5 overflow-auto" key={key}><h2 className="mb-4">{labels[key]}</h2>{rows[key]?.length ? <table className="w-full text-sm"><thead><tr>{columns[key].map((col) => <th className="text-left p-2" key={col}>{col.replaceAll("_", " ")}</th>)}</tr></thead><tbody>{rows[key].map((item, index) => <tr className="border-t" key={String(item.id ?? index)}>{columns[key].map((col) => <td className="p-2 max-w-xs break-all" key={col}>{String(item[col] ?? "—")}</td>)}</tr>)}</tbody></table> : <p className="text-[var(--muted)]">Sin registros.</p>}</section>)}
    {portal === "client" && names.length > 0 && <section className="panel p-5"><h2 className="mb-4">Solicitar soporte</h2><form action={createPortalTicket} className="grid gap-3 md:grid-cols-2"><input type="hidden" name="org" value={org.id}/><label className="grid gap-1">Empresa<select className="control" name="company_id" required>{names.map((c)=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="grid gap-1">Proyecto (opcional)<select className="control" name="project_id"><option value="">Sin proyecto</option>{(rows.projects ?? []).map((p)=><option key={String(p.id)} value={String(p.id)}>{String(p.name)}</option>)}</select></label><label className="grid gap-1">Asunto<input className="control" name="subject" required maxLength={160}/></label><label className="grid gap-1">Prioridad<select className="control" name="priority"><option value="normal">Normal</option><option value="high">Alta</option><option value="urgent">Urgente</option><option value="low">Baja</option></select></label><label className="grid gap-1 md:col-span-2">Descripción<textarea className="control min-h-24" name="description" required maxLength={4000}/></label><Button>Enviar solicitud</Button></form></section>}
  </main>;
}

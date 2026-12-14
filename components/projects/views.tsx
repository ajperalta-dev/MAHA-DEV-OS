import Link from "next/link";
import { Badge, Table } from "@/components/ui/shared";
import type { PMRow } from "@/lib/projects/schema";

const dayMs = 86400000;
export function health(
  project: PMRow,
  tasks: PMRow[],
  milestones: PMRow[],
  risks: PMRow[],
  today: string,
) {
  const overdue =
    tasks.some(
      (t) => t.status !== "done" && t.due_date && String(t.due_date) < today,
    ) ||
    milestones.some(
      (t) => !t.completed && t.due_date && String(t.due_date) < today,
    );
  if (project.status === "completed" || project.status === "cancelled")
    return "Cerrado";
  if (
    project.status === "on_hold" ||
    tasks.some((t) => t.status === "blocked") ||
    risks.some((r) => r.kind === "blocker" && r.status === "open")
  )
    return "Bloqueado";
  if (
    overdue ||
    (project.ends_on && String(project.ends_on) < today) ||
    risks.some(
      (r) =>
        r.status === "open" && ["high", "urgent"].includes(String(r.severity)),
    )
  )
    return "En riesgo";
  return "En curso";
}
export function progress(tasks: PMRow[], milestones: PMRow[]) {
  const groups = [
    {
      total: tasks.length,
      done: tasks.filter((t) => t.status === "done").length,
    },
    {
      total: milestones.length,
      done: milestones.filter((m) => m.completed === true).length,
    },
  ].filter((g) => g.total > 0);
  return groups.length
    ? Math.round(
        groups.reduce((sum, g) => sum + (100 * g.done) / g.total, 0) /
          groups.length,
      )
    : 0;
}

export function Portfolio({
  projects,
  tasks,
  milestones,
  risks,
  today,
  projectUrl,
  label,
}: {
  projects: PMRow[];
  tasks: PMRow[];
  milestones: PMRow[];
  risks: PMRow[];
  today: string;
  projectUrl: (id: string) => string;
  label: (row: PMRow, column: string) => string;
}) {
  if (!projects.length)
    return <p className="panel p-5">No hay proyectos para estos filtros.</p>;
  return (
    <section className="panel overflow-hidden">
      <Table
        heads={[
          "Proyecto",
          "Tipo",
          "Cliente",
          "Project Manager",
          "Estado",
          "Salud",
          "Avance",
          "Fin",
        ]}
      >
        {projects.map((project) => {
          const own = (rows: PMRow[]) =>
            rows.filter((r) => r.project_id === project.id);
          const status = health(
            project,
            own(tasks),
            own(milestones),
            own(risks),
            today,
          );
          const percent = progress(own(tasks), own(milestones));
          return (
            <tr key={project.id}>
              <td>
                <Link className="blueLink" href={projectUrl(project.id)}>
                  {String(project.name)}
                </Link>
              </td>
              {["kind", "company_id", "manager_id", "status"].map((k) => (
                <td key={k}>{label(project, k)}</td>
              ))}
              <td>
                <Badge
                  color={
                    status === "Bloqueado"
                      ? "var(--red)"
                      : status === "En riesgo"
                        ? "#a46300"
                        : "var(--green)"
                  }
                >
                  {status}
                </Badge>
              </td>
              <td>
                <progress
                  className="w-24 mr-2 accent-blue-600"
                  max={100}
                  value={percent}
                />
                {percent}%
              </td>
              <td>{label(project, "ends_on")}</td>
            </tr>
          );
        })}
      </Table>
    </section>
  );
}

export function Timeline({
  projects,
  milestones,
  phases,
  today,
}: {
  projects: PMRow[];
  milestones: PMRow[];
  phases: PMRow[];
  today: string;
}) {
  const items = [
    ...projects.map((p) => ({
      key: p.id,
      name: String(p.name),
      start: p.starts_on,
      end: p.ends_on,
      type: "Proyecto",
    })),
    ...phases.map((p) => ({
      key: p.id,
      name: String(p.name),
      start: p.starts_on,
      end: p.ends_on,
      type: "Fase",
    })),
    ...milestones.map((m) => ({
      key: m.id,
      name: String(m.name),
      start: m.due_date,
      end: m.due_date,
      type: "Hito",
    })),
  ].filter((item) => item.start || item.end);
  if (!items.length)
    return <p className="panel p-5">No hay fechas en esta selección.</p>;
  const asDay = (v: unknown) => Date.parse(String(v)) / dayMs;
  const dates = items
    .flatMap((item) => [item.start, item.end].filter(Boolean))
    .map(asDay)
    .concat(asDay(today));
  const min = Math.min(...dates),
    max = Math.max(...dates) + 1,
    span = max - min;
  const dateLabel = (d: number) =>
    new Date(d * dayMs).toISOString().slice(0, 10);
  return (
    <section className="panel p-5 overflow-x-auto">
      <div className="min-w-120 grid gap-4">
        <div className="flex justify-between text-xs">
          <span>{dateLabel(min)}</span>
          <span>Hoy · {today}</span>
          <span>{dateLabel(max - 1)}</span>
        </div>
        {items.map((item) => {
          const start = asDay(item.start ?? item.end),
            end = asDay(item.end ?? item.start);
          return (
            <div
              key={item.key + item.type}
              className="grid grid-cols-[190px_1fr] items-center gap-3"
            >
              <div>
                <strong>{item.name}</strong>
                <p className="text-xs">
                  {item.type} · {dateLabel(start)}
                  {end !== start ? " a " + dateLabel(end) : ""}
                </p>
              </div>
              <div className="relative h-4 rounded bg-[var(--hover)]">
                <span
                  className={
                    "absolute top-0 bottom-0 rounded " +
                    (item.type === "Hito" ? "bg-amber-500" : "bg-blue-600")
                  }
                  style={{
                    left: ((start - min) * 100) / span + "%",
                    width: Math.max(1, ((end - start + 1) * 100) / span) + "%",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TaskCalendar({
  rows,
  month,
  href,
  monthUrl,
}: {
  rows: PMRow[];
  month: string;
  href: (row: PMRow) => string;
  monthUrl: (month: string) => string;
}) {
  const [year, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, m - 1, 1));
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const adjacent = (delta: number) =>
    new Date(Date.UTC(year, m - 1 + delta, 1)).toISOString().slice(0, 7);
  return (
    <section className="panel p-5 overflow-auto">
      <div className="flex gap-4 justify-between items-center mb-4">
        <Link className="blueLink" href={monthUrl(adjacent(-1))}>
          Mes anterior
        </Link>
        <h2>
          {new Intl.DateTimeFormat("es-AR", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(first)}
        </h2>
        <Link className="blueLink" href={monthUrl(adjacent(1))}>
          Mes siguiente
        </Link>
      </div>
      <div className="grid grid-cols-7 min-w-125">
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
          <div key={d} className="p-2 font-semibold">
            {d}
          </div>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <div key={"empty" + i} className="border" />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = month + "-" + String(i + 1).padStart(2, "0");
          return (
            <div className="p-2 border min-h-22" key={key}>
              <span>{i + 1}</span>
              {rows
                .filter((t) => t.due_date === key)
                .map((t) => (
                  <Link className="blueLink mt-1" href={href(t)} key={t.id}>
                    {String(t.name)}
                  </Link>
                ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}

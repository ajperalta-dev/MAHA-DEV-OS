import { Table } from "@/components/ui/shared";
import {
  stages,
  definitions,
  type RecordRow,
  type Resource,
} from "@/lib/business/schema";
import type { Options } from "./form";

export function OrganizationChart({ people }: { people: RecordRow[] }) {
  function branch(manager: string | null, visited: Set<string>) {
    const children = people.filter(
      (p) => p.manager_id === manager && !visited.has(p.id),
    );
    return children.length ? (
      <ul className="space-y-2 pl-4 border-l">
        {children.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong>
            {p.professional_roles && <> · {p.professional_roles}</>}
            {branch(p.id, new Set([...visited, p.id]))}
          </li>
        ))}
      </ul>
    ) : null;
  }
  return (
    <section className="panel p-5 grid gap-3">
      <h2>Organigrama funcional</h2>
      {people.length ? (
        branch(null, new Set())
      ) : (
        <p>Sin personas registradas.</p>
      )}
    </section>
  );
}

export function OpportunityHistory({
  history,
  company,
}: {
  history: RecordRow[];
  company?: string;
}) {
  const latest = history
    .filter((h) => !company || h.company_id === company)
    .sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at)))
    .slice(0, 50);
  const events: Record<string, string> = {
    INSERT: "Creación",
    UPDATE: "Edición",
    DELETE: "Eliminación",
  };
  return (
    <section className="panel overflow-hidden">
      <h2 className="p-5">Últimos movimientos de oportunidades</h2>
      {latest.length ? (
        <Table
          heads={[
            "Oportunidad",
            "Fecha UTC",
            "Evento",
            "Etapa anterior",
            "Etapa siguiente",
            "Campos modificados",
          ]}
        >
          {latest.map((h) => (
            <tr key={h.id}>
              <td>{h.opportunity_name}</td>
              <td>
                {new Date(String(h.changed_at)).toISOString().slice(0, 16)}
              </td>
              <td>{events[String(h.event)]}</td>
              <td>{stages[h.before_stage as keyof typeof stages] ?? "—"}</td>
              <td>{stages[h.after_stage as keyof typeof stages] ?? "—"}</td>
              <td>
                {Array.isArray(h.changed_fields)
                  ? h.changed_fields
                      .map(
                        (key) =>
                          definitions.opportunities.fields[key]?.label ?? key,
                      )
                      .join(", ")
                  : "—"}
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="px-5 pb-5">Sin movimientos.</p>
      )}
    </section>
  );
}

export function SalesSummary({
  records,
  history,
  options,
  agreements,
}: {
  records: Partial<Record<Resource, RecordRow[]>>;
  history: RecordRow[];
  options: Options;
  agreements?: RecordRow[];
}) {
  const participants = records.sales_participants ?? [];
  const goals = records.sales_goals ?? [];
  const opportunities = new Map(
    (records.opportunities ?? []).map((o) => [o.id, o]),
  );
  const participantsById = new Map(participants.map((p) => [p.id, p]));
  const close = new Map<string, RecordRow>();
  for (const event of history
    .slice()
    .sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at)))) {
    if (
      !["won", "lost"].includes(String(event.after_stage)) ||
      event.before_stage === event.after_stage
    )
      continue;
    const id = String(event.opportunity_id);
    if (!close.has(id)) close.set(id, event);
  }
  const attributed = new Map<string, Set<string>>();
  for (const participant of participants) {
    const person = String(participant.person_id);
    if (!attributed.has(person)) attributed.set(person, new Set());
    attributed.get(person)!.add(String(participant.opportunity_id));
  }
  const people = [
    ...new Set([
      ...attributed.keys(),
      ...goals.map((g) => String(g.person_id)),
    ]),
  ];
  return (
    <>
      <section className="panel overflow-hidden">
        <h2 className="p-5">Conversiones y objetivos</h2>
        {people.length ? (
          <Table
            heads={[
              "Persona",
              "Ganadas",
              "Perdidas",
              "Conversión",
              "Objetivos",
            ]}
          >
            {people.map((person) => {
              const results = [...(attributed.get(person) ?? [])].flatMap(
                (id) => {
                  const event = close.get(id);
                  return event &&
                    opportunities.get(id)?.stage === event.after_stage
                    ? [event]
                    : [];
                },
              );
              const won = results.filter(
                (event) => event.after_stage === "won",
              );
              return (
                <tr key={person}>
                  <td>{options.people?.[person] ?? "—"}</td>
                  <td>{won.length}</td>
                  <td>{results.length - won.length}</td>
                  <td>
                    {results.length
                      ? Math.round((100 * won.length) / results.length) + "%"
                      : "—"}
                  </td>
                  <td>
                    {goals
                      .filter((goal) => goal.person_id === person)
                      .map((goal) => {
                        const total = won.filter((event) => {
                          const date = String(event.changed_at).slice(0, 10);
                          return (
                            date >= String(goal.period_start) &&
                            date <= String(goal.period_end)
                          );
                        }).length;
                        return (
                          <div key={goal.id}>
                            {goal.name} · {total}/{goal.target_wins}
                          </div>
                        );
                      })}
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <p className="px-5 pb-5">Sin atribuciones ni objetivos.</p>
        )}
      </section>
      {agreements && (
        <section className="panel overflow-hidden">
          <h2 className="p-5">Comisiones potenciales</h2>
          {agreements.length ? (
            <Table
              heads={[
                "Participante",
                "Acuerdo",
                "Valor estimado por porcentaje aprobado",
              ]}
            >
              {agreements.map((agreement) => {
                const participant = participantsById.get(
                  String(agreement.participant_id),
                );
                const opp = opportunities.get(
                  String(participant?.opportunity_id),
                );
                const estimated = opp?.estimated_value;
                const potential =
                  agreement.status === "approved" &&
                  estimated != null &&
                  opp?.stage !== "lost"
                    ? new Intl.NumberFormat("es-AR", {
                        maximumFractionDigits: 2,
                        minimumFractionDigits: 2,
                      }).format(
                        (Number(estimated) * Number(agreement.percentage)) /
                          100,
                      )
                    : null;
                return (
                  <tr key={agreement.id}>
                    <td>
                      {
                        options.sales_participants?.[
                          String(agreement.participant_id)
                        ]
                      }
                    </td>
                    <td>
                      {
                        definitions.sales_agreements.fields.status.options?.[
                          String(agreement.status)
                        ]
                      }
                    </td>
                    <td>
                      {potential === null
                        ? "—"
                        : opp?.currency + " " + potential}
                    </td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <p className="px-5 pb-5">Sin acuerdos registrados.</p>
          )}
        </section>
      )}
    </>
  );
}

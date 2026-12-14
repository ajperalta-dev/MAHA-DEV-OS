import { z } from "zod";
import {
  str,
  note,
  num,
  date,
  opt,
  currency,
  type Field,
} from "@/lib/business/schema";
export type OpsField = Field & { source?: string };
const ref = (label: string, source: string, required = true): OpsField => ({
  label,
  source,
  required,
  schema: required
    ? z.uuid()
    : z.union([z.uuid(), z.literal(""), z.null()]).transform((v) => v || null),
});
const instant = (label: string, required = true): OpsField => ({
  label: label + " (UTC)",
  type: "datetime-local",
  required,
  schema: z.preprocess(
    (v) => (!v ? null : typeof v === "string" ? v + "Z" : v),
    required ? z.iso.datetime() : z.iso.datetime().nullable(),
  ),
});
const person_id = ref("Persona", "people"),
  project_id = ref("Proyecto", "projects"),
  name = str("Nombre", true);
const period = { starts_on: date("Desde", true), ends_on: date("Hasta", true) };
const fields: Record<string, Record<string, OpsField>> = {
  resource_allocations: {
    person_id,
    project_id,
    ...period,
    weekly_hours: num("Horas semanales", 168, true),
  },
  resource_absences: {
    person_id,
    ...period,
    daily_hours: num("Horas de ausencia por día hábil", 24, true),
    kind: opt("Tipo", { vacation: "Vacaciones", absence: "Ausencia" }),
    notes: note("Detalle"),
  },
  resource_needs: {
    project_id,
    name,
    ...period,
    weekly_hours: num("Horas semanales", 168),
    skills: str("Habilidades"),
    status: opt("Estado", {
      open: "Abierta",
      filled: "Cubierta",
      cancelled: "Cancelada",
    }),
  },
  operations_rates: {
    person_id,
    valid_from: date("Desde", true),
    valid_until: date("Hasta"),
    hourly_cost: num("Coste por hora", undefined, true),
    currency,
  },
  time_entries: {
    person_id,
    project_id,
    task_id: ref("Tarea", "tasks", false),
    started_at: instant("Inicio"),
    ended_at: instant("Fin", false),
    classification: opt("Clasificación", {
      billable: "Facturable",
      non_billable: "No facturable",
      internal: "Interna",
      support: "Soporte",
    }),
    description: note("Detalle"),
  },
  delivery_versions: {
    project_id,
    deliverable_id: ref("Entregable", "deliverables"),
    version: num("Versión", 10000, true, true, 1),
    name,
    notes: note("Notas"),
    evidence: {
      ...str("URL de evidencia", false, "url", 1000),
      schema: z
        .union([z.url({ protocol: /^https?$/ }), z.literal(""), z.null()])
        .transform((v) => v || null),
    },
    status: opt("Estado", {
      draft: "Borrador",
      review: "Revisión QA",
      corrections: "Correcciones",
      ready: "Lista para aceptación",
    }),
    contractual_milestone_id: ref(
      "Hito contractual",
      "project_milestones",
      false,
    ),
    billing_milestone_id: ref(
      "Futuro hito de facturación",
      "billing_milestones",
      false,
    ),
  },
  delivery_qa: {
    project_id,
    version_id: ref("Versión", "delivery_versions"),
    name,
    passed: {
      label: "QA aprobado",
      options: { true: "Sí", false: "No" },
      schema: z.enum(["true", "false"]).transform((v) => v === "true"),
      required: true,
    },
  },
  delivery_issues: {
    project_id,
    version_id: ref("Versión", "delivery_versions"),
    name,
    correction: note("Corrección"),
    status: opt("Estado", { open: "Abierta", resolved: "Resuelta" }),
  },
};
export const ops = Object.fromEntries(
  Object.entries(fields).map(([key, fields]) => [
    key,
    {
      fields,
      title: (
        {
          resource_allocations: "Asignaciones",
          resource_absences: "Vacaciones y ausencias",
          resource_needs: "Necesidades futuras",
          operations_rates: "Tarifas de coste",
          time_entries: "Registro de horas",
          delivery_versions: "Entregas y versiones",
          delivery_qa: "Checklist QA",
          delivery_issues: "Incidencias",
        } as Record<string, string>
      )[key],
    },
  ]),
) as Record<string, { title: string; fields: Record<string, OpsField> }>;
export const hours = (row: Record<string, unknown>) =>
  row.ended_at
    ? Math.max(
        0,
        (Date.parse(String(row.ended_at)) -
          Date.parse(String(row.started_at))) /
          3600000,
      )
    : 0;

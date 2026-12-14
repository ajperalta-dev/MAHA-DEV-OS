import { z } from "zod";
import {
  str,
  note,
  opt,
  num,
  date,
  currency,
  type Field,
} from "@/lib/business/schema";

export const taskStates = {
  backlog: "Backlog",
  todo: "To Do",
  doing: "In Progress",
  review: "Review",
  blocked: "Blocked",
  done: "Done",
};
export const projectStates = {
  planned: "Planned",
  active: "Active",
  on_hold: "On Hold",
  completed: "Completed",
  cancelled: "Cancelled",
};
export const proposalStates = {
  draft: "Draft",
  review: "Review",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
};
export const transitions: Record<string, string[]> = {
  draft: ["review"],
  review: ["draft", "sent"],
  sent: ["accepted", "rejected", "expired"],
};
const priority = opt("Prioridad", {
  low: "Baja",
  normal: "Normal",
  high: "Alta",
  urgent: "Urgente",
});
const yesNo = (label: string): Input => ({
  label,
  options: { false: "No", true: "Sí" },
  required: true,
  schema: z.enum(["true", "false"]).transform((v) => v === "true"),
});
export type Input = Field & { source?: string; initial?: string };
const ref = (label: string, source: string, required = false): Input => ({
  label,
  source,
  required,
  schema: required
    ? z.uuid()
    : z.union([z.uuid(), z.literal(""), z.null()]).transform((v) => v || null),
});
const name = str("Nombre", true);
const description = note("Descripción");
const starts_on = date("Inicio");
const ends_on = date("Fin");
const due_date = date("Vencimiento");
const phase_id = ref("Fase", "project_phases");
const task_id = ref("Tarea", "tasks", true);
const person_id = ref("Persona", "people", true);
const completed = { ...yesNo("Completado"), initial: "false" };
const estimate = {
  hours: num("Horas estimadas", 10000000),
  resources: note("Recursos"),
  estimated_cost: num("Coste estimado"),
};
type Definition = {
  label: string;
  fields: Record<string, Input>;
  columns: string[];
};
const define = (
  label: string,
  fields: Record<string, Input>,
  columns: string[],
): Definition => ({ label, fields, columns });
export const pm = {
  discoveries: define(
    "Diagnóstico",
    {
      name,
      opportunity_id: ref("Oportunidad", "opportunities", true),
      diagnosis: note("Diagnóstico empresarial"),
      requirements: note("Requisitos funcionales"),
      scope: note("Alcance"),
      exclusions: note("Exclusiones"),
      ...estimate,
    },
    ["name", "opportunity_id", "hours", "resources"],
  ),
  proposals: define(
    "Propuestas",
    {
      name,
      opportunity_id: ref("Oportunidad", "opportunities", true),
      discovery_id: ref("Diagnóstico", "discoveries"),
      version: { ...num("Versión", 10000, true, true, 1), initial: "1" },
      modality: opt("Modalidad", {
        fixed: "Fixed Price",
        tm: "Time & Materials",
        retainer: "Retainer",
      }),
      currency,
      scope: note("Alcance"),
      exclusions: note("Exclusiones"),
      valid_until: date("Válida hasta"),
    },
    ["name", "opportunity_id", "version", "modality", "status", "valid_until"],
  ),
  proposal_lines: define(
    "Partidas",
    {
      name,
      quantity: {
        ...num("Cantidad", 9999999999.99, true, false, 0.01),
        initial: "1",
      },
      unit_price: num("Precio unitario", undefined, true),
      ...estimate,
    },
    ["name", "quantity", "unit_price", "hours", "estimated_cost"],
  ),
  billing_milestones: define(
    "Hitos de cobro",
    { name, percentage: num("Porcentaje", 100, true, false, 0.01), due_date },
    ["name", "percentage", "due_date"],
  ),
  proposal_documents: define(
    "Contratos y adjuntos",
    {
      name,
      kind: opt("Tipo", { contract: "Contrato", attachment: "Adjunto" }),
    },
    ["name", "kind", "file_name"],
  ),
  scope_changes: define(
    "Cambios de alcance",
    {
      name,
      description,
      impact: note("Impacto previsto"),
      status: opt("Estado", {
        requested: "Solicitado",
        review: "En revisión",
        approved: "Aprobado",
        rejected: "Rechazado",
      }),
    },
    ["name", "status", "impact"],
  ),
  projects: define(
    "Project Portfolio",
    {
      name,
      kind: opt("Tipo", {
        client: "Cliente",
        internal: "Interno",
        product: "Producto",
        recurring: "Recurrente",
      }),
      company_id: ref("Cliente", "companies"),
      offer_id: ref("Servicio", "offers"),
      manager_id: ref("Project Manager", "people"),
      technical_id: ref("Responsable técnico", "people"),
      team_id: ref("Equipo", "teams"),
      objectives: note("Objetivos"),
      starts_on,
      ends_on,
      status: { ...opt("Estado", projectStates), initial: "planned" },
      priority: { ...priority, initial: "normal" },
    },
    [
      "name",
      "kind",
      "company_id",
      "manager_id",
      "status",
      "priority",
      "ends_on",
    ],
  ),
  project_budgets: define(
    "Presupuesto",
    { amount: num("Importe", undefined, true), currency },
    ["amount", "currency"],
  ),
  project_participants: define(
    "Participantes",
    { person_id, function: str("Función") },
    ["person_id", "function"],
  ),
  project_phases: define(
    "Fases",
    {
      name,
      starts_on,
      ends_on,
      position: { ...num("Orden", 10000, true, true), initial: "0" },
    },
    ["name", "starts_on", "ends_on", "position"],
  ),
  project_milestones: define("Hitos", { name, phase_id, due_date, completed }, [
    "name",
    "phase_id",
    "due_date",
    "completed",
  ]),
  deliverables: define(
    "Entregables",
    { name, phase_id, description, due_date, completed },
    ["name", "phase_id", "due_date", "completed"],
  ),
  project_risks: define(
    "Riesgos y bloqueos",
    {
      name,
      kind: opt("Tipo", { risk: "Riesgo", blocker: "Bloqueo" }),
      description,
      mitigation: note("Mitigación"),
      owner_id: ref("Responsable", "people"),
      severity: priority,
      status: opt("Estado", { open: "Abierto", resolved: "Resuelto" }),
    },
    ["name", "kind", "severity", "status"],
  ),
  tasks: define(
    "Tareas",
    {
      name,
      phase_id,
      parent_id: ref("Tarea padre", "tasks"),
      assignee_id: ref("Responsable", "people"),
      description,
      priority: { ...priority, initial: "normal" },
      due_date,
      effort: num("Esfuerzo estimado (h)", 99999999.99),
      tags: str("Etiquetas", false, "text", 500),
      status: { ...opt("Estado", taskStates), initial: "backlog" },
    },
    [
      "name",
      "project_id",
      "phase_id",
      "assignee_id",
      "priority",
      "due_date",
      "status",
    ],
  ),
  task_dependencies: define(
    "Dependencias",
    { depends_on_id: ref("Depende de", "tasks", true) },
    ["depends_on_id"],
  ),
  task_comments: define(
    "Comentarios",
    { body: str("Comentario", true, "textarea", 4000) },
    ["body", "created_at"],
  ),
  task_checklist: define("Checklist", { name, completed }, [
    "name",
    "completed",
  ]),
  task_participants: define("Participantes de tarea", { person_id }, [
    "person_id",
  ]),
};
export type PMTable = keyof typeof pm;
export type PMRow = { id: string; org_id: string; [key: string]: unknown };
export const commercialTabs: PMTable[] = [
  "discoveries",
  "proposals",
  "proposal_lines",
  "billing_milestones",
  "proposal_documents",
  "scope_changes",
];
export const projectTabs: PMTable[] = [
  "projects",
  "project_budgets",
  "project_participants",
  "project_phases",
  "project_milestones",
  "deliverables",
  "project_risks",
];
export const taskTabs: PMTable[] = [
  "tasks",
  "task_dependencies",
  "task_comments",
  "task_checklist",
  "task_participants",
];
export const fixedOnEdit: Partial<Record<PMTable, string[]>> = {
  discoveries: ["opportunity_id"],
  proposals: ["opportunity_id", "version"],
  projects: ["company_id"],
};
export const scopedProposal = commercialTabs.slice(2);
export const scopedTask = taskTabs.slice(1);
export const scopedProject = [...projectTabs.slice(2), ...taskTabs];
export const uuid = z.uuid();

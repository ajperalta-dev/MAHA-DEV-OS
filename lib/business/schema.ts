import { z } from "zod";

export const stages = {
  lead: "Lead",
  qualified: "Qualified",
  discovery: "Discovery",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};
export const collaboration = {
  referrer: "Referrer · 3–5%",
  prospector: "Prospector · 5–8%",
  closer: "Closer · 10–15%",
  account_partner: "Account Partner · 15–20%",
};

type Choice = Record<string, string>;
export type Field = {
  label: string;
  schema: z.ZodType;
  type?: string;
  required?: boolean;
  options?: Choice;
  reference?: Resource;
  max?: number;
  min?: number;
};
const nullable = (schema: z.ZodType, empty: unknown) =>
  z.preprocess(
    (value) =>
      value === "" || value === null || value === undefined ? empty : value,
    schema,
  );
export const str = (
  label: string,
  required = false,
  type = "text",
  max = 160,
): Field => ({
  label,
  type,
  required,
  max,
  schema: required
    ? z.string().trim().min(1).max(max)
    : nullable(z.string().trim().max(max).nullable(), null),
});
export const note = (label: string) => str(label, false, "textarea", 4000);
const email: Field = {
  label: "Correo",
  type: "email",
  max: 254,
  schema: nullable(
    z
      .email()
      .max(254)
      .transform((x) => x.toLowerCase())
      .nullable(),
    null,
  ),
};
const ref = (label: string, reference: Resource, required = false): Field => ({
  label,
  reference,
  required,
  schema: required ? z.uuid() : nullable(z.uuid().nullable(), null),
});
export const opt = (label: string, options: Choice): Field => ({
  label,
  options,
  required: true,
  schema: z.string().refine((value) => Object.hasOwn(options, value)),
});
export const num = (
  label: string,
  max = 999999999999.99,
  required = false,
  integer = false,
  min = 0,
): Field => {
  let schema = z.number().min(min).max(max);
  if (integer) schema = schema.int();
  return {
    label,
    type: integer ? "integer" : "number",
    min,
    max,
    required,
    schema: nullable(
      required
        ? z.coerce.number().pipe(schema)
        : z.coerce.number().pipe(schema).nullable(),
      required ? NaN : null,
    ),
  };
};
// These forms explicitly use UTC for date and time entry.
const when = (label: string): Field => ({
  label: label + " (UTC)",
  type: "datetime-local",
  required: true,
  schema: z.iso
    .datetime({ local: true })
    .transform((value) =>
      new Date(value.endsWith("Z") ? value : value + "Z").toISOString(),
    ),
});
export const date = (label: string, required = false): Field => ({
  label,
  type: "date",
  required,
  schema: required ? z.iso.date() : nullable(z.iso.date().nullable(), null),
});
export const currency: Field = {
  label: "Moneda ISO",
  required: true,
  max: 3,
  schema: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/),
};

export type Resource =
  | "people"
  | "person_compensation"
  | "teams"
  | "team_members"
  | "companies"
  | "contacts"
  | "offers"
  | "offer_economics"
  | "opportunities"
  | "interactions"
  | "reminders"
  | "sales_participants"
  | "sales_goals"
  | "sales_agreements"
  | "partners"
  | "partner_terms"
  | "partner_products"
  | "recurring_contracts"
  | "recurring_usage"
  | "recurring_forecasts"
  | "support_tickets"
  | "projects"
  | "fin_suppliers";
export type RecordRow = { id: string; org_id: string } & Record<
  string,
  string | number | null
>;
type Definition = {
  title: string;
  write: string;
  read: string;
  fields: Record<string, Field>;
  columns: string[];
  filter?: string;
  sort?: string;
};
export const definitions: Record<Resource, Definition> = {
  projects: { title: "Proyectos", read: "directory", write: "forecast", columns: ["name"], fields: { name: str("Nombre", true) } },
  fin_suppliers: { title: "Proveedores", read: "finance", write: "forecast", columns: ["name"], fields: { name: str("Nombre", true) } },
  partners: {
    title: "Socios",
    read: "partner",
    write: "partner",
    filter: "kind",
    columns: ["name", "kind", "contact", "country", "capabilities"],
    fields: {
      name: str("Nombre", true),
      kind: opt("Tipo", { commercial: "Comercial", consultant: "Consultor", developer: "Desarrollador", vendor: "Proveedor de software", studio: "Estudio tecnológico" }),
      contact: str("Contacto"), country: str("País"), timezone: str("Zona horaria IANA"),
      capabilities: note("Capacidades y especialidades"), portfolio: note("Portfolio"),
      availability: note("Disponibilidad"), support_responsibilities: note("Responsabilidades de soporte"),
      performance_notes: note("Evaluaciones de desempeño"),
    },
  },
  partner_terms: {
    title: "Acuerdos y condiciones", read: "finance", write: "finance", filter: "mode",
    columns: ["partner_id", "mode", "rate", "currency", "agreement_reference", "expires_on", "approved"],
    fields: {
      partner_id: ref("Socio", "partners", true),
      supplier_id: ref("Proveedor vinculado a Finance", "fin_suppliers"),
      mode: opt("Modalidad", { referral: "Referral", reseller: "Reseller", white_label: "White Label", revenue_sharing: "Revenue Sharing", subcontracting: "Subcontracting" }),
      distribution_terms: note("Condiciones de distribución"), license_terms: note("Licencias"),
      ip_declaration: note("Propiedad intelectual declarada"), rate: num("Tarifa / porcentaje", 100000000),
      currency, agreement_reference: str("Referencia contractual"), starts_on: date("Inicio"), expires_on: date("Vencimiento"),
      support_responsibilities: note("Responsabilidades de soporte"),
      approved: { label: "Acuerdo aprobado", type: "checkbox", schema: z.preprocess((v) => v === "true", z.boolean()) },
    },
  },
  partner_products: {
    title: "Productos asociados", read: "partner", write: "partner", columns: ["partner_id", "offer_id", "distribution_mode"],
    fields: { partner_id: ref("Socio", "partners", true), offer_id: ref("Oferta", "offers", true), distribution_mode: opt("Distribución", { referral: "Referral", reseller: "Reseller", white_label: "White Label", revenue_sharing: "Revenue Sharing" }) },
  },
  recurring_contracts: {
    title: "Contratos recurrentes", read: "recurring", write: "recurring", filter: "status",
    columns: ["name", "company_id", "service_kind", "price", "currency", "interval_unit", "renews_on", "status"],
    fields: {
      name: str("Nombre", true), company_id: ref("Cliente", "companies", true), project_id: ref("Proyecto", "projects"), offer_id: ref("Servicio / producto", "offers"), account_owner_id: ref("Responsable de cuenta", "people"),
      service_kind: opt("Servicio", { transformation: "Transformación digital", maintenance: "Mantenimiento", data_ai: "Data & AI as a Service", license: "Licencias", support: "Soporte", hours_bank: "Bolsa de horas", other: "Otro" }),
      interval_unit: opt("Periodicidad", { month: "Mensual", quarter: "Trimestral", year: "Anual" }),
      price: num("Precio por período", undefined, true), currency, included_hours: num("Horas incluidas"), starts_on: date("Inicio", true), renews_on: date("Renovación"), notice_days: num("Aviso previo (días)", 365, true, true), sla: note("SLA"),
      status: opt("Estado", { draft: "Borrador", active: "Activo", paused: "En pausa", cancelled: "Cancelado", expired: "Vencido" }),
    },
  },
  recurring_usage: {
    title: "Consumo de horas", read: "recurring", write: "recurring", columns: ["contract_id", "period_start", "hours_used", "notes"],
    fields: { contract_id: ref("Contrato", "recurring_contracts", true), period_start: date("Inicio del período", true), hours_used: num("Horas consumidas", undefined, true), notes: note("Detalle") },
  },
  recurring_forecasts: { title: "Previsión de facturación", read: "recurring", write: "forecast", columns: ["contract_id", "period_start", "amount", "currency"], fields: { contract_id: ref("Contrato", "recurring_contracts", true), period_start: date("Período", true), amount: num("Importe", undefined, true), currency } },
  support_tickets: {
    title: "Soporte e incidencias", read: "recurring", write: "recurring", filter: "status", columns: ["subject", "company_id", "project_id", "priority", "status", "created_at"],
    fields: { company_id: ref("Cliente", "companies", true), project_id: ref("Proyecto", "projects"), subject: str("Asunto", true), description: note("Descripción"), priority: opt("Prioridad", { low: "Baja", normal: "Normal", high: "Alta", urgent: "Urgente" }), status: opt("Estado", { open: "Abierto", in_progress: "En curso", waiting: "En espera", resolved: "Resuelto", closed: "Cerrado" }) },
  },
  people: {
    title: "Personas",
    read: "directory",
    write: "admin",
    filter: "kind",
    columns: ["name", "kind", "email", "specialties", "manager_id"],
    fields: {
      name: str("Nombre", true),
      kind: opt("Vínculo", {
        employee: "Empleado",
        consultant: "Consultor",
        sales: "Comercial",
        freelancer: "Freelancer",
        technology: "Colaborador tecnológico",
      }),
      email,
      phone: str("Teléfono"),
      profile: note("Perfil profesional"),
      professional_roles: str("Roles profesionales"),
      skills: str("Habilidades"),
      specialties: str("Especialidades"),
      weekly_hours: num("Horas semanales", 168),
      availability: note("Disponibilidad semanal por día"),
      country: str("País"),
      timezone: {
        ...str("Zona horaria IANA"),
        schema: nullable(
          z
            .string()
            .refine((zone) => {
              try {
                new Intl.DateTimeFormat("es", { timeZone: zone });
                return true;
              } catch {
                return false;
              }
            })
            .nullable(),
          null,
        ),
      },
      manager_id: ref("Responsable directo", "people"),
    },
  },
  person_compensation: {
    title: "Remuneraciones",
    read: "finance",
    write: "finance",
    columns: ["person_id", "rate", "currency", "basis", "terms"],
    fields: {
      person_id: ref("Persona", "people", true),
      rate: num("Tarifa", undefined, true),
      currency,
      basis: opt("Unidad", {
        hour: "Hora",
        project: "Proyecto",
        deliverable: "Entregable",
        month: "Mes",
      }),
      terms: note("Condiciones económicas"),
    },
  },
  teams: {
    title: "Equipos",
    read: "directory",
    write: "admin",
    columns: ["name", "lead_id", "purpose"],
    fields: {
      name: str("Nombre", true),
      purpose: note("Propósito"),
      lead_id: ref("Líder", "people"),
    },
  },
  team_members: {
    title: "Integrantes",
    read: "directory",
    write: "admin",
    columns: ["team_id", "person_id", "function"],
    fields: {
      team_id: ref("Equipo", "teams", true),
      person_id: ref("Persona", "people", true),
      function: str("Función"),
    },
  },
  companies: {
    title: "Empresas",
    read: "commercial_read",
    write: "commercial",
    columns: ["name", "sector", "size", "sales_owner_id", "account_owner_id"],
    filter: "size",
    fields: {
      name: str("Nombre", true),
      sector: str("Sector"),
      size: opt("Tamaño", {
        unknown: "Sin clasificar",
        small: "Pequeña",
        medium: "Mediana",
        large: "Grande",
      }),
      needs: note("Necesidades"),
      website: {
        ...str("Sitio web", false, "url", 500),
        schema: nullable(
          z
            .url({ protocol: /^https?$/ })
            .max(500)
            .nullable(),
          null,
        ),
      },
      sales_owner_id: ref("Responsable comercial", "people"),
      account_owner_id: ref("Responsable de cuenta", "people"),
    },
  },
  contacts: {
    title: "Contactos",
    read: "commercial_read",
    write: "commercial",
    columns: ["name", "company_id", "title", "email", "phone"],
    fields: {
      company_id: ref("Empresa", "companies", true),
      name: str("Nombre", true),
      email,
      phone: str("Teléfono"),
      title: str("Cargo"),
      notes: note("Notas"),
    },
  },
  opportunities: {
    title: "Oportunidades",
    read: "commercial_read",
    write: "commercial",
    filter: "stage",
    columns: [
      "name",
      "company_id",
      "stage",
      "estimated_value",
      "currency",
      "owner_id",
      "close_date",
    ],
    fields: {
      name: str("Nombre", true),
      company_id: ref("Empresa", "companies", true),
      contact_id: ref("Contacto", "contacts"),
      stage: opt("Etapa", stages),
      estimated_value: num("Valor estimado"),
      currency,
      probability: num("Probabilidad %", 100, true, true),
      offer_id: ref("Servicio u oferta", "offers"),
      owner_id: ref("Responsable", "people"),
      source: str("Origen"),
      next_action: str("Próxima acción"),
      close_date: date("Fecha de cierre"),
      expected_impact: note("Impacto empresarial esperado"),
    },
  },
  interactions: {
    title: "Interacciones",
    read: "commercial_read",
    write: "commercial",
    sort: "occurred_at",
    filter: "kind",
    columns: ["subject", "company_id", "kind", "occurred_at", "notes"],
    fields: {
      subject: str("Asunto", true),
      company_id: ref("Empresa", "companies", true),
      contact_id: ref("Contacto", "contacts"),
      opportunity_id: ref("Oportunidad", "opportunities"),
      kind: opt("Canal", {
        call: "Llamada",
        email: "Correo",
        meeting: "Reunión",
        note: "Nota",
      }),
      occurred_at: when("Fecha"),
      notes: note("Detalle"),
    },
  },
  reminders: {
    title: "Recordatorios",
    read: "commercial_read",
    write: "commercial",
    sort: "due_at",
    filter: "status",
    columns: ["subject", "company_id", "owner_id", "due_at", "status"],
    fields: {
      subject: str("Asunto", true),
      company_id: ref("Empresa", "companies", true),
      opportunity_id: ref("Oportunidad", "opportunities"),
      owner_id: ref("Responsable", "people"),
      due_at: when("Vencimiento"),
      status: opt("Estado", { open: "Pendiente", done: "Hecho" }),
    },
  },
  sales_participants: {
    title: "Participantes",
    read: "commercial_read",
    write: "commercial",
    filter: "collaboration",
    columns: ["opportunity_id", "person_id", "collaboration", "notes"],
    fields: {
      opportunity_id: ref("Oportunidad", "opportunities", true),
      person_id: ref("Persona", "people", true),
      collaboration: opt("Colaboración", collaboration),
      notes: note("Detalle de la atribución"),
    },
  },
  sales_goals: {
    title: "Objetivos",
    read: "commercial_read",
    write: "commercial",
    columns: ["name", "person_id", "period_start", "period_end", "target_wins"],
    fields: {
      name: str("Objetivo", true),
      person_id: ref("Persona", "people", true),
      period_start: date("Inicio", true),
      period_end: date("Fin", true),
      target_wins: num("Cierres ganados", 100000, true, true, 1),
    },
  },
  sales_agreements: {
    title: "Acuerdos de comisión",
    read: "finance",
    write: "finance",
    filter: "status",
    columns: [
      "participant_id",
      "percentage",
      "agreement_reference",
      "status",
      "approved_at",
    ],
    fields: {
      participant_id: ref("Participante", "sales_participants", true),
      percentage: num("Porcentaje acordado %", 100, true),
      agreement_reference: str("Referencia del acuerdo", true, "text", 300),
      status: opt("Estado", { draft: "Borrador", approved: "Aprobado" }),
    },
  },
  offers: {
    title: "Ofertas",
    read: "directory",
    write: "catalog",
    filter: "category",
    columns: [
      "name",
      "category",
      "indicative_price",
      "currency",
      "billing_model",
      "supplier",
    ],
    fields: {
      name: str("Nombre", true),
      category: opt("Categoría", {
        consulting: "Consultoría",
        automation: "Automatización",
        data: "Data",
        bi: "BI",
        ai: "IA",
        industry4: "Industria 4.0",
        custom: "Software personalizado",
        own: "Producto propio",
        third_party: "Producto de terceros",
        support: "Soporte",
      }),
      indicative_price: num("Precio orientativo"),
      currency,
      owner_id: ref("Responsable", "people"),
      supplier: str("Proveedor"),
      billing_model: opt("Facturación", {
        fixed: "Fijo",
        hourly: "Horas",
        license: "Licencia",
        subscription: "Suscripción",
        commission: "Comisión",
      }),
      documentation: note("Documentación comercial"),
      pitch: note("Argumentario"),
      discovery_questions: note("Preguntas de diagnóstico"),
    },
  },
  offer_economics: {
    title: "Coste y margen",
    read: "finance",
    write: "finance",
    columns: ["offer_id", "estimated_cost", "target_margin"],
    fields: {
      offer_id: ref("Oferta", "offers", true),
      estimated_cost: num("Coste estimado en moneda de la oferta"),
      target_margin: num("Margen objetivo %", 100),
    },
  },
};
export const immutable: Partial<Record<Resource, string[]>> = {
  sales_participants: ["opportunity_id", "person_id", "collaboration"],
  sales_agreements: ["participant_id"],
};
export const modules = {
  People: ["people", "person_compensation"],
  Teams: ["teams", "team_members"],
  CRM: ["opportunities", "companies", "contacts", "interactions", "reminders"],
  Sales: ["sales_participants", "sales_goals", "sales_agreements"],
  Catalog: ["offers", "offer_economics"],
  Partners: ["partners", "partner_terms", "partner_products"],
  Recurring: ["recurring_contracts", "recurring_usage", "recurring_forecasts", "support_tickets"],
} satisfies Record<string, Resource[]>;
export type BusinessModule = keyof typeof modules;

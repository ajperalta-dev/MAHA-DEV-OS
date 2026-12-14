import { z } from "zod";
type Input = {
  label: string;
  type?: string;
  source?: string;
  options?: Record<string, string>;
  schema: z.ZodType;
};
const text = (label: string, required = true): Input => ({
  label,
  schema: required ? z.string().trim().min(1).max(500) : z.string().max(1000),
});
const date = (label: string): Input => ({
  label,
  type: "date",
  schema: z.iso.date(),
});
const ref = (label: string, source: string, required = true): Input => ({
  label,
  source,
  schema: required ? z.uuid() : z.union([z.uuid(), z.literal("")]),
});
const money = (label: string, required = true, scale = 2): Input => ({
  label,
  type: "text",
  schema: z
    .string()
    .regex(new RegExp("^(0|[1-9][0-9]{0,11})(\\.[0-9]{1," + scale + "})?$"))
    .or(required ? z.never() : z.literal("")),
});
const option = (label: string, options: Record<string, string>): Input => ({
  label,
  options,
  schema: z.string().refine((v) => Object.hasOwn(options, v)),
});
const currency = option("Moneda", { EUR: "EUR", USD: "USD", ARS: "ARS" });
const project = ref("Proyecto", "projects", false);
const person = ref("Beneficiario", "people", false);
const category = option("Categoría", {
  development: "Desarrollo",
  consulting: "Consultoría",
  management: "Project Management",
  founder_professional: "Remuneración profesional del fundador",
  commission: "Comisión",
  license: "Licencias",
  supplier: "Proveedor",
  overhead: "Gastos generales",
  other: "Otro",
});
export const financeForms: Record<
  string,
  { label: string; fields: Record<string, Input> }
> = {
  approve_budget: {
    label: "Aprobar presupuesto del proyecto",
    fields: { id: ref("Proyecto", "projects") },
  },
  invoice: {
    label: "Crear factura",
    fields: {
      company_id: ref("Cliente", "companies"),
      project_id: project,
      reference: text("Referencia única"),
      currency,
      issued_on: date("Emisión"),
      due_on: date("Vencimiento"),
    },
  },
  line: {
    label: "Agregar partida",
    fields: {
      invoice_id: ref("Factura borrador", "fin_invoices"),
      name: text("Partida"),
      quantity: money("Cantidad", true, 4),
      unit_price: money("Precio unitario", true, 4),
      discount: money("Descuento"),
      tax_percent: money("Impuesto %", true, 4),
      pass_through: option("Coste repercutido", { false: "No", true: "Sí" }),
      billing_milestone_id: ref(
        "Hito de facturación",
        "billing_milestones",
        false,
      ),
    },
  },
  issue: {
    label: "Emitir factura",
    fields: { id: ref("Factura", "fin_invoices") },
  },
  reverse_invoice: {
    label: "Revertir factura sin cobros",
    fields: { id: ref("Factura", "fin_invoices") },
  },
  cash: {
    label: "Registrar cobro o pago manual",
    fields: {
      kind: option("Movimiento", {
        receipt: "Cobro confirmado",
        payment: "Pago registrado",
      }),
      company_id: ref("Cliente del cobro", "companies", false),
      project_id: project,
      obligation_id: ref("Obligación para pago", "fin_obligations", false),
      currency,
      amount: money("Importe"),
      occurred_on: date("Fecha"),
      reference: text("Referencia"),
      source_key: text("Identificador único del movimiento"),
    },
  },
  allocate: {
    label: "Aplicar cobro parcial o anticipo",
    fields: {
      receipt_id: ref("Cobro", "fin_cash"),
      invoice_id: ref("Factura", "fin_invoices"),
      amount: money("Importe a aplicar"),
      due_on: date("Vencimiento de comisiones"),
    },
  },
  reverse_cash: {
    label: "Devolución o reversión de movimiento",
    fields: {
      id: ref("Movimiento original", "fin_cash"),
      occurred_on: date("Fecha"),
      reference: text("Motivo y referencia"),
    },
  },
  agreement: {
    label: "Acuerdo económico",
    fields: {
      project_id: ref("Proyecto", "projects"),
      person_id: ref("Beneficiario", "people"),
      sales_agreement_id: ref(
        "Acuerdo Sales aprobado",
        "sales_agreements",
        false,
      ),
      model: option("Modalidad", {
        sales: "Comisión comercial",
        hourly: "Horas aprobadas",
        project: "Proyecto",
        deliverable: "Entregable",
        retainer: "Retainer",
        revenue_share: "Revenue sharing",
      }),
      category: option("Categoría profesional", {
        development: "Desarrollo",
        consulting: "Consultoría",
        management: "Project Management",
        founder_professional: "Remuneración profesional del fundador",
        other: "Otro",
      }),
      currency,
      fixed_amount: money("Importe fijo", false),
      percentage: money("Porcentaje", false, 4),
      delivery_id: ref("Entrega aceptada", "delivery_acceptances", false),
      contract_reference: text("Contrato o acuerdo autorizado"),
    },
  },
  approve_agreement: {
    label: "Aprobar acuerdo",
    fields: { id: ref("Acuerdo", "fin_agreements") },
  },
  generate: {
    label: "Generar obligaciones",
    fields: {
      id: ref("Acuerdo aprobado", "fin_agreements"),
      due_on: date("Vencimiento"),
      period: text("Periodo YYYY-MM para retainer", false),
    },
  },
  obligation: {
    label: "Registrar gasto u obligación estimada",
    fields: {
      project_id: project,
      person_id: person,
      supplier_id: ref("Proveedor", "fin_suppliers", false),
      name: text("Descripción"),
      category,
      currency,
      amount: money("Importe"),
      due_on: date("Vencimiento"),
      source_key: text("Referencia única del gasto"),
    },
  },
  obligation_state: {
    label: "Revisar obligación",
    fields: {
      id: ref("Obligación", "fin_obligations"),
      status: option("Siguiente estado", {
        accrued: "Accrued",
        approved: "Approved",
        payable: "Payable",
        reversed: "Reversed",
      }),
    },
  },
  supplier: {
    label: "Registrar proveedor",
    fields: { name: text("Nombre"), contact: text("Contacto", false) },
  },
  fx: {
    label: "Registrar tipo de cambio",
    fields: {
      from_currency: currency,
      to_currency: currency,
      rate: money("Tipo de cambio explícito", true, 10),
      effective_on: date("Fecha"),
      reference: text("Fuente del tipo de cambio"),
    },
  },
  convert: {
    label: "Registrar conversión",
    fields: {
      fx: ref("Tipo de cambio", "fin_fx"),
      amount: money("Importe"),
      reference: text("Referencia de la conversión"),
    },
  },
  reconcile: {
    label: "Conciliación manual",
    fields: {
      cash_id: ref("Movimiento", "fin_cash"),
      reference: text("Referencia contrastada"),
      notes: text("Notas", false),
    },
  },
};
export function cents(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return (
    BigInt(whole || 0) * 100n +
    BigInt(fraction.padEnd(2, "0").slice(0, 2)) *
      (whole.startsWith("-") ? -1n : 1n)
  );
}
export function formatMoney(value: bigint): string {
  const negative = value < 0n;
  const magnitude = negative ? -value : value;
  return (
    (negative ? "-" : "") +
    String(magnitude / 100n) +
    "." +
    String(magnitude % 100n).padStart(2, "0")
  );
}

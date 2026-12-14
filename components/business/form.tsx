import { mutateBusiness } from "@/app/business-actions";
import {
  definitions,
  immutable,
  type Resource,
  type RecordRow,
  type BusinessModule,
} from "@/lib/business/schema";
import { Button } from "@/components/ui/button";

export type Options = Partial<Record<Resource, Record<string, string>>>;
export type Context = {
  org: string;
  module: BusinessModule;
  resource: Resource;
  company?: string;
  person?: string;
};
export function FieldsHidden({
  context,
  id,
  intent,
}: {
  context: Context;
  id?: string;
  intent: string;
}) {
  return (
    <>
      <input type="hidden" name="org" value={context.org} />
      <input type="hidden" name="module" value={context.module} />
      <input type="hidden" name="resource" value={context.resource} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="context_company" value={context.company} />
      <input type="hidden" name="context_person" value={context.person} />
      <input type="hidden" name="intent" value={intent} />
    </>
  );
}
export function BusinessForm({
  context,
  row,
  options,
  writable,
}: {
  context: Context;
  row?: RecordRow;
  options: Options;
  writable: boolean;
}) {
  const def = definitions[context.resource];
  return (
    <section className="panel p-5">
      <h2 className="mb-4">
        {row ? (writable ? "Editar registro" : "Detalle") : "Nuevo registro"}
      </h2>
      <form action={mutateBusiness} className="grid md:grid-cols-2 gap-4">
        <FieldsHidden context={context} id={row?.id} intent="save" />
        {Object.entries(def.fields).map(([name, field]) => {
          const initial =
            name === "company_id"
              ? context.company
              : name === "person_id"
                ? context.person
                : undefined;
          const value = row?.[name] ?? (!row ? initial : undefined) ?? "";
          const choices = field.reference
            ? options[field.reference]
            : field.options;
          const locked = !!row && !!immutable[context.resource]?.includes(name);
          const common = {
            name,
            required: field.required,
            disabled: !writable || locked,
            className: "control",
          };
          return (
            <label
              key={name}
              className={
                field.type === "textarea"
                  ? "grid gap-1.5 md:col-span-2"
                  : "grid gap-1.5"
              }
            >
              <span>{field.label}</span>
              {choices || field.reference ? (
                <select {...common} defaultValue={value}>
                  <option value="">Elegir…</option>
                  {Object.entries(choices ?? {}).map(([key, label]) => (
                    <option
                      key={key}
                      value={key}
                      disabled={name === "manager_id" && key === row?.id}
                    >
                      {label}
                    </option>
                  ))}
                </select>
              ) : field.type === "textarea" ? (
                <textarea
                  {...common}
                  className="control min-h-24 py-2"
                  maxLength={field.max}
                  defaultValue={value}
                />
              ) : (
                <input
                  {...common}
                  type={field.type === "integer" ? "number" : field.type}
                  maxLength={
                    field.type === "number" || field.type === "integer"
                      ? undefined
                      : field.max
                  }
                  min={field.min}
                  max={
                    field.type === "number" || field.type === "integer"
                      ? field.max
                      : undefined
                  }
                  step={
                    field.type === "integer"
                      ? 1
                      : field.type === "number"
                        ? 0.01
                        : undefined
                  }
                  defaultValue={
                    field.type === "datetime-local" && value
                      ? new Date(value).toISOString().slice(0, 16)
                      : value
                  }
                />
              )}
            </label>
          );
        })}
        {writable && (
          <div>
            <Button type="submit">Guardar</Button>
          </div>
        )}
      </form>
    </section>
  );
}

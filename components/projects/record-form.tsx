import { projectAction } from "@/app/project-actions";
import { Button } from "@/components/ui/button";
import {
  pm,
  fixedOnEdit,
  type PMRow,
  type PMTable,
} from "@/lib/projects/schema";

export type RecordContext = {
  org: string;
  area: "projects" | "tasks";
  table: PMTable;
  project?: string;
  proposal?: string;
  task?: string;
};
export function RecordFields({
  context,
  id,
  intent,
}: {
  context: RecordContext;
  id?: string;
  intent: string;
}) {
  return (
    <>
      {Object.entries({ ...context, id, intent }).map(([key, value]) =>
        value ? (
          <input type="hidden" key={key} name={key} value={value} />
        ) : null,
      )}
    </>
  );
}
export function RecordForm({
  context,
  row,
  choices,
  defaults,
  writable,
}: {
  context: RecordContext;
  row?: PMRow;
  choices: Record<string, PMRow[]>;
  defaults: Record<string, string | undefined>;
  writable: boolean;
}) {
  const fields = pm[context.table].fields;
  return (
    <section className="panel p-5">
      <h2 className="mb-4">
        {row ? (writable ? "Editar registro" : "Detalle") : "Nuevo registro"}
      </h2>
      <form action={projectAction} className="grid gap-4 md:grid-cols-2">
        <RecordFields context={context} id={row?.id} intent="save" />
        {Object.entries(fields).map(([key, input]) => {
          const value = String(
            row?.[key] ?? (row ? "" : (defaults[key] ?? input.initial ?? "")),
          );
          const options = input.source
            ? Object.fromEntries(
                (choices[input.source] ?? []).map((r) => [
                  r.id,
                  String(r.name ?? r.id),
                ]),
              )
            : input.options;
          const locked = !!row && !!fixedOnEdit[context.table]?.includes(key);
          const attrs = {
            name: key,
            disabled: !writable || locked,
            required: input.required,
            className: "control",
          };
          return (
            <label
              key={key}
              className={
                "grid gap-1.5 " +
                (input.type === "textarea" ? "md:col-span-2" : "")
              }
            >
              {input.label}
              {options ? (
                <select {...attrs} defaultValue={value}>
                  <option value="">Elegir…</option>
                  {Object.entries(options).map(([key, value]) => (
                    <option value={key} key={key}>
                      {value}
                    </option>
                  ))}
                  {value && !Object.hasOwn(options, value) && (
                    <option value={value}>Registro vinculado</option>
                  )}
                </select>
              ) : input.type === "textarea" ? (
                <textarea
                  {...attrs}
                  className="control min-h-24 py-2"
                  maxLength={input.max}
                  defaultValue={value}
                />
              ) : (
                <input
                  {...attrs}
                  type={input.type === "integer" ? "number" : input.type}
                  min={input.min}
                  max={
                    ["number", "integer"].includes(input.type ?? "")
                      ? input.max
                      : undefined
                  }
                  maxLength={
                    ["number", "integer"].includes(input.type ?? "")
                      ? undefined
                      : input.max
                  }
                  step={
                    input.type === "integer"
                      ? 1
                      : input.type === "number"
                        ? 0.01
                        : undefined
                  }
                  defaultValue={value}
                />
              )}
            </label>
          );
        })}
        {context.table === "proposal_documents" && !row && (
          <label className="grid gap-1.5 md:col-span-2">
            Archivo de hasta 2 MiB
            <input
              name="attachment"
              type="file"
              required
              className="control py-2"
            />
          </label>
        )}
        {writable && (
          <div>
            <Button type="submit">Guardar</Button>
          </div>
        )}
      </form>
    </section>
  );
}

import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Table } from "@/components/ui/shared";
import { saveKnowledge } from "@/app/knowledge-actions";
import type { workspace } from "@/lib/auth";

type DB = Awaited<ReturnType<typeof workspace>>["db"];
type Version = {
  id: string;
  document_id: string;
  version: number;
  title: string;
  category: string;
  tags: string[];
  content: string;
  summary: string | null;
  created_at: string;
  author_id: string;
};
type Query = {
  org?: string;
  q?: string;
  category?: string;
  templates?: string;
  doc?: string;
  kv?: string;
  notice?: string;
};
const categories: Record<string, string> = {
  methodology: "Metodología",
  sales_playbook: "Playbook comercial",
  procedure: "Procedimiento",
  technical_standard: "Estándar técnico",
  lesson: "Lección aprendida",
  proposal_template: "Plantilla de propuesta",
  project_template: "Plantilla de proyecto",
  task_template: "Plantilla de tarea",
  other: "Otro",
};
const roles = [
  "Owner",
  "Administrator",
  "Account Manager",
  "Sales Partner",
  "Project Manager",
  "Team Lead",
];
export default async function Knowledge({
  db,
  org,
  query,
}: {
  db: DB;
  org: { id: string; name: string; roles: string[] };
  query: Query;
}) {
  const canRead = org.roles.some((r) =>
    [...roles, "Consultant", "Collaborator", "Finance Manager"].includes(r),
  );
  if (!canRead) notFound();
  const canWrite = org.roles.some((r) => roles.includes(r));
  const category =
    query.category && Object.hasOwn(categories, query.category)
      ? query.category
      : null;
  const templates = query.templates === "1";
  const search = (
    await db.rpc("knowledge_search", {
      o: org.id,
      query: query.q?.trim().slice(0, 200) ?? "",
      category_filter: category,
      templates,
    })
  ).data as Array<Omit<Version, "content" | "document_id">> | null;
  const documentId = query.doc;
  const [docResult, versionsResult] = documentId
    ? await Promise.all([
        db
          .from("knowledge_documents")
          .select("id,current_version")
          .eq("org_id", org.id)
          .eq("id", documentId)
          .maybeSingle(),
        db
          .from("knowledge_versions")
          .select(
            "id,document_id,version,title,category,tags,content,summary,created_at,author_id",
          )
          .eq("org_id", org.id)
          .eq("document_id", documentId)
          .order("version", { ascending: false })
          .limit(30),
      ])
    : [null, null];
  if (
    documentId &&
    (!docResult?.data || docResult.error || versionsResult?.error)
  )
    notFound();
  const current = docResult?.data?.current_version ?? 0;
  const versions = (versionsResult?.data ?? []) as Version[];
  const selectedVersion = Number(query.kv) || current;
  const selected = versions.find((v) => v.version === selectedVersion);
  const editing = selected?.version === current;
  const formId = selected?.document_id ?? randomUUID();
  const notice = {
    saved: "Documento guardado como una versión nueva.",
    conflict: "El documento cambió en otra sesión. Recargá antes de editar.",
    invalid: "Revisá el formato y el tamaño del documento.",
    failed: "No se pudo guardar. Verificá el permiso y la organización.",
  }[query.notice ?? ""];
  const href = (next: Record<string, string | undefined>) => {
    const params = new URLSearchParams({ org: org.id });
    for (const [key, value] of Object.entries({
      q: query.q,
      category: category ?? undefined,
      templates: templates ? "1" : undefined,
      ...next,
    }))
      if (value) params.set(key, value);
    return "/app/knowledge?" + params;
  };
  return (
    <div className="grid gap-5">
      <div className="heading">
        <div>
          <h1>Knowledge Base</h1>
          <p>{org.name} · documentación privada y versionada</p>
        </div>
        {canWrite && (
          <Link
            className="blueLink"
            href={href({ doc: undefined, kv: undefined })}
          >
            Nuevo documento →
          </Link>
        )}
      </div>
      {notice && (
        <p className="panel p-3" role="status">
          {notice}
        </p>
      )}
      <form
        method="get"
        action="/app/knowledge"
        className="panel p-4 flex flex-wrap items-end gap-3"
      >
        <input type="hidden" name="org" value={org.id} />
        <label className="grid gap-1">
          Buscar
          <input
            className="control"
            type="search"
            name="q"
            maxLength={200}
            defaultValue={query.q}
          />
        </label>
        <label className="grid gap-1">
          Categoría
          <select
            name="category"
            className="control"
            defaultValue={category ?? ""}
          >
            <option value="">Todas</option>
            {Object.entries(categories).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="templates"
            value="1"
            defaultChecked={templates}
          />{" "}
          Solo plantillas
        </label>
        <Button variant="outline">Filtrar</Button>
      </form>
      {documentId && selected && (
        <section className="panel p-5 grid gap-4">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2>{selected.title}</h2>
              <p>
                {categories[selected.category]} · v{selected.version} ·{" "}
                {selected.tags.join(", ")}
              </p>
            </div>
            <Link
              className="blueLink"
              href={href({ doc: undefined, kv: undefined })}
            >
              Volver a Knowledge
            </Link>
          </div>
          <div
            className="flex flex-wrap gap-2"
            aria-label="Historial de versiones"
          >
            {versions.map((v) => (
              <Link
                className={
                  v.version === selected.version
                    ? "blueLink"
                    : "text-[var(--muted)]"
                }
                key={v.id}
                href={href({
                  doc: selected.document_id,
                  kv: String(v.version),
                })}
              >
                v{v.version}
              </Link>
            ))}
          </div>
          {canWrite && editing ? (
            <form action={saveKnowledge} className="grid gap-3">
              <input type="hidden" name="org" value={org.id} />
              <input type="hidden" name="id" value={formId} />
              <input type="hidden" name="expected" value={current} />
              <label className="grid gap-1">
                Título
                <input
                  className="control"
                  name="title"
                  required
                  maxLength={180}
                  defaultValue={selected.title}
                />
              </label>
              <label className="grid gap-1">
                Categoría
                <select
                  className="control"
                  name="category"
                  defaultValue={selected.category}
                >
                  {Object.entries(categories).map(([id, label]) => (
                    <option value={id} key={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1">
                Etiquetas
                <input
                  className="control"
                  name="tags"
                  maxLength={500}
                  defaultValue={selected.tags.join(", ")}
                />
              </label>
              <label className="grid gap-1">
                Resumen
                <input
                  className="control"
                  name="summary"
                  maxLength={1000}
                  defaultValue={selected.summary ?? ""}
                />
              </label>
              <label className="grid gap-1">
                Contenido privado
                <textarea
                  className="control min-h-72 font-mono"
                  name="content"
                  required
                  maxLength={250000}
                  defaultValue={selected.content}
                />
              </label>
              <Button>Guardar versión</Button>
            </form>
          ) : (
            <article className="panel p-4">
              <p className="mb-3 text-sm text-[var(--muted)]">
                {selected.summary}
              </p>
              <pre className="whitespace-pre-wrap break-words font-sans">
                {selected.content}
              </pre>
            </article>
          )}
        </section>
      )}
      {!documentId && canWrite && (
        <section className="panel p-5">
          <h2 className="mb-3">Nueva documentación</h2>
          <form action={saveKnowledge} className="grid gap-3">
            <input type="hidden" name="org" value={org.id} />
            <input type="hidden" name="id" value={randomUUID()} />
            <input type="hidden" name="expected" value="0" />
            <label className="grid gap-1">
              Título
              <input
                className="control"
                name="title"
                required
                maxLength={180}
              />
            </label>
            <label className="grid gap-1">
              Categoría
              <select
                className="control"
                name="category"
                defaultValue="procedure"
              >
                {Object.entries(categories).map(([id, label]) => (
                  <option value={id} key={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Etiquetas
              <input
                className="control"
                name="tags"
                maxLength={500}
                placeholder="onboarding, delivery"
              />
            </label>
            <label className="grid gap-1">
              Resumen
              <input className="control" name="summary" maxLength={1000} />
            </label>
            <label className="grid gap-1">
              Contenido privado
              <textarea
                className="control min-h-56 font-mono"
                name="content"
                required
                maxLength={250000}
              />
            </label>
            <Button>Guardar documento</Button>
          </form>
        </section>
      )}
      <section className="panel overflow-hidden">
        <h2 className="p-5">{templates ? "Plantillas" : "Documentos"}</h2>
        <Table
          heads={["Título", "Categoría", "Etiquetas", "Versión", "Actualizado"]}
        >
          {(search ?? []).map((row) => (
            <tr key={row.id}>
              <td>
                <Link
                  className="blueLink"
                  href={href({ doc: row.id, kv: undefined })}
                >
                  {row.title}
                </Link>
              </td>
              <td>{categories[row.category] ?? row.category}</td>
              <td>{row.tags.join(", ")}</td>
              <td>v{row.version}</td>
              <td>{new Date(row.created_at).toLocaleDateString("es-AR")}</td>
            </tr>
          ))}
        </Table>
        {!search?.length && <p className="px-5 pb-5">Sin documentos.</p>}
      </section>
    </div>
  );
}

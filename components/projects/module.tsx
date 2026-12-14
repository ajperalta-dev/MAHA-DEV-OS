import Link from "next/link";
import { notFound } from "next/navigation";
import { workspace } from "@/lib/auth";
import { projectAction } from "@/app/project-actions";
import { Button } from "@/components/ui/button";
import { Table, Badge } from "@/components/ui/shared";
import {
  pm,
  commercialTabs,
  projectTabs,
  taskTabs,
  scopedProject,
  scopedProposal,
  scopedTask,
  proposalStates,
  transitions,
  projectStates,
  taskStates,
  uuid,
  type PMTable,
  type PMRow,
} from "@/lib/projects/schema";
import { RecordFields, RecordForm, type RecordContext } from "./record-form";
import { TaskBoard } from "./board";
import { Portfolio, Timeline, TaskCalendar, health, progress } from "./views";

export type ProjectQuery = {
  section?: string;
  project?: string;
  proposal?: string;
  task?: string;
  editPM?: string;
  opportunity?: string;
  pmNotice?: string;
  mode?: string;
  qPM?: string;
  stagePM?: string;
  assignee?: string;
  team?: string;
  month?: string;
  overdue?: string;
};
const notices: Record<string, string> = {
  saved: "Cambios guardados.",
  deleted: "Registro eliminado.",
  denied: "Tu rol no permite esta operación.",
  invalid: "Revisá los campos obligatorios y su formato.",
  cycle: "La relación formaría un ciclo.",
  conflict: "El estado ya cambió. Volvé a intentar.",
  duplicate: "Ya existe un registro con esos datos.",
  related: "Revisá los registros relacionados.",
  failed: "No se pudo guardar el registro.",
  delete_failed: "No se pudo eliminar. Revisá permisos y registros vinculados.",
  transition_failed:
    "Revisá la transición, vigencia, partidas y que los hitos de cobro sumen 100%.",
  proposal_failed:
    "No se pudo procesar. Para convertir, la propuesta debe estar aceptada y tu rol debe permitir crear proyectos.",
  template_failed:
    "La plantilla requiere una propuesta editable y un plan de cobro vacío.",
  file: "Seleccioná un archivo de hasta 2 MiB.",
};
const titles: Record<string, string> = {
  status: "Estado",
  project_id: "Proyecto",
  file_name: "Archivo",
  created_at: "Fecha UTC",
};
const activityNames: Record<string, string> = {
  projects: "Proyecto",
  project_phases: "Fase",
  project_milestones: "Hito",
  deliverables: "Entregable",
  project_risks: "Riesgo",
  project_participants: "Participante",
  tasks: "Tarea",
  task_comments: "Comentario",
  task_checklist: "Checklist",
  task_dependencies: "Dependencia",
  task_participants: "Participante de tarea",
};
const events: Record<string, string> = {
  INSERT: "Creación",
  UPDATE: "Edición",
  DELETE: "Eliminación",
};

export default async function ProjectModule({
  area,
  org,
  query,
}: {
  area: "projects" | "tasks";
  org: string;
  query: ProjectQuery;
}) {
  const context = await workspace(org);
  const { db, user, finance } = context;
  const allows = async (capability: string, p: string | null = null) => {
    const result = await db.rpc("project_permission", {
      o: org,
      p,
      capability,
    });
    if (result.error)
      throw new Error("No se pudieron consultar los permisos de proyectos");
    return result.data === true;
  };
  const [commercial, create] = await Promise.all([
    allows("proposal"),
    allows("create"),
  ]);
  const params = {
    project: query.project,
    proposal: query.proposal,
    task: query.task,
    opportunity: query.opportunity,
  };
  for (const id of Object.values(params))
    if (id && !uuid.safeParse(id).success) notFound();
  const { project, proposal, task, opportunity } = params;
  const tabs =
    area === "tasks"
      ? taskTabs
      : [...projectTabs, ...(commercial ? commercialTabs : [])];
  const defaultTable = area === "tasks" ? "tasks" : "projects";
  const table = tabs.find((t) => t === query.section) ?? defaultTable;
  const selling = commercialTabs.includes(table);
  const base = "/app/" + area;
  const link = (
    changes: Record<string, string | undefined> = {},
    target = base,
  ) => {
    return (
      target +
      "?" +
      new URLSearchParams(
        Object.entries({
          org,
          section: table,
          project,
          proposal,
          task,
          opportunity,
          mode: query.mode,
          qPM: query.qPM,
          stagePM: query.stagePM,
          assignee: query.assignee,
          team: query.team,
          month: query.month,
          overdue: query.overdue,
          ...changes,
        }).filter((pair): pair is [string, string] => !!pair[1]),
      )
    );
  };
  const memo = new Map<string, Promise<PMRow[]>>();
  const read = (name: string, target?: string, key?: string) => {
    const cacheKey = [name, target, key].join(":");
    if (!memo.has(cacheKey))
      memo.set(
        cacheKey,
        (async () => {
          const rows: PMRow[] = [];
          for (let start = 0; ; start += 500) {
            let request = db
              .from(name)
              .select(
                name === "proposal_documents"
                  ? "id,org_id,proposal_id,name,kind,file_name"
                  : "*",
              )
              .eq("org_id", org)
              .order("id")
              .range(start, start + 499);
            if (target && key) request = request.eq(key, target);
            const result = await request;
            if (result.error) throw new Error("No se pudo cargar " + name);
            const batch = result.data as unknown as PMRow[];
            rows.push(...batch);
            if (batch.length < 500) return rows;
          }
        })(),
      );
    return memo.get(cacheKey)!;
  };
  const definition = pm[table];
  const projectScope = scopedProject.includes(table);
  const proposalScope = scopedProposal.includes(table);
  const taskScope = scopedTask.includes(table);
  const missingScope =
    (projectScope && !project && table !== "tasks") ||
    (proposalScope && !proposal) ||
    (taskScope && !task) ||
    (table === "project_budgets" && !project);
  const [projects, manage, work, selectedProposal, selectedTask] =
    await Promise.all([
      read("projects"),
      project ? allows("manage", project) : false,
      project ? allows("work", project) : false,
      proposal && commercial
        ? read("proposals", proposal, "id").then((r) => r[0])
        : undefined,
      task && project
        ? read("tasks", project, "project_id").then((r) =>
            r.find((t) => t.id === task),
          )
        : undefined,
    ]);
  const selectedProject = projects.find((p) => p.id === project);
  if (
    (project && !selectedProject) ||
    (proposal && commercial && !selectedProposal) ||
    (task && project && !selectedTask)
  )
    notFound();
  const proposalEditable =
    selectedProposal &&
    ["draft", "review"].includes(String(selectedProposal.status));
  const writable =
    !missingScope &&
    (selling
      ? commercial &&
        (!proposalScope || table === "scope_changes" || !!proposalEditable)
      : table === "projects"
        ? Boolean(project ? manage : create)
        : table === "project_budgets"
          ? manage || finance
          : area === "tasks"
            ? work
            : manage);
  const editId =
    query.editPM && query.editPM !== "new"
      ? uuid.safeParse(query.editPM)
      : undefined;
  if (editId && !editId.success) notFound();
  async function tableRows() {
    if (missingScope) return [];
    if (table === "project_budgets") return read(table, project, "id");
    if (proposalScope) return read(table, proposal, "proposal_id");
    if (taskScope)
      return (await read(table, project, "project_id")).filter(
        (r) => r.task_id === task,
      );
    if (projectScope) return read(table, project, "project_id");
    if (table === "projects" && project)
      return projects.filter((p) => p.id === project);
    if ((table === "discoveries" || table === "proposals") && opportunity)
      return read(table, opportunity, "opportunity_id");
    return read(table);
  }
  const refs = new Set(
    Object.values(definition.fields).flatMap((f) =>
      f.source ? [f.source] : [],
    ),
  );
  if (area === "tasks" || !selling) {
    refs.add("people");
    refs.add("teams");
    refs.add("companies");
  }
  const [
    rows,
    entries,
    allTasks,
    milestones,
    risks,
    phases,
    activity,
    myPeople,
    participants,
    snapshots,
  ] = await Promise.all([
    tableRows(),
    Promise.all(
      [...refs].map(
        async (ref) =>
          [
            ref,
            await read(
              ref,
              ["tasks", "project_phases"].includes(ref) ? project : undefined,
              "project_id",
            ),
          ] as const,
      ),
    ),
    !selling ? read("tasks", project, "project_id") : [],
    !selling && area === "projects"
      ? read("project_milestones", project, "project_id")
      : [],
    area === "projects" && !selling
      ? read("project_risks", project, "project_id")
      : [],
    area === "projects" && !selling && query.mode === "timeline"
      ? read("project_phases", project, "project_id")
      : [],
    project && work && query.mode !== "timeline" && !selling
      ? read("project_activity", project, "project_id")
      : [],
    area === "tasks" && query.mode === "mine"
      ? Promise.resolve(db.rpc("my_project_people", { o: org })).then((r) => {
          if (r.error) throw new Error("No se pudo consultar Mi perfil");
          return (r.data ?? []) as string[];
        })
      : ([] as string[]),
    area === "tasks" && query.mode === "mine"
      ? read("task_participants", project, "project_id")
      : [],
    selectedProposal?.status === "accepted"
      ? read("proposal_snapshots", proposal, "id")
      : [],
  ]);
  const choices: Record<string, PMRow[]> = {
    ...Object.fromEntries(entries),
    projects,
  };
  const label = (row: PMRow, key: string) => {
    const val = row[key];
    if (val === null || val === undefined || val === "") return "—";
    const field = definition.fields[key];
    const linked = key === "project_id" ? "projects" : field?.source;
    if (linked)
      return String(
        choices[linked]?.find((i) => i.id === val)?.name ?? "Vinculado",
      );
    if (key === "status" && table === "proposals")
      return proposalStates[val as keyof typeof proposalStates] ?? String(val);
    if (key === "created_at")
      return new Date(String(val)).toISOString().slice(0, 16).replace("T", " ");
    return field?.options?.[String(val)] ?? String(val);
  };
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const mode = query.mode ?? "table";
  const month = /^20\d\d-(0[1-9]|1[0-2])$/.test(query.month ?? "")
    ? query.month!
    : today.slice(0, 7);
  const q = query.qPM?.trim().toLocaleLowerCase("es");
  const matches = (r: PMRow) =>
    !q ||
    [...definition.columns, "description", "tags"].some((key) =>
      label(r, key).toLocaleLowerCase("es").includes(q),
    );
  const visible = rows.filter(
    (r) =>
      matches(r) &&
      (!query.stagePM || r.status === query.stagePM) &&
      (table !== "tasks" ||
        ((!query.assignee || r.assignee_id === query.assignee) &&
          (!query.team ||
            projects.some(
              (p) => p.id === r.project_id && p.team_id === query.team,
            )) &&
          (!query.overdue ||
            (r.due_date &&
              String(r.due_date) < today &&
              r.status !== "done")) &&
          (mode !== "mine" ||
            myPeople.includes(String(r.assignee_id)) ||
            participants.some(
              (p) =>
                p.task_id === r.id && myPeople.includes(String(p.person_id)),
            )))),
  );
  const current =
    query.editPM === "new"
      ? undefined
      : rows.find(
          (r) =>
            r.id ===
            (editId?.data ??
              (table === "tasks"
                ? task
                : table === "projects"
                  ? project
                  : table === "proposals"
                    ? proposal
                    : undefined)),
        );
  const actualWritable =
    writable &&
    (table !== "proposals" ||
      !current ||
      ["draft", "review"].includes(String(current.status))) &&
    (table !== "task_comments" || !current || current.author_id === user.id);
  const formContext: RecordContext = {
    org,
    area,
    table,
    project,
    proposal,
    task,
  };
  const projectUrl = (id: string) =>
    link({
      section: "projects",
      project: id,
      task: undefined,
      mode: undefined,
    });
  const taskUrl = (row: PMRow) =>
    link(
      {
        section: "tasks",
        project: String(row.project_id),
        task: row.id,
        mode: undefined,
      },
      "/app/tasks",
    );
  const permissions =
    table === "tasks" && mode === "board"
      ? await Promise.all(
          [...new Set(visible.map((r) => String(r.project_id)))].map(
            async (id) => [id, await allows("work", id)] as const,
          ),
        )
      : [];
  const canMove = new Map(permissions);
  const sectionLink = (to: PMTable) =>
    link({
      section: to,
      mode: undefined,
      qPM: undefined,
      stagePM: undefined,
      overdue: undefined,
    });
  const stateOptions =
    table === "projects"
      ? projectStates
      : table === "proposals"
        ? proposalStates
        : table === "tasks"
          ? taskStates
          : definition.fields.status?.options;
  const title = selling
    ? String(selectedProposal?.name ?? "Discovery & Proposals")
    : String(
        selectedTask?.name ??
          selectedProject?.name ??
          (area === "tasks" ? "Tasks" : "Project Portfolio"),
      );
  const snapshot = snapshots[0]?.snapshot;
  return (
    <div className="grid gap-5">
      <Link
        className="blueLink"
        href={
          "/app/resources?" +
          new URLSearchParams({
            org,
            ...(project ? { opsProject: project } : {}),
          })
        }
      >
        Capacidad, horas y entregas
      </Link>
      <div className="heading">
        <div>
          <h1>{title}</h1>
          <p>{definition.label}</p>
        </div>
        {writable && !(table === "project_budgets" && rows.length > 0) && (
          <Button asChild>
            <Link href={link({ editPM: "new" })}>Nuevo registro</Link>
          </Button>
        )}
      </div>
      <nav aria-label="Áreas de proyectos" className="flex flex-wrap gap-1">
        <Link
          href={link(
            {
              section: "projects",
              project: undefined,
              task: undefined,
              proposal: undefined,
              opportunity: undefined,
              mode: undefined,
            },
            "/app/projects",
          )}
        >
          Portfolio
        </Link>
        <Link
          href={link(
            {
              section: "tasks",
              task: undefined,
              proposal: undefined,
              opportunity: undefined,
              mode: "table",
            },
            "/app/tasks",
          )}
        >
          Tareas
        </Link>
        {commercial && (
          <Link
            href={link(
              {
                section: "discoveries",
                project: undefined,
                task: undefined,
                proposal: undefined,
                mode: undefined,
              },
              "/app/projects",
            )}
          >
            Discovery & Proposals
          </Link>
        )}
      </nav>
      <nav aria-label="Secciones" className="flex flex-wrap gap-1">
        {(selling
          ? commercialTabs
          : area === "tasks"
            ? task
              ? taskTabs
              : (["tasks"] as PMTable[])
            : project
              ? (manage || finance
                  ? projectTabs
                  : projectTabs.filter((t) => t !== "project_budgets")
                ).filter((t) => t !== "project_risks" || work)
              : (["projects"] as PMTable[])
        ).map((t) => (
          <Link
            key={t}
            aria-current={t === table ? "page" : undefined}
            href={sectionLink(t)}
          >
            {pm[t].label}
          </Link>
        ))}
        {!selling && area === "projects" && (
          <Link
            href={link({ mode: mode === "timeline" ? undefined : "timeline" })}
          >
            Timeline
          </Link>
        )}
      </nav>
      {query.pmNotice && Object.hasOwn(notices, query.pmNotice) && (
        <p className="panel p-3" role="status">
          {notices[query.pmNotice]}
        </p>
      )}
      {selectedProject && area === "projects" && !selling && (
        <section className="panel p-5 grid gap-3">
          <div className="flex gap-3 flex-wrap">
            <Badge>
              {
                projectStates[
                  selectedProject.status as keyof typeof projectStates
                ]
              }
            </Badge>
            <Badge>
              {health(selectedProject, allTasks, milestones, risks, today)}
            </Badge>
            <Badge>Avance · {progress(allTasks, milestones)}%</Badge>
          </div>
          <p>
            {String(selectedProject.objectives ?? "Sin objetivos registrados.")}
          </p>
          <p>
            {String(selectedProject.starts_on ?? "Sin inicio")} →{" "}
            {String(selectedProject.ends_on ?? "Sin fecha de cierre")}
          </p>
          <div className="flex gap-4">
            <Link
              className="blueLink"
              href={link(
                { section: "tasks", task: undefined, mode: "board" },
                "/app/tasks",
              )}
            >
              Tablero del proyecto
            </Link>
            {commercial && selectedProject.source_proposal_id != null && (
              <Link
                className="blueLink"
                href={link({
                  section: "proposals",
                  proposal: String(selectedProject.source_proposal_id),
                  project: undefined,
                })}
              >
                Propuesta de origen
              </Link>
            )}
          </div>
        </section>
      )}
      {selectedProposal && selling && (
        <section className="panel p-5 grid gap-4">
          <div className="flex items-center flex-wrap gap-3">
            <Badge>Versión {String(selectedProposal.version)}</Badge>
            <Badge>
              {
                proposalStates[
                  selectedProposal.status as keyof typeof proposalStates
                ]
              }
            </Badge>
            <Link
              className="blueLink"
              href={link({ section: "proposals", proposal: undefined })}
            >
              Todas las versiones
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {(transitions[String(selectedProposal.status)] ?? []).map(
              (status) => (
                <form key={status} action={projectAction}>
                  <RecordFields
                    context={{ ...formContext, table: "proposals" }}
                    intent="transition"
                    id={selectedProposal.id}
                  />
                  <input type="hidden" name="status" value={status} />
                  <input
                    type="hidden"
                    name="previous"
                    value={String(selectedProposal.status)}
                  />
                  <Button
                    type="submit"
                    variant={status === "accepted" ? "default" : "outline"}
                  >
                    {proposalStates[status as keyof typeof proposalStates]}
                  </Button>
                </form>
              ),
            )}
            {(proposalEditable
              ? ["template", "version"]
              : selectedProposal.status === "accepted" && create
                ? ["version", "convert"]
                : ["version"]
            ).map((cmd) => (
              <form key={cmd} action={projectAction}>
                <RecordFields
                  context={{ ...formContext, table: "proposals" }}
                  intent={cmd}
                />
                <Button type="submit" variant="outline">
                  {
                    {
                      template: "Aplicar 40/30/30",
                      version: "Crear nueva versión",
                      convert: "Convertir en proyecto",
                    }[cmd]
                  }
                </Button>
              </form>
            ))}
          </div>
          {snapshot != null && (
            <details>
              <summary className="cursor-pointer font-medium">
                Snapshot de aceptación · {String(snapshots[0].accepted_at)}
              </summary>
              <pre className="mt-3 p-3 rounded bg-[var(--hover)] overflow-auto max-h-96 text-xs">
                {JSON.stringify(snapshot, null, 2)}
              </pre>
            </details>
          )}
        </section>
      )}
      {area === "tasks" && table === "tasks" && (
        <nav aria-label="Vistas de tareas" className="flex flex-wrap gap-1">
          {Object.entries({
            table: "Tabla",
            board: "Kanban",
            mine: "My Tasks",
            calendar: "Calendario",
          }).map(([id, name]) => (
            <Link
              key={id}
              aria-current={mode === id ? "page" : undefined}
              href={link({ mode: id, task: undefined })}
            >
              {name}
            </Link>
          ))}
        </nav>
      )}
      {!missingScope && (
        <form
          action={base}
          className="panel p-4 flex flex-wrap gap-3 items-end"
        >
          {Object.entries({
            org,
            section: table,
            project,
            proposal,
            task,
            mode,
            month,
            opportunity,
          }).map(([k, v]) =>
            v ? <input type="hidden" key={k} name={k} value={v} /> : null,
          )}
          <label className="grid gap-1">
            Buscar
            <input
              name="qPM"
              className="control"
              type="search"
              maxLength={150}
              defaultValue={query.qPM}
            />
          </label>
          {stateOptions && (
            <label className="grid gap-1">
              Estado
              <select
                name="stagePM"
                className="control"
                defaultValue={query.stagePM ?? ""}
              >
                <option value="">Todos</option>
                {Object.entries(stateOptions).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          )}
          {table === "tasks" && (
            <>
              {Object.entries({
                assignee: ["Responsable", "people"],
                team: ["Equipo", "teams"],
              }).map(([key, [caption, from]]) => (
                <label className="grid gap-1" key={key}>
                  {caption}
                  <select
                    name={key}
                    className="control"
                    defaultValue={
                      (key === "team" ? query.team : query.assignee) ?? ""
                    }
                  >
                    <option value="">Todos</option>
                    {choices[from]?.map((r) => (
                      <option key={r.id} value={r.id}>
                        {String(r.name)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              <label className="flex items-center gap-2 pb-2">
                <input
                  type="checkbox"
                  name="overdue"
                  value="1"
                  defaultChecked={!!query.overdue}
                />
                Vencidas
              </label>
            </>
          )}
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
        </form>
      )}
      {table === "tasks" && (
        <p role="status">
          {
            visible.filter(
              (t) =>
                t.status !== "done" && t.due_date && String(t.due_date) < today,
            ).length
          }{" "}
          tareas vencidas en esta selección.
        </p>
      )}
      {missingScope && (
        <p className="panel p-5">
          Seleccioná{" "}
          {proposalScope
            ? "una propuesta"
            : taskScope
              ? "una tarea"
              : "un proyecto"}{" "}
          para continuar.
        </p>
      )}
      {((query.editPM === "new" && writable) ||
        (current && query.editPM !== "new")) && (
        <div className="grid gap-3">
          <RecordForm
            context={formContext}
            row={query.editPM === "new" ? undefined : current}
            choices={choices}
            defaults={{ opportunity_id: opportunity }}
            writable={query.editPM === "new" ? writable : actualWritable}
          />
          {current && actualWritable && query.editPM !== "new" && (
            <details className="panel p-4">
              <summary>Eliminar registro</summary>
              <form action={projectAction} className="mt-3">
                <RecordFields
                  context={formContext}
                  id={current.id}
                  intent="delete"
                />
                <Button type="submit" variant="outline">
                  Confirmar eliminación
                </Button>
              </form>
            </details>
          )}
        </div>
      )}
      {mode === "timeline" && !selling && area === "projects" ? (
        <Timeline
          projects={selectedProject ? [selectedProject] : projects}
          phases={phases}
          milestones={milestones}
          today={today}
        />
      ) : table === "projects" && !project ? (
        <Portfolio
          projects={visible}
          tasks={allTasks}
          milestones={milestones}
          risks={risks}
          today={today}
          projectUrl={projectUrl}
          label={label}
        />
      ) : table === "tasks" && mode === "board" ? (
        <TaskBoard
          org={org}
          cards={visible.map((row) => ({
            id: row.id,
            project: String(row.project_id),
            name: String(row.name),
            status: String(row.status),
            note: label(row, "project_id") + " · " + label(row, "due_date"),
            writable: canMove.get(String(row.project_id)) === true,
            href: taskUrl(row),
          }))}
        />
      ) : table === "tasks" && mode === "calendar" ? (
        <TaskCalendar
          rows={visible}
          month={month}
          href={taskUrl}
          monthUrl={(next) => link({ month: next })}
        />
      ) : (
        !missingScope && (
          <section className="panel overflow-hidden">
            {visible.length ? (
              <Table
                heads={[
                  ...definition.columns.map(
                    (key) =>
                      definition.fields[key]?.label ?? titles[key] ?? key,
                  ),
                  "Acciones",
                ]}
              >
                {visible.map((row) => (
                  <tr key={row.id}>
                    {definition.columns.map((key) => (
                      <td key={key} className="max-w-64 truncate">
                        {label(row, key)}
                      </td>
                    ))}
                    <td>
                      <div className="flex gap-3 justify-end">
                        {table === "proposal_documents" && (
                          <a
                            href={
                              "/project-documents/" + row.id + "?org=" + org
                            }
                            className="blueLink"
                          >
                            Descargar
                          </a>
                        )}
                        <Link
                          className="blueLink"
                          href={
                            table === "tasks"
                              ? taskUrl(row)
                              : table === "proposals"
                                ? link({ proposal: row.id, editPM: row.id })
                                : table === "projects"
                                  ? projectUrl(row.id)
                                  : link({ editPM: row.id })
                          }
                        >
                          {writable ? "Abrir" : "Ver"}
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="p-5">No hay registros para esta selección.</p>
            )}
          </section>
        )
      )}
      {activity.length > 0 && (
        <section className="panel overflow-hidden">
          <h2 className="p-5">
            Actividad {task ? "de la tarea" : "del proyecto"}
          </h2>
          <Table
            heads={[
              "Fecha UTC",
              "Registro",
              "Acción",
              "Estado",
              "Campos",
              "Autor",
            ]}
          >
            {activity
              .filter((r) => !task || r.task_id === task)
              .sort((a, b) =>
                String(b.happened_at).localeCompare(String(a.happened_at)),
              )
              .slice(0, 40)
              .map((r) => (
                <tr key={r.id}>
                  <td>
                    {String(r.happened_at).slice(0, 16).replace("T", " ")}
                  </td>
                  <td>
                    {activityNames[String(r.entity)] ?? String(r.entity)}{" "}
                    {String(r.subject ?? "")}
                  </td>
                  <td>{events[String(r.event)]}</td>
                  <td>
                    {String(r.before_status ?? "—")} →{" "}
                    {String(r.after_status ?? "—")}
                  </td>
                  <td>
                    {Array.isArray(r.changed_fields)
                      ? r.changed_fields.join(", ")
                      : "—"}
                  </td>
                  <td>
                    {r.actor_id === user.id
                      ? "Yo"
                      : String(r.actor_id ?? "Sistema")}
                  </td>
                </tr>
              ))}
          </Table>
        </section>
      )}
    </div>
  );
}

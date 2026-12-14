"use client";
import { useContext, useState } from "react";
import {
  Wallet,
  FolderKanban,
  UsersRound,
  Target,
  CalendarDays,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  Ellipsis,
  Layers,
  Triangle,
  Hexagon,
  AudioLines,
  Box,
} from "lucide-react";
import { Language } from "./shell";
import { Lines, Donut } from "./ui/charts";
import { Button } from "./ui/button";
import { Filter } from "./ui/filter";
import { Modal } from "./ui/dialog";
import { Table, Badge } from "./ui/shared";
const colors = ["#2463ff", "#78a9ff", "#f6ae36", "#99a3b5"];
const series = [
  13, 19, 17, 24, 22, 29, 35, 30, 27, 33, 38, 35, 41, 49, 47, 39, 36, 41, 44,
  53, 58, 53, 51, 62, 67, 64, 70, 74, 68, 76,
];
const prior = [
  8, 12, 14, 11, 17, 16, 22, 20, 24, 19, 25, 27, 23, 28, 32, 29, 26, 31, 32, 39,
  36, 33, 42, 45, 41, 38, 46, 47, 45, 52,
];
const sparks = [
  series.filter((_, i) => i % 2),
  [9, 9, 14, 12, 15, 13, 19, 18, 21, 17, 19, 23, 24],
  [9, 13, 11, 15, 14, 19, 16, 20, 18, 23, 21, 25],
  [20, 17, 19, 15, 18, 16, 12, 15, 9, 11, 8, 12],
];
const projects = [
  ["Plataforma de e-commerce", "Vértice", 0, 76, "18 dic", Layers, "#7056ed"],
  [
    "Automatización de procesos",
    "Nexus Labs",
    1,
    58,
    "21 dic",
    Triangle,
    "#161b24",
  ],
  ["Dashboard de operaciones", "Orbit", 0, 85, "23 dic", Hexagon, "#2172ff"],
  ["Integración de IA", "Pulse", 2, 40, "28 dic", AudioLines, "#eb792b"],
  ["Portal de clientes", "Kubo", 3, 25, "30 dic", Box, "#118572"],
] as const;
export default function Dashboard() {
  const en = useContext(Language),
    t = (es: string, english: string) => (en ? english : es);
  const [range, period] = useState(0),
    [metric, choose] = useState(0),
    [selected, detail] = useState(-1),
    [filter, select] = useState(0);
  const periods = en
    ? ["Last 30 days", "Last 7 days", "Last 90 days"]
    : ["Últimos 30 días", "Últimos 7 días", "Últimos 90 días"];
  const labels = en
    ? ["Revenue", "Active projects", "Active clients", "Opportunities"]
    : ["Ingresos", "Proyectos activos", "Clientes activos", "Oportunidades"];
  const statuses = en
    ? ["In progress", "In review", "At risk", "Paused"]
    : ["En curso", "En revisión", "En riesgo", "En pausa"];
  const values = [
    ["$128,450", "24", "18", "36"],
    ["$32,800", "12", "9", "11"],
    ["$348,210", "42", "29", "85"],
  ][range];
  const change = [
    ["18.6", "12.5", "8.2", "4.3"],
    ["6.3", "9.1", "3.2", "2.1"],
    ["23.8", "13.2", "9.4", "5.6"],
  ][range];
  const icons = [Wallet, FolderKanban, UsersRound, Target];
  const ticks = [
    ["14 nov", "19 nov", "24 nov", "29 nov", "4 dic", "9 dic", "13 dic"],
    ["7 dic", "8 dic", "9 dic", "10 dic", "11 dic", "12 dic", "13 dic"],
    ["15 sep", "30 sep", "15 oct", "30 oct", "14 nov", "29 nov", "13 dic"],
  ][range].map((x) => (en ? x.replace("dic", "Dec") : x));
  const scale = [1, 0.25, 3][range] * (metric ? 0.5 : 1);
  const transform = (arr: number[]) =>
    (range === 1 ? arr.slice(-7) : arr).map(
      (v, i) =>
        Math.round(
          v * scale * (metric ? 0.7 + 0.25 * Math.sin(i * 2) : 1) * 10,
        ) / 10,
    );
  function download() {
    const csv = [
      ["Demo", periods[range]],
      ...labels.map((l, i) => [l, values[i].replace(",", "")]),
      ...statuses.map((l, i) => [l, String(distribution[i])]),
    ]
      .map((row) => row.join(","))
      .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "maha-demo.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const distribution = [
    [14, 5, 3, 2],
    [7, 2, 2, 1],
    [24, 9, 5, 4],
  ][range];
  const active = selected >= 0 ? projects[selected] : null;
  return (
    <div className="dashboard">
      <div className="heading">
        <div>
          <h1>Overview</h1>
          <p>
            {t("Resumen de actividad", "Activity overview")} ·{" "}
            {t("Datos de demostración", "Demo data")}
          </p>
        </div>
        <div className="flex gap-2.5">
          <Filter
            items={periods}
            value={range}
            onChange={period}
            icon={CalendarDays}
            label="Período"
          />
          <Button onClick={download}>
            <Download />
            {t("Exportar", "Export")}
          </Button>
        </div>
      </div>
      <div className="metrics">
        {labels.map((l, i) => {
          const Icon = icons[i],
            Trend = i === 3 ? ArrowDownRight : ArrowUpRight;
          return (
            <section key={i} className="panel metric">
              <div className="flex items-center gap-2.5">
                <div className="metricIcon">
                  <Icon />
                </div>
                {l}
              </div>
              <b>{values[i]}</b>
              <div className="flex items-center gap-1.5 text-xs">
                <strong
                  style={{ color: i === 3 ? "var(--red)" : "var(--green)" }}
                >
                  <Trend />
                  {change[i]}%
                </strong>
                <span>{t("vs. anterior", "vs. previous")}</span>
              </div>
              <Lines
                data={sparks[i]}
                max={Math.max(...sparks[i])}
                color={i === 3 ? "#f16068" : "var(--blue)"}
              />
            </section>
          );
        })}
      </div>
      <div className="charts">
        <section className="panel graph">
          <div className="panelHead">
            <h2>
              {metric
                ? t("Evolución de costos", "Cost trend")
                : t("Evolución de ingresos", "Revenue trend")}
            </h2>
            <Filter
              items={[labels[0], t("Costos", "Costs")]}
              value={metric}
              onChange={choose}
              label="Métrica"
            />
          </div>
          <div className="key">
            <i />
            {t("Período actual", "Current period")}
            <i />
            {t("Período anterior", "Previous period")}
          </div>
          <Lines
            data={transform(series)}
            previous={transform(prior)}
            labels={ticks}
            max={80 * scale}
          />
        </section>
        <section className="panel breakdown">
          <div className="panelHead">
            <h2>{t("Estado de proyectos", "Project status")}</h2>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Ver estados"
              onClick={() => detail(-2)}
            >
              <ArrowUpRight />
            </Button>
          </div>
          <Donut
            values={distribution}
            labels={statuses}
            colors={colors}
            caption={t("Proyectos", "Projects")}
          />
        </section>
      </div>
      <section className="panel overflow-hidden">
        <div className="panelHead">
          <h2>{t("Proyectos recientes", "Recent projects")}</h2>
          <button className="blueLink" onClick={() => detail(-2)}>
            {t("Ver todos", "View all")}
            <ArrowRight size={15} />
          </button>
        </div>
        <Table
          heads={
            en
              ? ["Project", "Client", "Status", "Progress", "Due date", ""]
              : ["Proyecto", "Cliente", "Estado", "Progreso", "Entrega", ""]
          }
        >
          {projects
            .slice(0, 4)
            .map(([name, client, state, progress, due, Icon, color], i) => (
              <tr key={name}>
                <td>
                  <button onClick={() => detail(i)} className="project">
                    <span style={{ background: color }}>
                      <Icon size={16} />
                    </span>
                    {name}
                  </button>
                </td>
                <td>{client}</td>
                <td>
                  <Badge
                    color={
                      ["var(--green)", "var(--blue)", "#cb820b", "#8892a3"][
                        state
                      ]
                    }
                  >
                    {statuses[state]}
                  </Badge>
                </td>
                <td>
                  <div className="progress">
                    <div>
                      <i style={{ width: progress + "%" }} />
                    </div>
                    {progress}%
                  </div>
                </td>
                <td>{due} 2026</td>
                <td>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={name}
                    onClick={() => detail(i)}
                  >
                    <Ellipsis />
                  </Button>
                </td>
              </tr>
            ))}
        </Table>
      </section>
      <Modal
        open={selected !== -1}
        close={() => detail(-1)}
        title={
          active ? active[0] : t("Proyectos de muestra", "Sample projects")
        }
      >
        {active ? (
          <div className="grid gap-4">
            <p>
              {active[1]} · {statuses[active[2]]}
            </p>
            <p>
              {active[3]}% · {t("Entrega", "Delivery")} {active[4]} 2026
            </p>
          </div>
        ) : (
          <>
            <Filter
              label="Estado"
              items={[t("Todos", "All"), ...statuses]}
              value={filter}
              onChange={select}
            />
            {projects.map(
              ([name, , s], i) =>
                (!filter || filter === s + 1) && (
                  <button
                    key={name}
                    className="flex w-full items-center justify-between border-b py-4"
                    onClick={() => detail(i)}
                  >
                    {name}
                    <ArrowRight size={15} />
                  </button>
                ),
            )}
          </>
        )}
      </Modal>
    </div>
  );
}

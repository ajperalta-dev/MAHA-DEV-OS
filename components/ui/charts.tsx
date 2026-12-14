"use client";
import { useId, useState } from "react";
function curve(values: number[], max: number) {
  const points = values.map((v, i) => [
    (i * 600) / (values.length - 1),
    200 - (195 * v) / max,
  ]);
  return points
    .map(([x, y], i) => {
      if (!i) return "M0 " + y;
      const [a, b] = points[i - 1],
        mid = (a + x) / 2;
      return "C" + mid + " " + b + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
}
export function Lines({
  data,
  previous,
  max,
  labels,
  color = "var(--blue)",
}: {
  data: number[];
  previous?: number[];
  max: number;
  labels?: string[];
  color?: string;
}) {
  const id = useId().replaceAll(":", "");
  const [index, hover] = useState<number | null>(null);
  const path = curve(data, max);
  return (
    <div className={labels ? "plot" : "spark"}>
      {labels &&
        [0, 1, 2, 3, 4].map((n) => (
          <div className="gridline" key={n} style={{ top: n * 25 + "%" }}>
            <span>${(max * (4 - n)) / 4}k</span>
          </div>
        ))}
      <svg
        viewBox="0 0 600 200"
        preserveAspectRatio="none"
        className="relative w-full h-full overflow-visible"
        onMouseLeave={() => hover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          hover(
            Math.max(
              0,
              Math.min(
                data.length - 1,
                Math.round(
                  ((e.clientX - rect.left) / rect.width) * (data.length - 1),
                ),
              ),
            ),
          );
        }}
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor={color} stopOpacity=".22" />
            <stop offset="100%" stopColor={color} stopOpacity=".005" />
          </linearGradient>
        </defs>
        <path d={path + " L600 200H0Z"} fill={"url(#" + id + ")"} />
        {previous && (
          <path
            d={curve(previous, max)}
            fill="none"
            stroke="var(--previous)"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            strokeDasharray="5 5"
          />
        )}
        <path
          d={path}
          fill="none"
          stroke={color}
          strokeWidth={labels ? 2.7 : 1.8}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {labels?.map((label, i) => (
        <span
          className="tick"
          key={i}
          style={{ left: (i * 100) / (labels.length - 1) + "%" }}
        >
          {label}
        </span>
      ))}
      {labels && index !== null && (
        <div
          className="tooltip"
          style={{
            left: (index * 100) / (data.length - 1) + "%",
            top: 100 - (data[index] * 97.5) / max + "%",
          }}
        >
          ${data[index]}k
        </div>
      )}
    </div>
  );
}
export function Donut({
  values,
  colors,
  labels,
  caption,
}: {
  values: number[];
  colors: string[];
  labels: string[];
  caption: string;
}) {
  const total = values.reduce((a, b) => a + b, 0);
  return (
    <div className="distribution">
      <div className="donut">
        <svg viewBox="0 0 120 120">
          {values.map((v, i) => (
            <circle
              key={i}
              r="51"
              cx="60"
              cy="60"
              pathLength="100"
              fill="none"
              stroke={colors[i]}
              strokeWidth="13"
              strokeDasharray={(v / total) * 100 - 0.65 + " 100"}
              strokeDashoffset={
                (-values.slice(0, i).reduce((a, b) => a + b, 0) * 100) / total
              }
              transform="rotate(-90 60 60)"
            />
          ))}
        </svg>
        <div>
          <b>{total}</b>
          {caption}
        </div>
      </div>
      <div className="legend">
        {labels.map((l, i) => (
          <div key={l}>
            <i style={{ background: colors[i] }} />
            {l}
            <strong>{values[i]}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

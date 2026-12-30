"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import type { RubricMetric } from "@/types/assessment";

function getScoreTone(score: number) {
  if (score >= 85) {
    return {
      bar: "bg-emerald-500",
      text: "text-emerald-600 dark:text-emerald-400",
    };
  }
  if (score >= 68) {
    return {
      bar: "bg-[#0284C7] dark:bg-[#06B6D4]",
      text: "text-[#0284C7] dark:text-[#22D3EE]",
    };
  }
  if (score >= 40) {
    return {
      bar: "bg-amber-500",
      text: "text-amber-600 dark:text-amber-400",
    };
  }
  return {
    bar: "bg-rose-500",
    text: "text-rose-600 dark:text-rose-400",
  };
}

const AXES_ORDER: Array<{
  key: RubricMetric["key"];
  shortLabel: string;
  dx: number;
  dy: number;
  labelX: number;
  labelY: number;
  anchor: "middle" | "start" | "end";
}> = [
  { key: "root_cause", shortLabel: "Root Cause", dx: 0, dy: -1, labelX: 120, labelY: 19, anchor: "middle" },
  { key: "blast_radius", shortLabel: "Blast Radius", dx: 1, dy: 0, labelX: 204, labelY: 124, anchor: "start" },
  { key: "edge_cases", shortLabel: "Edge Cases", dx: 0, dy: 1, labelX: 120, labelY: 229, anchor: "middle" },
  { key: "maintainability", shortLabel: "Maintainability", dx: -1, dy: 0, labelX: 36, labelY: 124, anchor: "end" },
];

export interface RubricRadarSectionProps {
  rubric: RubricMetric[];
}

export function RubricRadarSection({ rubric }: RubricRadarSectionProps) {
  const center = 120;
  const maxRadius = 74;
  const gridLevels = [0.25, 0.5, 0.75, 1];

  const { orderedMetrics, dataPolygon } = React.useMemo(() => {
    const byKey = new Map(rubric.map((metric) => [metric.key, metric]));
    const metrics = AXES_ORDER.map((axis) => {
      const metric = byKey.get(axis.key) ?? {
        key: axis.key,
        label: axis.shortLabel,
        score: 0,
        summary: "",
        evidence: [],
      };
      const ratio = Math.max(0.04, Math.min(1, metric.score / 100));
      return {
        axis,
        metric,
        x: center + axis.dx * maxRadius * ratio,
        y: center + axis.dy * maxRadius * ratio,
      };
    });
    return {
      orderedMetrics: metrics,
      dataPolygon: metrics.map((pt) => `${pt.x},${pt.y}`).join(" "),
    };
  }, [rubric]);

  return (
    <section className="print-card surface-frosted rounded-xl border border-[#E2E8F0] p-5 dark:border-white/[0.08] dark:bg-[#111114]">
      <div className="mb-4">
        <h2 className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F4F4F5]">
          Engineering Rubric Breakdown
        </h2>
        <p className="mt-0.5 text-xs text-[#475569] dark:text-[#A1A1AA]">
          4-axis scoring grounded in test outcomes, blast radius, and code quality.
        </p>
      </div>

      {/* Custom SVG 4-axis Radar Chart */}
      <div className="mb-4 flex justify-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-white/[0.06] dark:bg-[#09090B]/60">
        <svg
          viewBox="0 0 240 240"
          className="h-56 w-full max-w-[300px]"
          role="img"
          aria-label="4-axis engineering rubric radar chart"
        >
          {/* Concentric diamond gridlines */}
          {gridLevels.map((level) => {
            const pts = AXES_ORDER.map(
              (axis) =>
                `${center + axis.dx * maxRadius * level},${center + axis.dy * maxRadius * level}`
            ).join(" ");
            return (
              <polygon
                key={level}
                points={pts}
                fill="none"
                strokeWidth={level === 1 ? "1.2" : "0.9"}
                className="stroke-[#CBD5E1] dark:stroke-white/[0.12]"
              />
            );
          })}

          {/* Axis spokes */}
          {AXES_ORDER.map((axis) => (
            <line
              key={axis.key}
              x1={center}
              y1={center}
              x2={center + axis.dx * maxRadius}
              y2={center + axis.dy * maxRadius}
              strokeWidth="1"
              className="stroke-[#CBD5E1] dark:stroke-white/[0.12]"
            />
          ))}

          {/* Score polygon */}
          <polygon
            points={dataPolygon}
            strokeWidth="2"
            className="fill-[#0284C7]/20 stroke-[#0284C7] dark:fill-[#06B6D4]/22 dark:stroke-[#06B6D4]"
          />

          {/* Vertex score dots */}
          {orderedMetrics.map(({ axis, metric, x, y }) => (
            <g key={axis.key}>
              <circle
                cx={x}
                cy={y}
                r="4"
                className="fill-[#0284C7] stroke-white dark:fill-[#22D3EE] dark:stroke-[#09090B]"
                strokeWidth="1.5"
              />
              <text
                x={axis.labelX}
                y={axis.labelY}
                textAnchor={axis.anchor}
                className="fill-[#0F172A] text-[9.5px] font-semibold dark:fill-[#E4E4E7]"
              >
                {axis.shortLabel}
              </text>
              <text
                x={axis.labelX}
                y={axis.labelY + 11}
                textAnchor={axis.anchor}
                className="fill-[#475569] font-mono text-[9px] dark:fill-[#A1A1AA]"
              >
                {metric.score}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* 4 compact rubric cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {orderedMetrics.map(({ metric }) => {
          const tone = getScoreTone(metric.score);
          return (
            <article
              key={metric.key}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-white/[0.08] dark:bg-[#09090B]/60"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                  {metric.label}
                </h3>
                <span className={cn("font-mono text-xs font-bold tabular-nums", tone.text)}>
                  {metric.score}/100
                </span>
              </div>

              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-white/[0.08]">
                <div
                  className={cn("h-full rounded-full transition-all duration-500", tone.bar)}
                  style={{ width: `${metric.score}%` }}
                />
              </div>

              <p className="mt-2 text-[11.5px] leading-snug text-[#334155] dark:text-[#D4D4D8]">
                {metric.summary}
              </p>

              <ul className="mt-2 space-y-1 border-t border-[#E2E8F0] pt-2 dark:border-white/[0.06]">
                {metric.evidence.slice(0, 2).map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-1.5 text-[11px] leading-snug text-[#475569] dark:text-[#A1A1AA]"
                  >
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#0284C7] dark:bg-[#06B6D4]" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
}

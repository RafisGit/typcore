"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TelemetrySnapshot } from "@/lib/typing-engine";

interface ResultsChartProps {
  telemetry: TelemetrySnapshot[];
}

interface ChartPoint extends TelemetrySnapshot {
  errorDot: number | null;
}

interface CustomShapeProps {
  cx?: number;
  cy?: number;
  payload?: ChartPoint;
}

function ErrorCrossShape({ cx, cy, payload }: CustomShapeProps) {
  if (
    cx === undefined ||
    cy === undefined ||
    !payload ||
    payload.errorDot === null ||
    payload.errorDot <= 0
  ) {
    return null;
  }

  return (
    <g transform={`translate(${cx},${cy})`} aria-label={`${payload.errorDot} errors at ${payload.second}s`}>
      <path
        d="M -4 -4 L 4 4 M 4 -4 L -4 4"
        stroke="var(--error-color)"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </g>
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ChartPoint }>;
}

function ChartTooltip({ active, payload }: CustomTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-color)] px-3 py-2 font-mono text-xs shadow-lg">
      <p className="mb-1 text-[var(--sub-color)]">second {point.second}s</p>
      <div className="flex flex-col gap-0.5 tabular-nums">
        <span className="text-[var(--main-color)]">
          wpm: <strong className="font-semibold">{point.wpm}</strong>
        </span>
        <span className="text-[var(--text-color)]">
          raw: <strong className="font-semibold">{point.rawWpm}</strong>
        </span>
        <span
          className={
            point.errorsCount > 0
              ? "text-[var(--error-color)]"
              : "text-[var(--sub-color)]"
          }
        >
          errors: <strong className="font-semibold">{point.errorsCount}</strong>
        </span>
      </div>
    </div>
  );
}

export function ResultsChart({ telemetry }: ResultsChartProps) {
  const chartData = useMemo<ChartPoint[]>(
    () =>
      telemetry.map((snap) => ({
        ...snap,
        errorDot: snap.errorsCount > 0 ? snap.errorsCount : null,
      })),
    [telemetry]
  );

  if (chartData.length === 0) {
    return (
      <div
        data-testid="results-chart-empty"
        className="flex h-[210px] w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-color)]/40 font-mono text-xs text-[var(--sub-color)]"
      >
        No per-second telemetry recorded for this run.
      </div>
    );
  }

  return (
    <div data-testid="results-chart" className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[var(--sub-color)]">
        <span>wpm over time</span>
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-[var(--main-color)]" />
            <span className="text-[var(--text-color)]">net wpm</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t-2 border-dashed border-[var(--sub-color)]" />
            <span>raw wpm</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="font-bold leading-none text-[var(--error-color)]">
              x
            </span>
            <span>errors</span>
          </span>
        </div>
      </div>

      <div className="h-[220px] w-full sm:h-[250px]">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          minHeight={200}
          initialDimension={{ width: 640, height: 220 }}
        >
          <ComposedChart
            data={chartData}
            margin={{ top: 10, right: 8, bottom: 4, left: -8 }}
          >
            <CartesianGrid
              stroke="var(--border-subtle)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              type="number"
              domain={["dataMin", "dataMax"]}
              allowDecimals
              dataKey="second"
              stroke="var(--sub-color)"
              tick={{ fill: "var(--sub-color)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={18}
              tickFormatter={(val) => `${val}s`}
            />
            <YAxis
              yAxisId="wpm"
              stroke="var(--sub-color)"
              tick={{ fill: "var(--sub-color)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[0, "auto"]}
              width={38}
            />
            <YAxis
              yAxisId="errors"
              orientation="right"
              allowDecimals={false}
              stroke="var(--sub-color)"
              tick={{ fill: "var(--error-color)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[
                0,
                (max: number) =>
                  Number.isFinite(max) && max > 0 ? Math.max(2, max + 1) : 2,
              ]}
              width={28}
            />
            <Tooltip
              content={<ChartTooltip />}
              cursor={{ stroke: "var(--sub-color)", strokeDasharray: "3 3" }}
            />
            <Line
              yAxisId="wpm"
              type="monotone"
              dataKey="rawWpm"
              name="Raw WPM"
              stroke="var(--sub-color)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              dot={
                chartData.length === 1
                  ? { r: 3.5, fill: "var(--sub-color)", strokeWidth: 0 }
                  : false
              }
              activeDot={{ r: 3.5, fill: "var(--sub-color)", strokeWidth: 0 }}
              isAnimationActive={false}
            />
            <Line
              yAxisId="wpm"
              type="monotone"
              dataKey="wpm"
              name="Net WPM"
              stroke="var(--main-color)"
              strokeWidth={2.5}
              dot={
                chartData.length === 1
                  ? {
                    r: 4,
                    fill: "var(--main-color)",
                    stroke: "var(--bg-color)",
                    strokeWidth: 2,
                  }
                  : false
              }
              activeDot={{
                r: 4,
                fill: "var(--main-color)",
                stroke: "var(--bg-color)",
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
            <Scatter
              yAxisId="errors"
              dataKey="errorDot"
              name="Errors"
              fill="var(--error-color)"
              shape={ErrorCrossShape}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

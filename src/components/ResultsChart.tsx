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
        stroke="var(--color-error)"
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
    <div className="rounded-lg border border-theme-border bg-bg-main px-3 py-2 font-mono text-xs shadow-lg">
      <p className="mb-1 text-text-untyped">second {point.second}s</p>
      <div className="flex flex-col gap-0.5 tabular-nums">
        <span className="text-accent">
          wpm: <strong className="font-semibold">{point.wpm}</strong>
        </span>
        <span className="text-text-active">
          raw: <strong className="font-semibold">{point.rawWpm}</strong>
        </span>
        <span
          className={
            point.errorsCount > 0
              ? "text-error"
              : "text-text-untyped"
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
        className="flex h-[150px] w-full items-center justify-center rounded-xl border border-theme-border bg-bg-card-alt font-mono text-xs text-text-untyped sm:h-[164px]"
      >
        No per-second telemetry recorded for this run.
      </div>
    );
  }

  return (
    <div data-testid="results-chart" className="w-full">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-text-untyped">
        <span>wpm over time</span>
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-accent" />
            <span className="text-text-active">net wpm</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t-2 border-dashed border-text-untyped" />
            <span>raw wpm</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="font-bold leading-none text-error">
              x
            </span>
            <span>errors</span>
          </span>
        </div>
      </div>

      <div className="h-[150px] w-full sm:h-[164px]">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          minHeight={145}
          initialDimension={{ width: 640, height: 164 }}
        >
          <ComposedChart
            data={chartData}
            margin={{ top: 10, right: 8, bottom: 4, left: -8 }}
          >
            <CartesianGrid
              stroke="var(--color-border)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              type="number"
              domain={["dataMin", "dataMax"]}
              allowDecimals
              dataKey="second"
              stroke="var(--color-text-untyped)"
              tick={{ fill: "var(--color-text-untyped)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={18}
              tickFormatter={(val) => `${val}s`}
            />
            <YAxis
              yAxisId="wpm"
              stroke="var(--color-text-untyped)"
              tick={{ fill: "var(--color-text-untyped)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[0, "auto"]}
              width={38}
            />
            <YAxis
              yAxisId="errors"
              orientation="right"
              allowDecimals={false}
              stroke="var(--color-text-untyped)"
              tick={{ fill: "var(--color-error)", fontSize: 11 }}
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
              cursor={{ stroke: "var(--color-text-untyped)", strokeDasharray: "3 3" }}
            />
            <Line
              yAxisId="wpm"
              type="monotone"
              dataKey="rawWpm"
              name="Raw WPM"
              stroke="var(--color-text-untyped)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              dot={
                chartData.length === 1
                  ? { r: 3.5, fill: "var(--color-text-untyped)", strokeWidth: 0 }
                  : false
              }
              activeDot={{ r: 3.5, fill: "var(--color-text-untyped)", strokeWidth: 0 }}
              isAnimationActive={false}
            />
            <Line
              yAxisId="wpm"
              type="monotone"
              dataKey="wpm"
              name="Net WPM"
              stroke="var(--color-accent)"
              strokeWidth={2.5}
              dot={
                chartData.length === 1
                  ? {
                    r: 4,
                    fill: "var(--color-accent)",
                    stroke: "var(--bg-main)",
                    strokeWidth: 2,
                  }
                  : false
              }
              activeDot={{
                r: 4,
                fill: "var(--color-accent)",
                stroke: "var(--bg-main)",
                strokeWidth: 2,
              }}
              isAnimationActive={false}
            />
            <Scatter
              yAxisId="errors"
              dataKey="errorDot"
              name="Errors"
              fill="var(--color-error)"
              shape={ErrorCrossShape}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

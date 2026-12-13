"use client";

import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ProfileProgressionPoint } from "@/lib/results-service";

interface ProfileChartProps {
  points: ProfileProgressionPoint[];
}

interface TooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ProfileProgressionPoint }>;
}

function ProgressionTooltip({ active, payload }: TooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div className="rounded-lg border border-theme-border bg-bg-main px-3 py-2 font-mono text-xs shadow-lg">
      <p className="mb-1 text-text-untyped">
        test #{point.index} · {point.modeLabel} ({point.dateLabel})
      </p>
      <div className="flex flex-col gap-0.5 tabular-nums">
        <span className="text-accent">
          wpm: <strong className="font-semibold">{point.wpm}</strong>
        </span>
        <span className="text-text-active">
          raw: <strong className="font-semibold">{point.rawWpm}</strong>
        </span>
        <span className="text-text-untyped">
          acc: <strong className="font-semibold">{point.accuracy}%</strong>
        </span>
      </div>
    </div>
  );
}

export function ProfileChart({ points }: ProfileChartProps) {
  if (points.length === 0) {
    return (
      <div
        data-testid="profile-chart-empty"
        className="flex h-[220px] w-full items-center justify-center rounded-xl border border-theme-border bg-bg-card-alt font-mono text-xs text-text-untyped"
      >
        Complete your first saved test to see WPM progression over time.
      </div>
    );
  }

  return (
    <div data-testid="profile-chart" className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-text-untyped">
        <span>historical wpm progression (last {points.length} tests)</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-accent" />
            <span className="text-text-active">net wpm</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t-2 border-dashed border-text-untyped" />
            <span>raw wpm</span>
          </span>
        </div>
      </div>

      <div className="h-[230px] w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          minHeight={200}
          initialDimension={{ width: 640, height: 230 }}
        >
          <ComposedChart
            data={points}
            margin={{ top: 10, right: 12, bottom: 4, left: -8 }}
          >
            <CartesianGrid
              stroke="var(--color-border)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="index"
              stroke="var(--color-text-untyped)"
              tick={{ fill: "var(--color-text-untyped)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={20}
              tickFormatter={(val) => `#${val}`}
            />
            <YAxis
              stroke="var(--color-text-untyped)"
              tick={{ fill: "var(--color-text-untyped)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[0, "auto"]}
              width={38}
            />
            <Tooltip
              content={<ProgressionTooltip />}
              cursor={{ stroke: "var(--color-text-untyped)", strokeDasharray: "3 3" }}
            />
            <Line
              type="monotone"
              dataKey="rawWpm"
              name="Raw WPM"
              stroke="var(--color-text-untyped)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              dot={
                points.length === 1
                  ? { r: 3.5, fill: "var(--color-text-untyped)", strokeWidth: 0 }
                  : false
              }
              activeDot={{ r: 3.5, fill: "var(--color-text-untyped)", strokeWidth: 0 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="wpm"
              name="Net WPM"
              stroke="var(--color-accent)"
              strokeWidth={2.5}
              dot={
                points.length === 1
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
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

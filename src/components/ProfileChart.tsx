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
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-color)] px-3 py-2 font-mono text-xs shadow-lg">
      <p className="mb-1 text-[var(--sub-color)]">
        test #{point.index} · {point.modeLabel} ({point.dateLabel})
      </p>
      <div className="flex flex-col gap-0.5 tabular-nums">
        <span className="text-[var(--main-color)]">
          wpm: <strong className="font-semibold">{point.wpm}</strong>
        </span>
        <span className="text-[var(--text-color)]">
          raw: <strong className="font-semibold">{point.rawWpm}</strong>
        </span>
        <span className="text-[var(--sub-color)]">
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
        className="flex h-[220px] w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-color)]/45 font-mono text-xs text-[var(--sub-color)]"
      >
        Complete your first saved test to see WPM progression over time.
      </div>
    );
  }

  return (
    <div data-testid="profile-chart" className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-[var(--sub-color)]">
        <span>historical wpm progression (last {points.length} tests)</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-[var(--main-color)]" />
            <span className="text-[var(--text-color)]">net wpm</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-4 border-t-2 border-dashed border-[var(--sub-color)]" />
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
              stroke="var(--border-subtle)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="index"
              stroke="var(--sub-color)"
              tick={{ fill: "var(--sub-color)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={20}
              tickFormatter={(val) => `#${val}`}
            />
            <YAxis
              stroke="var(--sub-color)"
              tick={{ fill: "var(--sub-color)", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[0, "auto"]}
              width={38}
            />
            <Tooltip
              content={<ProgressionTooltip />}
              cursor={{ stroke: "var(--sub-color)", strokeDasharray: "3 3" }}
            />
            <Line
              type="monotone"
              dataKey="rawWpm"
              name="Raw WPM"
              stroke="var(--sub-color)"
              strokeWidth={1.8}
              strokeDasharray="5 4"
              dot={
                points.length === 1
                  ? { r: 3.5, fill: "var(--sub-color)", strokeWidth: 0 }
                  : false
              }
              activeDot={{ r: 3.5, fill: "var(--sub-color)", strokeWidth: 0 }}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="wpm"
              name="Net WPM"
              stroke="var(--main-color)"
              strokeWidth={2.5}
              dot={
                points.length === 1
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
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

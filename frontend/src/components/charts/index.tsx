"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export const CHART_COLORS = {
  violet: "#a78bfa",
  indigo: "#818cf8",
  blue: "#60a5fa",
  cyan: "#22d3ee",
  emerald: "#34d399",
  amber: "#fbbf24",
  rose: "#fb7185",
  slate: "#64748b",
};

const AXIS_TICK = { fill: "#8391b3", fontSize: 11 };
const GRID_STROKE = "rgba(148, 163, 184, 0.10)";

interface TooltipRow {
  name?: string | number;
  value?: number | string | Array<number | string>;
  color?: string;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

interface TooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipRow>;
  label?: string | number;
  unit?: string;
  suffix?: string;
  hideZero?: boolean;
}

export function ChartTooltip({ active, payload, label, suffix = "", hideZero = false }: TooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const rows = hideZero ? payload.filter((row) => Number(row.value) !== 0) : payload;
  if (rows.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/[0.12] bg-[#0a1024]/95 px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur-xl">
      {label !== undefined ? <p className="mb-1.5 font-semibold text-slate-200">{label}</p> : null}
      <div className="space-y-1">
        {rows.map((row, index) => (
          <div key={`${String(row.dataKey ?? row.name)}-${index}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color ?? CHART_COLORS.indigo }} />
              {String(row.name ?? row.dataKey ?? "")}
            </span>
            <span className="font-semibold text-white tabular-nums">
              {typeof row.value === "number" ? (row.value % 1 === 0 ? row.value : row.value.toFixed(1)) : String(row.value ?? "—")}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// --------------------------------------------------------------- Activity (stacked)
export interface ActivityDatum {
  label: string;
  memory: number;
  attention: number;
  quiz: number;
  revision: number;
  minutes: number;
  sessions: number;
}

const ACTIVITY_SERIES: { key: keyof Omit<ActivityDatum, "label" | "minutes" | "sessions">; name: string; color: string }[] = [
  { key: "memory", name: "Memory", color: CHART_COLORS.violet },
  { key: "attention", name: "Attention", color: CHART_COLORS.cyan },
  { key: "quiz", name: "Quiz", color: CHART_COLORS.blue },
  { key: "revision", name: "Revision", color: CHART_COLORS.emerald },
];

export function ActivityBarChart({ data, height = 260 }: { data: ActivityDatum[]; height?: number }) {
  const hasAny = data.some((d) => d.sessions > 0);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -22, bottom: 0 }} barCategoryGap="26%">
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={14} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} width={44} />
          <Tooltip
            cursor={{ fill: "rgba(148,163,184,0.06)" }}
            content={<ChartTooltip suffix=" sessions" hideZero />}
          />
          {ACTIVITY_SERIES.map((series, index) => (
            <Bar
              key={series.key}
              dataKey={series.key}
              name={series.name}
              stackId="sessions"
              fill={series.color}
              fillOpacity={hasAny ? 0.92 : 0.3}
              radius={index === ACTIVITY_SERIES.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
              maxBarSize={34}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ActivityLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-400">
      {ACTIVITY_SERIES.map((series) => (
        <span key={series.key} className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: series.color }} />
          {series.name}
        </span>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ Score trends
export interface TrendSeries {
  key: string;
  name: string;
  color: string;
  dashed?: boolean;
}

export function ScoreTrendChart({
  data,
  series,
  height = 260,
  yDomain = [0, 100],
  suffix = "",
}: {
  data: Array<Record<string, string | number | null>>;
  series: TrendSeries[];
  height?: number;
  yDomain?: [number, number] | ["auto", "auto"];
  suffix?: string;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={22} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} domain={yDomain} width={44} />
          <Tooltip content={<ChartTooltip suffix={suffix} />} cursor={{ stroke: "rgba(148,163,184,0.25)" }} />
          {series.map((item) => (
            <Line
              key={item.key}
              type="monotone"
              dataKey={item.key}
              name={item.name}
              stroke={item.color}
              strokeWidth={2.2}
              strokeDasharray={item.dashed ? "5 4" : undefined}
              dot={{ r: 2.5, fill: item.color, strokeWidth: 0 }}
              activeDot={{ r: 4.5 }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

// -------------------------------------------------------------------- Quiz accuracy
export function QuizAccuracyChart({
  data,
  height = 240,
}: {
  data: Array<{ label: string; accuracy: number; questions: number }>;
  height?: number;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="quizAccuracyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART_COLORS.blue} stopOpacity={0.45} />
              <stop offset="100%" stopColor={CHART_COLORS.blue} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={22} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} domain={[0, 100]} width={44} />
          <Tooltip content={<ChartTooltip suffix="%" />} cursor={{ stroke: "rgba(148,163,184,0.25)" }} />
          <Area
            type="monotone"
            dataKey="accuracy"
            name="Accuracy"
            stroke={CHART_COLORS.blue}
            strokeWidth={2.2}
            fill="url(#quizAccuracyFill)"
            dot={{ r: 2.5, fill: CHART_COLORS.blue, strokeWidth: 0 }}
            activeDot={{ r: 4.5 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ------------------------------------------------------------- Accuracy-only area
export function AccuracyAreaChart({
  data,
  height = 220,
  color = CHART_COLORS.emerald,
  name = "Accuracy",
  gradientId = "accuracyFill",
}: {
  data: Array<{ label: string; value: number | null }>;
  height?: number;
  color?: string;
  name?: string;
  gradientId?: string;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.42} />
              <stop offset="100%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} domain={[0, 100]} width={44} />
          <Tooltip content={<ChartTooltip suffix="%" />} cursor={{ stroke: "rgba(148,163,184,0.25)" }} />
          <Area
            type="monotone"
            dataKey="value"
            name={name}
            stroke={color}
            strokeWidth={2.2}
            fill={`url(#${gradientId})`}
            dot={{ r: 2.5, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 4.5 }}
            connectNulls
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// -------------------------------------------------------------- Horizontal bars
export function HorizontalBars({
  data,
  height = 220,
  suffix = "",
}: {
  data: Array<{ label: string; value: number; color?: string }>;
  height?: number;
  suffix?: string;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} horizontal={false} />
          <XAxis type="number" tick={AXIS_TICK} axisLine={false} tickLine={false} domain={[0, 100]} />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ fill: "#c7d2fe", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={148}
          />
          <Tooltip cursor={{ fill: "rgba(148,163,184,0.06)" }} content={<ChartTooltip suffix={suffix} />} />
          <Bar dataKey="value" name="Accuracy" radius={[0, 6, 6, 0]} barSize={16} isAnimationActive={false}>
            {data.map((entry, index) => (
              <Cell
                key={index}
                fill={entry.color ?? CHART_COLORS.indigo}
                fillOpacity={0.9}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ------------------------------------------------------------------- Forecast bars
export function ForecastBars({
  data,
  height = 200,
  color = CHART_COLORS.emerald,
  name = "Reviews due",
}: {
  data: Array<{ label: string; value: number }>;
  height?: number;
  color?: string;
  name?: string;
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -22, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} vertical={false} />
          <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
          <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} allowDecimals={false} width={44} />
          <Tooltip cursor={{ fill: "rgba(148,163,184,0.06)" }} content={<ChartTooltip suffix=" questions" />} />
          <Bar dataKey="value" name={name} radius={[6, 6, 0, 0]} maxBarSize={38} fill={color} fillOpacity={0.88} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ------------------------------------------------------------------ Mastery donut
export function MasteryDonut({
  data,
  centerLabel,
  centerValue,
  height = 220,
}: {
  data: Array<{ name: string; value: number; color: string }>;
  centerLabel: string;
  centerValue: string | number;
  height?: number;
}) {
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const chartData = total > 0 ? data.filter((item) => item.value > 0) : [{ name: "No data", value: 1, color: "#1e293b" }];
  return (
    <div className="relative w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            innerRadius="66%"
            outerRadius="88%"
            paddingAngle={total > 0 ? 3 : 0}
            stroke="none"
            isAnimationActive={false}
          >
            {chartData.map((entry, index) => (
              <Cell key={index} fill={entry.color} />
            ))}
          </Pie>
          {total > 0 ? <Tooltip content={<ChartTooltip suffix=" questions" />} /> : null}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-semibold text-white tabular-nums">{centerValue}</span>
        <span className="mt-0.5 text-[11px] tracking-wide text-slate-400 uppercase">{centerLabel}</span>
      </div>
    </div>
  );
}

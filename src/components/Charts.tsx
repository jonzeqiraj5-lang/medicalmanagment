"use client";

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend, ComposedChart, Line } from "recharts";
import { fmtMoney, fmtDay } from "@/lib/format";
import { useT } from "./providers";

// Chart series colors are drawn exclusively from the verified palette tokens.
export const SERIES = ["var(--c-primary)", "var(--c-purple)", "var(--c-orange)", "var(--c-green)", "var(--c-evt-blue-border)", "var(--c-slate-teal)", "var(--c-red)", "var(--c-icon-lilac)", "var(--c-teal-dark)", "var(--c-icon-steel)"];
const axis = { fontSize: 11, fill: "var(--c-text-muted)" };
const tooltipStyle = { borderRadius: 6, border: "1px solid var(--c-divider)", fontSize: 12 };

export function RevenueChart({ data }: { data: { day: string; revenue: number; exams: number }[] }) {
  const { t } = useT();
  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--c-divider)" vertical={false} />
        <XAxis dataKey="day" tick={axis} tickFormatter={(v) => fmtDay(v).slice(0, 5)} minTickGap={16} />
        <YAxis yAxisId="l" tick={axis} width={50} />
        <YAxis yAxisId="r" orientation="right" tick={axis} width={30} allowDecimals={false} />
        <Tooltip contentStyle={tooltipStyle} labelFormatter={(v) => fmtDay(String(v))} formatter={(v: number, n: string) => (n === "revenue" ? [fmtMoney(v), t("dashboard.revenue")] : [v, t("dashboard.exams")])} />
        <Bar yAxisId="l" dataKey="revenue" fill="var(--c-primary)" radius={[4, 4, 0, 0]} />
        <Line yAxisId="r" dataKey="exams" stroke="var(--c-orange)" strokeWidth={2} dot={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({ data, height = 220 }: { data: { name: string; value: number; color?: string }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
          {data.map((d, i) => <Cell key={d.name} fill={d.color ?? SERIES[i % SERIES.length]} />)}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function HBarChart({ data, money, height }: { data: { name: string; value: number; color?: string }[]; money?: boolean; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height ?? Math.max(160, data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ left: 10, right: 20 }}>
        <CartesianGrid stroke="var(--c-divider)" horizontal={false} />
        <XAxis type="number" tick={axis} tickFormatter={(v) => (money ? `${v} €` : String(v))} />
        <YAxis type="category" dataKey="name" tick={axis} width={150} />
        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => (money ? fmtMoney(v) : v)} />
        <Bar dataKey="value" radius={[0, 4, 4, 0]}>
          {data.map((d, i) => <Cell key={d.name} fill={d.color ?? SERIES[i % SERIES.length]} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function VBarChart({ data, height = 220 }: { data: { name: string; value: number }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data}>
        <CartesianGrid stroke="var(--c-divider)" vertical={false} />
        <XAxis dataKey="name" tick={axis} />
        <YAxis tick={axis} allowDecimals={false} width={30} />
        <Tooltip contentStyle={tooltipStyle} />
        <Bar dataKey="value" fill="var(--c-slate-teal)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

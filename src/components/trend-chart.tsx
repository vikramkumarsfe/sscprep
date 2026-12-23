"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { TrendPoint } from "@/lib/analysis";

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const data = points.map((p) => ({
    label: `#${p.attemptNumber}`,
    scorePercent: p.scorePercent,
    accuracy: p.accuracy,
    score: p.score,
    maxScore: p.maxScore,
  }));

  if (data.length === 0) {
    return null;
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "#94a3b8" }}
            stroke="rgba(148, 163, 184, 0.35)"
          />
          <YAxis
            domain={[0, 100]}
            unit="%"
            tick={{ fontSize: 12, fill: "#94a3b8" }}
            stroke="rgba(148, 163, 184, 0.35)"
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#0f172a",
              borderColor: "#334155",
              borderRadius: "0.75rem",
              fontSize: "12px",
              color: "#f8fafc",
            }}
            formatter={(value: number, name: string) => [
              `${value}%`,
              name === "scorePercent" ? "Score %" : "Accuracy %",
            ]}
          />
          <Legend
            wrapperStyle={{ fontSize: "12px" }}
            formatter={(value) => (value === "scorePercent" ? "Score %" : "Accuracy %")}
          />
          <Line
            type="monotone"
            dataKey="scorePercent"
            stroke="#6366f1"
            strokeWidth={2.5}
            dot={{ r: 4, fill: "#6366f1" }}
            activeDot={{ r: 6 }}
          />
          <Line
            type="monotone"
            dataKey="accuracy"
            stroke="#10b981"
            strokeWidth={2.5}
            dot={{ r: 4, fill: "#10b981" }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

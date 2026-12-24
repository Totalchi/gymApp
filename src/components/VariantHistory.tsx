import { LineChart } from "./LineChart";
import { type Measured, describeSet } from "@/lib/measurement";
import { type WeightUnit } from "@/lib/units";
import {
  better,
  metricKey,
  metricName,
  metricNumber,
  metrics,
  metricValue,
} from "@/lib/variantRecords";
import { gymDay } from "@/lib/training";

type Item = Measured & { set_type: string; session: { id: string; performed_at: string } | null };
type Point = { date: string; metric: ReturnType<typeof metrics>[number]; row: Item };
export function VariantHistory({
  rows,
  unit,
  en,
}: {
  rows: Item[];
  unit: WeightUnit;
  en: boolean;
}) {
  const charts = new Map<string, Map<string, Point>>();
  for (const row of rows) {
    if (!row.session) continue;
    const { id, performed_at: date } = row.session;
    for (const metric of metrics(row)) {
      const key = metricKey(metric);
      const points = charts.get(key) ?? new Map<string, Point>();
      const existing = points.get(id);
      if (!existing || better(metric, existing.metric)) points.set(id, { date, metric, row });
      charts.set(key, points);
    }
  }
  return [...charts].map(([key, bySession]) => {
    const points = [...bySession.values()].sort((a, b) => a.date.localeCompare(b.date));
    const best = points.reduce((a, b) => (better(a.metric, b.metric) ? a : b));
    const m = best.metric;
    return (
      <section key={key} className="card-flat mb-4 p-4">
        <h2 className="font-semibold">{metricName(m, unit, en)}</h2>
        <p className="my-2 text-sm text-muted">
          {points.length === 1 ? (en ? "Baseline" : "Eerste meting") : en ? "Best" : "Beste"} ·{" "}
          <strong className="text-lg tabular-nums text-primary">{metricValue(m, unit, en)}</strong>
        </p>
        {points.length > 1 && (
          <LineChart
            points={points.map((p) => ({
              label: gymDay(p.date).split("-").reverse().join("/"),
              value: metricNumber(p.metric, unit),
            }))}
            unit={m.unit === "kg" ? unit : m.unit}
          />
        )}
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer py-2 text-muted">
            {en ? "Best set per session" : "Beste set per training"} ({points.length})
          </summary>
          {points
            .slice()
            .reverse()
            .map(({ date, row }) => (
              <p
                key={row.session!.id}
                className="flex flex-wrap justify-between gap-1 border-t border-line py-2"
              >
                <span className="text-muted">{gymDay(date).split("-").reverse().join("/")}</span>
                {describeSet(row, unit, en)}
              </p>
            ))}
        </details>
      </section>
    );
  });
}

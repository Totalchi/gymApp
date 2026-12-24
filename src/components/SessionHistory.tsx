import Link from "next/link";
import { describeSet } from "@/lib/measurement";
import type { SessionSets } from "@/lib/exerciseHistory";
import { gymZone } from "@/lib/training";
import { displayKg, type WeightUnit } from "@/lib/units";

const RECENT = 8;
const TONES: Record<string, string> = {
  W: "bg-warning/15 text-warning",
  D: "bg-superset/15 text-superset",
  F: "bg-danger/15 text-danger",
};

/** Elke set per training, zoals je ze gelogd hebt. */
export function SessionHistory({
  sessions,
  unit,
  t,
  en,
}: {
  sessions: SessionSets[];
  unit: WeightUnit;
  t: (key: string) => string;
  en: boolean;
}) {
  const card = (s: SessionSets) => (
    <article key={s.id} className="card-flat p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold first-letter:uppercase">
          {new Date(s.performedAt).toLocaleDateString(en ? "en-US" : "nl-NL", {
            timeZone: gymZone,
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </h3>
        {s.volume > 0 && (
          <span className="shrink-0 text-xs tabular-nums text-muted">
            {Math.round(displayKg(s.volume, unit)).toLocaleString(en ? "en-US" : "nl-NL")} {unit}{" "}
            {t("exd.volume")}
          </span>
        )}
      </div>
      <ol className="mt-2 space-y-1">
        {s.sets.map(({ label, row }, i) => (
          <li key={i} className="flex min-h-8 items-center gap-3 text-sm tabular-nums">
            <span
              className={`grid h-6 min-w-6 shrink-0 place-items-center rounded-md px-1 text-xs font-bold ${TONES[label] ?? "bg-surface2 text-muted"}`}
            >
              <span className="sr-only">{t("exd.setCol")} </span>
              {label}
            </span>
            <span className={label === "W" ? "text-muted" : "font-semibold"}>
              {describeSet(row, unit, en)}
            </span>
            {row.rir != null && <span className="ml-auto text-xs text-muted">RIR {row.rir}</span>}
          </li>
        ))}
      </ol>
      <Link
        href={`/workout/${s.id}/done`}
        prefetch={false}
        className="-mb-2 mt-1 inline-flex min-h-11 items-center text-sm font-medium text-primary"
      >
        {t("exd.openSession")} →
      </Link>
    </article>
  );
  const older = sessions.slice(RECENT);
  return (
    <div className="space-y-3">
      {sessions.slice(0, RECENT).map(card)}
      {older.length > 0 && (
        <details>
          <summary className="btn-ghost cursor-pointer text-center text-primary">
            {t("exd.older")} ({older.length})
          </summary>
          <div className="mt-3 space-y-3">{older.map(card)}</div>
        </details>
      )}
    </div>
  );
}

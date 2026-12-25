"use client";
import { useState } from "react";
import { useRefresh } from "@/lib/useRefresh";
import { gymDay } from "@/lib/training";
import { displayKg, type WeightUnit } from "@/lib/units";
import { openDb } from "@/lib/supabase/lazy";
type RecordData = Record<string, string | number | boolean | null>;
export type Change = {
  id: string;
  day_name: string;
  routine_name: string;
  exercise_name: string | null;
  changed_at: string;
  seen: boolean;
  prior: RecordData | null;
  current_plan: RecordData | null;
};
function description(d: RecordData | null, en: boolean, unit: WeightUnit) {
  if (!d) return "—";
  if ("day_type" in d)
    return [
      d.name,
      d.day_type,
      d.weekday != null
        ? new Intl.DateTimeFormat(en ? "en-GB" : "nl-BE", {
            weekday: "long",
            timeZone: "UTC",
          }).format(new Date(Date.UTC(2026, 0, 5 + Number(d.weekday))))
        : "",
      (en ? "Position " : "Plaats ") + (Number(d.day_order) + 1),
    ]
      .filter(Boolean)
      .join(" · ");
  return [
    d.sets + " × " + d.reps + (d.reps_max ? "–" + d.reps_max : ""),
    d.weight != null ? displayKg(Number(d.weight), unit) + " " + unit : "",
    d.warmup_sets ? d.warmup_sets + " warm-up" : "",
    d.rir != null ? "RIR " + d.rir + (d.rir_max != null ? "–" + d.rir_max : "") : "",
    d.rest || (d.rest_seconds ? d.rest_seconds + " s" : ""),
    d.unilateral ? (en ? "Per side" : "Per kant") : "",
    d.superset_group ? "Superset " + d.superset_group : "",
    d.one_rep_max ? "1RM " + displayKg(Number(d.one_rep_max), unit) + " " + unit : "",
    d.use_target_weight ? (en ? "Target weight" : "Doelgewicht") : "",
    (en ? "Position " : "Plaats ") + (Number(d.position) + 1),
    d.notes,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function AssignmentChanges({
  data,
  en,
  unit,
  coach = false,
}: {
  data: Change[];
  en: boolean;
  unit: WeightUnit;
  coach?: boolean;
}) {
  const refreshPage = useRefresh();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const unread = data.filter((d) => !d.seen);
  if (!data.length) return null;
  async function seen() {
    setBusy(true);
    const failed = await openDb()
      .then((db) =>
        db
          .from("coach_changes")
          .update({ seen: true })
          .in(
            "id",
            unread.map((d) => d.id),
          ),
      )
      .then((res) => !!res.error)
      .catch(() => true);
    setBusy(false);
    setError(failed);
    if (!failed) refreshPage();
  }
  return (
    <details className="card-flat p-4 mb-4 text-left" open={!coach && !!unread.length}>
      <summary className="font-semibold cursor-pointer">
        {en ? "Coach changes" : "Wijzigingen van je coach"}
        {unread.length ? " · " + unread.length : ""}
      </summary>
      <div className="max-h-80 overflow-y-auto divide-y divide-line mt-2">
        {data.map((d) => (
          <div key={d.id} className="py-3">
            <p className="text-xs text-muted">
              {d.routine_name} · {d.day_name} · {en ? "Effective" : "Vanaf"} {gymDay(d.changed_at)}
            </p>
            <p className="font-semibold text-sm my-1 break-words">
              {d.exercise_name ?? d.day_name}
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="min-w-0 break-words p-2 rounded-xl bg-surface2">
                <span className="text-xs block text-muted">{en ? "Previous" : "Vorige"}</span>
                {description(d.prior, en, unit)}
              </div>
              <div className="min-w-0 break-words bg-primary/10 p-2 rounded-xl">
                <span className="text-xs block text-primary">{en ? "New" : "Nieuw"}</span>
                {description(d.current_plan, en, unit)}
              </div>
            </div>
          </div>
        ))}
      </div>
      {!!unread.length && !coach && (
        <button
          type="button"
          className="min-h-11 text-sm text-primary"
          disabled={busy}
          onClick={seen}
        >
          {en ? "Mark as read" : "Markeer als gelezen"}
        </button>
      )}
      {error && <p role="alert">{en ? "Try again" : "Probeer opnieuw"}</p>}
    </details>
  );
}

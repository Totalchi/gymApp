"use client";
import { useState } from "react";
import { useLang } from "./LangProvider";
import { useUnit } from "./UnitProvider";
import { displayKg } from "@/lib/units";
import { type compareTargets } from "@/lib/program";
import { prepare } from "@/lib/device";
import { acceptChanges } from "@/app/routines/programActions";
export function PlanReview({
  review,
  session,
  week,
}: {
  review: ReturnType<typeof compareTargets>;
  session: string;
  week: number | null;
}) {
  const en = useLang() === "en",
    unit = useUnit();
  const [selected, setSelected] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [done, setDone] = useState(false);
  const { changes, extras, other, mixed } = review;
  async function save() {
    setBusy(true);
    try {
      if (!(await acceptChanges(session, selected))) throw Error();
      setDone(true);
      setMessage(en ? "Your base routine is updated." : "Je basisschema is bijgewerkt.");
      try {
        await prepare(true);
      } catch {
        setMessage(
          en
            ? "Saved online. Refresh the offline download."
            : "Online opgeslagen. Vernieuw je offline download.",
        );
      }
    } catch {
      setMessage(
        en
          ? "Could not save. Check the current routine before trying again."
          : "Niet opgeslagen. Controleer het huidige schema voor je opnieuw probeert.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card-flat mt-5 p-4 text-left">
      <h2 className="text-lg font-bold">
        {en ? "Plan vs. workout" : "Gepland en uitgevoerd"}
        {week ? " · Week " + week : ""}
      </h2>
      <p className="my-2 text-sm text-muted">
        {en
          ? "Select changes to keep in your base routine. Everything else stays in this workout. Weekly targets take priority."
          : "Vink aan wat je wilt bewaren in je basisschema. De rest geldt alleen voor deze training. Aparte weekdoelen houden voorrang."}
      </p>
      {changes.map((c) => {
        const key = c.id + ":" + c.field + ":" + c.actual;
        const label = c.field === "weight" ? unit : c.field;
        const value = (n: number | null) =>
          n == null ? "–" : c.field === "weight" ? displayKg(n, unit) : n;
        return (
          <label
            key={key}
            className="flex min-h-14 items-center justify-between gap-2 border-t border-line py-2 text-sm"
          >
            <span className="min-w-0 break-words">
              <span className="font-semibold">{c.name}</span>
              <span className="block tabular-nums">
                {value(c.goal)}
                {c.high ? "–" + c.high : ""} →{" "}
                <strong className="text-primary">
                  {value(c.actual)} {c.field === "sets" && c.actual === 1 ? "set" : label}
                </strong>
              </span>
              {c.original !== c.goal && (
                <span className="block text-xs text-muted">
                  {en ? "Base" : "Basis"} · {value(c.original)} {label}
                </span>
              )}
            </span>
            {c.canApply ? (
              <input
                type="checkbox"
                className="size-6 shrink-0 accent-primary"
                checked={selected.includes(key)}
                disabled={busy || done}
                onChange={(e) =>
                  setSelected(
                    e.target.checked ? [...selected, key] : selected.filter((s) => s !== key),
                  )
                }
              />
            ) : (
              <span className="text-xs text-muted">{en ? "Once" : "Eenmalig"}</span>
            )}
          </label>
        );
      })}
      {!!mixed.length && (
        <div className="my-3 border-t border-line pt-3 text-sm">
          <p className="text-muted">
            {en
              ? "Variable sets stay in this workout."
              : "Wisselende waarden blijven bij deze training."}
          </p>
          {mixed.map((m) => (
            <p key={m.id} className="mt-1 break-words">
              <strong>{m.name}</strong> ·{" "}
              {m.rows
                .map(
                  (r) =>
                    (r.weight ? displayKg(r.weight, unit) + " " + unit + " × " : "") +
                    r.reps +
                    " reps",
                )
                .join(" / ")}
            </p>
          ))}
        </div>
      )}
      {!!extras.length && <p className="my-2 text-sm">Extra · {extras.join(", ")}</p>}
      {!!other.length && (
        <p className="my-2 text-sm text-muted">
          {en ? "Separate measurements" : "Apart gemeten"} · {other.join(", ")}
        </p>
      )}
      {!changes.length && !mixed.length && !extras.length && !other.length && (
        <p className="text-sm">
          {en
            ? "Your working sets matched the plan."
            : "Je werksets kwamen overeen met het schema."}
        </p>
      )}
      {!!selected.length && !done && (
        <button
          type="button"
          onClick={save}
          disabled={busy}
          className="btn-primary mt-3 min-h-12 w-full disabled:opacity-50"
        >
          {busy
            ? "…"
            : (en ? "Update base routine" : "Basisschema aanpassen") + " (" + selected.length + ")"}
        </button>
      )}
      <p role="status" className="mt-2 text-sm">
        {message}
      </p>
    </section>
  );
}

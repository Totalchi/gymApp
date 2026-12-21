"use client";
import { useUnit } from "./UnitProvider";
import { useState } from "react";
import { displayKg } from "@/lib/units";
import { achieved } from "@/lib/targets";
import { ConfirmButton } from "./ConfirmButton";
import { deleteGoal, addGoal } from "@/app/goals/actions";
import { useT, useLang } from "@/components/LangProvider";
import type { Goal } from "@/lib/types";
export function GoalForm({
  exercises,
  initial,
  currentBw,
  weekly,
  best1rm,
  nameById,
  loads,
}: {
  exercises: { id: string; name: string }[];
  initial: Goal[];
  currentBw: number | null;
  weekly: number;
  best1rm: Record<string, number>;
  nameById: Record<string, string>;
  loads: Record<string, Record<number, number>>;
}) {
  const [goals, setGoals] = useState(initial);
  const [previous, setPrevious] = useState(initial);
  if (previous !== initial) {
    setPrevious(initial);
    setGoals(initial);
  }
  const t = useT(),
    unit = useUnit(),
    en = useLang() === "en";
  const [kind, setKind] = useState<Goal["kind"]>("weekly");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const lift = kind !== "bodyweight" && kind !== "weekly";
  const count = kind === "reps" || kind === "weekly";
  function progressFor(g: Goal): { current: number | null; label: string } {
    if (g.kind === "bodyweight") return { current: currentBw, label: t("goals.bodyweight") };
    if (g.kind === "weekly")
      return { current: weekly, label: en ? "Workouts this week" : "Trainingen deze week" };
    if (g.kind === "reps" || g.kind === "load_reps")
      return {
        current: achieved(
          Object.entries(loads[g.exercise_id ?? ""] ?? {}).map(([reps, weight]) => ({
            reps: Number(reps),
            weight,
            exercise_id: g.exercise_id ?? "",
            set_type: "normal",
          })),
          g.exercise_id ?? "",
          g.target_reps,
        ),
        label:
          (nameById[g.exercise_id ?? ""] ?? "") +
          (g.target_reps ? " · ≥ " + g.target_reps + " reps" : " · reps"),
      };
    const cur = g.exercise_id ? (best1rm[g.exercise_id] ?? 0) : 0;
    return { current: cur, label: g.exercise_id ? (nameById[g.exercise_id] ?? "Oefening") : "—" };
  }

  return (
    <>
      <form
        className="card-flat mb-6 space-y-3 p-5"
        onChange={() => setStatus("idle")}
        onSubmit={async (event) => {
          event.preventDefault();
          if (status === "saving") return;
          const form = event.currentTarget;
          const data = new FormData(form);
          setStatus("saving");
          try {
            const saved: Goal | false = await addGoal(data);
            if (!saved) {
              setStatus("failed");
              return;
            }
            setGoals((list) => [saved, ...list.filter((g) => g.id !== saved.id)]);
            form.reset();
            setKind("weekly");
            setStatus("saved");
          } catch {
            setStatus("failed");
          }
        }}
      >
        <fieldset disabled={status === "saving"} className="min-w-0 space-y-3">
          <input type="hidden" name="unit" value={unit} />
          <label className="block font-semibold">
            {t("goals.new")}
            <select
              className="input mt-2"
              value={kind}
              name="kind"
              onChange={(e) => setKind(e.target.value as Goal["kind"])}
            >
              <option value="weekly">{en ? "Workouts per week" : "Trainingen per week"}</option>
              <option value="reps">{en ? "Reps in one set" : "Herhalingen in één set"}</option>
              <option value="load_reps">
                {en ? "Weight for a rep target" : "Gewicht bij een aantal reps"}
              </option>
              <option value="lift">{t("goals.lift")}</option>
              <option value="bodyweight">{t("goals.bodyweight")}</option>
            </select>
          </label>
          {lift &&
            (!exercises.length ? (
              <p className="text-sm text-muted">{t("goals.noLogged")}</p>
            ) : (
              <label className="block text-sm">
                {t("goals.exercise")}
                <select name="exercise_id" className="input mt-1 min-w-0">
                  {exercises.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 text-sm">
              {t("goals.target")} (
              {count ? (kind === "weekly" ? (en ? "sessions" : "sessies") : "reps") : unit})
              <input
                key={kind}
                className="input mt-1"
                name="target"
                type="number"
                step={count ? 1 : "any"}
                min={count ? 1 : 0.01}
                max={count ? 999 : undefined}
                inputMode={count ? "numeric" : "decimal"}
                required
                defaultValue={kind === "weekly" ? 3 : kind === "reps" ? 10 : undefined}
              />
            </label>
            {kind === "load_reps" && (
              <label className="min-w-0 flex-1 text-sm">
                {en ? "Minimum reps" : "Min. reps"}
                <input
                  name="target_reps"
                  className="input mt-1"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  required
                  defaultValue={8}
                />
              </label>
            )}
          </div>
          <p className="text-xs text-muted">
            {kind === "weekly"
              ? en
                ? "Monday through Sunday. Only finished sessions count."
                : "Maandag tot zondag. Alleen afgeronde trainingen tellen mee."
              : lift
                ? en
                  ? "Best working set using Weight and reps. Warm-ups are excluded."
                  : "Je beste werkset met ‘Gewicht en reps’ telt. Opwarmsets tellen niet mee."
                : ""}
          </p>
          <button type="submit" className="btn-primary w-full" disabled={lift && !exercises.length}>
            {status === "saving" ? (en ? "Saving…" : "Opslaan…") : t("goals.add")}
          </button>
        </fieldset>
        {status === "saved" && (
          <p role="status" className="text-sm text-success">
            {en ? "Goal saved." : "Doel opgeslagen."}
          </p>
        )}
        {status === "failed" && (
          <p role="alert" className="text-sm text-warning">
            {en
              ? "Could not confirm. Check your goals before retrying."
              : "Opslaan niet bevestigd. Controleer je doelen voor je opnieuw probeert."}
          </p>
        )}
      </form>{" "}
      {goals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line py-12 text-center text-faint">
          {t("goals.none")}
        </div>
      ) : (
        <div className="space-y-3">
          {goals.map((g) => {
            const { current, label } = progressFor(g);
            const count = g.kind === "weekly" || g.kind === "reps";
            const fmt = (v: number) => (count ? String(v) : displayKg(v, unit, 2) + " " + unit);
            const pct =
              current != null && g.target > 0
                ? Math.min(100, Math.round((current / g.target) * 100))
                : 0;
            const reached = current != null && current >= g.target;
            return (
              <div key={g.id} className="card-flat p-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="min-w-0 break-words font-medium">{label}</p>
                  <form action={deleteGoal}>
                    <input type="hidden" name="id" value={g.id} />
                    <ConfirmButton
                      message={t("confirm.goal")}
                      confirmLabel={t("common.delete")}
                      cancelLabel={t("common.cancel")}
                      className="text-xs text-faint transition hover:text-danger"
                    >
                      {t("common.delete")}
                    </ConfirmButton>
                  </form>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-surface2">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="mt-1.5 text-sm text-muted">
                  {current != null ? fmt(current) : "—"} / {fmt(g.target)}{" "}
                  {reached && (
                    <span className="font-semibold text-emerald-400">{t("goals.reached")}</span>
                  )}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

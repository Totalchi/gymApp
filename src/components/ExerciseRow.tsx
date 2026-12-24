"use client";
import { MoveControls, type MoveProps } from "./MoveControls";
import { fromKg } from "@/lib/units";

import { ChevronDown, Dumbbell, ZoomIn, Flame, Link2, MoveHorizontal } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  updateRoutineExercise,
  deleteRoutineExercise,
  toggleSuperset,
  toggleUnilateral,
  setWarmupSets,
  swapRoutineExercise,
} from "@/app/routines/actions";
import { DragHandle } from "@/components/DragHandle";
import { ExerciseDetailModal } from "@/components/ExerciseDetailModal";
import { ExercisePicker } from "@/components/ExercisePicker";
import { useUnit } from "@/components/UnitProvider";
import { setPresets } from "@/lib/setEntry";
import { StepField } from "./SetEditor";
import { useLang, useT } from "@/components/LangProvider";
import type { Exercise, RoutineExerciseWithExercise } from "@/lib/types";

export function ExerciseRow({
  item,
  order,
  routineId,
}: {
  item: RoutineExerciseWithExercise;
  order: MoveProps;
  routineId: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const [sets, setSets] = useState(String(item.sets));
  // Reps: één veld dat ook een bereik aankan, bv. "6-8".
  const [reps, setReps] = useState(
    item.reps_max != null && item.reps_max !== item.reps
      ? `${item.reps}-${item.reps_max}`
      : String(item.reps),
  );
  const unit = useUnit();
  const [weight, setWeight] = useState(String(fromKg(item.weight, unit) ?? ""));
  const [restStr, setRestStr] = useState(item.rest ?? "");
  // RIR: één veld dat ook een bereik aankan, bv. "2-3".
  const [rirInput, setRirInput] = useState(
    item.rir_max != null && item.rir_max !== item.rir
      ? `${item.rir}-${item.rir_max}`
      : item.rir != null
        ? String(item.rir)
        : "",
  );
  const [notes, setNotes] = useState(item.notes ?? "");
  const [dirty, setDirty] = useState(false);
  const [open, setOpen] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const [swapOpen, setSwapOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Optimistische schakelaars (meteen kleur, server volgt op de achtergrond).
  const [superset, setSuperset] = useState(item.superset_group != null);
  const [unilateral, setUnilateral] = useState(item.unilateral ?? false);
  const [warmups, setWarmups] = useState(item.warmup_sets ?? 0);
  const [, startTransition] = useTransition();

  const t = useT();
  const en = useLang() === "en";
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  async function save(form: FormData) {
    setSaving(true);
    setSaveError(false);
    try {
      await updateRoutineExercise(form);
      setDirty(false);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => setMounted(true), []);
  useEffect(() => setSuperset(item.superset_group != null), [item.superset_group]);
  useEffect(() => setUnilateral(item.unilateral ?? false), [item.unilateral]);
  useEffect(() => setWarmups(item.warmup_sets ?? 0), [item.warmup_sets]);

  function onToggleSuperset() {
    setSuperset((s) => !s);
    const fd = new FormData();
    fd.set("id", item.id);
    fd.set("day_id", item.day_id);
    fd.set("routine_id", routineId);
    startTransition(() => {
      void toggleSuperset(fd);
    });
  }

  function onToggleUnilateral() {
    const next = !unilateral;
    setUnilateral(next);
    const fd = new FormData();
    fd.set("id", item.id);
    fd.set("routine_id", routineId);
    fd.set("unilateral", String(next));
    startTransition(() => {
      void toggleUnilateral(fd);
    });
  }

  function onCycleWarmups() {
    const next = (warmups + 1) % 4; // 0 → 1 → 2 → 3 → 0
    setWarmups(next);
    const fd = new FormData();
    fd.set("id", item.id);
    fd.set("routine_id", routineId);
    fd.set("warmup_sets", String(next));
    startTransition(() => {
      void setWarmupSets(fd);
    });
  }

  function onSwap(ex: Exercise) {
    const fd = new FormData();
    fd.set("id", item.id);
    fd.set("routine_id", routineId);
    fd.set("exercise_id", ex.id);
    void swapRoutineExercise(fd);
    setSwapOpen(false);
  }

  const img = item.exercise.image_urls?.[0];

  // Handmatige RIR (voor de kleur van de badge).
  const shownRir = rirInput !== "" ? parseFloat(rirInput.replace(",", ".")) : null;

  return (
    <form
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
      }}
      action={save}
      className={`bg-surface px-4 py-2.5 sm:px-5 ${superset ? "border-l-2 border-l-primary" : ""}`}
    >
      <input type="hidden" name="id" value={item.id} />
      <input type="hidden" name="routine_id" value={routineId} />
      <input type="hidden" name="day_id" value={item.day_id} />
      <input type="hidden" name="unit" value={unit} />
      <input type="hidden" name="baseline" value={item.weight ?? ""} />
      <input type="hidden" name="notes" value={notes} />

      <fieldset disabled={saving} className="min-w-0">
        <div className="flex min-w-0 flex-col gap-3">
          {/* Afbeelding (klikbaar) + naam */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <DragHandle attributes={attributes} listeners={listeners} />
            <button
              type="button"
              onClick={() => setShowDetail(true)}
              title="Klik om de foto en uitleg te bekijken"
              className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-line transition hover:ring-primary"
            >
              {img ? (
                <>
                  <Image
                    src={img}
                    alt={item.exercise.name}
                    fill
                    sizes="56px"
                    className="object-cover"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-transparent transition group-hover:bg-black/40 group-hover:text-fg">
                    <ZoomIn
                      aria-hidden="true"
                      size={18}
                      className="inline-block align-text-bottom"
                    />
                  </span>
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xl text-slate-700">
                  <Dumbbell
                    aria-hidden="true"
                    size={18}
                    className="inline-block align-text-bottom"
                  />
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => setOpen(!open)}
              aria-expanded={open}
              className="flex min-h-14 min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold">{item.exercise.name}</span>
                <span className="block text-sm text-muted">
                  {[
                    sets + " × " + reps,
                    weight ? weight + " " + unit : null,
                    superset ? "Superset" : null,
                    unilateral ? t("routine.unilateralOn") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {dirty && !open && (
                  <span className="block text-sm text-warning">
                    {en ? "Not saved yet" : "Nog niet opgeslagen"}
                  </span>
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                size={18}
                className={"shrink-0 text-muted transition-transform " + (open ? "rotate-180" : "")}
              />
            </button>
          </div>

          {open && (
            <>
              <MoveControls name={item.exercise.name} options={order} />
              <div className="space-y-3">
                <div
                  className="flex flex-wrap gap-1.5"
                  role="group"
                  aria-label={en ? "Set presets" : "Snelle setkeuze"}
                >
                  {setPresets.map(([amount, count]) => (
                    <button
                      key={amount + "-" + count}
                      type="button"
                      aria-pressed={sets === String(amount) && reps === String(count)}
                      onClick={() => {
                        setSets(String(amount));
                        setReps(String(count));
                        setDirty(true);
                      }}
                      className="min-h-11 min-w-11 flex-1 whitespace-nowrap rounded-xl border border-line bg-canvas px-1 text-sm font-bold text-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary sm:max-w-24"
                    >
                      {amount}×{count}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-[1.25fr_1fr] gap-3 sm:grid-cols-[1fr_0.65fr_1fr]">
                  <div className="min-w-0">
                    <span className="mb-1 block text-xs text-muted">Sets</span>
                    <StepField
                      label="Sets"
                      min={1}
                      name="sets"
                      value={sets}
                      onChange={(v) => {
                        setSets(v);
                        setDirty(true);
                      }}
                    />
                  </div>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs text-muted">
                      {en ? "Reps or range" : "Reps of bereik"}
                    </span>
                    <input
                      type="text"
                      name="reps"
                      required
                      value={reps}
                      placeholder="8-12"
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        setReps(e.target.value);
                        setDirty(true);
                      }}
                      className="h-[50px] w-full rounded-xl border border-line bg-canvas px-1 text-center text-lg font-bold focus:border-primary focus:outline-none"
                    />
                  </label>
                  <div className="col-span-2 min-w-0 sm:col-span-1">
                    <span className="mb-1 block text-xs text-muted">
                      {en ? "Weight" : "Gewicht"} ({unit})
                    </span>
                    <StepField
                      label={unit}
                      name="weight"
                      value={weight}
                      placeholder="–"
                      decimal
                      increment={unit === "kg" ? 2.5 : 5}
                      onChange={(v) => {
                        setWeight(v);
                        setDirty(true);
                      }}
                    />
                  </div>
                </div>
              </div>
              <details className="group rounded-xl bg-canvas/60 px-3">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm text-muted">
                  <span>
                    {[
                      restStr ? t("routine.rest") + " " + restStr : null,
                      rirInput ? "RIR " + rirInput : null,
                      superset ? "Superset" : null,
                      warmups ? warmups + "× warm-up" : null,
                      unilateral ? t("routine.unilateralOn") : null,
                      notes ? (en ? "Note" : "Notitie") : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || (en ? "Rest, RIR and more" : "Rust, RIR en meer")}
                  </span>
                  <span aria-hidden className="group-open:rotate-180">
                    ⌄
                  </span>
                </summary>
                <div className="pb-3">
                  <div className="flex flex-wrap gap-3">
                    {/* Rusttijd: één vrij tekstveld, bv. "2-3 min" of "60-90 sec" */}
                    <label className="flex flex-col">
                      <span className="mb-1 text-[11px] font-medium uppercase tracking-wide text-faint">
                        {t("routine.rest")}
                      </span>
                      <input
                        name="rest"
                        type="text"
                        value={restStr}
                        onChange={(e) => {
                          setRestStr(e.target.value);
                          setDirty(true);
                        }}
                        placeholder={t("routine.restPh")}
                        title={t("routine.restPh")}
                        className="h-11 w-28 rounded-lg border border-line bg-canvas px-2 text-center text-base focus:border-primary focus:outline-none"
                      />
                    </label>

                    {/* RIR: zelf invulbaar */}
                    <label className="flex flex-col">
                      <span className="mb-1 text-[11px] font-medium uppercase tracking-wide text-faint">
                        RIR
                      </span>
                      <input
                        name="rir"
                        type="text"
                        value={rirInput}
                        onChange={(e) => {
                          setRirInput(e.target.value);
                          setDirty(true);
                        }}
                        placeholder="2-3"
                        title="Eén getal of een bereik, bv. 2-3"
                        style={
                          shownRir != null && !Number.isNaN(shownRir)
                            ? rirStyle(shownRir)
                            : undefined
                        }
                        className="h-11 w-16 rounded-lg border border-line bg-canvas px-2 text-center text-base font-semibold tabular-nums focus:border-primary focus:outline-none"
                      />
                    </label>
                  </div>{" "}
                  {/* Notitie per oefening (blijft bewaard) */}
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => {
                      setNotes(e.target.value);
                      setDirty(true);
                    }}
                    placeholder={t("routine.notePh")}
                    className="mt-3 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm placeholder:text-faint focus:border-primary focus:outline-none"
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onToggleSuperset}
                      title="Koppel deze oefening als superset met de oefening erboven"
                      className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition active:scale-95 ${
                        superset
                          ? "border-primary/40 bg-primary/15 text-primary"
                          : "border-line text-faint hover:text-fg"
                      }`}
                    >
                      <Link2
                        aria-hidden="true"
                        size={18}
                        className="inline-block align-text-bottom"
                      />{" "}
                      {superset ? t("routine.supersetLinked") : t("routine.supersetWithPrev")}
                    </button>
                    <button
                      type="button"
                      onClick={onToggleUnilateral}
                      title={t("routine.unilateralHint")}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition active:scale-95 ${
                        unilateral
                          ? "border-warning/40 bg-warning/15 text-warning"
                          : "border-line text-faint hover:text-fg"
                      }`}
                    >
                      <MoveHorizontal
                        aria-hidden="true"
                        size={18}
                        className="inline-block align-text-bottom"
                      />{" "}
                      {unilateral ? t("routine.unilateralOn") : t("routine.unilateral")}
                    </button>
                    <button
                      type="button"
                      onClick={onCycleWarmups}
                      title={t("routine.warmupHint")}
                      className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition active:scale-95 ${
                        warmups > 0
                          ? "border-warning/40 bg-warning/15 text-warning"
                          : "border-line text-faint hover:text-fg"
                      }`}
                    >
                      <Flame
                        aria-hidden="true"
                        size={18}
                        className="inline-block align-text-bottom"
                      />{" "}
                      {warmups > 0 ? `${warmups}× warmup` : t("routine.warmup")}
                    </button>
                  </div>
                </div>
              </details>
              {/* Acties */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={!dirty || saving}
                  className={`h-11 flex-1 rounded-lg px-2 text-sm font-semibold transition disabled:opacity-40 ${
                    dirty
                      ? "bg-primary text-primary-fg hover:brightness-110"
                      : "border border-line text-faint"
                  }`}
                >
                  {saving ? t("wk.saving") : dirty ? t("common.save") : t("common.saved")}
                </button>
                <button
                  type="button"
                  onClick={() => setSwapOpen(true)}
                  title={t("routine.swapHint")}
                  className="min-h-11 px-1 text-xs text-muted transition hover:text-primary"
                >
                  {t("routine.swap")}
                </button>
                <button
                  type="submit"
                  formNoValidate
                  formAction={deleteRoutineExercise}
                  onClick={(e) => {
                    if (!confirm(t("routine.confirmDeleteExercise"))) e.preventDefault();
                  }}
                  className="min-h-11 px-1 text-xs text-muted transition hover:text-danger"
                >
                  {t("common.delete")}
                </button>
              </div>
            </>
          )}
        </div>

        {saveError && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {en
              ? "Could not save. Check the fields and retry."
              : "Opslaan mislukt. Controleer je invoer en probeer opnieuw."}
          </p>
        )}
      </fieldset>
      {showDetail && (
        <ExerciseDetailModal exercise={item.exercise} onClose={() => setShowDetail(false)} />
      )}

      {/* Picker via portal: buiten dit <form> zodat zoeken niet de rij opslaat. */}
      {swapOpen &&
        mounted &&
        createPortal(
          <ExercisePicker onPick={onSwap} onClose={() => setSwapOpen(false)} />,
          document.body,
        )}
    </form>
  );
}

/** Kleur de RIR-badge: dichter bij falen (laag RIR) = roder. */
function rirStyle(rir: number): React.CSSProperties {
  if (rir <= 1)
    return {
      backgroundColor: "rgb(244 63 94 / 0.15)",
      color: "rgb(253 164 175)",
      boxShadow: "inset 0 0 0 1px rgb(244 63 94 / 0.3)",
    };
  if (rir <= 3)
    return {
      backgroundColor: "rgb(245 158 11 / 0.15)",
      color: "rgb(252 211 77)",
      boxShadow: "inset 0 0 0 1px rgb(245 158 11 / 0.3)",
    };
  return {
    backgroundColor: "rgb(16 185 129 / 0.15)",
    color: "rgb(110 231 183)",
    boxShadow: "inset 0 0 0 1px rgb(16 185 129 / 0.3)",
  };
}

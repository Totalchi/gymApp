"use client";

import { Dumbbell, Plus, Check } from "lucide-react";
import { useEffect, useState } from "react";
import Image from "next/image";
import { useExerciseSearch } from "./ExerciseSearch";
import { addExerciseToDay } from "@/app/routines/actions";

import { useT } from "@/components/LangProvider";
import { type Exercise } from "@/lib/types";

export function ExercisePicker({
  dayId,
  routineId,
  onClose,
  onPick,
}: {
  dayId?: string;
  routineId?: string;
  onClose: () => void;
  /** Indien gegeven: kies een oefening (i.p.v. direct aan een dag toevoegen). */
  onPick?: (exercise: Exercise) => void;
}) {
  const { filters, results, footer, favoriteButton } = useExerciseSearch(0, true);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const t = useT();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("ex.chooseExercise")}
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden card-flat"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header + filters */}
        <div className="max-h-[64dvh] shrink-0 overflow-auto border-b border-line p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-lg font-semibold">{t("ex.chooseExercise")}</h3>
            <button
              onClick={onClose}
              className="rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-surface2"
            >
              {t("common.done")}
            </button>
          </div>
          {filters}
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
          <ul className="space-y-1.5">
            {results.map((ex) => {
              const meta = (
                <>
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white text-slate-600 ring-1 ring-line">
                    {ex.image_urls?.[0] ? (
                      <Image
                        src={ex.image_urls[0]}
                        alt={ex.name}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Dumbbell
                          aria-hidden="true"
                          size={18}
                          className="inline-block align-text-bottom"
                        />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium">{ex.name}</p>
                    <p className="truncate text-xs text-faint">
                      {ex.primary_muscles.join(", ")}
                      {ex.equipment ? ` · ${ex.equipment}` : ""}
                    </p>
                  </div>
                </>
              );
              const label = added.has(ex.id) ? t("ex.addAnother") : t("ex.add");
              return (
                <li key={ex.id} className="flex items-center">
                  {onPick ? (
                    <button
                      type="button"
                      onClick={() => {
                        onPick(ex);
                        setAdded((prev) => new Set(prev).add(ex.id));
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-2 text-left transition hover:bg-surface2/70"
                    >
                      {meta}
                      <span className="shrink-0 btn-primary rounded-lg px-3 py-1.5 text-sm">
                        <span className="sr-only sm:not-sr-only">{label}</span>
                        <span className="sm:hidden" aria-hidden>
                          {added.has(ex.id) ? <Check size={17} /> : <Plus size={17} />}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <form
                      action={addExerciseToDay}
                      onSubmit={() => setAdded((prev) => new Set(prev).add(ex.id))}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-2 transition hover:bg-surface2/70"
                    >
                      <input type="hidden" name="day_id" value={dayId} />
                      <input type="hidden" name="routine_id" value={routineId} />
                      <input type="hidden" name="exercise_id" value={ex.id} />
                      {meta}
                      <button
                        type="submit"
                        aria-label={label + " " + ex.name}
                        className="shrink-0 btn-primary rounded-lg px-3 py-1.5 text-sm"
                      >
                        <span className="sr-only sm:not-sr-only">{label}</span>
                        <span className="sm:hidden" aria-hidden>
                          {added.has(ex.id) ? <Check size={17} /> : <Plus size={17} />}
                        </span>
                      </button>
                    </form>
                  )}
                  {favoriteButton(ex)}
                </li>
              );
            })}
          </ul>
          {footer}
        </div>
      </div>
    </div>
  );
}

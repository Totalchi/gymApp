"use client";
import { SearchLabel } from "./ExerciseGuide";

import { createClient } from "@/lib/supabase/client";
import { alternatives } from "@/lib/gear";
import type { Kit } from "@/lib/offlineTraining";
import { setPresets } from "@/lib/setEntry";
import { Dumbbell, Plus, Check } from "lucide-react";
import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import { useExerciseSearch } from "./ExerciseSearch";
import { addExerciseToDay } from "@/app/routines/actions";

import { useT, useLang } from "@/components/LangProvider";
import { type Exercise } from "@/lib/types";

export function ExercisePicker({
  replacing,
  dayId,
  routineId,
  onClose,
  onPick,
  quickPick = false,
  kit,
}: {
  replacing?: string;
  dayId?: string;
  routineId?: string;
  onClose: () => void;
  /** Indien gegeven: kies een oefening (i.p.v. direct aan een dag toevoegen). */
  onPick?: (exercise: Exercise) => void;
  quickPick?: boolean;
  kit?: Kit;
}) {
  const { filters, results, footer, favoriteButton, available, showSuggestions } =
    useExerciseSearch(0, true, "", kit);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dialog = panel.current;
    const previous = document.activeElement;
    dialog?.focus({ preventScroll: true });
    function wrap(event: KeyboardEvent) {
      if (event.key !== "Tab" || !dialog) return;
      const items = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input:not(:disabled),a[href],select:not(:disabled),summary",
        ),
      ).filter((el) => el.offsetWidth > 0);
      if (!items.length) return;
      if (
        event.shiftKey &&
        (document.activeElement === items[0] || document.activeElement === dialog)
      ) {
        event.preventDefault();
        items.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
        event.preventDefault();
        items[0].focus();
      }
    }
    document.addEventListener("keydown", wrap);
    return () => {
      document.removeEventListener("keydown", wrap);
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  useEffect(() => {
    if (!replacing || kit) return;
    const controller = new AbortController();
    const supabase = createClient();
    void (async () => {
      const { data: source } = await supabase
        .from("exercises")
        .select("*")
        .eq("id", replacing)
        .abortSignal(controller.signal)
        .single();
      if (!source?.primary_muscles?.length || controller.signal.aborted) return;
      const { data } = await supabase
        .from("exercises")
        .select(
          "id,name,category,level,mechanic,force,equipment,primary_muscles,secondary_muscles,image_urls",
        )
        .overlaps("primary_muscles", source.primary_muscles)
        .neq("id", replacing)
        .limit(500)
        .abortSignal(controller.signal);
      if (!controller.signal.aborted) setCatalog([source, ...(data ?? [])] as Exercise[]);
    })().catch(() => {});
    return () => controller.abort();
  }, [replacing, kit]);
  const options =
    replacing && showSuggestions
      ? alternatives(kit?.exercises ?? catalog, replacing, available)
      : [];
  const items = [
    ...options,
    ...results.filter((ex) => ex.id !== replacing && !options.some((o) => o.id === ex.id)),
  ];
  const [added, setAdded] = useState<Set<string>>(new Set());
  const t = useT();
  const en = useLang() === "en";
  const [multiple, setMultiple] = useState(false);
  const [preset, setPreset] = useState("3x10");
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  async function addToPlan(form: FormData) {
    setFailed(false);
    setAdding(true);
    try {
      await addExerciseToDay(form);
      setAdded((prev) => new Set(prev).add(String(form.get("exercise_id"))));
    } catch {
      setFailed(true);
    } finally {
      setAdding(false);
    }
  }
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
        ref={panel}
        tabIndex={-1}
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
              className="min-h-11 rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-surface2"
            >
              {t("common.done")}
            </button>
          </div>
          {filters}
          {!onPick && (
            <label className="mt-2 flex min-h-11 items-center justify-between gap-2 text-sm text-muted">
              {en ? "Sets × reps" : "Sets × herhalingen"}
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value)}
                className="min-h-11 rounded-xl border border-primary/30 bg-canvas px-3 font-semibold text-primary"
              >
                {setPresets.map(([n, count]) => (
                  <option key={n + "x" + count} value={n + "x" + count}>
                    {n} × {count}
                  </option>
                ))}
              </select>
            </label>
          )}
          {failed && (
            <p role="alert" className="text-sm text-danger">
              {en ? "Could not add exercise. Please retry." : "Toevoegen mislukt. Probeer opnieuw."}
            </p>
          )}
          {quickPick && (
            <label className="mt-1 flex min-h-10 items-center gap-2 text-sm text-muted">
              <input
                className="size-5"
                type="checkbox"
                checked={multiple}
                onChange={(e) => setMultiple(e.target.checked)}
              />
              {en ? "Add multiple exercises" : "Meerdere oefeningen kiezen"}
            </label>
          )}
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
          <ul className="space-y-1.5">
            {options.length > 0 && (
              <li className="mb-1 px-2 text-xs font-semibold text-primary">
                {en ? "Alternatives for the same muscles" : "Alternatieven voor dezelfde spieren"}
              </li>
            )}
            {items.map((ex, index) => {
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
                    <SearchLabel exercise={ex} />
                    <p className="truncate text-xs text-faint">
                      {ex.primary_muscles.join(", ")}
                      {ex.equipment ? ` · ${ex.equipment}` : ""}
                    </p>
                  </div>
                </>
              );
              const label = added.has(ex.id) ? t("ex.addAnother") : t("ex.add");
              return (
                <li
                  key={ex.id}
                  className={
                    "flex items-center " +
                    (index < options.length ? "rounded-xl bg-primary/10" : "")
                  }
                >
                  {onPick ? (
                    <button
                      type="button"
                      onClick={() => {
                        onPick(ex);
                        if (quickPick && !multiple) onClose();
                        setAdded((prev) => new Set(prev).add(ex.id));
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-xl p-2 text-left transition hover:bg-surface2/70"
                    >
                      {meta}
                      <span className="shrink-0 btn-primary rounded-lg px-2 py-1.5 text-sm">
                        <span className="sr-only sm:not-sr-only">{label}</span>
                        <span className="sm:hidden" aria-hidden>
                          {added.has(ex.id) ? <Check size={17} /> : <Plus size={17} />}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <form action={addToPlan} className="min-w-0 flex-1">
                      <input type="hidden" name="day_id" value={dayId} />
                      <input type="hidden" name="routine_id" value={routineId} />
                      <input type="hidden" name="exercise_id" value={ex.id} />
                      <input type="hidden" name="set_preset" value={preset} />
                      <button
                        type="submit"
                        disabled={adding}
                        aria-label={label + " " + ex.name + " " + preset}
                        className="flex w-full min-w-0 items-center gap-2 rounded-xl p-2 text-left transition hover:bg-surface2/70 disabled:opacity-50"
                      >
                        {meta}
                        <span className="shrink-0 btn-primary rounded-lg px-2 py-1.5 text-sm">
                          <span className="sr-only sm:not-sr-only">{label}</span>
                          <span className="sm:hidden" aria-hidden>
                            {added.has(ex.id) ? <Check size={17} /> : <Plus size={17} />}
                          </span>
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

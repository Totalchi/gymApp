"use client";
import { SearchLabel, ExerciseGuide, AliasEditor } from "./ExerciseGuide";

import { Dumbbell } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useExerciseSearch } from "./ExerciseSearch";
import { deleteCustomExercise } from "@/app/exercises/actions";
import { ConfirmButton } from "@/components/ConfirmButton";

import { useT } from "@/components/LangProvider";
import { type Exercise } from "@/lib/types";

export function ExerciseBrowser({
  refreshKey = 0,
  muscle = "",
}: {
  refreshKey?: number;
  muscle?: string;
}) {
  const t = useT();
  const { results, filters, footer, onAlias, favoriteButton } = useExerciseSearch(
    refreshKey,
    false,
    muscle,
  );
  const [selected, setSelected] = useState<Exercise | null>(null);
  return (
    <div>
      <div className="mb-5 card-flat p-3">{filters}</div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {results.map((ex) => (
          <div className="relative min-w-0" key={ex.id}>
            <button
              onClick={() => setSelected(ex)}
              className="group flex h-full w-full flex-col overflow-hidden card text-left transition hover:-translate-y-0.5 hover:border-primary/40"
            >
              <div
                className={`relative aspect-[5/4] w-full ${ex.image_urls?.[0] ? "bg-white" : "bg-surface2 text-primary"}`}
              >
                {ex.image_urls?.[0] ? (
                  <Image
                    src={ex.image_urls[0]}
                    alt={ex.name}
                    fill
                    sizes="(max-width: 640px) 50vw, 25vw"
                    className="object-contain transition group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-3xl">
                    <Dumbbell
                      aria-hidden="true"
                      size={32}
                      className="inline-block align-text-bottom"
                    />
                  </div>
                )}
                {ex.owner_id && (
                  <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-fg">
                    {t("ex.own")}
                  </span>
                )}
              </div>
              <div className="w-full p-3">
                <p className="line-clamp-2 text-sm font-semibold">{ex.name}</p>
                <SearchLabel exercise={ex} />
                <p className="truncate text-xs capitalize text-faint">
                  {[...ex.primary_muscles, ex.equipment].filter(Boolean).join(" · ")}
                </p>
              </div>
            </button>
            {favoriteButton(ex)}
          </div>
        ))}
      </div>
      {footer}
      {selected && (
        <ExerciseModal onAlias={onAlias} exercise={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

function ExerciseModal({
  exercise,
  onClose,
  onAlias,
}: {
  onAlias: (id: string, value: string) => void;
  exercise: Exercise;
  onClose: () => void;
}) {
  const t = useT();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto card-flat"
        onClick={(e) => e.stopPropagation()}
      >
        {exercise.image_urls.length > 0 ? (
          <div className="grid grid-cols-2 gap-1 bg-white">
            {exercise.image_urls.slice(0, 2).map((url) => (
              <div key={url} className="relative aspect-square">
                <Image src={url} alt={exercise.name} fill sizes="50vw" className="object-cover" />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-32 items-center justify-center bg-surface2 text-4xl">
            <Dumbbell aria-hidden="true" size={32} className="inline-block align-text-bottom" />
          </div>
        )}
        <div className="p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <h2 className="text-xl font-bold">{exercise.name}</h2>
            <button
              onClick={onClose}
              className="rounded-lg px-3 py-1 text-sm text-muted hover:bg-surface2"
            >
              {t("common.close")}
            </button>
          </div>
          <div className="mb-4 flex flex-wrap gap-2 text-xs">
            {[exercise.equipment, exercise.level, exercise.mechanic, ...exercise.primary_muscles]
              .filter(Boolean)
              .map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-surface2 px-2.5 py-1 capitalize text-muted"
                >
                  {tag}
                </span>
              ))}
          </div>
          <Link
            className="mb-4 inline-flex min-h-11 items-center text-primary"
            href={`/exercises/${exercise.id}`}
          >
            {t("nav.progress")} →
          </Link>
          <ExerciseGuide exercise={exercise} />
          <AliasEditor exercise={exercise} onAlias={onAlias} />
          {exercise.owner_id && (
            <form action={deleteCustomExercise} className="mt-5">
              <input type="hidden" name="id" value={exercise.id} />
              <ConfirmButton
                message={t("confirm.exercise")}
                confirmLabel={t("common.delete")}
                cancelLabel={t("common.cancel")}
                className="text-sm text-faint transition hover:text-danger"
              >
                {t("ex.deleteCustom")}
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

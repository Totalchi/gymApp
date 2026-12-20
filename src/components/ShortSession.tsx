"use client";
import { useState, useRef } from "react";
import { timePlan, type TimeBlock } from "@/lib/liftTools";
import { useLang } from "./LangProvider";

export function ShortSession({
  groups,
  rest,
  owner,
  apply,
}: {
  groups: TimeBlock[];
  rest: number;
  owner: string;
  apply: (keep: Set<number>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [minutes, setMinutes] = useState(20);
  const [main, setMain] = useState<string[]>([]);
  const en = useLang() === "en";
  const key = "gym-priorities:" + owner;
  const plan = timePlan(groups, minutes, main, rest);
  const skipped = groups.filter((_, i) => !plan.kept.has(i));
  return (
    <>
      <button
        className="min-h-11 w-full text-left text-sm text-primary"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          try {
            const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
            if (Array.isArray(saved)) setMain(saved);
          } catch {}
          ref.current?.showModal();
        }}
      >
        {en ? "Shorten workout" : "Training inkorten"}
      </button>
      <dialog
        ref={ref}
        aria-labelledby="short-title"
        className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94%,420px)] overflow-y-auto rounded-2xl border border-line bg-surface p-4 text-fg backdrop:bg-black/65"
      >
        <h2 id="short-title" className="text-xl font-bold">
          {en ? "Time left" : "Hoeveel tijd heb je nog?"}
        </h2>
        <div className="my-3 flex gap-2">
          {[20, 35, 60].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={minutes === n}
              onClick={() => setMinutes(n)}
              className="min-h-11 flex-1 rounded-xl bg-canvas text-sm font-bold aria-pressed:bg-primary aria-pressed:text-primary-fg"
            >
              {n} min
            </button>
          ))}
        </div>
        <p className="mb-1 text-sm text-muted">
          {en
            ? "Tick priority lifts to keep. Started exercises and supersets stay together."
            : "Vink je hoofdoefeningen aan. Begonnen oefeningen blijven staan en supersets blijven samen."}
        </p>
        {groups.map((g, i) => (
          <label
            className="flex min-h-11 items-center gap-2 border-b border-line py-2 text-sm"
            key={i}
          >
            <input
              type="checkbox"
              className="size-5 shrink-0"
              checked={main.includes(g.exerciseId)}
              onChange={(e) => {
                const next = e.target.checked
                  ? [...main, g.exerciseId]
                  : main.filter((s) => s !== g.exerciseId);
                setMain(next);
                try {
                  localStorage.setItem(key, JSON.stringify(next));
                } catch {}
              }}
            />
            <span className="min-w-0 flex-1">{g.name}</span>
            {!plan.kept.has(i) && <span className="text-warning">{en ? "Skip" : "Vervalt"}</span>}
          </label>
        ))}
        <p className="mt-3 text-sm font-semibold" role="status">
          {en ? "Estimate" : "Schatting"} · {plan.minutes} min{" "}
          {plan.minutes > minutes && (en ? "· Over budget" : "· Langer dan voorzien")}
        </p>
        <p className="my-2 text-xs text-muted">
          {en
            ? "45 s per set plus rest between rounds and 1 min per change. Your routine stays unchanged."
            : "45 s per set, rust tussen de rondes en 1 min per wissel. Je basisschema blijft hetzelfde."}
        </p>
        <div className="flex gap-2">
          <button className="btn-ghost" type="button" onClick={() => ref.current?.close()}>
            {en ? "Cancel" : "Annuleren"}
          </button>
          <button
            className="btn-primary flex-1 disabled:opacity-50"
            type="button"
            disabled={!skipped.length}
            onClick={() => {
              ref.current?.close();
              apply(plan.kept);
            }}
          >
            {skipped.length
              ? en
                ? "Skip " + skipped.length
                : skipped.length + " overslaan"
              : en
                ? "Keep all"
                : "Alles behouden"}
          </button>
        </div>
      </dialog>
    </>
  );
}

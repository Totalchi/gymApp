"use client";
import { useState, useRef } from "react";
import { useLang } from "./LangProvider";
import { useRouter } from "next/navigation";
import { planFromSession } from "@/app/routines/actions";
import { ListPlus } from "lucide-react";

type PlanChoice = { id: string; name: string; position: number; sets: number; reps: number };
export function SessionPlan({
  session,
  title,
  options,
}: {
  session: string;
  title: string;
  options: PlanChoice[];
}) {
  const en = useLang() === "en",
    router = useRouter();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const request = useRef("");
  const [selected, setSelected] = useState(options.map(() => true));
  if (!options.length) return null;
  return (
    <details className="card-flat mt-5 p-4 text-left">
      <summary className="cursor-pointer py-2 font-semibold text-primary">
        <ListPlus className="mr-2 inline" size={20} />
        {en ? "Create routine from workout" : "Maak een schema van deze training"}
      </summary>
      <p className="my-2 text-sm text-muted">
        {en
          ? "Select your exercises and targets. We leave out notes, weights, checkmarks and warm-ups."
          : "Kies je oefeningen en doelen. Notities, gewichten, vinkjes en opwarming blijven bij deze training."}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const fd = new FormData(e.currentTarget);
          const items = options.flatMap((o, i) =>
            selected[i]
              ? [
                  {
                    id: o.id,
                    position: o.position,
                    sets: Number(fd.get("sets" + i)),
                    reps: Number(fd.get("reps" + i)),
                  },
                ]
              : [],
          );
          if (!items.length) return;
          setError(false);
          setBusy(true);
          try {
            request.current ||= crypto.randomUUID();
            const id = await planFromSession(
              session,
              String(fd.get("title")).trim(),
              items,
              request.current,
            );
            if (!id) throw Error();
            router.push("/routines/" + id);
          } catch {
            setError(true);
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="min-w-0">
          <label className="block text-sm">
            {en ? "Routine name" : "Naam van het schema"}
            <input
              name="title"
              className="input mt-1 min-w-0"
              required
              maxLength={90}
              defaultValue={title.slice(0, 90)}
            />
          </label>
          {options.map((o, i) => (
            <div key={i} className="border-b border-line py-2">
              <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-5 shrink-0"
                  checked={selected[i]}
                  onChange={() => setSelected(selected.map((v, k) => (k === i ? !v : v)))}
                />
                {o.name}
              </label>
              {selected[i] && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="min-w-0 text-xs text-muted">
                    Sets
                    <input
                      className="input mt-1"
                      type="number"
                      inputMode="numeric"
                      name={"sets" + i}
                      required
                      min={1}
                      max={50}
                      defaultValue={o.sets}
                    />
                  </label>
                  <label className="min-w-0 text-xs text-muted">
                    {en ? "Reps" : "Herhalingen"}
                    <input
                      className="input mt-1"
                      type="number"
                      inputMode="numeric"
                      name={"reps" + i}
                      min={1}
                      max={999}
                      required
                      defaultValue={o.reps}
                    />
                  </label>
                </div>
              )}
            </div>
          ))}
          {error && (
            <p role="alert" className="my-2 text-warning">
              {en ? "Could not confirm. Retry." : "Opslaan niet bevestigd. Probeer opnieuw."}
            </p>
          )}
          <button
            type="submit"
            className="btn-primary mt-3 w-full disabled:opacity-50"
            disabled={!selected.some(Boolean)}
          >
            {busy ? "…" : en ? "Create routine" : "Schema aanmaken"}
          </button>
        </fieldset>
      </form>
    </details>
  );
}

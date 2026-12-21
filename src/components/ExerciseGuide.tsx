"use client";
import { useState } from "react";
import type { Exercise } from "@/lib/types";
import { guide } from "@/lib/exerciseGuide";
import { createClient } from "@/lib/supabase/client";
import { prepare } from "@/lib/device";
import { useLang, useT } from "./LangProvider";

export function SearchLabel({ exercise: e }: { exercise: Exercise }) {
  const title = useLang() === "nl" ? guide(e.id)?.[0] : undefined;
  return e.alias || title ? (
    <p className="text-xs text-primary mt-1 break-words">{e.alias || title}</p>
  ) : null;
}
export function ExerciseGuide({ exercise: e }: { exercise: Exercise }) {
  const t = useT(),
    nl = useLang() === "nl" ? guide(e.id) : null;
  const steps = (items: string[]) => (
    <ol className="list-decimal space-y-2 pl-5 text-sm text-muted marker:text-primary">
      {items.map((s, i) => (
        <li key={i}>{s}</li>
      ))}
    </ol>
  );
  if (!nl)
    return e.instructions?.length ? (
      steps(e.instructions)
    ) : (
      <p className="text-sm text-faint">{t("ex.noExplanation")}</p>
    );
  return (
    <div>
      <h3 className="font-semibold mb-2">{nl[0]}</h3>
      {steps(nl.slice(1))}
      {!!e.instructions?.length && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-primary py-3">
            Originele uitleg in het Engels
          </summary>
          {steps(e.instructions)}
        </details>
      )}
    </div>
  );
}
export function AliasEditor({
  exercise: e,
  onAlias,
}: {
  exercise: Exercise;
  onAlias: (id: string, value: string) => void;
}) {
  const en = useLang() === "en";
  const [saved, setSaved] = useState(e.alias ?? ""),
    [value, setValue] = useState(saved);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  async function save(label: string) {
    setBusy(true);
    setStatus("");
    try {
      const table = createClient().from("exercise_aliases");
      const { error } = await (label
        ? table.upsert({ exercise_id: e.id, alias: label }, { onConflict: "user_id,exercise_id" })
        : table.delete().eq("exercise_id", e.id));
      if (error) throw error;
      setSaved(label);
      setValue(label);
      onAlias(e.id, label);
      setStatus(en ? "Saved. Updating offline search…" : "Opgeslagen. Offline zoeken bijwerken…");
      try {
        let kit = await prepare(true);
        if ((kit.exercises.find((ex) => ex.id === e.id)?.alias ?? "") !== label)
          kit = await prepare(true);
        if ((kit.exercises.find((ex) => ex.id === e.id)?.alias ?? "") !== label)
          throw Error("Stale download");
        setStatus(en ? "Saved for online and offline search." : "Online en offline bijgewerkt.");
      } catch {
        setStatus(
          en
            ? "Saved online. Refresh your offline copy."
            : "Online bewaard. Vernieuw je offline kopie.",
        );
      }
    } catch {
      setStatus(
        en ? "Couldn't save. Check your connection." : "Opslaan mislukt. Controleer je verbinding.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="rounded-2xl bg-surface2 p-3 mt-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!busy && value.trim() && value.trim() !== saved) void save(value.trim());
      }}
    >
      <label className="text-sm font-semibold" htmlFor="alias">
        {en ? "Personal search name" : "Eigen zoeknaam"}
      </label>
      <p className="text-xs text-muted mb-2">
        {en ? "Only you can search by this name." : "Alleen jij kunt op deze naam zoeken."}
      </p>
      <div className="flex gap-2">
        <input
          className="min-w-0 flex-1 bg-canvas text-base px-3 rounded-xl"
          id="alias"
          maxLength={60}
          placeholder={en ? "E.g. Blue machine 4" : "Bv. Blauw toestel 4"}
          disabled={busy}
          value={value}
          onChange={(ev) => {
            setValue(ev.target.value);
            setStatus("");
          }}
        />
        <button
          className="btn-primary min-h-11 text-sm px-3 disabled:opacity-50"
          disabled={busy || !value.trim() || saved === value.trim()}
        >
          {en ? "Save" : "Bewaar"}
        </button>
      </div>
      {saved && (
        <button
          className="min-h-11 text-sm text-muted"
          type="button"
          onClick={() => save("")}
          disabled={busy}
        >
          {en ? "Remove search name" : "Zoeknaam wissen"}
        </button>
      )}
      <p role="status" className="text-sm text-muted">
        {status}
      </p>
    </form>
  );
}

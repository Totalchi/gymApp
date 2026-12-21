"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function RotationControl({
  id,
  owner,
  initial,
  en,
}: {
  id: string;
  owner: string;
  initial: boolean;
  en: boolean;
}) {
  const router = useRouter();
  const [rotate, setRotate] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { data } = await createClient()
        .from("routines")
        .update({ rotate_days: !rotate })
        .eq("id", id)
        .eq("user_id", owner)
        .select("rotate_days")
        .single()
        .throwOnError();
      if (data?.rotate_days !== !rotate) throw Error("Mode not confirmed");
      setRotate(data.rotate_days);
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card-flat mb-4 p-4">
      <h2 className="font-bold" aria-live="polite">
        {rotate ? (en ? "In sequence" : "Vaste volgorde") : en ? "Weekly plan" : "Weekplanning"}
      </h2>
      <p className="my-2 text-sm text-muted">
        {rotate
          ? en
            ? "Today suggests the next training day after your last completed one. Rest days are skipped."
            : "Vandaag toont de volgende trainingsdag na je laatste afgeronde dag. Rustdagen worden overgeslagen."
          : en
            ? "Use weekdays, or rotate through the workouts at your own pace."
            : "Gebruik vaste weekdagen of volg de trainingen op je eigen tempo."}
      </p>
      <button
        className="btn-ghost w-full"
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={toggle}
      >
        {busy
          ? en
            ? "Saving…"
            : "Bezig met opslaan…"
          : rotate
            ? en
              ? "Use weekdays"
              : "Gebruik weekdagen"
            : en
              ? "Follow in order"
              : "Volg vaste volgorde"}
      </button>
      {failed && (
        <p role="alert" className="mt-2 text-sm text-warning">
          {en
            ? "Change not confirmed. Check your connection and try again."
            : "Wijziging niet bevestigd. Controleer je verbinding en probeer opnieuw."}
        </p>
      )}
    </div>
  );
}

"use client";
import { useState } from "react";
import { useRefresh } from "@/lib/useRefresh";
import { BellRing } from "lucide-react";
import { openDb } from "@/lib/supabase/lazy";

type Plan = {
  enabled: boolean;
  weekdays: number[];
  at_minute: number;
  quiet_start: number;
  quiet_end: number;
};
const show = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
export function ReminderPlan({
  en,
  initial,
  uid,
}: {
  en: boolean;
  initial: Plan | null;
  uid: string;
}) {
  const refreshPage = useRefresh();
  const [p, set] = useState<Plan>(
    initial ?? {
      enabled: true,
      weekdays: [1, 3, 5],
      at_minute: 1080,
      quiet_start: 1320,
      quiet_end: 480,
    },
  );
  const [saved, save] = useState(initial);
  const [state, status] = useState("idle");
  const change = (x: Partial<Plan>) => {
    set({ ...p, ...x });
    status("idle");
  };
  const { quiet_start: a, quiet_end: b, at_minute: m } = p;
  const quiet = p.enabled && (a < b ? m >= a && m < b : a > b && (m >= a || m < b));
  const days = en
    ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
    : ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
  const full = en
    ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    : ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];
  function clock(k: "at_minute" | "quiet_start" | "quiet_end", label: string) {
    return (
      <label className="text-sm min-w-0 block">
        {label}
        <input
          type="time"
          required
          value={show(p[k])}
          className="input block mt-1 min-w-0 w-full"
          onChange={(e) => {
            if (e.target.value) change({ [k]: e.target.valueAsNumber / 60000 });
          }}
        />
      </label>
    );
  }
  return (
    <details className="card-flat mb-4 p-4">
      <summary className="cursor-pointer min-h-11">
        <BellRing size={18} className="mr-2 inline text-primary" />
        <strong>{en ? "My reminders" : "Mijn herinneringen"}</strong>
        <span className="block text-sm mt-1 text-muted">
          {saved
            ? saved.enabled
              ? saved.weekdays.map((d) => days[d - 1]).join(" · ") + " · " + show(saved.at_minute)
              : en
                ? "Off"
                : "Uit"
            : en
              ? "Choose your time and days"
              : "Kies zelf je tijd en dagen"}
        </span>
      </summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (quiet || !p.weekdays.length || state === "saving") return;
          status("saving");
          try {
            const { data } = await (
              await openDb()
            )
              .from("reminder_plans")
              .upsert({ ...p, user_id: uid }, { onConflict: "user_id" })
              .select("enabled,weekdays,at_minute,quiet_start,quiet_end")
              .single()
              .throwOnError();
            save(data);
            status("ok");
            refreshPage();
          } catch {
            status("error");
          }
        }}
      >
        <fieldset disabled={state === "saving"} className="mt-4 space-y-4 min-w-0">
          <label className="flex items-center gap-3 min-h-11">
            <input
              className="size-5"
              type="checkbox"
              checked={p.enabled}
              onChange={(e) =>
                change({
                  enabled: e.target.checked,
                  weekdays: p.weekdays.length ? p.weekdays : [1, 3, 5],
                })
              }
            />
            {en ? "Personal reminders on" : "Persoonlijke herinneringen aan"}
          </label>
          {p.enabled && (
            <>
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-1">
                {days.map((day, i) => (
                  <button
                    type="button"
                    className="min-w-11 min-h-11 rounded-xl bg-surface2 aria-pressed:bg-primary aria-pressed:text-primary-fg font-semibold"
                    aria-label={full[i]}
                    aria-pressed={p.weekdays.includes(i + 1)}
                    key={day}
                    onClick={() =>
                      change({
                        weekdays: p.weekdays.includes(i + 1)
                          ? p.weekdays.filter((n) => n !== i + 1)
                          : [...p.weekdays, i + 1].sort(),
                      })
                    }
                  >
                    {day}
                  </button>
                ))}
              </div>
              {clock("at_minute", en ? "Time in Brussels" : "Tijd in Brussel")}
              <div className="grid grid-cols-2 gap-3">
                {clock("quiet_start", en ? "Quiet from" : "Stil vanaf")}
                {clock("quiet_end", en ? "Quiet until" : "Stil tot")}
              </div>
              <p className="text-sm text-muted">
                {en
                  ? "Use equal times to turn quiet hours off. Skip days with a synced, finished workout."
                  : "Dezelfde begin- en eindtijd schakelen stille uren uit. Na een gesynchroniseerde, afgeronde training slaan we die dag over."}
              </p>
            </>
          )}
          {quiet && (
            <p role="alert" className="text-warning">
              {en ? "Choose a time outside quiet hours." : "Kies een tijd buiten je stille uren."}
            </p>
          )}
          {!p.weekdays.length && (
            <p role="alert">{en ? "Select a day." : "Kies minstens één dag."}</p>
          )}
          <p className="text-xs text-muted">
            {en
              ? "Saving replaces smart reminders. Messages appear here. Phone alerts also require push."
              : "Bewaren vervangt slimme herinneringen. Meldingen verschijnen hier. Voor een melding op je telefoon moet ook push aanstaan."}
          </p>
          <button
            disabled={quiet || !p.weekdays.length}
            className="btn-primary w-full disabled:opacity-50"
          >
            {en ? "Save schedule" : "Planning bewaren"}
          </button>
          <p role="status" className="text-sm">
            {state === "ok"
              ? en
                ? "Schedule saved"
                : "Planning bewaard"
              : state === "error"
                ? en
                  ? "Not saved. Try again."
                  : "Niet bewaard. Probeer opnieuw."
                : ""}
          </p>
        </fieldset>
      </form>
    </details>
  );
}

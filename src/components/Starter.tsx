"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronDown, CalendarDays } from "lucide-react";
import { gear, starter, starterTitle, type Gear } from "@/lib/starter";
import { makeStarter } from "@/app/routines/programActions";
import { useLang } from "./LangProvider";

const button = (active: boolean) =>
  "rounded-xl min-h-11 px-1 text-sm font-semibold transition-colors " +
  (active ? "bg-primary text-primary-fg" : "bg-surface2 text-muted hover:text-fg");
export function Starter() {
  const en = useLang() === "en",
    router = useRouter();
  const [days, setDays] = useState([0, 3]),
    [minutes, setMinutes] = useState(35),
    [equipment, setEquipment] = useState<Gear>("dumbbells");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const request = useRef("");
  const p = { days, minutes, equipment };
  const list = starter(p);
  const labels = en
    ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
  const full = en
    ? ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    : ["Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"];
  async function save() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      request.current ||= crypto.randomUUID();
      if (!(await makeStarter(request.current, p))) throw new Error();
      router.push("/routines/" + request.current);
    } catch {
      setBusy(false);
      setError(true);
    }
  }
  return (
    <section className="card-flat mx-auto max-w-xl p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <CalendarDays size={18} />
          {en ? "Quick start" : "Snelle start"}
        </p>
        <a href="/templates" className="inline-flex min-h-11 items-center text-sm text-muted">
          {en ? "Skip" : "Overslaan"}
        </a>
      </div>
      <h1 className="mb-5 text-2xl font-bold tracking-tight">
        {en ? "Build your training week" : "Stel je trainingsweek samen"}
      </h1>
      <fieldset disabled={busy} className="space-y-5">
        <div>
          <h2 className="font-semibold">
            {en ? "Which days work for you?" : "Welke dagen passen voor jou?"}
          </h2>
          <p className="mb-2 text-xs text-muted">
            {en ? "Choose 1 to 4 days" : "Kies 1 tot 4 dagen"}
          </p>
          <div className="grid grid-cols-7 gap-1">
            {labels.map((label, i) => (
              <button
                type="button"
                className={button(days.includes(i)) + " disabled:opacity-60"}
                key={i}
                aria-label={full[i]}
                aria-pressed={days.includes(i)}
                disabled={days.includes(i) ? days.length === 1 : days.length === 4}
                onClick={() => {
                  request.current = "";
                  setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i]);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <h2 className="mb-2 font-semibold">{en ? "Time per workout" : "Tijd per training"}</h2>
          <div className="grid grid-cols-3 gap-2">
            {[20, 35, 60].map((n) => (
              <button
                type="button"
                className={button(n === minutes)}
                aria-pressed={n === minutes}
                key={n}
                onClick={() => {
                  request.current = "";
                  setMinutes(n);
                }}
              >
                {n} min
              </button>
            ))}
          </div>
        </div>
        <div>
          <h2 className="mb-2 font-semibold">
            {en ? "Available equipment" : "Beschikbaar materiaal"}
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {gear.map((g, i) => (
              <button
                type="button"
                className={button(g === equipment)}
                aria-pressed={g === equipment}
                key={g}
                onClick={() => {
                  request.current = "";
                  setEquipment(g);
                }}
              >
                {[en ? "None" : "Geen", "Dumbbells", "Gym"][i]}
              </button>
            ))}
          </div>
        </div>
      </fieldset>
      <div className="mt-6 rounded-2xl border border-primary/30 bg-primary/5 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          {en ? "Your preview" : "Jouw voorstel"}
        </p>
        <h2 className="mt-1 text-lg font-bold" aria-live="polite">
          {starterTitle(p, en)}
        </h2>
        <p className="my-2 text-sm leading-relaxed text-muted">
          {en
            ? "Each workout covers multiple muscle groups. For this time budget we picked"
            : "Elke training combineert meerdere spiergroepen. Voor deze tijd kozen we"}{" "}
          {list[0].items.length} {en ? "exercises and" : "oefeningen en"}{" "}
          {list[0].items.reduce((sum, s) => sum + s.sets, 0)}{" "}
          {en
            ? "sets per day. Duration is an estimate."
            : "sets per dag. De duur is een schatting."}
        </p>
        {list.map((day, i) => (
          <details key={day.weekday} open={i === 0} className="border-t border-line">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold">
              <span>
                {full[day.weekday]} · {day.name}
              </span>
              <ChevronDown size={16} />
            </summary>
            <ul className="space-y-2 pb-4">
              {day.items.map((e) => (
                <li key={e.id} className="flex justify-between gap-2 text-sm">
                  <span>{e.id.replaceAll("_", " ")}</span>
                  <strong className="shrink-0 tabular-nums">
                    {e.sets} × {e.reps}
                  </strong>
                </li>
              ))}
            </ul>
          </details>
        ))}
        <p className="mt-2 text-xs text-muted">
          {en
            ? "You choose the weights and can edit every day later."
            : "Je kiest zelf het gewicht en kunt elke dag later aanpassen."}
        </p>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {en ? "Could not confirm. Retry." : "Opslaan niet bevestigd. Probeer opnieuw."}
        </p>
      )}
      <button
        type="button"
        onClick={save}
        disabled={busy}
        className="btn-primary mt-4 flex min-h-12 w-full items-center justify-center gap-2"
      >
        {busy ? (
          <>
            <Check size={18} />
            {en ? "Saving…" : "Opslaan…"}
          </>
        ) : (
          <>
            {en ? "Create this routine" : "Maak dit schema"}
            <ArrowRight size={18} />
          </>
        )}
      </button>
    </section>
  );
}

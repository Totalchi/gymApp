"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarClock, CheckCircle2, Undo2 } from "lucide-react";
import { useLang } from "@/components/LangProvider";
import { trainingWeek, shiftDay } from "@/lib/training";
import {
  calendar,
  keyFor,
  preview,
  type CalendarPlan,
  type Entry,
  type Exceptions,
  type ShiftRequest,
  type Visit,
} from "@/lib/calendar";
import { moveDay } from "./actions";

export function Planner({
  plans,
  saved,
  visits,
  today,
}: {
  plans: CalendarPlan[];
  saved: Exceptions[];
  visits: Visit[];
  today: string;
}) {
  const en = useLang() === "en";
  const [offset, setOffset] = useState(0);
  const [records, setRecords] = useState(saved);
  const [draft, setDraft] = useState<ShiftRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const week = trainingWeek(shiftDay(today, 7 * offset));
  const date = (day: string) =>
    new Date(day).toLocaleDateString(en ? "en-GB" : "nl-BE", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const entries = plans
    .flatMap((p) => calendar(p, records.find((s) => s.routine_id === p.id)?.moves, visits, today))
    .sort((a, b) => a.date.localeCompare(b.date));
  const scheduled = entries.filter((e) => week.includes(e.date));
  const finished = visits.filter((v) => !v.active && week.includes(v.date));
  const done = scheduled.filter((e) => e.visit && !e.visit.active);
  const missed = entries.filter(
    (e) =>
      e.date >= shiftDay(today, -7) &&
      e.date < today &&
      !e.visit &&
      !visits.some((v) => v.active && v.day_id === e.day) &&
      e.date < shiftDay(e.from, 14),
  );
  const following = scheduled.find((e) => e.date >= today && !e.visit);
  const current = plans.find((p) => p.id === draft?.routine);
  const check =
    current && draft
      ? preview(
          current,
          records.find((r) => r.routine_id === current.id),
          visits,
          today,
          draft,
        )
      : null;
  function open(routine: string, entry?: Entry) {
    const min = entry && entry.date >= today ? shiftDay(entry.date, 1) : today;
    const free = Array.from({ length: 15 }, (_, i) => shiftDay(min, i)).find(
      (day) =>
        !entries.some((e) => e.date === day) &&
        !visits.some((v) => v.date === day) &&
        (!entry || day <= shiftDay(entry.from, 14)),
    );
    setDraft({
      routine,
      day: entry?.day ?? "",
      from: entry?.from ?? "",
      to: free ?? min,
      rest: false,
      revision: records.find((s) => s.routine_id === routine)?.revision ?? null,
      undo: !entry,
    });
    setFailed(false);
    setMessage("");
    requestAnimationFrame(() => document.getElementById("change-plan")?.focus());
  }
  async function apply() {
    if (!draft || !check?.changes || busy) return;
    setBusy(true);
    try {
      const record = await moveDay(
        draft,
        JSON.stringify(check.changes.map((c) => [c.day, c.from, c.old, c.date, c.name])),
      );
      if (!record) throw Error();
      setRecords((old) => [...old.filter((r) => r.routine_id !== record.routine_id), record]);
      setMessage(
        draft.undo
          ? en
            ? "Original dates restored."
            : "Oorspronkelijke datums hersteld."
          : en
            ? "Saved for these dates. Your weekly routine stays the same."
            : "Datums aangepast. Je vaste weekdagen blijven hetzelfde.",
      );
      if (!draft.undo)
        setOffset(
          Math.round(
            (Date.parse(trainingWeek(draft.to)[0]) - Date.parse(trainingWeek(today)[0])) /
              604800000,
          ),
        );
      setDraft(null);
      requestAnimationFrame(() => document.getElementById("plan-status")?.focus());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">{en ? "Your week" : "Jouw week"}</h1>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-surface2 p-1">
        {[-1, 0, 1].map((n, i) => (
          <button
            type="button"
            className="min-h-11 rounded-xl px-1 text-sm font-semibold text-muted aria-pressed:bg-primary aria-pressed:text-primary-fg"
            key={n}
            disabled={busy}
            aria-pressed={offset === n}
            onClick={() => {
              setOffset(n);
              setDraft(null);
              setMessage("");
            }}
          >
            {
              (en ? ["Last week", "This week", "Next week"] : ["Vorige", "Deze week", "Volgende"])[
                i
              ]
            }
          </button>
        ))}
      </div>
      <div className="card-flat p-4">
        <p className="text-sm text-muted">
          {date(week[0])} – {date(week[6])}
        </p>
        {offset >= 1 && (
          <div className="flex items-center justify-between text-sm text-primary">
            <button
              type="button"
              className="min-h-11"
              disabled={busy}
              onClick={() => {
                setOffset(offset - 1);
                setDraft(null);
              }}
            >
              ← {en ? "Earlier" : "Eerder"}
            </button>
            {offset < 3 && (
              <button
                type="button"
                className="min-h-11"
                disabled={busy}
                onClick={() => {
                  setOffset(offset + 1);
                  setDraft(null);
                }}
              >
                {en ? "Later" : "Later"} →
              </button>
            )}
          </div>
        )}
        <div className="my-3 grid grid-cols-2 gap-3">
          <a href="#agenda" className="rounded-xl bg-primary/10 p-3">
            <strong className="block text-2xl text-primary">
              {done.length} / {scheduled.length}
            </strong>
            <span className="text-xs">{en ? "Plan completed" : "Plan gevolgd"}</span>
          </a>
          <a href="#agenda" className="rounded-xl bg-surface2 p-3">
            <strong className="block text-2xl">{finished.length}</strong>
            <span className="text-xs">{en ? "Total completed" : "Totaal afgerond"}</span>
          </a>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          {en
            ? "Only fixed weekdays are scheduled. Free workouts and rotations count towards the total."
            : "Je planning volgt vaste weekdagen. Het totaal telt ook vrije trainingen en rotaties."}
        </p>
      </div>
      {offset === 0 && !missed.length && following && !draft && (
        <Link
          className="block rounded-2xl bg-primary/10 px-4 py-3 text-sm text-primary"
          href={"/routines/" + following.routine}
        >
          {en ? "Next session" : "Volgende training"} · {date(following.date)}
          <strong className="block break-words">{following.name} →</strong>
        </Link>
      )}
      {offset === 0 && !!missed.length && !draft && (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <CalendarClock size={18} />
            {en ? "Missed a session?" : "Training gemist?"}
          </h2>
          <p className="my-2 text-sm text-muted">
            {en
              ? "No matching session in the last seven days on these dates. Check offline sync first."
              : "Geen training gevonden op deze dagen. Controleer eerst of je offline trainingen al gesynchroniseerd zijn."}
          </p>
          {missed.map((e) => (
            <button
              type="button"
              key={keyFor(e)}
              onClick={() => open(e.routine, e)}
              className="flex min-h-12 w-full items-center justify-between gap-2 border-t border-line py-2 text-left text-sm"
            >
              <span className="min-w-0 break-words">
                {e.name}
                <small className="block text-muted">
                  {date(e.date)} · {e.plan}
                </small>
              </span>
              <strong className="shrink-0 text-primary">{en ? "Move" : "Verschuif"} →</strong>
            </button>
          ))}
        </div>
      )}
      {draft && check && current && (
        <section
          tabIndex={-1}
          id="change-plan"
          className="scroll-mt-20 rounded-2xl border border-primary/40 bg-surface p-4 outline-none"
        >
          <p className="break-words text-xs font-semibold text-primary">{current.name}</p>
          <h2 className="mb-3 text-xl font-bold">
            {draft.undo
              ? en
                ? "Restore dates?"
                : "Datums herstellen?"
              : en
                ? "Move session"
                : "Training verschuiven"}
          </h2>
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            {!draft.undo && (
              <>
                <label className="block text-sm">
                  {en ? "New date" : "Nieuwe datum"}
                  <input
                    type="date"
                    className="input mt-1 min-w-0 max-w-full"
                    min={
                      [
                        today,
                        shiftDay(
                          entries.find(
                            (e) =>
                              e.routine === draft.routine &&
                              e.day === draft.day &&
                              e.from === draft.from,
                          )?.date ?? draft.from,
                          1,
                        ),
                      ].sort()[1]
                    }
                    max={shiftDay(draft.from, 14)}
                    value={draft.to}
                    onChange={(e) => setDraft({ ...draft, to: e.target.value })}
                  />
                </label>
                {[
                  en ? "This session only" : "Alleen deze training",
                  en ? "Also move later sessions in that week" : "Ook de rest van die week",
                ].map((label, i) => (
                  <label className="flex min-h-11 items-center gap-3 text-sm" key={i}>
                    <input
                      type="radio"
                      className="size-5 shrink-0 accent-primary"
                      name="scope"
                      checked={draft.rest === !!i}
                      onChange={() => setDraft({ ...draft, rest: !!i })}
                    />
                    {label}
                  </label>
                ))}
                <p className="text-xs text-muted">
                  {en
                    ? "Within this routine, up to 14 days after each original date. Finished sessions and subsequent weeks stay in place."
                    : "Alleen binnen dit schema, tot 14 dagen na de oorspronkelijke datum. Afgeronde trainingen en volgende weken blijven staan."}
                </p>
              </>
            )}
            <div className="rounded-xl bg-canvas p-3 text-sm" aria-live="polite">
              {check.changes
                ? check.changes.map((c) => (
                    <div key={keyFor(c)} className="py-1">
                      <strong className="block break-words">{c.name}</strong>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span>{date(c.old)}</span>
                        <ArrowRight size={14} />
                        <strong className="text-primary">{date(c.date)}</strong>
                      </div>
                      {entries.some((e) => e.routine !== c.routine && e.date === c.date) && (
                        <span className="text-xs text-warning">
                          {en
                            ? "Another routine is also scheduled."
                            : "Er staat ook een ander schema op deze dag."}
                        </span>
                      )}
                    </div>
                  ))
                : check.error === "occupied"
                  ? en
                    ? "This routine already has a session there. Pick another day or move the rest too."
                    : "Er staat al een training van dit schema op die dag. Kies een andere datum of schuif de rest mee."
                  : check.error === "date"
                    ? en
                      ? "Pick a later day within the 14-day window."
                      : "Kies een latere dag binnen de termijn van 14 dagen."
                    : en
                      ? "This change is no longer available."
                      : "Deze wijziging is niet meer beschikbaar."}
            </div>
            {failed && (
              <p role="alert" className="text-sm text-warning">
                {en
                  ? "Could not confirm. Reload to see the latest dates."
                  : "Wijziging niet bevestigd. Herlaad om de laatste datums te zien."}{" "}
                <a className="underline" href="/planning">
                  {en ? "Reload" : "Herladen"}
                </a>
              </p>
            )}
            <button
              type="button"
              className="btn-primary w-full disabled:opacity-50"
              onClick={apply}
              disabled={!check.changes || failed}
            >
              {busy
                ? "…"
                : draft.undo
                  ? en
                    ? "Restore dates"
                    : "Datums herstellen"
                  : en
                    ? "Save changes"
                    : "Wijzigingen opslaan"}
            </button>
            <button
              type="button"
              className="min-h-11 w-full text-sm text-muted"
              onClick={() => setDraft(null)}
            >
              {en ? "Cancel" : "Annuleren"}
            </button>
          </fieldset>
        </section>
      )}
      <div
        id="plan-status"
        role="status"
        tabIndex={-1}
        className="text-sm text-success outline-none"
      >
        {message}
      </div>
      {!draft &&
        records
          .filter(
            (r) =>
              r.previous &&
              plans.some((p) => p.id === r.routine_id) &&
              r.moves.some((m) => m?.to >= today),
          )
          .map((r) => (
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-primary"
              key={r.routine_id}
              onClick={() => open(r.routine_id)}
            >
              <Undo2 className="shrink-0" size={16} />
              {en ? "Undo last move" : "Laatste verschuiving terugdraaien"} ·{" "}
              {plans.find((p) => p.id === r.routine_id)?.name}
            </button>
          ))}
      <div id="agenda" className="scroll-mt-20 card-flat px-4">
        {week.map((d) => {
          const list = scheduled.filter((e) => e.date === d);
          const extra = visits.filter(
            (v) => v.date === d && !list.some((e) => e.visit?.id === v.id),
          );
          return (
            <div key={d} className="border-b border-line py-3 last:border-0">
              <h3 className={"text-sm font-bold " + (d === today ? "text-primary" : "text-muted")}>
                {date(d)} {d === today ? (en ? " · Today" : " · Vandaag") : ""}
              </h3>
              {!list.length && !extra.length && (
                <p className="text-sm text-faint">{en ? "Unscheduled" : "Niets gepland"}</p>
              )}
              {list.map((e) =>
                e.visit ? null : (
                  <div
                    key={keyFor(e)}
                    className="flex min-h-11 items-center justify-between gap-2 text-sm"
                  >
                    <Link
                      href={"/routines/" + e.routine}
                      className="min-w-0 break-words py-2 font-semibold"
                    >
                      {e.name}
                      <small className="block font-normal text-muted">
                        {e.plan}
                        {e.from !== e.date ? " · " + (en ? "from " : "van ") + date(e.from) : ""}
                      </small>
                    </Link>
                    {d >= shiftDay(today, -7) &&
                      d <= shiftDay(today, 13) &&
                      d < shiftDay(e.from, 14) &&
                      !visits.some((v) => v.active && v.day_id === e.day) && (
                        <button
                          type="button"
                          disabled={busy}
                          className="min-h-11 shrink-0 text-primary"
                          onClick={() => open(e.routine, e)}
                          aria-label={(en ? "Move " : "Verschuif ") + e.name + " · " + d}
                        >
                          {en ? "Move" : "Verschuif"}
                        </button>
                      )}
                  </div>
                ),
              )}
              {[...list.flatMap((e) => (e.visit ? [e.visit] : [])), ...extra].map((v) => (
                <Link
                  className="flex min-h-11 items-center gap-2 break-words text-sm font-semibold"
                  key={v.id}
                  href={"/workout/" + v.id + (v.active ? "" : "/done")}
                >
                  <CheckCircle2
                    className={"shrink-0 " + (v.active ? "text-muted" : "text-success")}
                    size={17}
                  />
                  {v.day_name}
                  {v.active ? (en ? " · Resume" : " · Hervatten") : ""} →
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      {!scheduled.length && (
        <Link className="block text-sm text-primary" href="/dashboard">
          {en ? "Assign weekdays in your routines" : "Kies weekdagen in je schema’s"} →
        </Link>
      )}
    </div>
  );
}

"use client";
import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { useLang } from "./LangProvider";
import { useUnit } from "./UnitProvider";
import { MuscleFigure, muscleName, shade } from "./MuscleFigure";
import type { Region, Muscle } from "@/lib/insights";

export function TrainingMap({
  regions,
  range,
  total,
  onLift,
}: {
  regions: Region[];
  range: string;
  total: number;
  onLift: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  const en = useLang() === "en";
  const unit = useUnit();
  const [focus, choose] = useState<Muscle>(regions[0].count ? regions[0].muscle : "chest");
  const current = regions.find((r) => r.muscle === focus)!;
  const locale = en ? "en-GB" : "nl-BE";
  const label = (m: Muscle) => muscleName(m, en);
  const active = regions.filter((r) => r.count > 0);
  const peak = regions[0].count;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className="anatomy card-flat px-3 py-4 sm:px-5">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="font-bold">
            {total} {en ? "working sets" : "werksets"}
          </h2>
          <p className="text-sm text-muted">
            {active.length} / {regions.length} {en ? "groups" : "groepen"}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-1 text-xs text-muted">
          <span>{en ? "Tap a muscle" : "Tik op een spier"}</span>
          <a
            href="#muscle-detail"
            className="inline-flex min-h-11 items-center gap-1 font-semibold text-primary"
          >
            <span aria-live="polite">
              {label(focus)} · {current.count} {current.count === 1 ? "set" : "sets"}
            </span>{" "}
            ↓
          </a>
        </div>
        <div className="mx-auto mb-2 grid max-w-[352px] grid-cols-2">
          {[false, true].map((rear) => (
            <div key={String(rear)} className="flex flex-col items-center">
              <MuscleFigure {...{ rear, regions, focus, choose, en }} />
              <span className="mt-1 text-[11px] font-semibold uppercase tracking-widest text-muted">
                {rear ? (en ? "Back" : "Achter") : en ? "Front" : "Voor"}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-center gap-2 text-xs text-muted">
          <span>0</span>
          <div className="flex gap-0.5 overflow-hidden rounded-full">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <i key={n} className="h-2 w-6 sm:w-8" style={{ background: shade(n, 5) }} />
            ))}
          </div>
          <span>{peak || "—"} sets</span>
        </div>
      </section>
      <div className="min-w-0 space-y-4">
        <section id="muscle-detail" className="card-flat scroll-mt-24 p-4">
          <select
            className="input font-bold"
            aria-label={en ? "Select muscle" : "Kies spiergroep"}
            value={focus}
            onChange={(e) => choose(e.target.value as Muscle)}
          >
            {regions.map((r) => (
              <option key={r.muscle} value={r.muscle}>
                {label(r.muscle)} · {r.count} {r.count === 1 ? "set" : "sets"}
              </option>
            ))}
          </select>
          <div aria-live="polite">
            {current.count > 0 ? (
              <>
                <div className="my-4 grid grid-cols-3 gap-1">
                  {[
                    [en ? "Work sets" : "Werksets", current.count],
                    [en ? "Days" : "Dagen", current.days],
                    [
                      (en ? "Work volume (" : "Werkvolume (") + unit + ")",
                      current.volume.toLocaleString(locale, { maximumFractionDigits: 2 }),
                    ],
                  ].map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <span className="text-xs text-muted">{k}</span>
                      <p className="break-words text-lg font-bold tabular-nums">{v}</p>
                    </div>
                  ))}
                </div>
                <p className="mb-2 text-xs text-muted">
                  {en ? "Last trained" : "Laatst getraind"}{" "}
                  {new Date(current.last!).toLocaleDateString(locale, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC",
                  })}
                </p>
                {current.lifts.map((l) => (
                  <a
                    onClick={onLift}
                    className="flex min-h-12 items-center gap-2 border-t border-line py-2 text-sm hover:text-primary"
                    key={l.id}
                    href={
                      "/progress?view=coach&range=" + range + "&lift=" + encodeURIComponent(l.id)
                    }
                  >
                    <strong className="min-w-0 flex-1 break-words">{l.name}</strong>
                    <span className="shrink-0 text-muted">
                      {l.count} {l.count === 1 ? "set" : "sets"}
                    </span>
                    <ChevronRight size={16} className="text-primary" />
                  </a>
                ))}
              </>
            ) : (
              <p className="my-4 text-sm text-muted">
                {en
                  ? "No working sets logged for this primary muscle in this period."
                  : "Geen werksets met deze hoofdspier gelogd in deze periode."}
              </p>
            )}
          </div>
          <Link
            prefetch={false}
            href={"/exercises?muscle=" + encodeURIComponent(focus)}
            className="mt-2 flex min-h-11 items-center gap-2 rounded-xl bg-primary/10 px-3 text-sm font-semibold text-primary"
          >
            <Search size={16} />
            {en ? "Find exercises" : "Zoek oefeningen"} · {label(focus)}
          </Link>
        </section>
        {active.length > 0 && (
          <section className="card-flat p-4">
            <h2 className="mb-2 font-semibold">
              {en ? "Work sets by muscle" : "Werksets per spiergroep"}
            </h2>
            {active.map((r) => (
              <button
                type="button"
                key={r.muscle}
                aria-pressed={focus === r.muscle}
                onClick={() => {
                  choose(r.muscle);
                  document.getElementById("muscle-detail")?.scrollIntoView({ block: "nearest" });
                }}
                className="flex min-h-11 w-full items-center gap-3 text-left text-sm aria-pressed:font-bold aria-pressed:text-primary"
              >
                <span className="w-[44%]">{label(r.muscle)}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-lg bg-surface2">
                  <i
                    className="block h-full rounded-lg"
                    style={{
                      width: (100 * r.count) / peak + "%",
                      background: shade(r.count, peak),
                    }}
                  />
                </span>
                <span className="min-w-7 text-right tabular-nums">{r.count}</span>
              </button>
            ))}
          </section>
        )}
        <p className="px-1 text-xs leading-relaxed text-muted">
          {en
            ? "Colour shows sets per primary muscle. Each primary muscle gets one count per set. Warm-ups are excluded. Volume uses logged weight × reps, including both sides for unilateral sets."
            : "De kleur toont het aantal sets per hoofdspier. Eén set kan meerdere hoofdspieren hebben. Opwarmsets tellen niet mee. Volume is het ingevulde gewicht × herhalingen, bij eenzijdige sets voor beide kanten."}
        </p>
      </div>
    </div>
  );
}

"use client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { TrainingMap } from "./TrainingMap";
import { TrainingCoach } from "./TrainingCoach";
import { Activity, PersonStanding, ChartNoAxesCombined } from "lucide-react";
import { LineChart, type ChartPoint } from "./LineChart";
import { useUnit } from "./UnitProvider";
import { useLang, useT } from "./LangProvider";
import { RANGES, type Lift, type Region } from "@/lib/insights";

// All three views share one snapshot. Switching tabs should work immediately,
// including during a connection drop. Only a change of period needs a new request.
export function switchTab(event: React.MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
    return;
  event.preventDefault();
  window.history.pushState(null, "", event.currentTarget.href);
  window.scrollTo(0, 0);
}

export function ProgressPanel({
  range,
  failed,
  regions,
  lifts,
  charts,
  total,
}: {
  range: string;
  failed: boolean;
  regions: Region[];
  lifts: Lift[];
  total: number;
  charts: { id: string; name: string; points: ChartPoint[]; delta: number }[];
}) {
  const params = useSearchParams();
  const lift = params.get("lift") ?? undefined;
  const t = useT(),
    en = useLang() === "en",
    unit = useUnit();
  const pick = (id: string) =>
    window.history.replaceState(
      null,
      "",
      "/progress?view=coach&range=" + range + "&lift=" + encodeURIComponent(id),
    );
  const views = [
    ["map", en ? "Muscles" : "Spierkaart", PersonStanding],
    ["coach", "Coach", Activity],
    ["strength", en ? "Strength" : "Kracht", ChartNoAxesCombined],
  ] as const;
  const view = views.find((v) => v[0] === params.get("view"))?.[0] ?? "map";
  const url = (tab: string, period: string) =>
    "/progress?view=" +
    tab +
    "&range=" +
    period +
    (tab === "coach" && lift ? "&lift=" + encodeURIComponent(lift) : "");

  return (
    <>
      <nav
        className="mb-2 mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-surface p-1"
        aria-label={t("prog.title")}
      >
        {views.map(([key, label, Icon]) => (
          <a
            onClick={switchTab}
            key={key}
            href={url(key, range)}
            aria-current={key === view ? "page" : undefined}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-bold text-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-fg"
          >
            <Icon size={16} className="hidden min-[360px]:inline" />
            {label}
          </a>
        ))}
      </nav>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-1 sm:justify-start">
        {RANGES.map((r) => (
          <a
            key={r.key}
            href={url(view, r.key)}
            aria-current={r.key === range ? "page" : undefined}
            className="inline-flex min-h-11 items-center justify-center border-b-2 border-transparent px-1 text-xs font-semibold text-muted aria-[current=page]:border-primary aria-[current=page]:text-primary sm:px-4 sm:text-sm"
          >
            {r.key === "7d" ? (en ? "7 days" : "7 dagen") : t("range." + r.key)}
          </a>
        ))}
      </div>
      {failed ? (
        <div className="card-flat p-5" role="alert">
          <p>
            {en
              ? "Could not load your full history."
              : "Je historiek kon niet volledig worden geladen."}
          </p>
          <a className="btn-primary mt-3" href={url(view, range)}>
            {en ? "Retry" : "Opnieuw proberen"}
          </a>
        </div>
      ) : view === "map" ? (
        <TrainingMap onLift={switchTab} key="map" regions={regions} range={range} total={total} />
      ) : view === "coach" ? (
        <TrainingCoach
          key={"coach-" + (lift ?? "default")}
          lifts={lifts}
          initial={lift}
          onSelect={pick}
        />
      ) : (
        <>
          <p className="mb-4 text-muted">{t("prog.subtitle")}</p>
          {charts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line py-16 text-center text-faint">
              {t("prog.empty")}
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {charts.map((c) => (
                <section key={c.id} className="card-flat p-5">
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-semibold">
                      <Link
                        prefetch={false}
                        className="hover:text-primary"
                        href={`/exercises/${encodeURIComponent(c.id)}`}
                      >
                        {c.name} →
                      </Link>
                    </h2>
                    <span className="text-sm text-muted">
                      {c.points[c.points.length - 1].value} {unit}
                      <span className="ml-1 text-xs text-faint">(e1RM)</span>
                    </span>
                  </div>
                  {c.points.length > 1 ? (
                    <>
                      <p className="mb-4 text-xs text-muted">
                        <strong className={c.delta > 0 ? "text-success" : "text-fg"}>
                          {c.delta > 0 ? "+" : ""}
                          {c.delta} {unit}
                        </strong>{" "}
                        · {t("prog.change")}
                      </p>
                      <LineChart points={c.points} unit={unit} />
                    </>
                  ) : (
                    <p className="text-sm text-muted">
                      {c.points[0].label} · {t("done.firstTime")}
                    </p>
                  )}
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

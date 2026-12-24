"use client";
import Link from "next/link";
import { useLang, useT } from "./LangProvider";

export type ProgressView = "map" | "coach" | "strength" | "stats";

// The first three views share one snapshot. Switching between them should work
// immediately, including during a connection drop.
export function switchTab(event: React.MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
    return;
  event.preventDefault();
  window.history.pushState(null, "", event.currentTarget.href);
  window.scrollTo(0, 0);
}

/** Eén balk voor alles over je vooruitgang, zowel op /progress als op /stats. */
export function ProgressTabs({
  view,
  range,
  lift,
}: {
  view: ProgressView;
  range: string;
  lift?: string;
}) {
  const t = useT(),
    en = useLang() === "en";
  const views: [ProgressView, string][] = [
    ["map", en ? "Muscles" : "Spieren"],
    ["coach", "Coach"],
    ["strength", en ? "Strength" : "Kracht"],
    ["stats", en ? "Totals" : "Cijfers"],
  ];
  return (
    <nav
      className="mb-2 mt-4 grid grid-cols-4 gap-1 rounded-2xl bg-surface p-1"
      aria-label={t("prog.title")}
    >
      {views.map(([key, label]) => {
        const props = {
          "aria-current": key === view ? ("page" as const) : undefined,
          className:
            "flex min-h-11 min-w-0 items-center justify-center rounded-xl px-1 text-sm font-bold text-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-fg",
          children: label,
        };
        const href =
          "/progress?view=" +
          key +
          "&range=" +
          range +
          (key === "coach" && lift ? "&lift=" + encodeURIComponent(lift) : "");
        if (key === "stats")
          return <Link key={key} prefetch={false} {...props} href={"/stats?range=" + range} />;
        if (view === "stats") return <Link key={key} prefetch={false} {...props} href={href} />;
        return <a key={key} {...props} href={href} onClick={switchTab} />;
      })}
    </nav>
  );
}

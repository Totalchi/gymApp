"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

export function ComparePeriods({ en, week, month }: {
  en: boolean;
  week: ReactNode;
  month: ReactNode;
}) {
  const params = useSearchParams();
  const span = params.get("span") === "28" ? 28 : 7;

  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {[7, 28].map((n) => (
          <a
            key={n}
            className="grid min-h-11 place-items-center rounded-xl bg-surface2 text-sm font-semibold aria-current:bg-primary aria-current:text-primary-fg"
            aria-current={span === n ? "page" : undefined}
            href={"?span=" + n + "#compare"}
            onClick={(event) => {
              if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
              event.preventDefault();
              if (n !== span) window.history.pushState(null, "", event.currentTarget.href);
            }}
          >
            {n} {en ? "days" : "dagen"}
          </a>
        ))}
      </div>
      <span className="sr-only" role="status">
        {en ? "Comparison over " + span + " days" : "Vergelijking over " + span + " dagen"}
      </span>
      {span === 28 ? month : week}
    </>
  );
}

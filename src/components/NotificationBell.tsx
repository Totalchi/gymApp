"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "@/components/LangProvider";

export function NotificationBell() {
  const [count, setCount] = useState(0);
  const t = useT();

  useEffect(() => {
    let active = true;
    // Via de server: zo hoeft niet elke pagina de databasebibliotheek te laden.
    fetch("/api/notifications/unread", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setCount(Number(data.count) || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <Link
      href="/notifications"
      aria-label={t("notif.bell")}
      title={t("notif.bell")}
      className="relative flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-surface2 hover:text-fg"
    >
      <svg
        aria-hidden="true"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        viewBox="0 0 24 24"
      >
        <path d="M5 10a7 7 0 1 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7M10 20q2 2 4 0" />
      </svg>
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}

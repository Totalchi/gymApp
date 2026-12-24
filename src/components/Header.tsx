"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Clock3,
  Dumbbell,
  House,
  LayoutGrid,
  Users,
  GraduationCap,
  Settings,
  ListChecks,
} from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { LanguageToggle } from "./LanguageToggle";
import { NotificationBell } from "./NotificationBell";
import { Brand } from "./Brand";
import { useT } from "./LangProvider";

export function Header({ email: _email }: { email?: string | null }) {
  const t = useT(),
    path = usePathname();
  const links = [
    ["/dashboard", "home.tab", House],
    ["/exercises", "nav.exercises", Dumbbell],
    ["/templates", "nav.programs", ListChecks],
    ["/progress", "nav.progress", Activity],
    ["/history", "nav.history", Clock3],
    ["/feed", "nav.feed", Users],
    ["/coach", "coach.title", GraduationCap],
    ["/menu", "nav.more", LayoutGrid],
    ["/settings", "nav.settings", Settings],
  ] as const;
  return (
    <header className="app-rail">
      <Link href="/dashboard">
        <Brand />
      </Link>
      <nav>
        {links.map(([href, key, Icon]) => (
          <Link
            key={href}
            href={href}
            aria-current={
              path === href ||
              path.startsWith(href + "/") ||
              (href === "/progress" && path === "/stats") ||
              (href === "/dashboard" && path.startsWith("/routines/"))
                ? "page"
                : undefined
            }
          >
            <Icon size={19} />
            {t(key)}
          </Link>
        ))}
      </nav>
      <div className="app-controls flex items-center gap-2">
        <NotificationBell />
        <LanguageToggle />
        <ThemeToggle />
      </div>
    </header>
  );
}

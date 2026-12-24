"use client";
import {
  type LucideIcon,
  Cloud,
  Pin,
  PinOff,
  Eye,
  EyeOff,
  Settings2,
  CalendarDays,
  Users,
  Search,
  GraduationCap,
  ClipboardList,
  Target,
  ChartNoAxesCombined,
  Ruler,
  Images,
  Utensils,
  Bell,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT, useLang } from "@/components/LangProvider";
import { SignOutButton } from "@/components/OfflineControl";
function Row({ href, label, icon: Icon }: { href: string; label: string; icon: LucideIcon }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface2">
      <Icon size={20} className="text-primary" />
      <span className="flex-1 font-medium">{label}</span>
      <span className="text-faint">›</span>
    </Link>
  );
}

type Preferences = { pinned: string[]; hidden: string[] };
// Rustig startmenu: deze onderdelen staan achter "Meer onderdelen" tot je ze
// zelf toont of vastzet. Er gaan geen gegevens verloren.
const initial: Preferences = {
  pinned: [],
  hidden: ["/goals", "/body#photos", "/nutrition"],
};
export function MenuLinks({ account }: { account: string }) {
  const t = useT(),
    lang = useLang(),
    en = lang === "en";
  const [prefs, setPrefs] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);
  const key = "gym-menu:" + account;
  useEffect(() => {
    if (!account) return;
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? "null");
      if (Array.isArray(stored?.pinned) && Array.isArray(stored?.hidden)) setPrefs(stored);
    } catch {
      setError(true);
    }
  }, [account, key]);
  function save(next: Preferences) {
    setPrefs(next);
    try {
      if (account) localStorage.setItem(key, JSON.stringify(next));
      setError(!account);
    } catch {
      setError(true);
    }
  }
  function toggle(field: keyof Preferences, href: string) {
    const next = {
      pinned: prefs.pinned.filter((p) => p !== href),
      hidden: prefs.hidden.filter((p) => p !== href),
    };
    if (!prefs[field].includes(href)) next[field].push(href);
    save(next);
  }
  const sections: {
    title: string;
    items: { href: string; label: string; icon: LucideIcon }[];
  }[] = [
    {
      title: t("menu.social"),
      items: [
        { href: "/feed", label: t("feed.title"), icon: Users },
        { href: "/people", label: t("social.findTitle"), icon: Search },
        { href: "/coach", label: t("coach.title"), icon: GraduationCap },
      ],
    },
    {
      title: t("menu.training"),
      items: [
        {
          href: "/offline",
          label: lang === "en" ? "Train offline" : "Offline trainen",
          icon: Cloud,
        },
        { href: "/templates", label: t("nav.programs"), icon: ClipboardList },
        {
          href: "/planning",
          label: lang === "en" ? "Your week" : "Jouw week",
          icon: CalendarDays,
        },
        { href: "/goals", label: t("nav.goals"), icon: Target },
        {
          href: "/progress",
          label: t("nav.progress"),
          icon: ChartNoAxesCombined,
        },
        { href: "/body", label: t("nav.body"), icon: Ruler },
        { href: "/body#photos", label: t("photos.title"), icon: Images },
        { href: "/nutrition", label: t("nutri.title"), icon: Utensils },
      ],
    },
  ];

  const items = sections.flatMap((s) => s.items);
  const top = items
    .filter((it) => prefs.pinned.includes(it.href))
    .sort((a, b) => prefs.pinned.indexOf(a.href) - prefs.pinned.indexOf(b.href));
  const tucked = items.filter((it) => prefs.hidden.includes(it.href));
  const normal = sections.map((s) => ({
    ...s,
    items: s.items.filter(
      (it) => !prefs.pinned.includes(it.href) && !prefs.hidden.includes(it.href),
    ),
  }));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <button
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary/10 px-4 text-sm font-bold text-primary"
          aria-pressed={editing}
          onClick={() => setEditing(!editing)}
        >
          <Settings2 size={17} />
          {editing ? (en ? "Done" : "Klaar") : en ? "Customize menu" : "Menu aanpassen"}
        </button>
        {editing && (
          <button className="min-h-11 text-sm font-medium text-muted" onClick={() => save(initial)}>
            {en ? "Restore defaults" : "Herstel standaard"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mb-3 text-warning">
          {en ? "Unable to save on this device." : "Bewaren op dit toestel lukt niet."}
        </p>
      )}
      {editing ? (
        <div className="mb-6">
          <p className="mb-4 text-sm text-muted">
            {en
              ? "Pin shortcuts in your preferred order or hide them. Changes are saved for this account on this device."
              : "Zet snelkoppelingen vast in de volgorde die je wilt of verberg ze. Je keuze blijft bewaard voor dit account op dit toestel."}
          </p>
          <div className="card-flat divide-y divide-line">
            {items.map(({ label, href, icon: Icon }) => {
              const pinned = prefs.pinned.includes(href),
                hidden = prefs.hidden.includes(href);
              return (
                <div key={href} className="flex items-center gap-1 px-2 py-1">
                  <Icon size={18} className="mx-1 shrink-0 text-muted" />
                  <span
                    className={
                      "min-w-0 flex-1 break-words text-sm " +
                      (hidden ? "text-muted line-through" : "")
                    }
                  >
                    {label}
                  </span>
                  <button
                    type="button"
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-muted aria-pressed:bg-primary/10 aria-pressed:text-primary"
                    aria-label={(en ? "Pin" : "Vastzetten") + " · " + label}
                    aria-pressed={pinned}
                    onClick={() => toggle("pinned", href)}
                  >
                    {pinned ? <PinOff size={19} /> : <Pin size={19} />}
                  </button>
                  <button
                    type="button"
                    className="grid size-11 shrink-0 place-items-center rounded-xl text-muted aria-pressed:bg-surface2 aria-pressed:text-fg"
                    aria-label={(en ? "Hide" : "Verbergen") + " · " + label}
                    aria-pressed={hidden}
                    onClick={() => toggle("hidden", href)}
                  >
                    {hidden ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              );
            })}
          </div>
          <button className="btn-primary mt-3 w-full" onClick={() => setEditing(false)}>
            {en ? "View menu" : "Bekijk menu"}
          </button>
        </div>
      ) : (
        !!top.length && (
          <section className="mb-5">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
              {en ? "Pinned" : "Vastgezet"}
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {top.map(({ href, label, icon: Icon }) => (
                <Link
                  className="flex min-h-16 min-w-0 items-center gap-2 rounded-2xl border border-primary/20 bg-primary/10 px-3 text-sm font-semibold text-primary"
                  href={href}
                  key={href}
                >
                  <Icon className="shrink-0" size={18} />
                  <span className="min-w-0 break-words">{label}</span>
                </Link>
              ))}
            </div>
          </section>
        )
      )}
      <div className="grid items-start gap-5 md:grid-cols-3">
        {(!editing ? normal.filter((s) => s.items.length) : []).map((s) => (
          <div key={s.title}>
            <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-faint">
              {s.title}
            </h2>
            <div className="divide-y divide-line overflow-hidden card">
              {s.items.map((it) => (
                <Row key={it.href} {...it} />
              ))}
            </div>
          </div>
        ))}

        {/* Account */}
        <div>
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-faint">
            {t("menu.account")}
          </h2>
          <div className="divide-y divide-line overflow-hidden card">
            <Row href="/notifications" label={t("notif.title")} icon={Bell} />
            <Row href="/settings" label={t("nav.settings")} icon={Settings} />
            <SignOutButton account={account} />
          </div>
        </div>
      </div>
      {!editing && tucked.length > 0 && (
        <details className="group card-flat mt-5 overflow-hidden">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-sm font-medium text-muted">
            {en ? "More sections" : "Meer onderdelen"} ({tucked.length})
            <span aria-hidden="true" className="transition group-open:rotate-180">
              ⌄
            </span>
          </summary>
          <div className="divide-y divide-line border-t border-line">
            {tucked.map((it) => (
              <Row key={it.href} {...it} />
            ))}
          </div>
        </details>
      )}
    </>
  );
}

import { ConfirmButton } from "@/components/ConfirmButton";
import { redirect } from "next/navigation";
import { ShareControls } from "@/components/CoachTools";
import { AthleteNotes, CoachBoard } from "@/components/CoachBoard";
import { getUnit } from "@/lib/serverLang";
import { MessageCircle } from "lucide-react";
import { gymDay, trainingWeek } from "@/lib/training";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { getT } from "@/lib/serverLang";
import { inviteClient, acceptCoach, removeRelation } from "@/app/coach/actions";
import { sanitizeFilter } from "@/lib/text";

function nameOf(p?: { display_name: string | null; username: string | null }) {
  return p?.display_name || (p?.username ? `@${p.username}` : "Atleet");
}

export default async function CoachPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { t, lang } = await getT();
  const en = lang === "en";
  const unit = await getUnit();
  const { q = "" } = await searchParams;
  const query = q.trim();

  const { data: rels } = await supabase
    .from("coach_clients")
    .select("id, coach_id, client_id, status,share_metrics,share_photos");
  const all = rels ?? [];
  const clientsActive = all.filter((r) => r.coach_id === user?.id && r.status === "active");
  const sentPending = all.filter((r) => r.coach_id === user?.id && r.status === "pending");
  const requestsReceived = all.filter((r) => r.client_id === user?.id && r.status === "pending");
  const myCoaches = all.filter((r) => r.client_id === user?.id && r.status === "active");

  // Profielen van alle betrokken personen.
  const ids = [...new Set(all.flatMap((r) => [r.coach_id, r.client_id]))].filter(
    (id) => id !== user?.id,
  );

  let searchResults: { id: string; display_name: string | null; username: string | null }[] = [];
  if (query) {
    const safe = sanitizeFilter(query);
    const { data } = await supabase
      .from("profiles")
      .select("id, display_name, username")
      .or(`display_name.ilike.%${safe}%,username.ilike.%${safe}%`)
      .limit(20);
    searchResults = (data ?? []).filter((p) => p.id !== user?.id);
    ids.push(...searchResults.map((p) => p.id));
  }

  const { data: profs } = await supabase
    .from("profiles")
    .select("id, display_name, username")
    .in("id", ids.length ? [...new Set(ids)] : ["00000000-0000-0000-0000-000000000000"]);
  const profById = new Map((profs ?? []).map((p) => [p.id, p]));

  // Zelfde kalenderweek als op het dashboard.
  const clientIds = clientsActive.map((r) => r.client_id);
  const week = trainingWeek(gymDay(new Date()));
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const sessionsThisWeek: Record<string, number> = {};
  if (clientIds.length) {
    const { data: cs } = await supabase
      .from("workout_sessions")
      .select("user_id, performed_at")
      .in("user_id", clientIds)
      .gte("performed_at", weekAgo)
      .not("completed_at", "is", null);
    for (const s of cs ?? []) {
      if (!week.includes(gymDay(s.performed_at))) continue;
      sessionsThisWeek[s.user_id] = (sessionsThisWeek[s.user_id] ?? 0) + 1;
    }
  }

  const relatedIds = new Set(
    all.flatMap((r) => [r.coach_id, r.client_id]).filter((id) => id !== user?.id),
  );

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-1 text-3xl font-bold">{t("coach.title")}</h1>
        <p className="mb-6 text-muted">{t("coach.subtitle")}</p>

        <CoachBoard
          clients={clientsActive}
          names={Object.fromEntries(
            clientsActive.map((c) => [c.client_id, nameOf(profById.get(c.client_id))]),
          )}
          en={en}
        />
        <AthleteNotes
          relations={myCoaches.map((c) => ({ id: c.id, name: nameOf(profById.get(c.coach_id)) }))}
          unit={unit}
          en={en}
        />
        {/* Verzoeken aan jou */}
        {requestsReceived.length > 0 && (
          <section className="mb-5 card-flat p-4 sm:p-5">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-faint">
              {t("coach.requests")}
            </h2>
            <div className="space-y-2">
              {requestsReceived.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 p-3"
                >
                  <span className="flex-1 text-sm">
                    <strong>{nameOf(profById.get(r.coach_id))}</strong> {t("coach.wantsToCoach")}
                    <small className="block text-muted mt-2">
                      {en
                        ? "Accepting shares workouts including notes and goals. Measurements, photos and evaluations stay private until you choose to share."
                        : "Bij aanvaarden deel je trainingen met notities en doelen. Metingen, foto’s en evaluaties blijven privé tot jij ze deelt."}
                    </small>
                  </span>
                  <form action={acceptCoach}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="btn-primary rounded-lg px-3 py-1.5 text-sm">
                      {t("coach.accept")}
                    </button>
                  </form>
                  <form action={removeRelation}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="text-xs text-faint hover:text-danger">
                      {t("coach.decline")}
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Jouw coach */}
        {myCoaches.length > 0 && (
          <section className="mb-5 card-flat p-4 sm:p-5">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-faint">
              {t("coach.yourCoach")}
            </h2>
            <div className="space-y-2">
              {myCoaches.map((r) => (
                <div key={r.id}>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
                    <Link
                      href={`/u/${r.coach_id}`}
                      className="flex-1 font-medium hover:text-primary"
                    >
                      {nameOf(profById.get(r.coach_id))}
                    </Link>
                    <Link
                      href={`/messages/${r.coach_id}`}
                      className="btn-primary rounded-lg px-3 py-1.5 text-xs"
                    >
                      <MessageCircle
                        aria-hidden="true"
                        size={18}
                        className="inline-block align-text-bottom"
                      />{" "}
                      {t("coach.message")}
                    </Link>
                    <form action={removeRelation}>
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmButton
                        className="text-sm text-faint min-h-11 hover:text-danger"
                        message={
                          en
                            ? "End coaching? Access stops immediately. Linked videos and exercise feedback will be deleted. Your evaluations remain private."
                            : "Coaching stoppen? De toegang stopt meteen. Gekoppelde video’s en oefenfeedback worden gewist. Je evaluaties blijven privé."
                        }
                        confirmLabel={t("coach.stop")}
                        cancelLabel={t("common.cancel")}
                      >
                        {t("coach.stop")}
                      </ConfirmButton>
                    </form>
                  </div>
                  <ShareControls rel={r} name={nameOf(profById.get(r.coach_id))} en={en} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Mijn cliënten */}
        <section className="mb-5 card-flat p-4 sm:p-5">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-faint">
            {t("coach.myClients")}
          </h2>
          {clientsActive.length === 0 ? (
            <p className="text-sm text-faint">{t("coach.noClients")}</p>
          ) : (
            <div className="space-y-2">
              {clientsActive.map((r) => (
                <Link
                  key={r.id}
                  href={`/coach/${r.client_id}`}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3 transition hover:border-primary/40"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-fg">
                    {nameOf(profById.get(r.client_id)).replace("@", "").charAt(0).toUpperCase()}
                  </span>
                  <span className="flex-1 font-medium">{nameOf(profById.get(r.client_id))}</span>
                  {sessionsThisWeek[r.client_id] ? (
                    <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                      {sessionsThisWeek[r.client_id]}× {t("coach.thisWeek")}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-surface2 px-2 py-0.5 text-[11px] text-faint ring-1 ring-line">
                      {t("coach.restWeek")}
                    </span>
                  )}
                  <span className="text-faint">›</span>
                </Link>
              ))}
            </div>
          )}
          {sentPending.length > 0 && (
            <div className="mt-2 space-y-1">
              {sentPending.map((r) => (
                <div key={r.id} className="flex items-center gap-2 px-1 text-xs text-faint">
                  <span className="flex-1">
                    {nameOf(profById.get(r.client_id))} — {t("coach.pending")}
                  </span>
                  <form action={removeRelation}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="hover:text-danger">{t("coach.cancel")}</button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Cliënt uitnodigen */}
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-faint">
            {t("coach.invite")}
          </h2>
          <form method="get" className="mb-3 flex gap-2">
            <input
              name="q"
              defaultValue={query}
              placeholder={t("social.searchPh")}
              className="min-w-0 flex-1 input"
            />
            <button className="btn-primary px-4 text-sm">{t("social.search")}</button>
          </form>
          {query && searchResults.length === 0 && (
            <p className="text-sm text-faint">{t("social.noResults")}</p>
          )}
          <div className="space-y-2">
            {searchResults.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3"
              >
                <span className="flex-1 truncate font-medium">{nameOf(p)}</span>
                {relatedIds.has(p.id) ? (
                  <span className="text-xs text-faint">{t("coach.already")}</span>
                ) : (
                  <form action={inviteClient}>
                    <input type="hidden" name="target_id" value={p.id} />
                    <button className="btn-primary rounded-lg px-3 py-1.5 text-sm">
                      {t("coach.inviteBtn")}
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}

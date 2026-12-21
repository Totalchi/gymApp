import { volumeOf } from "@/lib/training";
import { MessageCircle, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { getT } from "@/lib/serverLang";
import { LikeButton } from "@/components/LikeButton";
import { EmptyState } from "@/components/EmptyState";

function nameOf(p?: { display_name: string | null; username: string | null }) {
  return p?.display_name || (p?.username ? `@${p.username}` : "Atleet");
}

export default async function FeedPage() {
  const supabase = await createClient();
  const { t, lang } = await getT();
  const loc = lang === "en" ? "en-US" : "nl-NL";

  // Gebruiker + feed-sessies parallel.
  const [
    {
      data: { user },
    },
    { data: sessionsData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("workout_sessions")
      .select(
        "id, user_id, day_name, performed_at, duration_seconds, pr_count, workout_sets(measurement,left_reps,right_reps,elapsed_s,distance_m,weight, reps, exercise_name, unilateral, completed, set_type)",
      )
      .eq("shared", true)
      .not("completed_at", "is", null)
      .order("performed_at", { ascending: false })
      .limit(40),
  ]);
  const sessions = sessionsData ?? [];
  const ids = sessions.map((s) => s.id);
  const userIds = [...new Set(sessions.map((s) => s.user_id))];

  // Profielen, likes en reacties parallel (afhankelijk van de sessie-ids).
  const [{ data: profs }, { data: likes }, { data: comments }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, display_name, username")
      .in("id", userIds.length ? userIds : ["__none__"]),
    supabase
      .from("likes")
      .select("session_id, user_id")
      .in("session_id", ids.length ? ids : ["__none__"]),
    supabase
      .from("comments")
      .select("session_id")
      .in("session_id", ids.length ? ids : ["__none__"]),
  ]);
  const profById = new Map((profs ?? []).map((p) => [p.id, p]));

  const likeCount: Record<string, number> = {};
  const likedByMe: Record<string, boolean> = {};
  for (const l of likes ?? []) {
    likeCount[l.session_id] = (likeCount[l.session_id] ?? 0) + 1;
    if (l.user_id === user?.id) likedByMe[l.session_id] = true;
  }

  const commentCount: Record<string, number> = {};
  for (const c of comments ?? [])
    commentCount[c.session_id] = (commentCount[c.session_id] ?? 0) + 1;

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-bold">{t("feed.title")}</h1>
          <Link
            href="/people"
            className="rounded-lg border border-line px-3 py-1.5 text-sm text-fg transition hover:border-primary hover:text-primary"
          >
            {t("feed.findPeople")}
          </Link>
        </div>

        {sessions.length === 0 ? (
          <EmptyState
            icon={<Users size={32} />}
            title={t("feed.empty")}
            action={
              <Link href="/people" className="btn-primary inline-block px-5 py-2.5 text-sm">
                {t("feed.findPeople")}
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {sessions.map((s) => {
              const sets = (s.workout_sets ?? []).filter((set) => set.completed) as {
                weight: number | null;
                reps: number | null;
                exercise_name: string | null;
                unilateral: boolean | null;
                set_type: string | null;
              }[];
              const volume = volumeOf(sets);
              const work = volumeOf(sets.filter((r) => r.set_type !== "warmup"));
              const exNames = [...new Set(sets.map((x) => x.exercise_name).filter(Boolean))].slice(
                0,
                4,
              );
              const p = profById.get(s.user_id);
              const initial = nameOf(p).replace("@", "").charAt(0).toUpperCase();
              const durationMin = s.duration_seconds ? Math.round(s.duration_seconds / 60) : null;
              const prCount = (s as { pr_count?: number }).pr_count ?? 0;
              return (
                <article key={s.id} className="card-flat p-4">
                  <div className="mb-3 flex items-center gap-3">
                    <Link
                      href={`/u/${s.user_id}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-fg"
                    >
                      {initial}
                    </Link>
                    <div className="min-w-0">
                      <Link
                        href={`/u/${s.user_id}`}
                        className="truncate font-medium hover:text-primary"
                      >
                        {nameOf(p)}
                      </Link>
                      <p className="text-xs text-faint">
                        {new Date(s.performed_at).toLocaleDateString(loc, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                  </div>

                  <Link href={`/w/${s.id}`} className="block">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold">{s.day_name ?? "Workout"}</p>
                      {prCount > 0 && (
                        <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-semibold text-amber-400 ring-1 ring-amber-400/30">
                          <Trophy
                            aria-hidden="true"
                            size={18}
                            className="inline-block align-text-bottom"
                          />{" "}
                          {prCount} {prCount === 1 ? t("feed.pr") : t("feed.prs")}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-muted">
                      {sets.length} {t("hist.sets")} ·{" "}
                      {lang === "en" ? "Work volume" : "Werkvolume"}{" "}
                      {work.toLocaleString(loc, { maximumFractionDigits: 1 })} kg ·{" "}
                      {lang === "en" ? "Total volume" : "Totaalvolume"}{" "}
                      {volume.toLocaleString(loc, { maximumFractionDigits: 1 })} kg
                      {durationMin ? ` · ⏱ ${durationMin} ${t("hist.min")}` : ""}
                    </p>
                    {exNames.length > 0 && (
                      <p className="mt-1 truncate text-xs text-faint">{exNames.join(" · ")}</p>
                    )}
                  </Link>

                  <div className="mt-3 flex items-center gap-4 border-t border-line pt-3 text-sm">
                    <LikeButton
                      sessionId={s.id}
                      liked={!!likedByMe[s.id]}
                      count={likeCount[s.id] ?? 0}
                    />
                    <Link
                      href={`/w/${s.id}`}
                      className="flex items-center gap-1 text-muted hover:text-primary"
                    >
                      <MessageCircle
                        aria-hidden="true"
                        size={18}
                        className="inline-block align-text-bottom"
                      />{" "}
                      {commentCount[s.id] ?? 0}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}

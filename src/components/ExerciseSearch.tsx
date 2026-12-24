"use client";
import { matchingIds } from "@/lib/exerciseGuide";
import type { Kit } from "@/lib/offlineTraining";
import { useEffect, useState } from "react";
import { Search, Star } from "lucide-react";
import { openDb } from "@/lib/supabase/lazy";
import { expandSearchTerms } from "@/lib/exerciseSearch";
import { MUSCLE_GROUPS, type Exercise } from "@/lib/types";
import { useLang, useT } from "./LangProvider";

const pageSize = 36;
import { equipment } from "@/lib/gear";
import { useGear, LocationGear } from "./LocationGear";

export function useExerciseSearch(refreshKey = 0, compact = false, initialMuscle = "", kit?: Kit) {
  const t = useT();
  const en = useLang() === "en";
  const { gear: profile, save } = useGear(kit?.owner === "public-test");
  const available = profile[profile.place];
  const [labels, setLabels] = useState(new Map<string, string>());
  const [aliasError, setAliasError] = useState(false);
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState(initialMuscle);
  const [gear, setGear] = useState("");
  const [results, setResults] = useState<Exercise[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<"all" | "favorites" | "recent">("all");
  const [favorites, setFavorites] = useState<string[] | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [starError, setStarError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (kit) {
      setFavorites(kit.favorites);
      setStarError(false);
      return;
    }
    const controller = new AbortController();
    openDb()
      .then((db) =>
        Promise.all([
          db.from("exercise_aliases").select("exercise_id,alias").abortSignal(controller.signal),
          db.from("exercise_favorites").select("exercise_id").abortSignal(controller.signal),
        ]),
      )
      .then(([names, stars]) => {
        if (controller.signal.aborted) return;
        setAliasError(!!names.error);
        if (names.data) setLabels(new Map(names.data.map((r) => [r.exercise_id, r.alias])));
        setStarError(!!stars.error);
        setFavorites(stars.data?.map((row) => row.exercise_id) ?? null);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAliasError(true);
        setStarError(true);
      });
    return () => controller.abort();
  }, [retry, refreshKey, kit]);
  async function toggle(id: string, marked: boolean) {
    setPending((list) => [...list, id]);
    const error = await openDb()
      .then((db) => {
        const table = db.from("exercise_favorites");
        return marked ? table.delete().eq("exercise_id", id) : table.insert({ exercise_id: id });
      })
      .then((res) => res.error)
      .catch(() => ({ code: "offline" }));
    setPending((list) => list.filter((item) => item !== id));
    const failed = !!error && (marked || error.code !== "23505");
    setStarError(failed);
    if (failed) return;
    setFavorites((list) =>
      marked ? (list ?? []).filter((item) => item !== id) : [...new Set([...(list ?? []), id])],
    );
    if (scope === "favorites") {
      setPage(0);
      setRevision((n) => n + 1);
    }
  }
  function favoriteButton(ex: Exercise) {
    if (kit) return null;
    const marked = favorites?.includes(ex.id) ?? false;
    return (
      <button
        type="button"
        aria-pressed={marked}
        disabled={!favorites || pending.includes(ex.id)}
        aria-label={t(marked ? "ex.unstar" : "ex.star") + " " + ex.name}
        onClick={() => toggle(ex.id, marked)}
        className={
          "grid size-11 shrink-0 place-items-center rounded-full text-muted aria-pressed:text-primary disabled:opacity-50 " +
          (compact ? "hover:bg-surface2" : "absolute right-1 top-1 bg-surface/95 shadow-sm")
        }
      >
        <Star size={19} fill={marked ? "currentColor" : "none"} aria-hidden />
      </button>
    );
  }
  useEffect(() => {
    const aliases = kit ? new Map(kit.exercises.map((e) => [e.id, e.alias ?? ""])) : labels;
    const hits = matchingIds(query, aliases);
    const rank = (e: Exercise) => (hits.has(e.id) ? (aliases.get(e.id) ? 2 : 1) : 0);
    if (kit) {
      const ids =
        scope === "recent"
          ? Object.keys(kit.previous)
          : scope === "favorites"
            ? kit.favorites
            : null;
      const terms = expandSearchTerms(query).map((s) => s.toLowerCase());
      const matches = kit.exercises.filter(
        (ex) =>
          (!ids || ids.includes(ex.id)) &&
          (!muscle || ex.primary_muscles.includes(muscle)) &&
          (!available.length || available.includes(ex.equipment ?? "")) &&
          (!gear || gear === ex.equipment) &&
          (hits.has(ex.id) ||
            !terms.length ||
            terms.some((term) => ex.name.toLowerCase().includes(term))),
      );
      if (ids && scope === "recent") matches.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      matches.sort((a, b) => rank(b) - rank(a));
      setResults(matches.slice(0, (page + 1) * pageSize));
      setMore(matches.length > (page + 1) * pageSize);
      setFailed(false);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    if (!page) setResults([]);
    const timeout = setTimeout(
      async () => {
        const db = await openDb().catch(() => null);
        if (controller.signal.aborted) return;
        if (!db) {
          setFailed(true);
          setLoading(false);
          return;
        }
        const supabase = db;
        let recent: string[] = [];
        if (scope === "recent") {
          const { data, error } = await supabase
            .rpc("recent_training_exercises")
            .abortSignal(controller.signal);
          if (controller.signal.aborted) return;
          if (error || !data?.length) {
            setFailed(!!error);
            setMore(false);
            setLoading(false);
            return;
          }
          recent = data.map((row: { exercise_id: string }) => row.exercise_id);
        }
        const fields = compact
          ? "id,name,category,level,mechanic,force,equipment,primary_muscles,secondary_muscles,image_urls,owner_id"
          : "*";
        function baseQuery() {
          let q = supabase
            .from("exercises")
            .select(
              fields + (scope === "favorites" ? ",exercise_favorites!inner(exercise_id)" : ""),
            )
            .order("owner_id", { ascending: false, nullsFirst: false })
            .order("name")
            .order("id");
          if (recent.length) q = q.in("id", recent);
          if (muscle) q = q.contains("primary_muscles", [muscle]);
          if (available.length) q = q.in("equipment", available);
          if (gear) q = q.eq("equipment", gear);
          return q;
        }
        let q = baseQuery();
        const terms = expandSearchTerms(query);
        if (terms.length > 1) q = q.or(terms.map((term) => "name.ilike.%" + term + "%").join(","));
        else if (terms.length === 1) q = q.ilike("name", "%" + terms[0] + "%");
        const keys = Array.from(hits);
        const [normal, ...extra] = await Promise.all([
          q.range(page * pageSize, (page + 1) * pageSize).abortSignal(controller.signal),
          ...Array.from({ length: page ? 0 : Math.ceil(keys.length / 60) }, (_, i) =>
            baseQuery()
              .in("id", keys.slice(i * 60, i * 60 + 60))
              .abortSignal(controller.signal),
          ),
        ]);
        const { data } = normal;
        const error = normal.error || extra.some((r) => r.error);
        if (controller.signal.aborted) return;
        setLoading(false);
        if (error) {
          setFailed(true);
          return;
        }
        const rows = (data ?? []) as unknown as Exercise[];
        if (recent.length) rows.sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id));
        setMore(rows.length > pageSize);
        const priority = extra.flatMap((r) => r.data ?? []) as unknown as Exercise[];
        priority.sort((a, b) => rank(b) - rank(a));
        setResults((prev) =>
          Array.from(
            new Map(
              [...(page ? prev : priority), ...rows.slice(0, pageSize)].map((e) => [e.id, e]),
            ).values(),
          ),
        );
      },
      query && !page ? 220 : 0,
    );
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [
    query,
    muscle,
    gear,
    page,
    refreshKey,
    retry,
    compact,
    scope,
    revision,
    kit,
    available,
    labels,
  ]);
  const filtered = !!(query || gear || muscle);
  const filters = (
    <div className="space-y-2">
      {!kit && aliasError && (
        <button
          type="button"
          className="text-sm text-danger"
          onClick={() => setRetry((r) => r + 1)}
        >
          {en ? "Search labels unavailable. Retry" : "Zoeknamen niet geladen. Probeer opnieuw"}
        </button>
      )}
      <div
        role="group"
        aria-label={t("ex.collection")}
        className="grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1"
      >
        {(["all", "favorites", "recent"] as const).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={scope === key}
            onClick={() => {
              setScope(key);
              setPage(0);
            }}
            className="min-h-11 rounded-lg text-xs font-semibold text-muted aria-pressed:bg-surface2 aria-pressed:text-primary sm:text-sm"
          >
            {t("ex." + key)}
          </button>
        ))}
      </div>
      {starError && (
        <button
          type="button"
          role="alert"
          className="text-sm text-warning"
          onClick={() => setRetry((r) => r + 1)}
        >
          {t("ex.starError")} {t("ex.failed")}
        </button>
      )}
      <label className="relative block">
        <Search className="absolute left-3 top-3 text-faint" size={20} />
        <input
          type="search"
          className="input pl-10"
          placeholder={t("ex.search")}
          aria-label={t("ex.search")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(0);
          }}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label={t("ex.muscle")}
          className="input min-w-0 px-2 text-sm capitalize"
          value={muscle}
          onChange={(e) => {
            setMuscle(e.target.value);
            setPage(0);
          }}
        >
          <option value="">{t("ex.muscles")}</option>
          {MUSCLE_GROUPS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          aria-label={t("ex.equipment")}
          className="input min-w-0 px-2 text-sm capitalize"
          value={gear}
          onChange={(e) => {
            setGear(e.target.value);
            setPage(0);
          }}
        >
          <option value="">{t("ex.gear")}</option>
          {(available.length ? available : equipment).map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>
      <LocationGear
        gear={profile}
        save={(data) => {
          save(data);
          setGear("");
          setPage(0);
        }}
      />
      {filtered && (
        <button
          type="button"
          className="min-h-10 text-sm font-medium text-primary"
          onClick={() => {
            setGear("");
            setMuscle("");
            setQuery("");
            setPage(0);
          }}
        >
          {t("ex.reset")}
        </button>
      )}
    </div>
  );
  const footer = (
    <div className="text-center text-sm text-muted" aria-live="polite">
      {loading ? (
        <p className="py-6">{t("common.loading")}</p>
      ) : failed ? (
        <button className="btn-ghost my-3" onClick={() => setRetry((r) => r + 1)}>
          {t("ex.failed")}
        </button>
      ) : !results.length ? (
        <p className="py-6">
          {t(
            filtered || scope === "all"
              ? "ex.none"
              : scope === "recent"
                ? "ex.noRecent"
                : "ex.noFavorites",
          )}
        </p>
      ) : (
        more && (
          <button className="btn-ghost my-3" type="button" onClick={() => setPage((n) => n + 1)}>
            {t("ex.more")}
          </button>
        )
      )}
    </div>
  );
  return {
    filters,
    results: kit ? results : results.map((ex) => ({ ...ex, alias: labels.get(ex.id) })),
    onAlias: (id: string, value: string) => {
      setPage(0);
      setLabels((old) => new Map(old).set(id, value));
    },
    footer,
    favoriteButton,
    available,
    showSuggestions: !filtered && scope === "all",
  };
}

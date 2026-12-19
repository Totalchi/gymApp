"use client";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { expandSearchTerms } from "@/lib/exerciseSearch";
import { MUSCLE_GROUPS, type Exercise } from "@/lib/types";
import { useT } from "./LangProvider";

const pageSize = 36;
const equipment = [
  "barbell",
  "dumbbell",
  "cable",
  "machine",
  "body only",
  "kettlebells",
  "bands",
  "medicine ball",
  "exercise ball",
  "e-z curl bar",
  "foam roll",
  "other",
];

export function useExerciseSearch(refreshKey = 0, compact = false) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("");
  const [gear, setGear] = useState("");
  const [results, setResults] = useState<Exercise[]>([]);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    const supabase = createClient();
    setLoading(true);
    setFailed(false);
    if (!page) setResults([]);
    const timeout = setTimeout(
      async () => {
        let q = supabase
          .from("exercises")
          .select(
            compact
              ? "id,name,category,level,mechanic,force,equipment,primary_muscles,secondary_muscles,image_urls,owner_id"
              : "*",
          )
          .order("owner_id", { ascending: false, nullsFirst: false })
          .order("name")
          .order("id");
        const terms = expandSearchTerms(query);
        if (terms.length > 1) q = q.or(terms.map((term) => "name.ilike.%" + term + "%").join(","));
        else if (terms.length === 1) q = q.ilike("name", "%" + terms[0] + "%");
        if (muscle) q = q.contains("primary_muscles", [muscle]);
        if (gear) q = q.eq("equipment", gear);
        const { data, error } = await q
          .range(page * pageSize, (page + 1) * pageSize)
          .abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        setLoading(false);
        if (error) {
          setFailed(true);
          return;
        }
        const rows = (data ?? []) as unknown as Exercise[];
        setMore(rows.length > pageSize);
        setResults((prev) => [...(page ? prev : []), ...rows.slice(0, pageSize)]);
      },
      query && !page ? 220 : 0,
    );
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, muscle, gear, page, refreshKey, retry, compact]);
  const filters = (
    <div className="space-y-2">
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
          {equipment.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>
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
        <p className="py-6">{t("ex.none")}</p>
      ) : (
        more && (
          <button className="btn-ghost my-3" type="button" onClick={() => setPage((n) => n + 1)}>
            {t("ex.more")}
          </button>
        )
      )}
    </div>
  );
  return { filters, results, footer };
}

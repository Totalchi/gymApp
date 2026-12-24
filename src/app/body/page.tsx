import { PhotoForm } from "@/components/PhotoForm";

import { shiftDay } from "@/lib/training";
import Link from "next/link";
import { displayKg } from "@/lib/units";
import { gymDay } from "@/lib/training";

import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { LineChart, type ChartPoint } from "@/components/LineChart";
import { addBodyMetric, deleteBodyMetric } from "@/app/body/actions";

import { ConfirmButton } from "@/components/ConfirmButton";
import { getT, getUnit } from "@/lib/serverLang";
import type { BodyMetric } from "@/lib/types";

type Photo = {
  id: string;
  taken_on: string;
  shared_with_coach: boolean;
};

export default async function BodyPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; upload?: string }>;
}) {
  const params = await searchParams;
  const period = [30, 90, 365].includes(Number(params.period)) ? Number(params.period) : 0;
  const since = period ? shiftDay(gymDay(new Date()), 1 - period) : null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { t, lang } = await getT();
  const unit = await getUnit();
  const loc = lang === "en" ? "en-US" : "nl-NL";

  const [{ data }, { data: photoData }] = await Promise.all([
    supabase
      .from("body_metrics")
      .select("*")
      .eq("user_id", user?.id ?? "")
      .order("measured_at", { ascending: false }),
    supabase
      .from("progress_photos")
      .select("id, taken_on, shared_with_coach")
      .eq("user_id", user?.id ?? "")
      .order("taken_on", { ascending: false }),
  ]);
  const metrics = (data ?? []) as BodyMetric[];
  const photos = (photoData ?? []) as Photo[];

  const trends = (
    [
      ["weight", t("body.weight"), unit],
      ["body_fat", t("body.bodyfat"), "%"],
      ["chest", t("body.chest"), "cm"],
      ["waist", t("body.waist"), "cm"],
      ["arms", t("body.arms"), "cm"],
      ["thighs", t("body.thighs"), "cm"],
    ] as const
  )
    .map(([field, label, suffix]) => {
      const points: ChartPoint[] = metrics
        .filter((m) => !since || m.measured_at >= since)
        .reverse()
        .flatMap((m) => {
          const v = m[field];
          if (v == null) return [];
          return [
            {
              label: new Date(m.measured_at).toLocaleDateString(loc, {
                day: "numeric",
                month: "short",
                year: "2-digit",
                timeZone: "UTC",
              }),
              value: field === "weight" ? displayKg(v, unit, 1) : v,
            },
          ];
        });
      return { field, label, suffix, points };
    })
    .filter((row) => row.points.length > 1);
  const today = gymDay(new Date());

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-1 text-3xl font-bold">{t("body.title")}</h1>
        <p className="mb-6 text-muted">{t("body.subtitle")}</p>

        {metrics.length >= 2 && (
          <nav className="mb-3 flex flex-wrap gap-2">
            {[30, 90, 365, 0].map((n) => (
              <Link
                className="flex min-h-11 items-center rounded-xl bg-surface px-2.5 text-sm aria-[current=page]:bg-primary aria-[current=page]:text-primary-fg"
                key={n}
                aria-current={n === period ? "page" : undefined}
                href={"/body?period=" + n}
              >
                {n ? n + (lang === "en" ? " days" : " dagen") : lang === "en" ? "All" : "Alles"}
              </Link>
            ))}
          </nav>
        )}
        {metrics.length > 1 && !trends.length && (
          <p className="mb-3 text-sm text-muted">
            {lang === "en"
              ? "Select a longer period for two measurements."
              : "Kies een langere periode om twee metingen te vergelijken."}
          </p>
        )}
        {trends.length > 0 && (
          <section className="card-flat mb-6 p-4">
            <h2 className="mb-3 font-bold">
              {lang === "en" ? "Measurement trends" : "Evolutie van je metingen"}
            </h2>
            {trends.map(({ field, label, suffix, points }, i) => {
              const latest = points.at(-1)!.value;
              const delta = Number((latest - points[0].value).toFixed(2));
              return (
                <details key={field} open={i === 0} className="border-t border-line">
                  <summary className="min-h-12 cursor-pointer py-3 text-sm font-medium">
                    {label} · {latest} {suffix}{" "}
                    <span className="text-muted">
                      ({delta > 0 ? "+" : ""}
                      {delta} {suffix})
                    </span>
                  </summary>
                  <p className="pb-2 text-xs text-muted">
                    {points[0].label} → {points.at(-1)!.label} · {points.length}{" "}
                    {lang === "en" ? "measurements" : "metingen"}
                  </p>
                  <LineChart points={points} unit={suffix} color="var(--c-success)" />
                </details>
              );
            })}
          </section>
        )}

        {/* Nieuwe meting */}
        <form action={addBodyMetric} className="mb-6 card-flat p-5">
          <input type="hidden" name="unit" value={unit} />
          <h2 className="mb-3 font-semibold">{t("body.newMeasurement")}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label={t("body.date")} name="measured_at" type="date" defaultValue={today} />
            <Field label={`${t("body.weight")} (${unit})`} name="weight" type="number" step="0.1" />
            <Field label={t("body.bodyfat")} name="body_fat" type="number" step="0.1" />
            <Field label={t("body.chest")} name="chest" type="number" step="0.1" />
            <Field label={t("body.waist")} name="waist" type="number" step="0.1" />
            <Field label={t("body.arms")} name="arms" type="number" step="0.1" />
            <Field label={t("body.thighs")} name="thighs" type="number" step="0.1" />
          </div>
          <button type="submit" className="mt-4 btn-primary">
            {t("common.save")}
          </button>
        </form>

        {/* Lijst */}
        <h2 className="mb-2 font-semibold">{t("body.measurements")}</h2>
        {metrics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line py-12 text-center text-faint">
            {t("body.empty")}
          </div>
        ) : (
          <div className="space-y-2">
            {metrics.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {new Date(m.measured_at).toLocaleDateString(loc, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                  <p className="truncate text-xs text-muted">
                    {[
                      m.weight != null && `${displayKg(m.weight, unit, 1)} ${unit}`,
                      m.body_fat != null && `${m.body_fat}% ${t("body.sFat")}`,
                      m.chest != null && `${t("body.sChest")} ${m.chest}`,
                      m.waist != null && `${t("body.sWaist")} ${m.waist}`,
                      m.arms != null && `${t("body.sArms")} ${m.arms}`,
                      m.thighs != null && `${t("body.sThighs")} ${m.thighs}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                </div>
                <form action={deleteBodyMetric}>
                  <input type="hidden" name="id" value={m.id} />
                  <ConfirmButton
                    message={t("confirm.metric")}
                    confirmLabel={t("common.delete")}
                    cancelLabel={t("common.cancel")}
                    className="text-xs text-faint transition hover:text-danger"
                  >
                    {t("common.delete")}
                  </ConfirmButton>
                </form>
              </div>
            ))}
          </div>
        )}

        {/* Progressiefoto's */}
        <h2 id="photos" className="mb-2 mt-8 scroll-mt-24 font-semibold">
          {t("photos.title")}
        </h2>
        {params.upload === "failed" && (
          <p role="alert" className="mb-2 text-warning">
            {lang === "en"
              ? "Could not save your change. Check format and size."
              : "Wijziging mislukt. Controleer het bestand en de grootte."}
          </p>
        )}
        <PhotoForm key={user?.id} today={today} initial={photos} />
      </main>
    </>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs text-muted">{label}</span>
      <input
        {...props}
        className="w-full min-w-0 max-w-full rounded-lg border border-line bg-canvas px-2.5 py-2 text-sm focus:border-primary focus:outline-none"
      />
    </label>
  );
}

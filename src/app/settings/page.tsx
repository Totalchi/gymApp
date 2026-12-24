import { redirect } from "next/navigation";
import { FieldTest } from "@/components/FieldTest";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { SaveProfile } from "@/components/SaveProfile";
import { getT } from "@/lib/serverLang";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { t, lang } = await getT();

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, weight_unit, username, bio, legacy_kg_confirmed")
    .eq("id", user.id)
    .maybeSingle();

  const unit = profile?.weight_unit === "lb" && profile?.legacy_kg_confirmed ? "lb" : "kg";

  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-lg px-4 py-8">
        <h1 className="mb-6 text-3xl font-bold">{t("set.title")}</h1>

        <a href="/transfer" className="card-flat block p-4 mb-5 text-primary font-semibold">
          {lang === "en" ? "Backup, import and restore" : "Back-up, import en herstel"} →
        </a>
        <SaveProfile confirmed={!!profile?.legacy_kg_confirmed}>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-muted">{t("set.name")}</span>
            <input
              name="display_name"
              defaultValue={profile?.display_name ?? ""}
              placeholder={t("set.namePh")}
              className="input"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-muted">{t("set.username")}</span>
            <input
              name="username"
              defaultValue={profile?.username ?? ""}
              placeholder={t("set.usernamePh")}
              className="input"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-muted">{t("set.bio")}</span>
            <textarea
              name="bio"
              defaultValue={profile?.bio ?? ""}
              rows={2}
              placeholder={t("set.bioPh")}
              className="input"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-sm font-medium text-muted">{t("set.unit")}</span>
            <div className="flex gap-2">
              {(["kg", "lb"] as const).map((u) => (
                <label
                  key={u}
                  className="flex-1 cursor-pointer rounded-xl border border-line bg-canvas px-4 py-2.5 text-center font-medium has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:checked]:text-primary"
                >
                  <input
                    type="radio"
                    name="weight_unit"
                    value={u}
                    defaultChecked={unit === u}
                    className="sr-only"
                  />
                  {u.toUpperCase()}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-faint">{t("set.unitHint")}</p>
          </div>

          <button type="submit" className="btn-primary">
            {t("common.save")}
          </button>
        </SaveProfile>

        <p className="mt-4 text-xs text-faint">{t("set.langInHeader")}</p>
        <details className="card-flat mt-5 px-4 text-sm">
          <summary className="flex min-h-12 cursor-pointer items-center text-muted">
            {lang === "en" ? "For testers" : "Voor testers"}
          </summary>
          <a href="/test" className="flex min-h-12 items-center font-semibold text-primary">
            {lang === "en"
              ? "Public test without an account (Dutch)"
              : "Praktijktest zonder account"}{" "}
            →
          </a>
          <div className="pb-4">
            <FieldTest en={lang === "en"} />
          </div>
        </details>
      </main>
    </>
  );
}

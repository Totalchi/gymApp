import Link from "next/link";
import { MenuLinks } from "@/components/MenuLinks";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { getT } from "@/lib/serverLang";
export default async function MenuPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { t } = await getT();

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, username")
    .eq("id", user?.id ?? "")
    .maybeSingle();
  const name = profile?.display_name || profile?.username || "Atleet";
  const initial = name.charAt(0).toUpperCase();

  return (
    <>
      <Header email={user?.email} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="mb-4 text-3xl font-bold">{t("nav.more")}</h1>

        {/* Profielkaart */}
        <Link
          href={user ? `/u/${user.id}` : "/feed"}
          className="mb-6 flex items-center gap-4 card p-4 transition hover:-translate-y-0.5 hover:border-primary/40"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-fg">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold">{name}</p>
            <p className="text-sm text-faint">{t("social.myProfile")}</p>
          </div>
          <span className="text-faint">›</span>
        </Link>

        <MenuLinks account={user?.id ?? ""} key={user?.id} />
      </main>
    </>
  );
}

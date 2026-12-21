import { redirect } from "next/navigation";
import { MUSCLE_GROUPS } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { ExercisesView } from "@/components/ExercisesView";
import { getT } from "@/lib/serverLang";

export default async function ExercisesPage({
  searchParams,
}: {
  searchParams: Promise<{ muscle?: string }>;
}) {
  const filter = (await searchParams).muscle;
  const muscle = MUSCLE_GROUPS.find((m) => m === filter) ?? "";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { t } = await getT();

  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="mb-1 text-3xl font-bold">{t("ex.title")}</h1>
        <p className="mb-6 text-muted">{t("ex.subtitle")}</p>
        <ExercisesView key={muscle} muscle={muscle} />
      </main>
    </>
  );
}

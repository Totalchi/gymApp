import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/serverLang";
import { Transfer } from "./Transfer";
export default async function TransferPage() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { lang } = await getT();
  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-xl px-4 py-6">
        <Transfer account={user.id} en={lang === "en"} />
      </main>
    </>
  );
}

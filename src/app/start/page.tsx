import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/Header";
import { Starter } from "@/components/Starter";
export default async function Start() {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  return (
    <>
      <Header email={user.email} />
      <main className="px-3 py-5">
        <Starter />
      </main>
    </>
  );
}

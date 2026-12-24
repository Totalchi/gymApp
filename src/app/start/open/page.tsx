import Link from "next/link";
import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { DiscardForm } from "@/components/DiscardForm";
import { Submit } from "@/components/Submit";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/serverLang";
import { gymZone } from "@/lib/training";
import type { OpenWorkout } from "@/lib/openWorkouts";
import { repeatWorkout, startEmptyWorkout, startWorkout } from "@/app/workout/actions";

const actions = { day: startWorkout, free: startEmptyWorkout, repeat: repeatWorkout };

/** Er loopt al een training: laat de gebruiker kiezen in plaats van er een bij te maken. */
export default async function OpenWorkoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const kind = params.kind === "day" || params.kind === "repeat" ? params.kind : "free";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const [{ lang }, { data }] = await Promise.all([
    getT(),
    supabase
      .from("workout_sessions")
      .select("id,day_id,day_name,performed_at,workout_sets(completed)")
      .eq("user_id", user.id)
      .is("completed_at", null)
      .order("performed_at", { ascending: false })
      .throwOnError(),
  ]);
  const open = (data ?? []) as OpenWorkout[];
  if (!open.length) redirect("/dashboard");
  const en = lang === "en";
  const fields = ["routine_id", "day_id", "day_name", "id"].flatMap((name) =>
    typeof params[name] === "string" ? [[name, params[name]] as const] : [],
  );
  const logged = open.reduce((n, s) => n + s.workout_sets.filter((w) => w.completed).length, 0);

  return (
    <>
      <Header email={user.email} />
      <main className="mx-auto max-w-lg px-4 py-8">
        <h1 className="text-3xl font-bold">
          {en ? "You still have a workout open" : "Je hebt nog een training open"}
        </h1>
        <p className="mb-5 mt-2 text-muted">
          {en
            ? "Continue it, or discard it and start the new one."
            : "Ga verder, of gooi ze weg en start de nieuwe."}
        </p>
        <div className="space-y-3">
          {open.map((s) => {
            const done = s.workout_sets.filter((w) => w.completed).length;
            return (
              <div key={s.id} className="card-flat flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="break-words font-semibold">{s.day_name ?? "Workout"}</p>
                  <p className="text-sm text-muted">
                    {new Date(s.performed_at).toLocaleString(en ? "en-GB" : "nl-BE", {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: gymZone,
                    })}{" "}
                    · {done} {en ? "sets logged" : "sets afgevinkt"}
                  </p>
                </div>
                <Link href={"/workout/" + s.id} className="btn-primary shrink-0 text-sm">
                  {en ? "Continue" : "Verdergaan"}
                </Link>
              </div>
            );
          })}
        </div>
        <DiscardForm action={actions[kind]} ids={open.map((s) => s.id)}>
          {fields.map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          {open.map((s) => (
            <input key={s.id} type="hidden" name="discard" value={s.id} />
          ))}
          <Submit className="flex min-h-12 w-full items-center justify-center rounded-xl border border-danger/40 px-4 font-semibold text-danger">
            {en ? "Discard and start new" : "Weggooien en nieuw starten"}
          </Submit>
          <p className="mt-2 text-sm text-muted">
            {en
              ? "Everything you logged in an open workout is permanently deleted"
              : "Wat je in een open training hebt ingevuld, verdwijnt dan definitief"}
            {logged > 0 && (en ? ` (${logged} logged sets)` : ` (${logged} afgevinkte sets)`)}.
          </p>
        </DiscardForm>
        <Link
          href="/dashboard"
          className="mt-2 flex min-h-12 items-center justify-center text-sm font-medium text-muted"
        >
          {en ? "Cancel" : "Annuleren"}
        </Link>
      </main>
    </>
  );
}

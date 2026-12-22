import { Trial } from "./Trial";
import { LangProvider } from "@/components/LangProvider";
import { UnitProvider } from "@/components/UnitProvider";

export const dynamic = "force-static";
export const metadata = {
  title: "Test GymApp · Probeer een training",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <main
      id="gym-trial-shell"
      className="mx-auto max-w-lg px-4 pb-10"
      lang="nl"
      style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}
    >
      <LangProvider lang="nl">
        <UnitProvider unit="kg">
          <Trial />
        </UnitProvider>
      </LangProvider>
    </main>
  );
}

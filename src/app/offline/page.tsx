import { OfflineHome } from "@/components/OfflineHome";

// A public shell only. Never read a profile, session or training on the server here.
export const dynamic = "force-static";
export default function OfflinePage() {
  return (
    <main
      id="training-shell"
      className="mx-auto max-w-xl px-4 pb-8"
      style={{ paddingTop: "calc(1.3rem + env(safe-area-inset-top))" }}
    >
      <OfflineHome />
    </main>
  );
}

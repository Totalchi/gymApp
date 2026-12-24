import { type NextRequest } from "next/server";
import { refreshSession } from "@/lib/supabase/middleware";

// Moet in src/ staan (naast app/), anders voert Next.js dit bestand niet uit.
export async function middleware(request: NextRequest) {
  return refreshSession(request);
}

export const config = {
  matcher: [
    // Alles behalve statische bestanden, iconen, de service worker en cron.
    "/((?!_next/static|_next/image|api/version|api/cron|.*\\.(?:js|json|webmanifest|ico|svg|png|jpg|jpeg|gif|webp|woff2)$).*)",
  ],
};

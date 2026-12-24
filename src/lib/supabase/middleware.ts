import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type CookieToSet = { name: string; value: string; options?: CookieOptions };

/**
 * Houdt de login levend. Server Components kunnen geen cookies schrijven, dus
 * een verlopen token wordt hier vernieuwd en doorgegeven aan pagina én browser.
 *
 * getSession leest alleen de cookie; het netwerk wordt enkel gebruikt als het
 * token (bijna) verlopen is. Dit is dus GEEN toegangscontrole: elke pagina en
 * actie controleert de gebruiker zelf met getUser.
 */
export async function refreshSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!request.cookies.getAll().some((c) => /^sb-.*-auth-token/.test(c.name))) return response;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );
  try {
    await supabase.auth.getSession();
  } catch {
    // Een storing bij het vernieuwen mag de pagina niet blokkeren.
  }
  return response;
}

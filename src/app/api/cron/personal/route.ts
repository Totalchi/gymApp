import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush } from "@/lib/push";
import { renderNotification } from "@/lib/notifications";

export async function POST(request: Request) {
  const reject = () => new Response(null, { status: 403 });
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    Number(request.headers.get("content-length") ?? 0) > 256
  )
    return reject();
  const { ticket } = (await request.json().catch(() => null)) ?? {};
  if (typeof ticket !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(ticket))
    return reject();
  const db = createAdminClient();
  if (!db || !process.env.VAPID_PRIVATE_KEY || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
    return new Response(null, { status: 503 });
  const { data: claim } = await db
    .from("reminder_dispatch")
    .update({ consumed: true })
    .eq("ticket", ticket)
    .eq("consumed", false)
    .gte("issued_at", new Date(Date.now() - 60000).toISOString())
    .select("user_id,issued_at")
    .maybeSingle();
  if (!claim) return reject();
  const uid = claim.user_id;
  const [prefs, subs, lang, done] = await Promise.all([
    db.from("reminder_plans").select("enabled").eq("user_id", uid).single(),
    db.from("push_subscriptions").select("endpoint,p256dh,auth_secret").eq("user_id", uid),
    db.from("profiles").select("lang").eq("id", uid).maybeSingle(),
    db
      .from("workout_sessions")
      .select("id")
      .eq("user_id", uid)
      .gte("completed_at", claim.issued_at)
      .limit(1),
  ]);
  if (!prefs.data?.enabled || done.error || done.data?.length)
    return new Response(null, { status: 204 });
  const endpoints = (subs.data ?? []).filter((s) => {
    try {
      const u = new URL(s.endpoint);
      return (
        u.protocol === "https:" &&
        !u.port &&
        !u.username &&
        !u.password &&
        /^(?:fcm\.googleapis\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*notify\.windows\.com)$/.test(
          u.hostname,
        )
      );
    } catch {
      return false;
    }
  });
  await sendPush(
    endpoints,
    {
      title: "GymApp",
      body: renderNotification(lang.data?.lang === "en" ? "en" : "nl", "reminder_personal", {}),
      url: "/dashboard",
    },
    60,
  );
  return new Response(null, { status: 204 });
}

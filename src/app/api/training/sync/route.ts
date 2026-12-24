import { validSnapshot } from "@/lib/program";
import { createClient } from "@/lib/supabase/server";
import { validJob, type Job } from "@/lib/offlineTraining";
import { recordPRs } from "@/lib/workoutRecords";
import { revalidatePath } from "next/cache";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return Response.json(
    { owner: user?.id ?? null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  if (
    request.headers.get("x-gym-sync") !== "1" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const job: Job = await request.json().catch(() => null);
  if (!user || user.id !== job?.owner) return new Response(null, { status: 401 });
  if (!validJob(job)) return new Response(null, { status: 422 });
  const rows = job.sets.map((s) => ({
    ...s,
    session_id: job.sessionId,
    rir: s.rir ?? null,
  }));
  const planned = job.local && validSnapshot(job.targets);
  const { data, error } = await supabase.rpc(
    planned ? "finish_planned_once" : "finish_training_once",
    {
      ...(planned ? { p_targets: job.targets } : {}),
      p_session: job.sessionId,
      p_receipt: job.receipt,
      p_new: job.local,
      p_started: job.performedAt,
      p_finished: job.finished,
      p_name: job.dayName,
      p_day: job.dayId ?? null,
      p_routine: job.routineId ?? null,
      p_sets: rows,
      p_notes: job.notes.trim() || null,
      p_seconds: job.seconds,
    },
  );
  if (error) return new Response(null, { status: 503 });
  if (data === "conflict") return new Response(null, { status: 409 });
  if (data !== "saved" && data !== "replay") return new Response(null, { status: 503 });
  if (data === "saved") await recordPRs(supabase, user, job.sessionId, rows);
  for (const path of ["/dashboard", "/history", "/progress", "/stats", "/workout/" + job.sessionId])
    revalidatePath(path);
  return Response.json({ receipt: job.receipt });
}

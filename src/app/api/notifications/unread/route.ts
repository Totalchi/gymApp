import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Alleen het cijfertje op het belletje. RLS beperkt dit tot je eigen meldingen. */
export async function GET() {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  return NextResponse.json(
    { count: count ?? 0 },
    {
      status: error ? 503 : 200,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

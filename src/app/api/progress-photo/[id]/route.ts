import { createClient } from "@/lib/supabase/server";
export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  const denied = () => new Response(null, { status: 404, headers });
  if (!/^[a-f0-9-]{36}$/i.test(id)) return denied();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return denied();
  // Both metadata and object access run under this viewer's own RLS context.
  const { data: photo } = await supabase
    .from("progress_photos")
    .select("user_id,path,shared_with_coach")
    .eq("id", id)
    .maybeSingle();
  if (
    !photo ||
    !photo.path.startsWith(photo.user_id + "/") ||
    (photo.user_id !== user.id && !photo.shared_with_coach)
  )
    return denied();
  const { data: file } = await supabase.storage.from("gym-progress-private").download(photo.path);
  if (!file || !/^image\/(jpeg|png|webp|heic|heif|avif)$/.test(file.type)) return denied();
  return new Response(file, { headers: { ...headers, "Content-Type": file.type } });
}

"use server";
import { gymDay } from "@/lib/training";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function uploadProgressPhoto(formData: FormData) {
  const { supabase, user } = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return false;
  if (file.size > 8 * 1024 * 1024) return false;

  const takenOn = String(formData.get("taken_on") ?? "") || gymDay(new Date());
  const shared = formData.get("shared_with_coach") != null;

  const ext = new Map([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
    ["image/avif", "avif"],
    ["image/heic", "heic"],
    ["image/heif", "heif"],
  ]).get(file.type);
  if (!ext) return false;
  const id = crypto.randomUUID();
  const path = user.id + "/" + id + "." + ext;
  const bucket = supabase.storage.from("gym-progress-private");
  const { error: failed } = await bucket.upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (failed) return false;
  const { error } = await supabase.from("progress_photos").insert({
    id,
    user_id: user.id,
    url: "/api/progress-photo/" + id,
    path,
    taken_on: takenOn,
    shared_with_coach: shared,
  });
  if (error) {
    await bucket.remove([path]);
    return false;
  }
  revalidatePath("/body");
  return { id, taken_on: takenOn, shared_with_coach: shared };
}

export async function deleteProgressPhoto(formData: FormData) {
  const { supabase, user } = await requireUser();
  const id = String(formData.get("id"));
  const { data } = await supabase
    .from("progress_photos")
    .select("path")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();
  if (!data || !data.path.startsWith(user.id + "/")) return;
  const { error } = await supabase.storage.from("gym-progress-private").remove([data.path]);
  if (error) redirect("/body?upload=failed");
  await supabase
    .from("progress_photos")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .throwOnError();
  revalidatePath("/body");
}

export async function togglePhotoShared(formData: FormData) {
  const { supabase, user } = await requireUser();
  const id = String(formData.get("id"));
  const shared = String(formData.get("shared")) === "true";
  await supabase
    .from("progress_photos")
    .update({ shared_with_coach: shared })
    .eq("id", id)
    .eq("user_id", user.id)
    .throwOnError();
  revalidatePath("/body");
}

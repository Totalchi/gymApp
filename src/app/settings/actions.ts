"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

const YEAR = 60 * 60 * 24 * 365;

export async function updateProfile(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const displayName = String(formData.get("display_name") ?? "").trim() || null;
  const bio = String(formData.get("bio") ?? "").trim() || null;
  const weightUnit = String(formData.get("weight_unit") ?? "kg") === "lb" ? "lb" : "kg";

  const confirmed = formData.get("confirm_kg") === "yes";
  if (weightUnit === "lb" && !confirmed) return "unit";
  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  if (!/^[a-z0-9_.-]*$/.test(username)) return "invalid";
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: displayName,
      weight_unit: weightUnit,
      ...(confirmed ? { legacy_kg_confirmed: true } : {}),
      bio,
      username: username || null,
    })
    .eq("id", user.id)
    .select("id")
    .single();
  if (error) return error.code === "23505" ? "taken" : "failed";
  revalidatePath("/", "layout");
  return "ok";
}

export async function setLanguage(formData: FormData) {
  const lang = String(formData.get("lang") ?? "nl") === "en" ? "en" : "nl";
  const store = await cookies();
  store.set("lang", lang, { path: "/", maxAge: YEAR });

  // Bewaar ook op het profiel zodat push-meldingen in de juiste taal komen.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) await supabase.from("profiles").update({ lang }).eq("id", user.id);

  revalidatePath("/", "layout");
}

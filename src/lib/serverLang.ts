import { cache } from "react";
import { createClient } from "./supabase/server";
import { cookies } from "next/headers";
import { translate, DEFAULT_LANG, LANGS, type Lang } from "@/lib/i18n";
import type { WeightUnit } from "@/lib/units";

export async function getLang(): Promise<Lang> {
  const store = await cookies();
  const v = store.get("lang")?.value as Lang | undefined;
  return v && (LANGS as readonly string[]).includes(v) ? v : DEFAULT_LANG;
}

export const getUnit = cache(async (): Promise<WeightUnit> => {
  const store = await cookies();
  if (!store.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token")))
    return "kg";
  const client = await createClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return "kg";
  const { data, error } = await client
    .from("profiles")
    .select("weight_unit,legacy_kg_confirmed")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error("Cannot load weight preference");
  return data?.weight_unit === "lb" && data.legacy_kg_confirmed ? "lb" : "kg";
});

/** Vertaal-helper voor server components. */
export async function getT(): Promise<{
  lang: Lang;
  t: (key: string) => string;
}> {
  const lang = await getLang();
  return { lang, t: (key: string) => translate(lang, key) };
}

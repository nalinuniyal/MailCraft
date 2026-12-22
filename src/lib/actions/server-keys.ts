"use server";
import { revalidatePath } from "next/cache";
import { createClient, requireUser } from "@/lib/supabase/server";
import { encryptSecret, isSecretKeyConfigured } from "@/lib/crypto/secret";
import { loadServerKeys } from "@/lib/server-keys/store";
import { fieldFor, isServerKeyName } from "@/lib/server-keys/fields";
import type { ActionResult } from "./projects";

const upgradeMsg = "Your database needs the latest update. In Supabase, run supabase/upgrade.sql in the SQL Editor, then try again.";

function explain(message: string) {
  if (/not allowed|42501/.test(message)) return "Only workspace admins can change server keys.";
  if (/app_secret|app_admin/.test(message)) return upgradeMsg;
  return "Couldn't save the key. Please try again.";
}

/** Encrypts the key on the server and stores it. Admins only (checked in the database too). */
export async function saveServerKey(name: string, value: string): Promise<ActionResult> {
  await requireUser();
  if (!isServerKeyName(name)) return { ok: false, error: "Unknown key." };
  const field = fieldFor(name)!;
  const v = field.secret && field.group === "mail" ? value.replace(/\s+/g, "") : value.trim();
  if (!field.pattern.test(v)) return { ok: false, error: field.group === "ai" ? "That doesn't look like a whole key. Copy it again and paste it without spaces." : `Check the ${field.label.toLowerCase()}. ${field.hint}` };
  if (!isSecretKeyConfigured()) return { ok: false, error: "The server has no encryption key yet, so keys can't be stored safely. Add INTEGRATION_SECRET_KEY in the hosting settings once." };
  const supabase = await createClient();
  const { data: admin } = await supabase.rpc("is_app_admin");
  if (!admin) return { ok: false, error: "Only workspace admins can change server keys." };
  const { error } = await supabase.rpc("set_app_secret", { p_name: name, p_value_enc: await encryptSecret(v) });
  if (error) return { ok: false, error: explain(error.message) };
  await loadServerKeys({ force: true });
  revalidatePath("/settings");
  revalidatePath("/test", "layout");
  return { ok: true, data: undefined };
}

export async function deleteServerKey(name: string): Promise<ActionResult> {
  await requireUser();
  if (!isServerKeyName(name)) return { ok: false, error: "Unknown key." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_app_secret", { p_name: name });
  if (error) return { ok: false, error: explain(error.message) };
  await loadServerKeys({ force: true });
  revalidatePath("/settings");
  revalidatePath("/test", "layout");
  return { ok: true, data: undefined };
}

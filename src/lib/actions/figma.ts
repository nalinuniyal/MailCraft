"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { encryptSecret, isSecretKeyConfigured } from "@/lib/crypto/secret";
import { figmaMe, FigmaError } from "@/lib/integrations/figma";
import type { ActionResult } from "./projects";

const upgradeMsg = "Your database needs the latest update. In Supabase, run supabase/upgrade.sql in the SQL Editor, then try again.";

/** Checks the token with Figma, then stores it encrypted for this account. */
export async function saveFigmaToken(token: string): Promise<ActionResult<{ user: string }>> {
  const user = await requireUser();
  const t = z.string().trim().min(20, "Paste the whole token.").max(200).regex(/^[A-Za-z0-9_-]+$/, "That doesn't look like a Figma token.").safeParse(token);
  if (!t.success) return { ok: false, error: t.error.issues[0].message };
  if (!isSecretKeyConfigured()) return { ok: false, error: "The server has no INTEGRATION_SECRET_KEY, so it can't store tokens safely. Ask your administrator to add it." };
  // Tokens made with only "File content: Read" can't read the profile (/v1/me), so a
  // failed lookup isn't a bad token. The token is checked for real when a frame loads.
  let who = "";
  try {
    who = await figmaMe(t.data);
  } catch (e) {
    if (e instanceof FigmaError && e.status === 429) return { ok: false, error: e.message };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("figma_settings").upsert({ user_id: user.id, token_enc: await encryptSecret(t.data), figma_user: who ? who.slice(0, 200) : null });
  if (error) return { ok: false, error: /figma_settings/.test(error.message) ? upgradeMsg : error.message };
  revalidatePath("/settings");
  return { ok: true, data: { user: who } };
}

export async function deleteFigmaToken(): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("figma_settings").delete().eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings");
  return { ok: true, data: undefined };
}

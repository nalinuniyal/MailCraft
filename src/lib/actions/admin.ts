"use server";
import { createClient, requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "./projects";
import type { LogRow } from "@/lib/admin/log";

/** Admin only (checked in the database): account and app activity, optionally for one person. */
export async function loadUserLog(userId: string | null, limit = 200): Promise<ActionResult<LogRow[]>> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_user_log", { p_limit: Math.min(Math.max(limit, 1), 1000), p_user: userId });
  if (error) return { ok: false, error: /not allowed|42501/.test(error.message) ? "Only admins can see the activity log." : "Couldn't load the activity log." };
  return { ok: true, data: (data ?? []) as LogRow[] };
}

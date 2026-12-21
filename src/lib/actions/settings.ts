"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "./projects";
import { isAccent } from "@/lib/theme/accents";

const Prefs = z.object({
  theme: z.enum(["dark", "light", "system"]),
  editor_font_size: z.number().int().min(10).max(24),
  editor_word_wrap: z.boolean(),
  editor_minimap: z.boolean(),
  autosave: z.boolean(),
  default_viewport: z.enum(["desktop", "tablet", "mobile"]),
});

export async function savePreferences(input: z.input<typeof Prefs>): Promise<ActionResult> {
  const user = await requireUser();
  const parsed = Prefs.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, ...parsed.data });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/settings");
  revalidatePath("/profile");
  return { ok: true, data: undefined };
}

const AVATAR_MAX = 400_000;

export async function saveProfile(input: { first_name: string; last_name: string }): Promise<ActionResult> {
  const user = await requireUser();
  const part = z.string().trim().max(60, "Names must be 60 characters or fewer.");
  const first = part.safeParse(input.first_name);
  const last = part.safeParse(input.last_name);
  if (!first.success) return { ok: false, error: first.error.issues[0].message };
  if (!last.success) return { ok: false, error: last.error.issues[0].message };
  const display = [first.data, last.data].filter(Boolean).join(" ").slice(0, 80) || null;
  const supabase = await createClient();
  let { error } = await supabase.from("profiles").upsert({ id: user.id, first_name: first.data || null, last_name: last.data || null, display_name: display });
  // Databases without the round-4 columns still save the combined name.
  if (error && /first_name|last_name/.test(error.message)) ({ error } = await supabase.from("profiles").upsert({ id: user.id, display_name: display }));
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

/** Saves a profile photo, already resized in the browser, as a data URL; null removes it. */
export async function saveAvatar(dataUrl: string | null): Promise<ActionResult> {
  const user = await requireUser();
  if (dataUrl !== null && (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > AVATAR_MAX)) {
    return { ok: false, error: "Use a JPG, PNG or WebP image." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").upsert({ id: user.id, avatar_url: dataUrl });
  if (error) return { ok: false, error: /avatar/.test(error.message) ? "Your database needs the latest update (supabase/upgrade.sql) to store photos." : error.message };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function changePassword(input: { password: string; confirm: string }): Promise<ActionResult> {
  await requireUser();
  const pw = z.string().min(8, "Password must be at least 8 characters.").max(128).safeParse(input.password);
  if (!pw.success) return { ok: false, error: pw.error.issues[0].message };
  if (input.password !== input.confirm) return { ok: false, error: "Passwords don't match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: undefined };
}

/** Everything the user owns, as JSON (projects with versions, own templates and components, reports). */
export async function exportMyData(): Promise<ActionResult<{ json: string }>> {
  await requireUser();
  const supabase = await createClient();
  const [projects, versions, templates, components, reports] = await Promise.all([
    supabase.from("projects").select("*"),
    supabase.from("email_versions").select("project_id, version_number, html, message, source, created_at").order("version_number"),
    supabase.from("email_templates").select("*").eq("is_system", false),
    supabase.from("saved_components").select("*").eq("is_system", false),
    supabase.from("analysis_reports").select("*"),
  ]);
  const err = [projects, versions, templates, components, reports].find((r) => r.error)?.error;
  if (err) return { ok: false, error: err.message };
  const json = JSON.stringify({ exportedAt: new Date().toISOString(), projects: projects.data, versions: versions.data, templates: templates.data, components: components.data, reports: reports.data }, null, 2);
  return { ok: true, data: { json } };
}

/** Saves the UI accent colour on the account (the browser cookie is set client-side). */
export async function saveAccent(accent: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!isAccent(accent)) return { ok: false, error: "Unknown colour." };
  const supabase = await createClient();
  const { error } = await supabase.from("user_preferences").upsert({ user_id: user.id, accent });
  if (error) return { ok: false, error: /accent/.test(error.message) ? "Your database needs the latest update (run supabase/upgrade.sql) to remember colours across devices." : error.message };
  return { ok: true, data: undefined };
}


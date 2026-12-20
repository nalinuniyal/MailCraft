"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { isDesign, DESIGN_PRESETS } from "@/lib/builder/blocks";
import { renderDesign } from "@/lib/builder/render";
import { logActivity } from "@/lib/activity";
import { MAX_HTML_BYTES } from "@/lib/email/limits";
import { byteLength } from "@/lib/utils";
import { consumeRateLimit, envInt } from "@/lib/rate-limit";
import type { Design } from "@/lib/builder/types";
import type { Json } from "@/lib/types/database";
import type { ActionResult } from "./projects";

/** Saves the design and the HTML rendered from it (on the server), as a new version. */
const UPGRADE = "Your database needs the latest update. In Supabase, run supabase/upgrade.sql in the SQL Editor, then try again.";
const dbError = (m: string) => (/design|schema cache/.test(m) ? UPGRADE : m);

export async function saveDesign(input: { id: string; design: Design; createVersion?: boolean }): Promise<ActionResult<{ versionNumber: number | null; html: string }>> {
  await requireUser();
  if (!z.uuid().safeParse(input.id).success) return { ok: false, error: "Invalid email." };
  if (!isDesign(input.design)) return { ok: false, error: "The design is not valid." };
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("name").eq("id", input.id).maybeSingle();
  if (!project) return { ok: false, error: "Email not found." };
  const html = renderDesign(input.design, { title: project.name });
  if (byteLength(html) > MAX_HTML_BYTES || byteLength(JSON.stringify(input.design)) > MAX_HTML_BYTES) return { ok: false, error: "This design is too large (over 1 MB)." };
  const { error } = await supabase.from("projects").update({ design: input.design as unknown as Json, html }).eq("id", input.id);
  if (error) return { ok: false, error: dbError(error.message) };
  let versionNumber: number | null = null;
  if (input.createVersion !== false) {
    const { data: v, error: vErr } = await supabase.from("email_versions").insert({ project_id: input.id, html, source: "manual", message: "Saved from the visual builder" }).select("version_number").single();
    if (vErr) return { ok: false, error: vErr.message };
    versionNumber = v.version_number;
    await logActivity(supabase, "project.saved", input.id, { version: versionNumber, builder: true });
  }
  revalidatePath("/dashboard");
  return { ok: true, data: { versionNumber, html } };
}

/** Creates a new email from a builder preset and returns its id. */
export async function createDesignedEmail(input: { name: string; presetId?: string; design?: Design; subject?: string; description?: string }): Promise<ActionResult<{ id: string }>> {
  await requireUser();
  const name = z.string().trim().min(1, "Name is required.").max(120).safeParse(input.name);
  if (!name.success) return { ok: false, error: name.error.issues[0].message };
  if (input.design && !isDesign(input.design)) return { ok: false, error: "The design is not valid." };
  const preset = DESIGN_PRESETS.find((p) => p.id === input.presetId) ?? DESIGN_PRESETS[0];
  const design = input.design ?? preset.build();
  if (byteLength(JSON.stringify(design)) > MAX_HTML_BYTES) return { ok: false, error: "This design is too large." };
  const html = renderDesign(design, { title: name.data });
  const supabase = await createClient();
  const limit = await consumeRateLimit(supabase, "project-create", envInt("PROJECT_CREATE_RATE_LIMIT_PER_HOUR", 100));
  if (!limit.allowed) return { ok: false, error: "You've created a lot of emails in the last hour. Try again later." };
  const { data, error } = await supabase.from("projects").insert({ name: name.data, html, design: design as unknown as Json, preheader: design.settings.preheader.slice(0, 250) || null, subject: input.subject?.trim().slice(0, 250) || null, description: input.description?.slice(0, 1000) || null }).select("id").single();
  if (error || !data) return { ok: false, error: error ? dbError(error.message) : "Could not create the email." };
  await supabase.from("email_versions").insert({ project_id: data.id, html, source: "create", message: input.design ? "Drafted with AI" : `Started in the visual builder (${preset.name})` });
  await logActivity(supabase, "project.created", data.id, { name: name.data, builder: true });
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  return { ok: true, data: { id: data.id } };
}

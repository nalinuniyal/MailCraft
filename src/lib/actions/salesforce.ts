"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret, isSecretKeyConfigured } from "@/lib/crypto/secret";
import { getEmailTemplate, getOrg, getToken, isSalesforceId, listEmailFolders, listEmailTemplates, normalizeMyDomain, SalesforceError, templateUrl, upsertEmailTemplate, type SfFolder, type SfTemplateSummary } from "@/lib/salesforce/client";
import { DEFAULT_MERGE_MAP, fromSalesforceMergeFields, normalizeMergeMap, toSalesforceMergeFields, type MergeMapping } from "@/lib/salesforce/merge";
import { MAX_HTML_BYTES } from "@/lib/email/limits";
import { byteLength } from "@/lib/utils";
import { clearTokenCache, loadConnection, tokenFor } from "@/lib/salesforce/server";
import { toPlainText } from "@/lib/tools/transform";
import { logActivity } from "@/lib/activity";
import { consumeRateLimit, envInt } from "@/lib/rate-limit";
import type { ActionResult } from "./projects";
import type { Json } from "@/lib/types/database";

function message(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong talking to Salesforce.";
}

const ConnInput = z.object({
  myDomainUrl: z.string().trim().min(1, "Enter your My Domain URL.").max(300),
  clientId: z.string().trim().min(1, "Enter the consumer key.").max(300),
  clientSecret: z.string().trim().max(500).optional(),
  agentId: z.string().trim().max(18).optional(),
  folderId: z.string().trim().max(18).optional(),
});

export async function saveSalesforceConnection(input: z.input<typeof ConnInput>): Promise<ActionResult<{ orgName: string }>> {
  const user = await requireUser();
  if (!isSecretKeyConfigured()) return { ok: false, error: "The server has no INTEGRATION_SECRET_KEY, so it can't store Salesforce secrets safely. Add it in your hosting settings (openssl rand -base64 32) and redeploy." };
  const parsed = ConnInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const myDomainUrl = normalizeMyDomain(parsed.data.myDomainUrl);
  if (!myDomainUrl) return { ok: false, error: "That doesn't look like a Salesforce My Domain URL. It looks like https://yourcompany.my.salesforce.com." };
  const agentId = parsed.data.agentId || null;
  const folderId = parsed.data.folderId || null;
  if (agentId && !isSalesforceId(agentId)) return { ok: false, error: "The agent ID should be the 15 or 18 character ID that starts with 0Xx." };
  if (folderId && !isSalesforceId(folderId)) return { ok: false, error: "The folder ID should be a 15 or 18 character Salesforce ID." };

  const supabase = await createClient();
  const existing = await loadConnection(supabase, user.id).catch(() => null);
  let secretEnc = existing?.client_secret_enc;
  let secret: string | undefined = parsed.data.clientSecret || undefined;
  if (!secret && !secretEnc) return { ok: false, error: "Enter the consumer secret." };
  // Verify before saving, so a saved connection is always one that worked.
  let orgName: string;
  try {
    if (secret) secretEnc = await encryptSecret(secret);
    else if (existing) secret = await decryptSecret(existing.client_secret_enc);
    const token = await getToken({ myDomainUrl, clientId: parsed.data.clientId, clientSecret: secret! });
    orgName = (await getOrg(token)).Name;
  } catch (e) {
    return { ok: false, error: message(e) };
  }
  const { error } = await supabase.from("salesforce_connections").upsert({
    user_id: user.id, my_domain_url: myDomainUrl, client_id: parsed.data.clientId, client_secret_enc: secretEnc!, agent_id: agentId, folder_id: folderId, org_name: orgName.slice(0, 200), last_verified_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: error.message };
  clearTokenCache(user.id);
  revalidatePath("/salesforce");
  return { ok: true, data: { orgName } };
}

export async function disconnectSalesforce(): Promise<ActionResult> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("salesforce_connections").delete().eq("user_id", user.id);
  if (error) return { ok: false, error: error.message };
  clearTokenCache(user.id);
  revalidatePath("/salesforce");
  return { ok: true, data: undefined };
}

export async function testSalesforceConnection(): Promise<ActionResult<{ orgName: string }>> {
  const user = await requireUser();
  const supabase = await createClient();
  try {
    const conn = await loadConnection(supabase, user.id);
    if (!conn) return { ok: false, error: "Salesforce is not connected." };
    const org = await getOrg(await tokenFor(conn, { fresh: true }));
    await supabase.from("salesforce_connections").update({ org_name: org.Name.slice(0, 200), last_verified_at: new Date().toISOString() }).eq("user_id", user.id);
    return { ok: true, data: { orgName: org.Name } };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

export async function listSalesforceFolders(): Promise<ActionResult<{ folders: SfFolder[]; defaultFolderId: string | null }>> {
  const user = await requireUser();
  const supabase = await createClient();
  try {
    const conn = await loadConnection(supabase, user.id);
    if (!conn) return { ok: false, error: "Salesforce is not connected." };
    const folders = await listEmailFolders(await tokenFor(conn));
    return { ok: true, data: { folders, defaultFolderId: conn.folder_id } };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

const PushInput = z.object({
  projectId: z.uuid(),
  name: z.string().trim().min(1).max(80).optional(),
  folderId: z.string().trim().max(18).optional(),
  subject: z.string().trim().max(255).optional(),
  description: z.string().trim().max(1000).optional(),
  isActive: z.boolean().optional(),
  developerName: z.string().trim().max(80).optional(),
  mapMergeTags: z.boolean().optional(),
  /** Create a new template even if this email was sent before. */
  asNew: z.boolean().optional(),
});

export interface PushResult { id: string; url: string; created: boolean; mapped: { tag: string; field: string }[]; unmapped: string[]; droppedFallbacks: string[] }

/** Sends the saved HTML of an email to Salesforce as a Classic email template (created once, updated after). */
export async function pushToSalesforce(input: z.input<typeof PushInput>): Promise<ActionResult<PushResult>> {
  const user = await requireUser();
  const parsed = PushInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const o = parsed.data;
  if (o.developerName && !/^[A-Za-z][A-Za-z0-9_]*$/.test(o.developerName)) return { ok: false, error: "The API name can use letters, numbers and underscores, and must start with a letter." };
  const supabase = await createClient();
  const limit = await consumeRateLimit(supabase, "salesforce-push", envInt("SALESFORCE_PUSH_RATE_LIMIT_PER_HOUR", 60));
  if (!limit.allowed) return { ok: false, error: "You've sent a lot to Salesforce in the last hour. Try again later." };
  const { data: project } = await supabase.from("projects").select("id, name, html, subject, description, salesforce_template_id").eq("id", o.projectId).maybeSingle();
  if (!project) return { ok: false, error: "Email not found." };
  try {
    const conn = await loadConnection(supabase, user.id);
    if (!conn) return { ok: false, error: "Connect Salesforce first, on the Salesforce page." };
    const token = await tokenFor(conn);
    let folderId = o.folderId || conn.folder_id || null;
    if (folderId && !isSalesforceId(folderId)) return { ok: false, error: "Invalid folder ID." };
    // The Organization ID is Salesforce's "Unfiled Public Classic Email Templates" folder.
    if (!folderId) folderId = (await getOrg(token)).Id;
    const map = conn.merge_map ? normalizeMergeMap(conn.merge_map) : DEFAULT_MERGE_MAP;
    const subjectSource = o.subject || project.subject || project.name;
    const merged = o.mapMergeTags === false
      ? { html: project.html, mapped: [], unmapped: [], droppedFallbacks: [] }
      : toSalesforceMergeFields(project.html, map);
    const subject = o.mapMergeTags === false ? subjectSource : toSalesforceMergeFields(subjectSource, map).html;
    const r = await upsertEmailTemplate(token, {
      name: o.name ?? project.name,
      subject,
      html: merged.html,
      text: toPlainText(merged.html),
      folderId,
      description: o.description ?? project.description ?? null,
      isActive: o.isActive ?? true,
      developerName: o.developerName || null,
      templateId: o.asNew ? null : project.salesforce_template_id,
    });
    const now = new Date().toISOString();
    const upd = await supabase.from("projects").update({ salesforce_template_id: r.id, salesforce_pushed_at: now }).eq("id", project.id);
    // Databases that haven't run the latest upgrade have no salesforce_pushed_at column yet.
    if (upd.error) await supabase.from("projects").update({ salesforce_template_id: r.id }).eq("id", project.id);
    await logActivity(supabase, "salesforce.pushed", project.id, { templateId: r.id, created: r.created, mapped: merged.mapped.length });
    revalidatePath("/salesforce");
    return { ok: true, data: { ...r, url: templateUrl(token, r.id), mapped: merged.mapped, unmapped: merged.unmapped, droppedFallbacks: merged.droppedFallbacks } };
  } catch (e) {
    return { ok: false, error: e instanceof SalesforceError ? e.message : message(e) };
  }
}

export async function getPushDefaults(projectId: string): Promise<ActionResult<{ folders: SfFolder[]; defaultFolderId: string | null; subject: string; description: string; linkedTemplateId: string | null; map: MergeMapping[]; html: string }>> {
  const user = await requireUser();
  if (!z.uuid().safeParse(projectId).success) return { ok: false, error: "Email not found." };
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("name, html, subject, description, salesforce_template_id").eq("id", projectId).maybeSingle();
  if (!project) return { ok: false, error: "Email not found." };
  try {
    const conn = await loadConnection(supabase, user.id);
    if (!conn) return { ok: false, error: "Salesforce is not connected." };
    const folders = await listEmailFolders(await tokenFor(conn));
    return {
      ok: true,
      data: {
        folders, defaultFolderId: conn.folder_id, subject: project.subject ?? project.name, description: project.description ?? "",
        linkedTemplateId: project.salesforce_template_id, map: conn.merge_map ? normalizeMergeMap(conn.merge_map) : DEFAULT_MERGE_MAP, html: project.html,
      },
    };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

const MapInput = z.array(z.object({ tag: z.string().trim().max(60), field: z.string().trim().max(120) })).max(100);

export async function saveMergeMap(rows: z.input<typeof MapInput>): Promise<ActionResult<{ map: MergeMapping[] }>> {
  const user = await requireUser();
  const parsed = MapInput.safeParse(rows);
  if (!parsed.success) return { ok: false, error: "That mapping list isn't valid." };
  const cleaned = normalizeMergeMap(parsed.data.filter((r) => r.tag));
  if (cleaned.length < parsed.data.filter((r) => r.tag).length) return { ok: false, error: "Some rows aren't valid. Tags use letters, numbers and underscores; fields look like Contact.FirstName." };
  const supabase = await createClient();
  const { error } = await supabase.from("salesforce_connections").update({ merge_map: cleaned as unknown as Json }).eq("user_id", user.id);
  if (error) return { ok: false, error: /merge_map/.test(error.message) ? "Your database needs the latest update. Run supabase/upgrade.sql in the Supabase SQL Editor." : error.message };
  revalidatePath("/salesforce");
  return { ok: true, data: { map: cleaned } };
}

export async function listSalesforceTemplates(search = ""): Promise<ActionResult<{ templates: SfTemplateSummary[] }>> {
  const user = await requireUser();
  const supabase = await createClient();
  try {
    const conn = await loadConnection(supabase, user.id);
    if (!conn) return { ok: false, error: "Salesforce is not connected." };
    return { ok: true, data: { templates: await listEmailTemplates(await tokenFor(conn), String(search).slice(0, 80)) } };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

const ImportInput = z.object({ templateId: z.string().trim().max(18), link: z.boolean().optional(), convertMergeFields: z.boolean().optional() });

/** Copies a Salesforce Classic template into a new Sendable email. With link, sending it back updates the same template. */
export async function importSalesforceTemplate(input: z.input<typeof ImportInput>): Promise<ActionResult<{ id: string; kept: string[] }>> {
  const user = await requireUser();
  const parsed = ImportInput.safeParse(input);
  if (!parsed.success || !isSalesforceId(parsed.data.templateId)) return { ok: false, error: "Invalid template ID." };
  const supabase = await createClient();
  const limit = await consumeRateLimit(supabase, "project-create", envInt("PROJECT_CREATE_RATE_LIMIT_PER_HOUR", 100));
  if (!limit.allowed) return { ok: false, error: "You've created a lot of emails in the last hour. Try again later." };
  try {
    const conn = await loadConnection(supabase, user.id);
    if (!conn) return { ok: false, error: "Salesforce is not connected." };
    const t = await getEmailTemplate(await tokenFor(conn), parsed.data.templateId);
    if (!t.html.trim()) return { ok: false, error: "That template has no HTML body. Only Classic custom or HTML templates can be imported." };
    const map = conn.merge_map ? normalizeMergeMap(conn.merge_map) : DEFAULT_MERGE_MAP;
    const converted = parsed.data.convertMergeFields === false ? { html: t.html, kept: [] } : fromSalesforceMergeFields(t.html, map);
    if (byteLength(converted.html) > MAX_HTML_BYTES) return { ok: false, error: "That template is larger than 1 MB." };
    const subject = t.subject ? (parsed.data.convertMergeFields === false ? t.subject : fromSalesforceMergeFields(t.subject, map).html) : null;
    const { data, error } = await supabase.from("projects").insert({
      name: t.name.slice(0, 120) || "Imported template",
      html: converted.html,
      subject: subject?.slice(0, 250) ?? null,
      description: t.description?.slice(0, 1000) ?? null,
      salesforce_template_id: parsed.data.link === false ? null : t.id,
    }).select("id").single();
    if (error || !data) return { ok: false, error: error?.message ?? "Could not create the email." };
    await supabase.from("email_versions").insert({ project_id: data.id, html: converted.html, source: "upload", message: "Imported from Salesforce" });
    await logActivity(supabase, "salesforce.imported", data.id, { templateId: t.id });
    revalidatePath("/projects");
    revalidatePath("/dashboard");
    return { ok: true, data: { id: data.id, kept: converted.kept } };
  } catch (e) {
    return { ok: false, error: message(e) };
  }
}

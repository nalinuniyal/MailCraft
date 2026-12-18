"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret, isSecretKeyConfigured } from "@/lib/crypto/secret";
import { getOrg, getToken, isSalesforceId, listEmailFolders, normalizeMyDomain, SalesforceError, templateUrl, upsertEmailTemplate, type SfFolder } from "@/lib/salesforce/client";
import { clearTokenCache, loadConnection, tokenFor } from "@/lib/salesforce/server";
import { toPlainText } from "@/lib/tools/transform";
import { logActivity } from "@/lib/activity";
import { consumeRateLimit, envInt } from "@/lib/rate-limit";
import type { ActionResult } from "./projects";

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

const PushInput = z.object({ projectId: z.uuid(), name: z.string().trim().min(1).max(80).optional(), folderId: z.string().trim().max(18).optional() });

/** Sends the saved HTML of an email to Salesforce as a Classic email template (created once, updated after). */
export async function pushToSalesforce(input: z.input<typeof PushInput>): Promise<ActionResult<{ id: string; url: string; created: boolean }>> {
  const user = await requireUser();
  const parsed = PushInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const limit = await consumeRateLimit(supabase, "salesforce-push", envInt("SALESFORCE_PUSH_RATE_LIMIT_PER_HOUR", 60));
  if (!limit.allowed) return { ok: false, error: "You've sent a lot to Salesforce in the last hour. Try again later." };
  const { data: project } = await supabase.from("projects").select("id, name, html, subject, salesforce_template_id").eq("id", parsed.data.projectId).maybeSingle();
  if (!project) return { ok: false, error: "Email not found." };
  try {
    const conn = await loadConnection(supabase, user.id);
    if (!conn) return { ok: false, error: "Connect Salesforce first, on the Salesforce page." };
    const token = await tokenFor(conn);
    let folderId = parsed.data.folderId || conn.folder_id || null;
    if (folderId && !isSalesforceId(folderId)) return { ok: false, error: "Invalid folder ID." };
    // The Organization ID is Salesforce's "Unfiled Public Classic Email Templates" folder.
    if (!folderId) folderId = (await getOrg(token)).Id;
    const r = await upsertEmailTemplate(token, {
      name: parsed.data.name ?? project.name,
      subject: project.subject ?? project.name,
      html: project.html,
      text: toPlainText(project.html),
      folderId,
      templateId: project.salesforce_template_id,
    });
    await supabase.from("projects").update({ salesforce_template_id: r.id }).eq("id", project.id);
    await logActivity(supabase, "salesforce.pushed", project.id, { templateId: r.id, created: r.created });
    return { ok: true, data: { ...r, url: templateUrl(token, r.id) } };
  } catch (e) {
    return { ok: false, error: e instanceof SalesforceError ? e.message : message(e) };
  }
}

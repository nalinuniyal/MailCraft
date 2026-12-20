/**
 * Salesforce REST + Agentforce Agent API client.
 * Auth: OAuth 2.0 client credentials flow against the org's My Domain, using an
 * External Client App / Connected App with "Enable Client Credentials Flow".
 * Pure functions with an injectable fetch, so they can be tested without a network.
 */
export const SF_API_VERSION = "v62.0";
export const AGENT_API_BASE = "https://api.salesforce.com/einstein/ai-agent/v1";

export type Fetch = typeof fetch;

export class SalesforceError extends Error {
  constructor(message: string, readonly status: number | null = null, readonly code?: string) {
    super(message);
    this.name = "SalesforceError";
  }
}

const MY_DOMAIN_RE = /^https:\/\/[A-Za-z0-9.-]+\.(salesforce|force)\.com$/;
const SF_ID_RE = /^[A-Za-z0-9]{15,18}$/;

/** Normalises what people paste (with or without https, trailing slash, Lightning URLs) to a My Domain URL. */
export function normalizeMyDomain(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  // Lightning (".lightning.force.com") and Setup (".my.salesforce-setup.com") hosts map to the API host.
  const host = url.hostname.toLowerCase()
    .replace(/\.lightning\.force\.com$/, ".my.salesforce.com")
    .replace(/\.my\.salesforce-setup\.com$/, ".my.salesforce.com");
  const out = `https://${host}`;
  return MY_DOMAIN_RE.test(out) ? out : null;
}

export function isSalesforceId(id: string | null | undefined): id is string {
  return !!id && SF_ID_RE.test(id);
}

export interface SfCredentials { myDomainUrl: string; clientId: string; clientSecret: string }
export interface SfToken { accessToken: string; instanceUrl: string; apiInstanceUrl?: string }

async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const j = JSON.parse(text);
    if (Array.isArray(j)) return j.map((e) => e.message ?? e.errorCode).join("; ");
    return j.error_description ?? j.message ?? j.error ?? text;
  } catch {
    return text.slice(0, 300) || res.statusText;
  }
}

export async function getToken(creds: SfCredentials, f: Fetch = fetch): Promise<SfToken> {
  const body = new URLSearchParams({ grant_type: "client_credentials", client_id: creds.clientId, client_secret: creds.clientSecret });
  const res = await f(`${creds.myDomainUrl}/services/oauth2/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) {
    const msg = await readError(res);
    throw new SalesforceError(`Salesforce sign-in failed: ${msg}. Check the My Domain URL, consumer key and secret, and that the client credentials flow is enabled with a run-as user.`, res.status);
  }
  const j = (await res.json()) as { access_token: string; instance_url: string; api_instance_url?: string };
  if (!j.access_token || !j.instance_url) throw new SalesforceError("Salesforce returned no access token.");
  return { accessToken: j.access_token, instanceUrl: j.instance_url, apiInstanceUrl: j.api_instance_url };
}

async function sfRequest<T>(token: SfToken, path: string, init: RequestInit = {}, f: Fetch = fetch): Promise<T> {
  const res = await f(`${token.instanceUrl}/services/data/${SF_API_VERSION}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token.accessToken}`, "content-type": "application/json", accept: "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new SalesforceError(`Salesforce API error: ${await readError(res)}`, res.status);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function query<T>(token: SfToken, soql: string, f: Fetch = fetch): Promise<T[]> {
  const r = await sfRequest<{ records: T[] }>(token, `/query?q=${encodeURIComponent(soql)}`, {}, f);
  return r.records;
}

export async function getOrg(token: SfToken, f: Fetch = fetch) {
  const [org] = await query<{ Id: string; Name: string }>(token, "SELECT Id, Name FROM Organization LIMIT 1", f);
  if (!org) throw new SalesforceError("Could not read the Organization record. Give the run-as user the API Enabled permission.");
  return org;
}

export interface SfFolder { id: string; name: string }

/** Classic email template folders the run-as user can see. */
export async function listEmailFolders(token: SfToken, f: Fetch = fetch): Promise<SfFolder[]> {
  const rows = await query<{ Id: string; Name: string }>(token, "SELECT Id, Name FROM Folder WHERE Type = 'Email' ORDER BY Name LIMIT 200", f);
  return rows.map((r) => ({ id: r.Id, name: r.Name }));
}

/** A DeveloperName Salesforce accepts: letters, digits, single underscores, starts with a letter, max 80. */
export function developerName(name: string) {
  let s = name.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_+/g, "_");
  if (!/^[A-Za-z]/.test(s)) s = `Email_${s}`;
  return s.slice(0, 80).replace(/_+$/, "") || "Sendable_Email";
}

export interface TemplateInput {
  name: string;
  subject: string;
  html: string;
  text: string;
  folderId: string;
  description?: string | null;
  isActive?: boolean;
  /** API name; generated from the name when empty. Only used when the template is created. */
  developerName?: string | null;
}

/** Creates a Classic "Custom (without using Letterhead)" email template, or updates it when templateId is given. */
export async function upsertEmailTemplate(token: SfToken, input: TemplateInput & { templateId?: string | null }, f: Fetch = fetch): Promise<{ id: string; created: boolean }> {
  const fields: Record<string, unknown> = {
    Name: input.name.slice(0, 80),
    Subject: input.subject.slice(0, 255) || input.name.slice(0, 255),
    HtmlValue: input.html,
    Body: input.text,
    IsActive: input.isActive ?? true,
  };
  if (input.description !== undefined) fields.Description = (input.description ?? "").slice(0, 1000);
  if (input.templateId) {
    try {
      await sfRequest(token, `/sobjects/EmailTemplate/${input.templateId}`, { method: "PATCH", body: JSON.stringify({ ...fields, FolderId: input.folderId }) }, f);
      return { id: input.templateId, created: false };
    } catch (e) {
      // The template was deleted in Salesforce: fall through and create a new one.
      if (!(e instanceof SalesforceError && e.status === 404)) throw e;
    }
  }
  const dev = input.developerName ? developerName(input.developerName) : `${developerName(input.name).slice(0, 73)}_${Date.now().toString(36).slice(-6)}`;
  const r = await sfRequest<{ id: string; success: boolean }>(token, "/sobjects/EmailTemplate", {
    method: "POST",
    body: JSON.stringify({ ...fields, DeveloperName: dev, FolderId: input.folderId, TemplateType: "custom", Encoding: "UTF-8" }),
  }, f);
  return { id: r.id, created: true };
}

export interface SfTemplateSummary { id: string; name: string; developerName: string; subject: string | null; folderName: string | null; type: string; isActive: boolean; lastModified: string | null }

const soqlString = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/[%_]/g, (c) => `\\${c}`);

/** Classic HTML and custom email templates the run-as user can see, newest first. */
export async function listEmailTemplates(token: SfToken, search = "", f: Fetch = fetch): Promise<SfTemplateSummary[]> {
  const term = search.trim().slice(0, 80);
  const where = ["TemplateType IN ('custom', 'html')"];
  if (term) where.push(`Name LIKE '%${soqlString(term)}%'`);
  const rows = await query<{ Id: string; Name: string; DeveloperName: string; Subject: string | null; Folder?: { Name: string } | null; TemplateType: string; IsActive: boolean; LastModifiedDate?: string }>(
    token,
    `SELECT Id, Name, DeveloperName, Subject, Folder.Name, TemplateType, IsActive, LastModifiedDate FROM EmailTemplate WHERE ${where.join(" AND ")} ORDER BY LastModifiedDate DESC LIMIT 100`,
    f,
  );
  return rows.map((r) => ({ id: r.Id, name: r.Name, developerName: r.DeveloperName, subject: r.Subject, folderName: r.Folder?.Name ?? null, type: r.TemplateType, isActive: r.IsActive, lastModified: r.LastModifiedDate ?? null }));
}

export interface SfTemplate { id: string; name: string; subject: string | null; description: string | null; html: string; text: string | null }

export async function getEmailTemplate(token: SfToken, id: string, f: Fetch = fetch): Promise<SfTemplate> {
  if (!isSalesforceId(id)) throw new SalesforceError("Invalid template ID.");
  const r = await sfRequest<{ Id: string; Name: string; Subject: string | null; Description: string | null; HtmlValue: string | null; Body: string | null }>(
    token, `/sobjects/EmailTemplate/${id}?fields=Id,Name,Subject,Description,HtmlValue,Body`, {}, f,
  );
  return { id: r.Id, name: r.Name, subject: r.Subject, description: r.Description, html: r.HtmlValue ?? "", text: r.Body };
}

export function templateUrl(token: SfToken, id: string) {
  return `${token.instanceUrl}/${id}`;
}

// ---------------------------------------------------------------------------
// Agentforce Agent API
// ---------------------------------------------------------------------------

export interface AgentMessage { type: string; message?: string; id?: string }

async function agentRequest<T>(token: SfToken, path: string, init: RequestInit, f: Fetch): Promise<T> {
  const res = await f(`${AGENT_API_BASE}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token.accessToken}`, "content-type": "application/json", accept: "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    const msg = await readError(res);
    throw new SalesforceError(res.status === 404 ? `Agent not found or not active: ${msg}` : `Agentforce error: ${msg}`, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function startAgentSession(token: SfToken, myDomainUrl: string, agentId: string, f: Fetch = fetch) {
  const r = await agentRequest<{ sessionId: string; messages?: AgentMessage[] }>(token, `/agents/${agentId}/sessions`, {
    method: "POST",
    body: JSON.stringify({
      externalSessionKey: crypto.randomUUID(),
      instanceConfig: { endpoint: myDomainUrl },
      streamingCapabilities: { chunkTypes: ["Text"] },
      bypassUser: true,
    }),
  }, f);
  return { sessionId: r.sessionId, messages: agentText(r.messages) };
}

export async function sendAgentMessage(token: SfToken, sessionId: string, sequenceId: number, text: string, f: Fetch = fetch) {
  const r = await agentRequest<{ messages?: AgentMessage[] }>(token, `/sessions/${encodeURIComponent(sessionId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ message: { sequenceId, type: "Text", text } }),
  }, f);
  return agentText(r.messages);
}

export async function endAgentSession(token: SfToken, sessionId: string, f: Fetch = fetch) {
  await agentRequest(token, `/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE", headers: { "x-session-end-reason": "UserRequest" } }, f);
}

function agentText(messages: AgentMessage[] | undefined): string[] {
  return (messages ?? []).map((m) => m.message ?? "").filter(Boolean);
}

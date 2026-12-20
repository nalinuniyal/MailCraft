import { findMergeTags } from "@/lib/personalize/merge-tags";

/**
 * Maps Sendable's generic merge tags ({{ first_name }}, *|FNAME|*) to Salesforce
 * Classic email template merge fields ({!Contact.FirstName}), and back.
 */
export interface MergeMapping { tag: string; field: string }

export const DEFAULT_MERGE_MAP: MergeMapping[] = [
  { tag: "first_name", field: "Contact.FirstName" },
  { tag: "last_name", field: "Contact.LastName" },
  { tag: "full_name", field: "Contact.Name" },
  { tag: "email", field: "Contact.Email" },
  { tag: "phone", field: "Contact.Phone" },
  { tag: "company", field: "Account.Name" },
  { tag: "title", field: "Contact.Title" },
  { tag: "city", field: "Contact.MailingCity" },
  { tag: "country", field: "Contact.MailingCountry" },
  { tag: "sender_name", field: "User.Name" },
  { tag: "sender_email", field: "User.Email" },
  { tag: "unsubscribe_url", field: "" },
  { tag: "FNAME", field: "Contact.FirstName" },
  { tag: "LNAME", field: "Contact.LastName" },
  { tag: "EMAIL", field: "Contact.Email" },
];

const TAG_RE = /^[A-Za-z_][\w.:]{0,60}$/;
const FIELD_RE = /^[A-Za-z][\w]*(\.[A-Za-z][\w]*){1,3}$/;

export function isValidMapping(m: MergeMapping) {
  return TAG_RE.test(m.tag) && (m.field === "" || FIELD_RE.test(m.field));
}

/** Cleans a user-edited map: drops invalid and duplicate rows (first one wins), caps the size. */
export function normalizeMergeMap(rows: unknown): MergeMapping[] {
  if (!Array.isArray(rows)) return DEFAULT_MERGE_MAP;
  const seen = new Set<string>();
  const out: MergeMapping[] = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const tag = String((r as MergeMapping).tag ?? "").trim();
    const field = String((r as MergeMapping).field ?? "").trim();
    const m = { tag, field };
    if (!isValidMapping(m) || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(m);
    if (out.length >= 100) break;
  }
  return out;
}

export interface MergeApplyResult {
  html: string;
  mapped: { tag: string; field: string }[];
  /** Tags with no Salesforce field: left as they were. */
  unmapped: string[];
  /** Tags whose fallback text was dropped, because Classic merge fields have no default value. */
  droppedFallbacks: string[];
}

/** Replaces mapped merge tags with Salesforce merge fields. Unmapped tags are left in place and reported. */
export function toSalesforceMergeFields(source: string, map: MergeMapping[]): MergeApplyResult {
  const lookup = new Map(map.filter((m) => m.field).map((m) => [m.tag.toLowerCase(), m.field]));
  const mapped = new Map<string, string>();
  const unmapped = new Set<string>();
  const dropped = new Set<string>();
  // Replace from the end, so earlier indexes stay valid.
  const tags = findMergeTags(source).reverse();
  let html = source;
  for (const t of tags) {
    const field = lookup.get(t.name.toLowerCase());
    if (!field) {
      unmapped.add(t.name);
      continue;
    }
    mapped.set(t.name, field);
    if (t.fallback !== undefined) dropped.add(t.name);
    html = html.slice(0, t.index) + `{!${field}}` + html.slice(t.index + t.raw.length);
  }
  return {
    html,
    mapped: [...mapped].map(([tag, field]) => ({ tag, field })).reverse(),
    unmapped: [...unmapped].reverse(),
    droppedFallbacks: [...dropped].reverse(),
  };
}

const SF_FIELD = /\{!\s*([A-Za-z][\w]*(?:\.[A-Za-z][\w]*){1,3})\s*\}/g;

/** For imports: turns Salesforce merge fields back into generic tags where the map knows them. */
export function fromSalesforceMergeFields(source: string, map: MergeMapping[]) {
  const reverse = new Map<string, string>();
  // Prefer the lower-case "braces" tags over Mailchimp-style capitals when both map to a field.
  for (const m of map) if (m.field && !reverse.has(m.field.toLowerCase()) && m.tag === m.tag.toLowerCase()) reverse.set(m.field.toLowerCase(), m.tag);
  const kept = new Set<string>();
  const html = source.replace(SF_FIELD, (whole, field: string) => {
    const tag = reverse.get(field.toLowerCase());
    if (tag) return `{{ ${tag} }}`;
    kept.add(field);
    return whole;
  });
  return { html, kept: [...kept] };
}

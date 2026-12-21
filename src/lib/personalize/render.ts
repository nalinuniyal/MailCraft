import { renderAmpscript, hasAmpscript, type AmpIssue, type DataRow, type DataTable } from "./ampscript";
import { renderMergePreview } from "./merge-tags";

export interface PersonalizedResult {
  html: string;
  issues: AmpIssue[];
  /** Fields the email asked for that were blank for this row. */
  missing: string[];
  usedFallback: string[];
  hasAmpscript: boolean;
}

/** Fills an email for one subscriber: AMPscript first (as Marketing Cloud does), then generic {{ tags }}. */
export function renderPersonalized(source: string, row: DataRow, tables: DataTable[] = []): PersonalizedResult {
  const amp = hasAmpscript(source) || /%%[A-Za-z_]/.test(source) ? renderAmpscript(source, { row, tables }) : null;
  const afterAmp = amp ? amp.html : source;
  const merged = renderMergePreview(afterAmp, row);
  return {
    html: merged.html,
    issues: amp?.issues ?? [],
    missing: [...new Set([...(amp?.missing ?? []), ...merged.missing])],
    usedFallback: merged.usedFallback,
    hasAmpscript: !!amp?.hasAmpscript,
  };
}

/** Built-in test subscribers, used until someone adds their own table. */
export const SAMPLE_TABLE: DataTable = {
  name: "Sample subscribers",
  columns: ["SubscriberKey", "EmailAddress", "FirstName", "LastName", "first_name", "last_name", "email", "company", "city", "Tier", "Points"],
  rows: [
    { SubscriberKey: "1001", EmailAddress: "alex.morgan@example.com", FirstName: "Alex", LastName: "Morgan", first_name: "Alex", last_name: "Morgan", email: "alex.morgan@example.com", company: "Northwind Inc.", city: "Bristol", Tier: "Gold", Points: "1250" },
    { SubscriberKey: "1002", EmailAddress: "priya.shah@example.com", FirstName: "Priya", LastName: "Shah", first_name: "Priya", last_name: "Shah", email: "priya.shah@example.com", company: "Contoso", city: "Pune", Tier: "Silver", Points: "430" },
    { SubscriberKey: "1003", EmailAddress: "sam@example.com", FirstName: "", LastName: "", first_name: "", last_name: "", email: "sam@example.com", company: "", city: "", Tier: "", Points: "0" },
  ],
};

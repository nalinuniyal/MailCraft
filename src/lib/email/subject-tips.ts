/**
 * Checks a subject line and preheader against well-known inbox guidelines.
 * Rule of thumb only: no score can predict open rates.
 */
export interface SubjectTip { level: "good" | "warn" | "bad"; field: "subject" | "preheader"; text: string }
export interface SubjectReport { score: number; tips: SubjectTip[] }

const SPAMMY = [
  "free!!", "100% free", "act now", "buy now", "cash", "click here", "earn money", "guarantee", "no cost", "risk-free", "risk free",
  "winner", "you have been selected", "urgent", "limited time only", "once in a lifetime", "order now", "double your", "make money",
  "no catch", "100% satisfied", "lowest price", "special promotion", "this isn't spam", "dear friend",
];
const MERGE = /%%[^%]+%%|\{\{[^}]+\}\}|\*\|[A-Z0-9_:]+\|\*/;
const EMOJI = /\p{Extended_Pictographic}/gu;

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 3);

export function analyzeSubject(subjectRaw: string, preheaderRaw: string, bodyText = ""): SubjectReport {
  const subject = subjectRaw.trim();
  const preheader = preheaderRaw.trim();
  const tips: SubjectTip[] = [];
  let score = 100;
  const add = (t: SubjectTip, cost: number) => { tips.push(t); score -= cost; };

  if (!subject) return { score: 0, tips: [{ level: "bad", field: "subject", text: "Add a subject line. It's the first thing people decide on." }] };

  // Strip merge tags for length: they are replaced by short values like a first name.
  const visible = subject.replace(MERGE, "Alex");
  const len = [...visible].length;
  if (len < 20) add({ level: "warn", field: "subject", text: `Quite short (${len} characters). 30–50 usually says enough to earn the open.` }, 8);
  else if (len > 60) add({ level: "warn", field: "subject", text: `${len} characters: phones cut off around 35–40. Put the key words first.` }, len > 80 ? 15 : 8);
  else add({ level: "good", field: "subject", text: `Good length (${len} characters).` }, 0);

  const caps = subject.split(/\s+/).filter((w) => w.length > 2 && /^[^a-z]*[A-Z]{3,}[^a-z]*$/.test(w) && !MERGE.test(w));
  if (caps.length) add({ level: "bad", field: "subject", text: `Avoid ALL CAPS (${caps.slice(0, 3).join(", ")}). It reads as shouting and can trigger spam filters.` }, 12);
  if (/[!?]{2,}/.test(subject)) add({ level: "bad", field: "subject", text: "Use at most one ! or ?. Repeated punctuation looks spammy." }, 10);
  if (/\$\$|€€|££|%\s*off\s*!/.test(subject.toLowerCase())) add({ level: "warn", field: "subject", text: "Money symbols repeated or stacked with ! look like spam." }, 6);
  const spam = SPAMMY.filter((p) => subject.toLowerCase().includes(p));
  if (spam.length) add({ level: "bad", field: "subject", text: `Phrases spam filters watch for: “${spam.slice(0, 3).join("”, “")}”. Say the benefit in plain words instead.` }, 12);
  if (/^(re|fwd?)\s*:/i.test(subject)) add({ level: "bad", field: "subject", text: "Starting with Re: or Fwd: pretends to be a reply. It hurts trust and may break the law in some countries." }, 15);
  const emoji = subject.match(EMOJI)?.length ?? 0;
  if (emoji > 1) add({ level: "warn", field: "subject", text: `${emoji} emoji: one is plenty, and some inboxes show them as boxes.` }, 6);
  if (MERGE.test(subject)) add({ level: "good", field: "subject", text: "Personalised. Check every person has a value, or add a fallback." }, 0);
  else tips.push({ level: "warn", field: "subject", text: "Try personalising, e.g. the first name or city. It often lifts opens." });
  if (/\d/.test(subject)) tips.push({ level: "good", field: "subject", text: "Numbers stand out in a busy inbox." });

  if (!preheader) {
    add({ level: "bad", field: "preheader", text: `No preview text, so inboxes show the first words of the email${bodyText ? `: “${bodyText.slice(0, 45)}…”` : ""}.` }, 12);
  } else {
    const plen = [...preheader.replace(MERGE, "Alex")].length;
    if (plen < 40) add({ level: "warn", field: "preheader", text: `Preview text is short (${plen}). 40–100 characters fill the space; otherwise the email's first words show after it.` }, 5);
    else if (plen > 130) add({ level: "warn", field: "preheader", text: `Preview text is long (${plen}). Most inboxes show about 90–130 characters.` }, 4);
    else add({ level: "good", field: "preheader", text: `Preview text length is good (${plen}).` }, 0);
    const sw = new Set(words(subject));
    const pw = words(preheader);
    const overlap = pw.length ? pw.filter((w) => sw.has(w)).length / pw.length : 0;
    if (overlap > 0.5 || preheader.toLowerCase().startsWith(subject.toLowerCase().slice(0, 20))) add({ level: "warn", field: "preheader", text: "Preview text repeats the subject. Use it to add a second reason to open." }, 8);
    if (/view (this|in) (email|browser)|unsubscribe/i.test(preheader)) add({ level: "bad", field: "preheader", text: "“View in browser” or “Unsubscribe” wastes the preview text." }, 8);
  }

  return { score: Math.max(0, Math.min(100, score)), tips };
}

export type MergeSyntax = "ampscript" | "braces" | "pipes";

/** The personalisation syntax the email already uses, so new fields match it. */
export function detectMergeSyntax(html: string): MergeSyntax {
  if (/%%\[|%%=|%%[A-Za-z_][\w ]*%%/.test(html)) return "ampscript";
  if (/\*\|[A-Z0-9_:]+\|\*/.test(html)) return "pipes";
  return "braces";
}

export function mergeField(name: string, syntax: MergeSyntax): string {
  if (syntax === "ampscript") return `%%${name}%%`;
  if (syntax === "pipes") return `*|${name.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}|*`;
  return `{{${name}}}`;
}

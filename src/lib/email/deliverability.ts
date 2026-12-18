import { scanHtml, attr } from "./parse";
import type { Issue, Severity } from "./types";

/**
 * Deliverability signals: things spam filters and mailbox providers commonly
 * weigh. This is a checklist of known signals, not a spam-filter test, and a
 * clean result does not guarantee inbox placement.
 */
type Draft = Omit<Issue, "id" | "source">;

const SHORTENERS = /\/\/(?:www\.)?(bit\.ly|tinyurl\.com|goo\.gl|t\.co|ow\.ly|is\.gd|buff\.ly|rebrand\.ly|cutt\.ly|shorturl\.at|tiny\.cc)\//i;
const SPAM_PHRASES = ["100% free", "act now", "risk-free", "risk free", "winner", "you have been selected", "click here", "cash bonus", "earn money", "double your", "no credit check", "guaranteed", "urgent", "limited time only", "once in a lifetime", "$$$", "100% satisfied", "free gift", "call now", "buy now"];

function draft(ruleId: string, severity: Severity, title: string, description: string, whyItMatters: string, recommendation: string, line?: number): Draft {
  return { ruleId, category: "deliverability", severity, title, description, whyItMatters, recommendation, line };
}

export function visibleText(html: string) {
  return html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&[a-z#0-9]+;/gi, "x")
    .replace(/\s+/g, " ")
    .trim();
}

export function lintDeliverability(html: string, meta: { subject?: string | null; preheader?: string | null } = {}): Issue[] {
  const scan = scanHtml(html);
  const out: Draft[] = [];
  const text = visibleText(html);
  const links = scan.tags.filter((t) => t.kind === "open" && t.name === "a");
  const images = scan.tags.filter((t) => t.kind === "open" && t.name === "img");

  if (!/unsubscribe|opt[\s-]?out|{{\s*unsubscribe|\*\|UNSUB\|\*|%%unsub/i.test(html)) {
    out.push(draft("no-unsubscribe", "high", "No unsubscribe link found", "No link or text mentioning unsubscribe or opt-out was found.", "Gmail and Yahoo require a working unsubscribe for bulk senders, and missing ones raise spam complaints.", "Add a visible unsubscribe link in the footer. Transactional emails can skip this."));
  }

  if (images.length > 0 && text.length < 300) {
    out.push(draft("image-heavy", text.length < 80 ? "high" : "medium", "Mostly images, very little text", `Only about ${text.length} characters of text next to ${images.length} image${images.length === 1 ? "" : "s"}.`, "Image-only emails are a classic spam signal and show nothing when images are blocked.", "Put key messages in live HTML text. Aim for a healthy amount of text around images."));
  }

  for (const a of links) {
    const href = attr(a, "href") ?? "";
    if (SHORTENERS.test(href)) out.push(draft("link-shortener", "medium", "Link uses a public URL shortener", href, "Spammers use public shorteners heavily, so filters distrust them.", "Link directly to your own domain, or use a branded short domain.", a.line));
    if (/^https?:\/\/\d{1,3}(\.\d{1,3}){3}/.test(href)) out.push(draft("link-ip", "high", "Link points to an IP address", href, "Links to bare IP addresses are a strong phishing signal.", "Use a proper domain name.", a.line));
  }

  // Link text that looks like a URL but points elsewhere (phishing signal)
  for (const m of html.matchAll(/<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>\s*(?:<[^>]+>\s*)*(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi)) {
    const host = (u: string) => { try { return new URL(u.startsWith("http") ? u : `https://${u}`).hostname.replace(/^www\./, ""); } catch { return ""; } };
    if (host(m[1]) && host(m[2]) && host(m[1]) !== host(m[2])) {
      out.push(draft("link-text-mismatch", "medium", "Link text shows a different web address", `Text says ${m[2]} but the link goes to ${m[1]}.`, "Mismatched visible and real URLs are a common phishing signal.", "Make the visible address match the destination, or use descriptive text instead of a URL."));
    }
  }

  if (scan.tags.some((t) => t.kind === "open" && (t.name === "form" || t.name === "input" || t.name === "button" && attr(t, "type") === "submit"))) {
    out.push(draft("has-form", "medium", "Contains a form", "Forms are unsupported or blocked by many clients, and some filters flag them.", "The form may not work and can hurt deliverability.", "Link to a web page with the form instead."));
  }
  if (scan.scripts.length || /\son\w+\s*=/i.test(html)) {
    out.push(draft("has-script", "high", "Contains JavaScript", "Script tags or on* event attributes were found.", "Every major client strips scripts, and filters treat them as malicious.", "Remove all JavaScript."));
  }

  const subject = meta.subject?.trim();
  if (subject) {
    const letters = subject.replace(/[^A-Za-z]/g, "");
    if (letters.length >= 8 && letters === letters.toUpperCase()) out.push(draft("subject-caps", "medium", "Subject line is all caps", subject, "All-caps subjects read as shouting and are a common spam signal.", "Use sentence case."));
    if (/!{2,}|\?{2,}/.test(subject)) out.push(draft("subject-punctuation", "low", "Repeated punctuation in subject", subject, "Strings like !!! or ??? are a common spam signal.", "Use a single punctuation mark."));
    const hits = SPAM_PHRASES.filter((p) => subject.toLowerCase().includes(p));
    if (hits.length) out.push(draft("subject-spam-words", "low", "Subject uses phrases filters often flag", `Found: ${hits.join(", ")}.`, "These phrases are common in spam, so they can count against you together with other signals.", "Rephrase around the specific value you're offering."));
    if (subject.length > 70) out.push(draft("subject-long", "low", "Subject line may be cut off", `${subject.length} characters. Most inboxes show about 35 to 70.`, "The end of the subject won't be seen, especially on phones.", "Put the key words in the first 35 characters."));
  }
  const bodyPhrases = SPAM_PHRASES.filter((p) => text.toLowerCase().includes(p));
  if (bodyPhrases.length >= 3) out.push(draft("body-spam-words", "low", "Several phrases filters often flag", `Found: ${bodyPhrases.join(", ")}.`, "On their own these are fine, but many together can count against you.", "Rephrase some of them."));

  if (!meta.preheader?.trim() && !/display\s*:\s*none[^>]*>[^<]{10,}/i.test(html)) {
    out.push(draft("no-preheader", "low", "No preview text (preheader)", "No preheader was set, so inboxes will show the first text in the email instead.", "Preview text is the second thing people read in the inbox.", "Add a short hidden preheader at the top of the body, or set it in the email's details."));
  }

  return out.map((d, i) => ({ ...d, id: `deliv-${i}-${d.ruleId}`, source: "rule" as const }));
}

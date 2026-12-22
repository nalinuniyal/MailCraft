import { scanHtml, attr, type TagToken } from "./parse";
import { visibleText } from "./deliverability";
import { GMAIL_CLIP_BYTES } from "./limits";

/**
 * Friendly suggestions for better email design and development. Unlike the
 * Issues list (things that are broken), these are habits that make emails
 * look better in more inboxes and easier to maintain. Each tip is a heuristic
 * read from the HTML, so it can be wrong for an unusual email: they are
 * suggestions, not rules.
 */
export type TipArea = "design" | "development" | "accessibility" | "content";

export interface Tip {
  id: string;
  area: TipArea;
  title: string;
  detail: string;
  /** Line to jump to in the code, when the tip is about one place. */
  line?: number;
}

export interface TipsInput {
  subject?: string | null;
  preheader?: string | null;
}

const WEB_SAFE = new Set(["arial", "helvetica", "georgia", "verdana", "tahoma", "trebuchet ms", "times new roman", "times", "courier new", "courier", "sans-serif", "serif", "monospace", "segoe ui", "system-ui", "-apple-system", "blinkmacsystemfont", "roboto", "lucida grande", "palatino", "garamond"]);

function styleOf(t: TagToken) {
  return (attr(t, "style") ?? "").toLowerCase();
}

function pxValue(v: string | null | undefined) {
  if (!v) return null;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(px)?\s*$/i.exec(v);
  return m ? Number(m[1]) : null;
}

export function emailTips(html: string, meta: TipsInput = {}): Tip[] {
  const tips: Tip[] = [];
  const add = (t: Tip) => tips.push(t);
  if (!html.trim()) return tips;

  const scan = scanHtml(html);
  const opens = scan.tags.filter((t) => t.kind === "open");
  const byName = (n: string) => opens.filter((t) => t.name === n);
  const css = scan.styles.map((s) => s.content).join("\n").toLowerCase();
  const inline = opens.map(styleOf).join(";");
  const allCss = `${css}\n${inline}`;
  const text = visibleText(html);
  const words = text ? text.split(/\s+/).length : 0;
  const imgs = byName("img");
  const tables = byName("table");

  // ---------- Design ----------
  const widths = [...tables, ...byName("td"), ...byName("div")]
    .map((t) => ({ t, w: pxValue(attr(t, "width")) ?? pxValue(/(?:^|;)\s*(?:max-)?width\s*:\s*(\d+)px/.exec(styleOf(t))?.[1]) }))
    .filter((x): x is { t: TagToken; w: number } => x.w != null && x.w >= 300);
  const widest = widths.sort((a, b) => b.w - a.w)[0];
  if (widest && widest.w > 680) {
    add({ id: "width", area: "design", title: `Keep the layout to about 600px wide (yours is ${widest.w}px)`, detail: "Most inboxes show emails in a pane of 600 to 650px. Wider layouts get a sideways scrollbar or are shrunk on desktop and phones.", line: widest.t.line });
  }

  if (!/@media[^{]*max-width/.test(css)) {
    add({ id: "responsive", area: "design", title: "Add a mobile layout", detail: "There is no @media (max-width) rule, so phones get the desktop layout scaled down. Stack columns and enlarge text below about 480px. Over half of emails are opened on phones." });
  }

  if (!/prefers-color-scheme\s*:\s*dark/.test(css) && !/name=["']?color-scheme/i.test(html)) {
    add({ id: "dark-mode", area: "design", title: "Plan for dark mode", detail: 'Add <meta name="color-scheme" content="light dark"> and a @media (prefers-color-scheme: dark) block so Apple Mail and Outlook show your colours on purpose. Use logos with a light outline or transparent PNGs that work on dark backgrounds.' });
  }

  const fonts = new Set<string>();
  for (const m of allCss.matchAll(/font-family\s*:\s*([^;}"]+)/g)) {
    const first = m[1].split(",")[0].trim().replace(/['"]/g, "");
    if (first) fonts.add(first);
  }
  if (fonts.size > 3) add({ id: "fonts", area: "design", title: `Use fewer typefaces (${fonts.size} found)`, detail: "Two font families (one for headings, one for body) look more polished and are easier to keep consistent." });
  const customFonts = [...fonts].filter((f) => !WEB_SAFE.has(f));
  if (customFonts.length) {
    const stacks = [...allCss.matchAll(/font-family\s*:\s*([^;}"]+)/g)].map((m) => m[1]);
    const noFallback = stacks.some((s) => !s.includes(","));
    if (noFallback) add({ id: "font-fallback", area: "design", title: "Give web fonts a fallback", detail: `${customFonts.slice(0, 2).join(", ")} won't load in Gmail or Outlook. End every font-family with a safe font, for example "${customFonts[0]}, Arial, sans-serif".` });
  }

  const smallText = [...inline.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1])).filter((n) => n < 13);
  if (smallText.length) add({ id: "small-text", area: "design", title: "Make body text at least 14px", detail: `Text as small as ${Math.min(...smallText)}px is hard to read on phones, and iOS may enlarge it and break the layout. Use 14 to 16px for body and 12px minimum for fine print.` });

  if (imgs.length > 0 && words < 40) {
    add({ id: "image-only", area: "design", title: "Don't rely on images for the message", detail: "This email is mostly images. Many people have images off by default, and spam filters distrust image-heavy emails. Put headlines, offers and buttons in live text." });
  }

  // ---------- Development ----------
  const ctas = byName("a").filter((a) => /display\s*:\s*(inline-)?block|padding/.test(styleOf(a)));
  const hasVml = /<v:roundrect/i.test(html);
  // A padded link inside a coloured table cell is the "bulletproof" pattern: Outlook still shows the cell.
  const unsafe = ctas.filter((a) => /padding/.test(styleOf(a)) && /background/.test(styleOf(a))).filter((a) => {
    const i = opens.indexOf(a);
    const cell = opens.slice(Math.max(0, i - 3), i).reverse().find((t) => t.name === "td");
    return !(cell && (attr(cell, "bgcolor") || /background(-color)?\s*:/.test(styleOf(cell))));
  });
  if (unsafe.length && !hasVml) {
    add({ id: "bulletproof", area: "development", title: "Make buttons bulletproof for Outlook", detail: "Padding on links is ignored by Outlook on Windows, so the button shrinks to its text. Put the padding and background on a table cell around the link, or add a VML <v:roundrect> fallback.", line: unsafe[0].line });
  }

  if (!/<!--\[if\s+mso/i.test(html) && tables.length) {
    add({ id: "mso", area: "development", title: "Add Outlook conditional comments", detail: "Wrap fixed-width ghost tables in <!--[if mso]> … <![endif]--> so Outlook on Windows keeps your columns at the right width." });
  }

  const layoutTables = tables.filter((t) => attr(t, "role") !== "presentation");
  if (layoutTables.length) {
    add({ id: "presentation", area: "accessibility", title: `Add role="presentation" to layout tables (${layoutTables.length})`, detail: "Screen readers announce every table as data, row by row. role=\"presentation\" tells them the table is just for layout.", line: layoutTables[0].line });
  }

  const noDims = imgs.filter((i) => attr(i, "width") == null);
  if (noDims.length) add({ id: "img-width", area: "development", title: `Set a width attribute on images (${noDims.length})`, detail: "Outlook shows images at their full file size unless the width attribute is set. Use width=\"600\" (no px) plus style=\"max-width:100%;height:auto\" for phones.", line: noDims[0].line });

  const noBlock = imgs.filter((i) => !/display\s*:\s*block/.test(styleOf(i)));
  if (noBlock.length > 0 && noBlock.length === imgs.length) add({ id: "img-gap", area: "development", title: "Add display:block to images", detail: "Inline images leave a small gap underneath in Gmail and Outlook.com. style=\"display:block\" (and border:0) removes it." });

  if (css.length > 0 && !/style=/.test(html.slice(html.search(/<body/i)))) {
    add({ id: "inline", area: "development", title: "Inline your CSS before sending", detail: "Styles only live in <style> blocks. Some clients, including Gmail when the email is forwarded and many older apps, strip them. Use Code tools → Inline CSS before export." });
  }

  const bytes = new TextEncoder().encode(html).length;
  if (bytes > GMAIL_CLIP_BYTES * 0.8) {
    add({ id: "size", area: "development", title: `Trim the HTML (${Math.round(bytes / 1024)} KB)`, detail: "Gmail cuts off emails over 102 KB and hides the rest, including the unsubscribe link. Minify, remove unused CSS and comments." });
  }


  // ---------- Accessibility ----------
  if (!/<html[^>]*\slang=/i.test(html)) add({ id: "lang", area: "accessibility", title: "Set the language on <html>", detail: 'Add lang="en" (or your language) so screen readers pronounce the email correctly.' });
  const noAlt = imgs.filter((i) => attr(i, "alt") == null);
  if (noAlt.length) add({ id: "alt", area: "accessibility", title: `Add alt text to images (${noAlt.length})`, detail: "Alt text shows when images are blocked and is read aloud by screen readers. Use alt=\"\" for purely decorative images.", line: noAlt[0].line });
  const vague = byName("a").filter((a, i, all) => {
    const end = html.indexOf("</a>", all[i].end);
    const label = end > 0 ? html.slice(all[i].end, end).replace(/<[^>]+>/g, "").trim().toLowerCase() : "";
    return /^(click here|here|read more|more|link|learn more)$/.test(label);
  });
  if (vague.length) add({ id: "link-text", area: "accessibility", title: "Write descriptive link text", detail: "\"Click here\" or \"Read more\" says nothing out of context. Say where the link goes, like \"See the spring collection\".", line: vague[0].line });

  // ---------- Content ----------
  const subject = meta.subject?.trim() ?? "";
  if (subject.length > 60) add({ id: "subject-long", area: "content", title: `Shorten the subject line (${subject.length} characters)`, detail: "Phones show roughly the first 35 to 45 characters. Put the most important words first." });
  const hasPreheader = !!meta.preheader?.trim() || /display\s*:\s*none[^"']*["'][^>]*>[^<]{10,}/i.test(html) || /class=["'][^"']*preheader/i.test(html);
  if (!hasPreheader) add({ id: "preheader", area: "content", title: "Add preview text", detail: "Without a preheader, inboxes show the first words of the email, often \"View in browser\". A hidden preheader of 40 to 90 characters works like a second subject line." });
  if (!/unsubscribe|opt[- ]?out|manage (your )?preferences|unsub_center_url|%%=?\s*unsub/i.test(html)) add({ id: "unsubscribe", area: "content", title: "Include an unsubscribe link", detail: "Marketing emails need a clear way to opt out (CAN-SPAM, GDPR, and Gmail and Yahoo bulk-sender rules). Hiding it leads to spam complaints instead." });
  if (words > 600) add({ id: "long", area: "content", title: `Tighten the copy (${words} words)`, detail: "Most people scan an email in a few seconds. Lead with one main message and one primary button, and link to the full story." });
  const buttons = ctas.length;
  if (buttons > 4) add({ id: "ctas", area: "content", title: `Focus on one main action (${buttons} buttons)`, detail: "Too many buttons compete for attention. Make one primary call to action stand out and turn the rest into text links." });

  return tips;
}

/** General tips shown when an email has nothing specific to improve, and as a rotating "tip of the day". */
export const GENERAL_TIPS: Omit<Tip, "id">[] = [
  { area: "design", title: "Design mobile first", detail: "Plan the single-column phone layout first, then widen to two columns for desktop." },
  { area: "design", title: "Keep key content in the first 350px", detail: "The top of the email decides whether people keep reading. Put the headline and main button there." },
  { area: "development", title: "Use tables for layout, divs for content", detail: "Outlook on Windows renders with Word, so tables are still the safe way to build columns." },
  { area: "development", title: "Host images on HTTPS with absolute URLs", detail: "Relative or http:// image paths break in most inboxes." },
  { area: "accessibility", title: "Aim for 4.5:1 text contrast", detail: "Light grey text on white is hard to read, especially in sunlight on a phone." },
  { area: "content", title: "Test with real data", detail: "Load a few real subscriber rows on the Personalize page to catch empty names and long values." },
  { area: "development", title: "Use AttributeValue() in AMPscript", detail: "It returns an empty value instead of an error when a field is missing, so the email still sends." },
  { area: "design", title: "Make buttons at least 44px tall", detail: "That's the comfortable size for a thumb on a phone." },
  { area: "content", title: "Write the subject and preheader together", detail: "They read as one line in the inbox. Let the preheader add to the subject instead of repeating it." },
  { area: "development", title: "Keep the HTML under 100 KB", detail: "Gmail clips anything over 102 KB and hides the rest, including your unsubscribe link." },
  { area: "design", title: "Use real text for headlines", detail: "Text in images disappears when images are off and can't be read by screen readers or translated." },
  { area: "accessibility", title: "Don't rely on colour alone", detail: "Pair colour with text or icons, for example 'Sale' next to a red price, so everyone gets the message." },
  { area: "development", title: "Set width on images, not just CSS", detail: "Outlook on Windows ignores max-width. width=\"600\" on the <img> keeps big images in check." },
  { area: "content", title: "One email, one job", detail: "A single main call to action gets more clicks than several competing ones." },
  { area: "design", title: "Check dark mode early", detail: "Use the Dark mode toggle on Inbox previews. Logos and dark text on transparent images are the usual surprises." },
  { area: "development", title: "Bulletproof your buttons", detail: "Put the colour and padding on a table cell around the link so buttons look right in Outlook." },
  { area: "development", title: "Inline your CSS before sending", detail: "Some clients drop <style> blocks, for example Gmail when the email is opened from a non-Google account. Code tools → Inline CSS does it for you." },
  { area: "development", title: "Add role=\"presentation\" to layout tables", detail: "Screen readers then skip the table structure and read the content in order." },
  { area: "development", title: "Use MSO conditional comments for Outlook fixes", detail: "Wrap Outlook-only code in <!--[if mso]> … <![endif]--> so other clients never see it." },
  { area: "development", title: "Reset spacing on images", detail: "display:block on images stops the small gap some clients add underneath them." },
  { area: "development", title: "Set a lang attribute on <html>", detail: "lang=\"en\" (or your language) helps screen readers pronounce the email correctly." },
  { area: "development", title: "Prefer padding over margin", detail: "Outlook on Windows ignores margin on many elements. Padding on table cells is reliable everywhere." },
  { area: "development", title: "Use web-safe fallback fonts", detail: "Custom fonts only load in some clients. Always end font-family with Arial, Helvetica or Georgia, sans-serif." },
  { area: "development", title: "Add a hidden preheader", detail: "A short hidden <div> at the top of the body controls the preview text instead of 'View in browser'." },
  { area: "development", title: "Declare both colour schemes", detail: "<meta name=\"color-scheme\" content=\"light dark\"> lets Apple Mail apply your dark-mode styles." },
  { area: "development", title: "Avoid background images for key content", detail: "Outlook on Windows needs VML for them. Use a solid bgcolor fallback so text stays readable." },
  { area: "accessibility", title: "Describe every meaningful image", detail: "Good alt text reads like a caption. Use alt=\"\" for decorative spacers so screen readers skip them." },
  { area: "accessibility", title: "Make link text make sense alone", detail: "\"Read the report\" beats \"Click here\": screen reader users often jump from link to link." },
  { area: "content", title: "Preview with images off", detail: "Many people see your email before images load. Inbox previews → Images on/off shows what they read first." },
  { area: "development", title: "Learn the editor shortcuts", detail: "Hover any button in the editor toolbar to see its keyboard shortcut. Save, undo and find all have one." },
];

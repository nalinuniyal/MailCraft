import juice from "juice/client";
import { convert } from "html-to-text";

/**
 * Code tools that run in the browser. Each returns new HTML; nothing is saved
 * until the user applies the result.
 */

/** Inlines CSS from <style> blocks into style attributes. Media queries, dark-mode rules and :hover stay in <style>. */
export function inlineCss(html: string): string {
  return juice(html, {
    preserveMediaQueries: true,
    preserveFontFaces: true,
    preserveKeyFrames: true,
    preservePseudos: true,
    removeStyleTags: true,
    applyWidthAttributes: true,
    applyHeightAttributes: false,
    applyAttributesTableElements: true,
    insertPreservedExtraCss: true,
  });
}

/** Removes comments (except Outlook conditional comments) and collapses whitespace between tags. */
export function minifyHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, (m) => (/^<!--\s*\[if|<!\[endif\]|^<!-->$/i.test(m) ? m : ""))
    .replace(/>\s+</g, "><")
    .replace(/\s{2,}/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/** Plain-text version for the text/plain part of the email. */
export function toPlainText(html: string): string {
  return convert(html, {
    wordwrap: 78,
    selectors: [
      { selector: "img", format: "skip" },
      { selector: "a", options: { hideLinkHrefIfSameAsText: true, linkBrackets: ["(", ")"] } },
      { selector: "table", format: "block" },
      { selector: "tr", format: "block" },
      { selector: "td", format: "block" },
      { selector: "h1", options: { uppercase: false } },
      { selector: "h2", options: { uppercase: false } },
      { selector: "h3", options: { uppercase: false } },
      { selector: "div[style*='display:none']", format: "skip" },
      { selector: "div[style*='display: none']", format: "skip" },
    ],
  })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

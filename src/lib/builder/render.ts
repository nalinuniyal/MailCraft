import type { Align, Block, Design, DesignSettings } from "./types";

/**
 * Renders a design to email-safe HTML: nested tables, inline styles, an Outlook
 * "ghost table" for fixed widths, and a media query that stacks columns on phones.
 * All user text is HTML-escaped; only the Custom HTML block is passed through.
 */

export function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Allows http(s), mailto, tel, anchors and merge tags; anything else (javascript:, data:) becomes "#". */
export function safeUrl(url: string) {
  const u = url.trim();
  if (!u) return "";
  if (/^(https?:|mailto:|tel:|#)/i.test(u) || /^(\{\{|\*\|)/.test(u)) return esc(u);
  return "#";
}

/** Escapes text, then applies **bold**, *italic*, [label](url) and paragraph breaks. */
export function inlineMarkup(text: string, linkColor: string) {
  const paragraphs = text.split(/\n{2,}/);
  return paragraphs.map((p) => esc(p)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => `<a href="${safeUrl(url.replace(/&amp;/g, "&"))}" style="color:${linkColor};text-decoration:underline;">${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/\n/g, "<br>"));
}

const color = (c: string, fallback: string) => (/^#[0-9a-f]{3,8}$/i.test(c.trim()) ? c.trim() : fallback);
const px = (n: number, min = 0, max = 2000) => Math.max(min, Math.min(max, Math.round(Number(n) || 0)));

function button(label: string, href: string, bg: string, fg: string, s: DesignSettings, align: Align, fullWidth = false) {
  const radius = px(s.radius, 0, 40);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${fullWidth ? 'width="100%"' : ""} align="${align}" style="border-collapse:separate;${fullWidth ? "" : "margin:0 auto;"}${align === "left" ? "margin-left:0;" : align === "right" ? "margin-right:0;" : ""}">
<tr><td align="center" bgcolor="${bg}" style="border-radius:${radius}px;background-color:${bg};">
<a href="${safeUrl(href)}" target="_blank" style="display:${fullWidth ? "block" : "inline-block"};padding:14px 28px;font-family:${s.fontFamily};font-size:16px;font-weight:bold;line-height:20px;color:${fg};text-decoration:none;border-radius:${radius}px;">${esc(label)}</a>
</td></tr></table>`;
}

function img(src: string, alt: string, width: number, s: DesignSettings, href = "", styles = "") {
  const tag = `<img src="${safeUrl(src)}" width="${width}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;${styles}">`;
  return href ? `<a href="${safeUrl(href)}" target="_blank" style="text-decoration:none;">${tag}</a>` : tag;
}

function heading(text: string, level: 1 | 2 | 3, align: Align, c: string, s: DesignSettings) {
  const size = level === 1 ? 30 : level === 2 ? 24 : 19;
  return `<h${level} style="margin:0;font-family:${s.fontFamily};font-size:${size}px;line-height:1.25;font-weight:bold;color:${c};text-align:${align};">${inlineMarkup(text, s.linkColor)}</h${level}>`;
}

function para(text: string, align: Align, size: number, c: string, s: DesignSettings) {
  const ps = inlineMarkup(text, color(s.linkColor, "#4f46e5"));
  return ps.map((p, i) => `<p style="margin:0 0 ${i === ps.length - 1 ? 0 : 12}px 0;font-family:${s.fontFamily};font-size:${size}px;line-height:1.6;color:${c};text-align:${align};">${p}</p>`).join("");
}

/** Inner content of one block (without its outer row). */
export function renderBlockContent(block: Block, s: DesignSettings): string {
  const text = color(s.textColor, "#334155");
  const head = color(s.headingColor, "#0f172a");
  const accent = color(s.accentColor, "#4f46e5");
  const inner = s.width - block.padding.x * 2;
  switch (block.type) {
    case "logo": {
      const p = block.props;
      return `<div style="text-align:${p.align};">${p.align === "center" ? `<div style="display:inline-block;width:${px(p.width, 20, 600)}px;">` : `<div style="width:${px(p.width, 20, 600)}px;${p.align === "right" ? "margin-left:auto;" : ""}">`}${img(p.src, p.alt, px(p.width, 20, 600), s, p.href)}</div></div>`;
    }
    case "heading":
      return heading(block.props.text, block.props.level, block.props.align, color(block.props.color, head), s);
    case "text":
      return para(block.props.text, block.props.align, px(block.props.fontSize || s.baseFontSize, 10, 32), color(block.props.color, text), s);
    case "button": {
      const p = block.props;
      return button(p.label, p.href, color(p.backgroundColor, accent), color(p.textColor, "#ffffff"), s, p.align, p.fullWidth);
    }
    case "image": {
      const p = block.props;
      const w = Math.round((inner * px(p.width, 10, 100)) / 100);
      return `<div style="text-align:${p.align};"><div style="${p.align === "center" ? "margin:0 auto;" : p.align === "right" ? "margin-left:auto;" : ""}max-width:${w}px;">${img(p.src, p.alt, w, s, p.href)}</div></div>`;
    }
    case "divider": {
      const p = block.props;
      return `<div style="padding:${px(p.padding, 0, 80)}px 0;"><div style="height:0;line-height:0;font-size:0;border-top:${px(p.thickness, 1, 10)}px solid ${color(p.color, "#e2e8f0")};">&nbsp;</div></div>`;
    }
    case "spacer":
      return `<div style="height:${px(block.props.height, 4, 200)}px;line-height:${px(block.props.height, 4, 200)}px;font-size:1px;">&nbsp;</div>`;
    case "hero": {
      const p = block.props;
      const fg = color(p.textColor, head);
      return `${p.image ? img(p.image, p.alt, s.width, s) : ""}<div style="padding:32px ${Math.max(24, block.padding.x || 32)}px;">${heading(p.title, 1, p.align, fg, s)}<div style="height:12px;line-height:12px;font-size:1px;">&nbsp;</div>${para(p.text, p.align, s.baseFontSize + 1, color(p.textColor, text), s)}${p.buttonLabel ? `<div style="height:8px;line-height:8px;font-size:1px;">&nbsp;</div>${button(p.buttonLabel, p.buttonUrl, accent, "#ffffff", s, p.align)}` : ""}</div>`;
    }
    case "columns": {
      const p = block.props;
      const n = p.count;
      const gap = 16;
      const colW = Math.floor((inner - gap * (n - 1)) / n);
      const cols = p.items.slice(0, n).map((it) => `<div class="${p.stackOnMobile ? "sb-col" : ""}" style="display:inline-block;vertical-align:top;width:100%;max-width:${colW}px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:0 0 16px 0;">
${it.image ? img(it.image, it.alt, colW, s, it.buttonUrl, `border-radius:${px(s.radius, 0, 40)}px;`) + '<div style="height:12px;line-height:12px;font-size:1px;">&nbsp;</div>' : ""}
${it.title ? heading(it.title, 3, "left", head, s) + '<div style="height:6px;line-height:6px;font-size:1px;">&nbsp;</div>' : ""}
${it.text ? para(it.text, "left", s.baseFontSize - 1, text, s) : ""}
${it.buttonLabel ? `<a href="${safeUrl(it.buttonUrl)}" target="_blank" style="font-family:${s.fontFamily};font-size:15px;font-weight:bold;color:${accent};text-decoration:none;">${esc(it.buttonLabel)} &rarr;</a>` : ""}
</td></tr></table></div>`);
      const ghostOpen = `<!--[if mso]><table role="presentation" width="${inner}" cellpadding="0" cellspacing="0" border="0"><tr><td width="${colW}" valign="top"><![endif]-->`;
      const ghostSep = `<!--[if mso]></td><td width="${gap}"></td><td width="${colW}" valign="top"><![endif]-->`;
      const ghostClose = `<!--[if mso]></td></tr></table><![endif]-->`;
      const spacer = `<div class="sb-gap" style="display:inline-block;width:${gap - 4}px;font-size:1px;">&nbsp;</div>`;
      return `<div style="font-size:0;text-align:left;">${ghostOpen}${cols.join(`${ghostSep}${spacer}`)}${ghostClose}</div>`;
    }
    case "product": {
      const p = block.props;
      const imgW = 200;
      return `<div style="font-size:0;">
<!--[if mso]><table role="presentation" width="${inner}" cellpadding="0" cellspacing="0" border="0"><tr><td width="${imgW}" valign="top"><![endif]-->
<div class="sb-col" style="display:inline-block;vertical-align:top;width:100%;max-width:${imgW}px;">${img(p.image, p.alt, imgW, s, p.buttonUrl, `border-radius:${px(s.radius, 0, 40)}px;`)}</div>
<!--[if mso]></td><td width="${inner - imgW}" valign="top"><![endif]-->
<div class="sb-col" style="display:inline-block;vertical-align:top;width:100%;max-width:${inner - imgW - 4}px;"><div style="padding:8px 0 8px 20px;" class="sb-col-pad">
${heading(p.name, 3, "left", head, s)}
<p style="margin:6px 0 8px 0;font-family:${s.fontFamily};font-size:18px;font-weight:bold;color:${accent};">${esc(p.price)}</p>
${para(p.description, "left", s.baseFontSize - 1, text, s)}
${p.buttonLabel ? button(p.buttonLabel, p.buttonUrl, accent, "#ffffff", s, "left") : ""}
</div></div>
<!--[if mso]></td></tr></table><![endif]-->
</div>`;
    }
    case "social": {
      const p = block.props;
      const links = p.links.filter((l) => l.label.trim()).map((l) => `<a href="${safeUrl(l.url)}" target="_blank" style="display:inline-block;margin:0 6px;padding:6px 12px;border:1px solid #cbd5e1;border-radius:999px;font-family:${s.fontFamily};font-size:13px;color:${text};text-decoration:none;">${esc(l.label)}</a>`);
      return `<div style="text-align:${p.align};">${links.join("")}</div>`;
    }
    case "footer": {
      const p = block.props;
      const small = `font-family:${s.fontFamily};font-size:12px;line-height:1.6;color:#64748b;text-align:center;margin:0 0 6px 0;`;
      return `${p.note ? `<p style="${small}">${esc(p.note)}</p>` : ""}<p style="${small}">${esc(p.company)}${p.address ? ` &middot; ${esc(p.address)}` : ""}</p>
<p style="${small}"><a href="${safeUrl(p.unsubscribeUrl)}" style="color:#64748b;text-decoration:underline;">Unsubscribe</a>${p.preferencesUrl ? ` &middot; <a href="${safeUrl(p.preferencesUrl)}" style="color:#64748b;text-decoration:underline;">Email preferences</a>` : ""}</p>`;
    }
    case "html":
      return block.props.code;
  }
}

/** One block as a full-width table, the unit the canvas and the final HTML share. */
export function renderBlock(block: Block, s: DesignSettings): string {
  const bg = block.backgroundColor ? color(block.backgroundColor, "") : block.type === "hero" ? color(block.props.backgroundColor, "") : block.type === "logo" ? color(block.props.backgroundColor, "") : "";
  const pad = `${px(block.padding.top, 0, 120)}px ${px(block.padding.x, 0, 80)}px ${px(block.padding.bottom, 0, 120)}px`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"${block.hideOnMobile ? ' class="sb-hide-mobile"' : ""}><tr><td${bg ? ` bgcolor="${bg}"` : ""} style="padding:${pad};${bg ? `background-color:${bg};` : ""}">${renderBlockContent(block, s)}</td></tr></table>`;
}

export function renderDesign(design: Design, opts: { title?: string } = {}): string {
  const s = design.settings;
  const width = px(s.width, 320, 800);
  const pageBg = color(s.backgroundColor, "#f1f5f9");
  const bodyBg = color(s.contentColor, "#ffffff");
  const dark = s.darkMode ? `
@media (prefers-color-scheme: dark) {
  .sb-page { background-color:#0b1120 !important; }
  .sb-body { background-color:#111827 !important; }
  .sb-body h1, .sb-body h2, .sb-body h3 { color:#f8fafc !important; }
  .sb-body p, .sb-body td { color:#e2e8f0 !important; }
}
[data-ogsc] .sb-body h1, [data-ogsc] .sb-body h2, [data-ogsc] .sb-body h3 { color:#f8fafc !important; }
[data-ogsc] .sb-body p { color:#e2e8f0 !important; }
[data-ogsb] .sb-body { background-color:#111827 !important; }` : "";
  const preheader = s.preheader.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${bodyBg};opacity:0;">${esc(s.preheader.trim())}${"&#847;&zwnj;&nbsp;".repeat(30)}</div>`
    : "";
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
${s.darkMode ? '<meta name="color-scheme" content="light dark">\n<meta name="supported-color-schemes" content="light dark">' : ""}
<title>${esc(opts.title ?? "Email")}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
body { margin:0; padding:0; width:100% !important; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
table { border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; }
img { -ms-interpolation-mode:bicubic; }
a[x-apple-data-detectors] { color:inherit !important; text-decoration:none !important; }
@media only screen and (max-width: ${width + 20}px) {
  .sb-container { width:100% !important; }
  .sb-col { display:block !important; max-width:100% !important; width:100% !important; }
  .sb-gap { display:none !important; }
  .sb-col-pad { padding-left:0 !important; }
  .sb-hide-mobile { display:none !important; max-height:0 !important; overflow:hidden !important; }
}${dark}
</style>
</head>
<body class="sb-page" style="margin:0;padding:0;background-color:${pageBg};">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sb-page" bgcolor="${pageBg}" style="background-color:${pageBg};">
<tr><td align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="${width}" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->
<div class="sb-container sb-body" style="max-width:${width}px;margin:0 auto;background-color:${bodyBg};">
${design.blocks.map((b) => renderBlock(b, s)).join("\n")}
</div>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

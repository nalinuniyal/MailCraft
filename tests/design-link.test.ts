import { describe, expect, it } from "vitest";
import { directDownloadUrl, isAdobeXd, previewImageFrom } from "@/lib/integrations/design-link";

describe("design links", () => {
  it("rewrites share links to the file", () => {
    expect(directDownloadUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing")).toBe("https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMn");
    expect(directDownloadUrl("https://www.dropbox.com/s/abc/email.png?dl=0")).toBe("https://www.dropbox.com/s/abc/email.png?raw=1");
    expect(directDownloadUrl("https://cdn.example.com/a.png")).toBe("https://cdn.example.com/a.png");
  });
  it("spots Adobe XD links", () => {
    expect(isAdobeXd("https://xd.adobe.com/view/0936aba7-b909-40c8-a72/")).toBe(true);
    expect(isAdobeXd("https://example.com")).toBe(false);
  });
  it("finds the page's preview image", () => {
    const html = `<head><meta content="/img/p.png?a=1&amp;b=2" property="og:image"><meta name="twitter:image" content="https://x/t.png"></head>`;
    expect(previewImageFrom(html, "https://share.example.com/view/1")).toBe("https://share.example.com/img/p.png?a=1&b=2");
    expect(previewImageFrom("<p>none</p>", "https://x")).toBeNull();
  });
});

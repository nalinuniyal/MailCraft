import { describe, expect, it } from "vitest";
import { parseFigmaUrl, parseImageDataUrl } from "@/lib/ai/design-import";
import { emlToHtml } from "@/lib/design-file";

describe("parseFigmaUrl", () => {
  it("reads design, file and proto links with node ids", () => {
    expect(parseFigmaUrl("https://www.figma.com/design/AbCdEf123456/My-Email?node-id=12-34&t=x")).toEqual({ fileKey: "AbCdEf123456", nodeId: "12:34" });
    expect(parseFigmaUrl("https://figma.com/file/AbCdEf123456/x")).toEqual({ fileKey: "AbCdEf123456", nodeId: null });
    expect(parseFigmaUrl("https://www.figma.com/proto/AbCdEf123456/x?node-id=1%3A2")?.nodeId).toBe("1:2");
    expect(parseFigmaUrl("https://www.figma.com/site/9SQrCKEBvZLCoun0zkEZrd/Email?node-id=0-1")).toEqual({ fileKey: "9SQrCKEBvZLCoun0zkEZrd", nodeId: "0:1" });
  });
  it("rejects other hosts and junk", () => {
    expect(parseFigmaUrl("https://evil.com/design/AbCdEf123456/x")).toBeNull();
    expect(parseFigmaUrl("https://figma.com.evil.com/design/AbCdEf123456/x")).toBeNull();
    expect(parseFigmaUrl("not a url")).toBeNull();
  });
});

describe("parseImageDataUrl", () => {
  it("accepts png/jpeg/webp only", () => {
    expect(parseImageDataUrl("data:image/png;base64,iVBORw0KGgo=")).toEqual({ mediaType: "image/png", data: "iVBORw0KGgo=" });
    expect(parseImageDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBeNull();
    expect(parseImageDataUrl("data:image/png;base64,abc\"<script>")).toBeNull();
  });
});

describe("emlToHtml", () => {
  it("finds a quoted-printable HTML part in a multipart message", () => {
    const eml = [
      "From: a@example.com", "Subject: Hi", "MIME-Version: 1.0", 'Content-Type: multipart/alternative; boundary="b1"', "",
      "--b1", "Content-Type: text/plain; charset=utf-8", "", "Hello", "--b1", "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: quoted-printable", "",
      "<html><body><p style=3D\"color:red\">Caf=C3=A9 =", "time</p></body></html>", "--b1--", "",
    ].join("\r\n");
    expect(emlToHtml(eml)).toContain('<p style="color:red">Café time</p>');
  });
  it("decodes base64 parts and returns null without HTML", () => {
    const b64 = Buffer.from("<html><b>Hi</b></html>").toString("base64");
    expect(emlToHtml(`Content-Type: text/html\nContent-Transfer-Encoding: base64\n\n${b64}`)).toBe("<html><b>Hi</b></html>");
    expect(emlToHtml("Content-Type: text/plain\n\nJust text")).toBeNull();
  });
});

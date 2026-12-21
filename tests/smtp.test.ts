import { describe, expect, it } from "vitest";
import { cleanPassword, explainSmtpError, normalizeFrom, secureFor, smtpConfig, unquote } from "@/lib/mail/smtp";

describe("SMTP settings are forgiving", () => {
  it("strips pasted quotes and app-password spaces", () => {
    expect(unquote('"smtp.gmail.com"')).toBe("smtp.gmail.com");
    expect(cleanPassword("abcd efgh ijkl mnop")).toBe("abcdefghijklmnop");
    expect(cleanPassword("pass word with spaces!")).toBe("pass word with spaces!");
  });
  it("lets the port decide TLS", () => {
    expect(secureFor(587, "true")).toBe(false);
    expect(secureFor(465, "false")).toBe(true);
    expect(secureFor(2465, "true")).toBe(true);
  });
  it("normalises the From address", () => {
    expect(normalizeFrom('"Sendable Tests <me@x.com>"')).toBe("Sendable Tests <me@x.com>");
    expect(normalizeFrom('"Sendable Tests" <me@x.com>')).toBe("Sendable Tests <me@x.com>");
    expect(normalizeFrom("Sendable Tests", "me@x.com")).toBe("Sendable Tests <me@x.com>");
    expect(normalizeFrom("", "me@x.com")).toBe("me@x.com");
  });
  it("reads env with the same rules and falls back to the username for From", () => {
    const cfg = smtpConfig({ SMTP_HOST: "smtp.gmail.com", SMTP_PORT: "587", SMTP_SECURE: "true", SMTP_USER: "me@x.com", SMTP_PASS: "abcd efgh ijkl mnop" } as unknown as NodeJS.ProcessEnv);
    expect(cfg).toMatchObject({ secure: false, pass: "abcdefghijklmnop", from: "me@x.com" });
  });
  it("explains common failures", () => {
    expect(explainSmtpError({ code: "EAUTH", responseCode: 535, message: "bad" }, { host: "smtp.gmail.com", port: 587 })).toMatch(/app password/);
    expect(explainSmtpError({ code: "ESOCKET", message: "wrong version number" }, { host: "h", port: 587 })).toMatch(/587/);
    expect(explainSmtpError({ code: "ETIMEDOUT", message: "Connection timeout" }, { host: "h", port: 25 })).toMatch(/Couldn't connect/);
  });
});

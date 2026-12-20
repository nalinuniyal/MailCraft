import { describe, expect, it, vi } from "vitest";
import { getEmailTemplate, listEmailTemplates, upsertEmailTemplate } from "@/lib/salesforce/client";
import { DEFAULT_MERGE_MAP, fromSalesforceMergeFields, normalizeMergeMap, toSalesforceMergeFields } from "@/lib/salesforce/merge";

const token = { accessToken: "tok", instanceUrl: "https://acme.my.salesforce.com" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const call = (f: ReturnType<typeof vi.fn>, i = 0) => f.mock.calls[i] as unknown as [string, RequestInit];

describe("merge field mapping", () => {
  it("converts mapped tags, reports unmapped tags and dropped fallbacks", () => {
    const r = toSalesforceMergeFields('<p>Hi {{ first_name | default: "there" }} from {{company}}, *|EMAIL|* {{ promo_code }}</p>', DEFAULT_MERGE_MAP);
    expect(r.html).toBe("<p>Hi {!Contact.FirstName} from {!Account.Name}, {!Contact.Email} {{ promo_code }}</p>");
    expect(r.mapped.map((m) => m.tag)).toEqual(["first_name", "company", "EMAIL"]);
    expect(r.unmapped).toEqual(["promo_code"]);
    expect(r.droppedFallbacks).toEqual(["first_name"]);
  });

  it("leaves a tag mapped to an empty field alone", () => {
    expect(toSalesforceMergeFields("{{ unsubscribe_url }}", DEFAULT_MERGE_MAP).unmapped).toEqual(["unsubscribe_url"]);
  });

  it("converts Salesforce fields back on import and keeps unknown ones", () => {
    const r = fromSalesforceMergeFields("Hi {!Contact.FirstName}, {!Opportunity.Amount}", DEFAULT_MERGE_MAP);
    expect(r.html).toBe("Hi {{ first_name }}, {!Opportunity.Amount}");
    expect(r.kept).toEqual(["Opportunity.Amount"]);
  });

  it("cleans user rows: drops invalid and duplicate tags", () => {
    expect(normalizeMergeMap([{ tag: "a", field: "Contact.A" }, { tag: "A", field: "Contact.B" }, { tag: "b c", field: "X.Y" }, { tag: "d", field: "drop table" }, { tag: "e", field: "" }]))
      .toEqual([{ tag: "a", field: "Contact.A" }, { tag: "e", field: "" }]);
    expect(normalizeMergeMap("nope")).toBe(DEFAULT_MERGE_MAP);
  });
});

describe("template import and push options", () => {
  it("lists Classic templates with an escaped search", async () => {
    const f = vi.fn(async () => json({ records: [{ Id: "00X000000000001AAA", Name: "Welcome", DeveloperName: "Welcome", Subject: "Hi", Folder: { Name: "Marketing" }, TemplateType: "custom", IsActive: true }] }));
    const list = await listEmailTemplates(token, "it's 50%", f as unknown as typeof fetch);
    expect(list[0]).toMatchObject({ id: "00X000000000001AAA", folderName: "Marketing", type: "custom" });
    const soql = decodeURIComponent(call(f)[0].split("q=")[1]);
    expect(soql).toContain("TemplateType IN ('custom', 'html')");
    expect(soql).toContain("Name LIKE '%it\\'s 50\\%%'");
  });

  it("reads a template's HTML and rejects bad ids", async () => {
    const f = vi.fn(async () => json({ Id: "00X000000000001AAA", Name: "W", Subject: null, Description: null, HtmlValue: "<p>x</p>", Body: "x" }));
    expect((await getEmailTemplate(token, "00X000000000001AAA", f as unknown as typeof fetch)).html).toBe("<p>x</p>");
    await expect(getEmailTemplate(token, "../x", f as unknown as typeof fetch)).rejects.toThrow("Invalid");
  });

  it("sends description, active flag and a chosen API name", async () => {
    const f = vi.fn(async () => json({ id: "00X000000000003AAA", success: true }, 201));
    await upsertEmailTemplate(token, { name: "Spring", subject: "S", html: "h", text: "t", folderId: "00l000000000001", description: "D", isActive: false, developerName: "Spring_2027" }, f as unknown as typeof fetch);
    expect(JSON.parse(String(call(f)[1].body))).toMatchObject({ Description: "D", IsActive: false, DeveloperName: "Spring_2027" });
  });
});

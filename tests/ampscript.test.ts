import { describe, expect, it } from "vitest";
import { formatDatePattern, renderAmpscript } from "@/lib/personalize/ampscript";

const row = { FirstName: "alex", LastName: "Kim", EmailAddress: "alex@example.com", Tier: "Gold", Points: "1250", JoinDate: "2025-03-14", Id: "42" };
const tables = [
  { name: "Orders", columns: ["CustomerId", "Item", "Price", "Date"], rows: [
    { CustomerId: "42", Item: "Lamp", Price: "39.5", Date: "2026-11-02" },
    { CustomerId: "42", Item: "Desk", Price: "250", Date: "2026-12-01" },
    { CustomerId: "7", Item: "Chair", Price: "80", Date: "2026-10-09" },
  ] },
  { name: "Tiers", columns: ["Tier", "Discount"], rows: [{ Tier: "Gold", Discount: "20%" }, { Tier: "Silver", Discount: "10%" }] },
];
const run = (src: string, r: Record<string, string> = row) => renderAmpscript(src, { row: r, tables, now: new Date("2026-12-21T10:00:00Z") });

describe("AMPscript preview", () => {
  it("fills personalisation strings and system strings", () => {
    expect(run("Hi %%FirstName%% (%%emailaddr%%)").html).toBe("Hi alex (alex@example.com)");
  });

  it("runs SET, functions and inline output", () => {
    const r = run(`%%[ VAR @name SET @name = ProperCase(AttributeValue("FirstName")) ]%%<p>Hello %%=v(@name)=%%, %%=Concat(Uppercase(LastName), "!")=%%</p>`);
    expect(r.html).toBe("<p>Hello Alex, KIM!</p>");
    expect(r.issues).toEqual([]);
  });

  it("handles IF/ELSEIF/ELSE across HTML", () => {
    const src = `%%[ IF @t == "Gold" THEN ]%%<b>gold</b>%%[ ELSEIF @t == "Silver" THEN ]%%silver%%[ ELSE ]%%basic%%[ ENDIF ]%%`;
    expect(run(`%%[ SET @t = Tier ]%%${src}`).html).toBe("<b>gold</b>");
    expect(run(`%%[ SET @t = "Silver" ]%%${src}`).html).toBe("silver");
    expect(run(`%%[ SET @t = "" ]%%${src}`).html).toBe("basic");
  });

  it("compares numbers numerically and supports AND/OR/NOT and Empty", () => {
    expect(run(`%%[ IF Points > 999 AND NOT Empty(FirstName) THEN ]%%vip%%[ ENDIF ]%%`).html).toBe("vip");
    expect(run(`%%[ IF Points < 1000 OR Tier == "Bronze" THEN ]%%no%%[ ELSE ]%%yes%%[ ENDIF ]%%`).html).toBe("yes");
  });

  it("looks up test data tables and loops over rows", () => {
    expect(run(`%%=Lookup("Tiers", "Discount", "Tier", Tier)=%%`).html).toBe("20%");
    const r = run(`%%[ SET @rows = LookupOrderedRows("Orders", 0, "Date desc", "CustomerId", Id)
      FOR @i = 1 TO RowCount(@rows) DO SET @row = Row(@rows, @i) ]%%<li>%%=Field(@row, "Item")=%% %%=FormatNumber(Field(@row, "Price"), "C2")=%%</li>%%[ NEXT @i ]%%`);
    expect(r.html.trim()).toBe("<li>Desk $250.00</li><li>Lamp $39.50</li>");
    expect(r.issues).toEqual([]);
  });

  it("formats dates and does date math", () => {
    expect(run(`%%=FormatDate(JoinDate, "MMMM d, yyyy")=%%`).html).toBe("March 14, 2025");
    expect(run(`%%=Format(DateAdd(JoinDate, 1, "Y"), "yyyy-MM-dd")=%%`).html).toBe("2026-03-14");
    expect(formatDatePattern(new Date(2026, 0, 5, 15, 4), "ddd dd/MM/yy hh:mm tt")).toBe("Mon 05/01/26 03:04 PM");
  });

  it("reports missing columns, unknown functions, bad syntax and platform-only calls", () => {
    const r = run(`%%=Bogus(1)=%%%%=ContentBlockByKey("hdr")=%%%%[ SET @x = AttributeValue("Nickname") IF @x == "a" THEN ]%%x`);
    const msgs = r.issues.map((i) => i.message).join("\n");
    expect(msgs).toMatch(/"Nickname" isn't a column/);
    expect(msgs).toMatch(/no matching ENDIF/);
    expect(msgs).toMatch(/Bogus\(\) isn't supported/);
    expect(msgs).toMatch(/needs Marketing Cloud/);
    expect(r.missing).toContain("Nickname");
  });

  it("guards runaway loops and reports the line", () => {
    const r = run(`line1\n%%[ FOR @i = 1 TO 5000 DO ]%%x%%[ NEXT @i ]%%`);
    expect(r.issues[0]).toMatchObject({ line: 2, severity: "error" });
  });

  it("ignores comments and supports single-quoted strings with escaped quotes", () => {
    expect(run(`%%[ /* note */ SET @s = 'it''s' ]%%%%=v(@s)=%%`).html).toBe("it's");
  });
});

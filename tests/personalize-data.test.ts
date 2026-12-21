import { describe, expect, it } from "vitest";
import { parseCsv, toCsv } from "@/lib/personalize/csv";
import { renderPersonalized, SAMPLE_TABLE } from "@/lib/personalize/render";

describe("parseCsv", () => {
  it("reads quoted fields, doubled quotes and newlines", () => {
    const { columns, rows } = parseCsv('Name,Note\r\n"Smith, Jo","said ""hi""\nthen left"\nAli,ok\n');
    expect(columns).toEqual(["Name", "Note"]);
    expect(rows).toEqual([{ Name: "Smith, Jo", Note: 'said "hi"\nthen left' }, { Name: "Ali", Note: "ok" }]);
  });
  it("detects tab and semicolon delimiters and de-duplicates headers", () => {
    expect(parseCsv("a\tb\n1\t2").rows).toEqual([{ a: "1", b: "2" }]);
    expect(parseCsv("x;x\n1;2").columns).toEqual(["x", "x_2"]);
  });
  it("round-trips through toCsv", () => {
    const cols = ["a", "b"];
    const rows = [{ a: 'q"1', b: "x,y" }];
    expect(parseCsv(toCsv(cols, rows)).rows).toEqual(rows);
  });
});

describe("renderPersonalized", () => {
  it("runs AMPscript and merge tags against a row", () => {
    const src = '%%[ SET @n = AttributeValue("FirstName") IF Empty(@n) THEN SET @n = "there" ENDIF ]%%Hi %%=v(@n)=%%, {{ city }}';
    expect(renderPersonalized(src, SAMPLE_TABLE.rows[0]).html).toBe("Hi Alex, Bristol");
    const blank = renderPersonalized(src, SAMPLE_TABLE.rows[2]);
    expect(blank.html.startsWith("Hi there,")).toBe(true);
  });
  it("leaves plain HTML alone", () => {
    expect(renderPersonalized("<p>Hello</p>", {}).html).toBe("<p>Hello</p>");
  });
});

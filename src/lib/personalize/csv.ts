/** Small RFC 4180 CSV reader: quoted fields, doubled quotes, newlines in quotes. Detects comma, tab or semicolon. */
export function parseCsv(text: string): { columns: string[]; rows: Record<string, string>[] } {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = src.split("\n", 1)[0] ?? "";
  const delim = [",", "\t", ";", "|"].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const records: string[][] = [];
  let field = "", rec: string[] = [], q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"' && field === "") q = true;
    else if (c === delim) { rec.push(field); field = ""; }
    else if (c === "\n") { rec.push(field); records.push(rec); rec = []; field = ""; }
    else field += c;
  }
  if (field !== "" || rec.length) { rec.push(field); records.push(rec); }
  const nonEmpty = records.filter((r) => r.some((v) => v.trim() !== ""));
  if (!nonEmpty.length) return { columns: [], rows: [] };
  const seen = new Map<string, number>();
  const columns = nonEmpty[0].map((h, i) => {
    const base = h.trim() || `Column${i + 1}`;
    const n = seen.get(base.toLowerCase()) ?? 0;
    seen.set(base.toLowerCase(), n + 1);
    return n ? `${base}_${n + 1}` : base;
  });
  const rows = nonEmpty.slice(1).map((r) => Object.fromEntries(columns.map((c, i) => [c, (r[i] ?? "").trim()])));
  return { columns, rows };
}

export function toCsv(columns: string[], rows: Record<string, string>[]) {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [columns.map(cell).join(","), ...rows.map((r) => columns.map((c) => cell(r[c] ?? "")).join(","))].join("\n");
}

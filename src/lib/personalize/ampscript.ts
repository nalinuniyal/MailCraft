/**
 * A preview interpreter for a practical subset of Salesforce Marketing Cloud AMPscript.
 * It runs entirely in the browser against test data tables, so you can check that the
 * right values land in the right places for each subscriber. It is not Marketing
 * Cloud's engine: functions that need the platform (ContentBlockByKey, ClaimRow,
 * HTTPGet, ...) are reported as not previewable rather than guessed.
 *
 * Supported: %%[ ]%% blocks, %%= =%% inline output, %%Field%% personalisation strings,
 * VAR, SET, IF/ELSEIF/ELSE/ENDIF (also across HTML), FOR ... TO/DOWNTO ... DO ... NEXT,
 * comparison and AND/OR/NOT, and the functions in FUNCTIONS below, including
 * Lookup/LookupRows/Row/Field/RowCount against your test data tables.
 */

export type DataRow = Record<string, string>;
export interface DataTable { name: string; columns: string[]; rows: DataRow[] }
export interface AmpContext { row: DataRow; tables: DataTable[]; now?: Date }
export interface AmpIssue { message: string; line: number; severity: "error" | "warning" }
export interface AmpResult { html: string; issues: AmpIssue[]; attributes: string[]; missing: string[]; hasAmpscript: boolean }

type Value = string | number | boolean | null | Value[] | RowValue;
interface RowValue { __row: DataRow }

// ---------------------------------------------------------------------------
// Lexing the document into text, inline outputs and code blocks
// ---------------------------------------------------------------------------

type Seg =
  | { kind: "text"; text: string; line: number }
  | { kind: "inline"; code: string; line: number }
  | { kind: "block"; code: string; line: number }
  | { kind: "attr"; name: string; raw: string; line: number };

const SEG_RE = /%%\[([\s\S]*?)\]%%|%%=([\s\S]*?)=%%|%%([A-Za-z_][\w ]{0,63}?)%%/g;

function lineAt(src: string, index: number) {
  let n = 1;
  for (let i = 0; i < index; i++) if (src.charCodeAt(i) === 10) n++;
  return n;
}

function segment(src: string): Seg[] {
  const out: Seg[] = [];
  let last = 0;
  for (const m of src.matchAll(SEG_RE)) {
    const i = m.index!;
    if (i > last) out.push({ kind: "text", text: src.slice(last, i), line: lineAt(src, last) });
    const line = lineAt(src, i);
    if (m[1] !== undefined) out.push({ kind: "block", code: m[1], line });
    else if (m[2] !== undefined) out.push({ kind: "inline", code: m[2], line });
    else out.push({ kind: "attr", name: m[3].trim(), raw: m[0], line });
    last = i + m[0].length;
  }
  if (last < src.length) out.push({ kind: "text", text: src.slice(last), line: lineAt(src, last) });
  return out;
}

// ---------------------------------------------------------------------------
// Tokens inside code
// ---------------------------------------------------------------------------

type Tok =
  | { t: "str"; v: string; line: number }
  | { t: "num"; v: number; line: number }
  | { t: "var"; v: string; line: number }
  | { t: "id"; v: string; line: number }
  | { t: "op"; v: string; line: number }
  | { t: "seg"; seg: Seg; line: number };

function tokenize(code: string, baseLine: number, issues: AmpIssue[]): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let line = baseLine;
  while (i < code.length) {
    const c = code[i];
    if (c === "\n") { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (code.startsWith("/*", i)) {
      const end = code.indexOf("*/", i + 2);
      const chunk = code.slice(i, end < 0 ? code.length : end + 2);
      line += (chunk.match(/\n/g) ?? []).length;
      i += chunk.length;
      continue;
    }
    if (code.startsWith("<!--", i)) {
      const end = code.indexOf("-->", i);
      i = end < 0 ? code.length : end + 3;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1, s = "";
      while (j < code.length) {
        if (code[j] === c && code[j + 1] === c) { s += c; j += 2; continue; }
        if (code[j] === c) break;
        if (code[j] === "\n") line++;
        s += code[j++];
      }
      if (j >= code.length) issues.push({ message: "A text value is missing its closing quote.", line, severity: "error" });
      out.push({ t: "str", v: s, line });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "-" && /[0-9]/.test(code[i + 1] ?? "") && !/^(num|str|var|id)$/.test(out.at(-1)?.t ?? "") && !(out.at(-1)?.t === "op" && (out.at(-1) as { v: string }).v === ")"))) {
      const m = code.slice(i).match(/^-?\d+(\.\d+)?/)!;
      out.push({ t: "num", v: Number(m[0]), line });
      i += m[0].length;
      continue;
    }
    if (c === "@") {
      const m = code.slice(i).match(/^@[A-Za-z_][\w]*/);
      if (m) { out.push({ t: "var", v: m[0].toLowerCase(), line }); i += m[0].length; continue; }
    }
    if (c === "[") {
      const end = code.indexOf("]", i);
      if (end > i) { out.push({ t: "id", v: code.slice(i + 1, end), line }); i = end + 1; continue; }
    }
    const two = code.slice(i, i + 2);
    if (["==", "!=", "<=", ">=", "<>"].includes(two)) { out.push({ t: "op", v: two === "<>" ? "!=" : two, line }); i += 2; continue; }
    if ("()=,<>".includes(c)) { out.push({ t: "op", v: c, line }); i++; continue; }
    const m = code.slice(i).match(/^[A-Za-z_][\w.]*/);
    if (m) { out.push({ t: "id", v: m[0], line }); i += m[0].length; continue; }
    issues.push({ message: `Unexpected character "${c}".`, line, severity: "error" });
    i++;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Parsing into statements
// ---------------------------------------------------------------------------

type Expr =
  | { k: "lit"; v: Value }
  | { k: "var"; name: string }
  | { k: "attr"; name: string }
  | { k: "call"; name: string; args: Expr[]; line: number }
  | { k: "bin"; op: string; a: Expr; b: Expr }
  | { k: "not"; a: Expr };

type Stmt =
  | { s: "text"; text: string }
  | { s: "out"; e: Expr; line: number }
  | { s: "attr"; name: string; raw: string; line: number }
  | { s: "set"; name: string; e: Expr; line: number }
  | { s: "if"; branches: { cond: Expr | null; body: Stmt[] }[]; line: number }
  | { s: "for"; name: string; from: Expr; to: Expr; down: boolean; body: Stmt[]; line: number }
  | { s: "call"; e: Expr; line: number };

const KW = (t: Tok | undefined, ...words: string[]) => !!t && t.t === "id" && words.includes((t as { v: string }).v.toUpperCase());

class Parser {
  i = 0;
  constructor(public toks: Tok[], private issues: AmpIssue[]) {}
  peek(o = 0) { return this.toks[this.i + o]; }
  next() { return this.toks[this.i++]; }
  err(message: string, line?: number) { this.issues.push({ message, line: line ?? this.peek()?.line ?? 0, severity: "error" }); }
  op(v: string) { const t = this.peek(); if (t?.t === "op" && t.v === v) { this.i++; return true; } return false; }

  statements(stop: string[]): Stmt[] {
    const body: Stmt[] = [];
    while (this.i < this.toks.length) {
      const t = this.peek();
      if (KW(t, ...stop)) return body;
      const st = this.statement();
      if (st) body.push(st);
    }
    return body;
  }

  statement(): Stmt | null {
    const t = this.next();
    if (t.t === "seg") {
      const g = t.seg;
      if (g.kind === "text") return { s: "text", text: g.text };
      if (g.kind === "attr") return { s: "attr", name: g.name, raw: g.raw, line: g.line };
      return null;
    }
    if (KW(t, "VAR")) {
      // VAR @a, @b: declarations only.
      while (this.peek()?.t === "var" || (this.peek()?.t === "op" && (this.peek() as { v: string }).v === ",")) this.i++;
      return null;
    }
    if (KW(t, "SET")) {
      const v = this.next();
      if (v?.t !== "var") { this.err("SET needs a variable, like SET @name = ...", t.line); return null; }
      if (!this.op("=")) { this.err(`Expected "=" after SET ${v.v}.`, t.line); return null; }
      return { s: "set", name: v.v, e: this.expr(), line: t.line };
    }
    if (KW(t, "IF")) {
      const branches: { cond: Expr | null; body: Stmt[] }[] = [];
      let cond: Expr | null = this.expr();
      if (!KW(this.peek(), "THEN")) this.err('IF needs "THEN".', t.line); else this.i++;
      for (;;) {
        const body = this.statements(["ELSEIF", "ELSE", "ENDIF"]);
        branches.push({ cond, body });
        const k = this.next();
        if (!k) { this.err("IF has no matching ENDIF.", t.line); break; }
        const w = (k as { v: string }).v.toUpperCase();
        if (w === "ENDIF") break;
        if (w === "ELSEIF") {
          cond = this.expr();
          if (!KW(this.peek(), "THEN")) this.err('ELSEIF needs "THEN".', k.line); else this.i++;
        } else {
          cond = null;
          branches.push({ cond: null, body: this.statements(["ENDIF"]) });
          if (!KW(this.next(), "ENDIF")) this.err("IF has no matching ENDIF.", t.line);
          break;
        }
      }
      return { s: "if", branches, line: t.line };
    }
    if (KW(t, "FOR")) {
      const v = this.next();
      if (v?.t !== "var" || !this.op("=")) { this.err("FOR looks like FOR @i = 1 TO 3 DO ... NEXT @i", t.line); return null; }
      const from = this.expr();
      const dir = this.next();
      if (!KW(dir, "TO", "DOWNTO")) { this.err('FOR needs "TO" or "DOWNTO".', t.line); return null; }
      const to = this.expr();
      if (!KW(this.peek(), "DO")) this.err('FOR needs "DO".', t.line); else this.i++;
      const body = this.statements(["NEXT"]);
      if (!KW(this.next(), "NEXT")) this.err("FOR has no matching NEXT.", t.line);
      if (this.peek()?.t === "var") this.i++;
      return { s: "for", name: v.v, from, to, down: (dir as { v: string }).v.toUpperCase() === "DOWNTO", body, line: t.line };
    }
    if (KW(t, "ENDIF", "ELSE", "ELSEIF", "NEXT", "THEN", "DO")) {
      this.err(`${(t as { v: string }).v.toUpperCase()} without a matching ${/NEXT|DO/i.test((t as { v: string }).v) ? "FOR" : "IF"}.`, t.line);
      return null;
    }
    // Function call used as a statement, e.g. Output(...).
    this.i--;
    const e = this.expr();
    if (e.k !== "call") this.err("This line doesn't do anything. Use SET, IF, FOR or a function call.", t.line);
    return { s: "call", e, line: t.line };
  }

  expr(): Expr { return this.or(); }
  or(): Expr { let a = this.and(); while (KW(this.peek(), "OR")) { this.i++; a = { k: "bin", op: "or", a, b: this.and() }; } return a; }
  and(): Expr { let a = this.unary(); while (KW(this.peek(), "AND")) { this.i++; a = { k: "bin", op: "and", a, b: this.unary() }; } return a; }
  unary(): Expr { if (KW(this.peek(), "NOT")) { this.i++; return { k: "not", a: this.unary() }; } return this.cmp(); }
  cmp(): Expr {
    const a = this.primary();
    const t = this.peek();
    if (t?.t === "op" && ["==", "!=", "<", ">", "<=", ">="].includes(t.v)) { this.i++; return { k: "bin", op: t.v, a, b: this.primary() }; }
    return a;
  }
  primary(): Expr {
    const t = this.next();
    if (!t) { this.err("An expression is missing."); return { k: "lit", v: "" }; }
    if (t.t === "str") return { k: "lit", v: t.v };
    if (t.t === "num") return { k: "lit", v: t.v };
    if (t.t === "var") return { k: "var", name: t.v };
    if (t.t === "op" && t.v === "(") { const e = this.expr(); if (!this.op(")")) this.err('Missing ")".', t.line); return e; }
    if (t.t === "id") {
      const up = t.v.toUpperCase();
      if (up === "TRUE") return { k: "lit", v: true };
      if (up === "FALSE") return { k: "lit", v: false };
      if (this.op("(")) {
        const args: Expr[] = [];
        if (!this.op(")")) {
          do args.push(this.expr()); while (this.op(","));
          if (!this.op(")")) this.err(`Missing ")" after ${t.v}(...).`, t.line);
        }
        return { k: "call", name: t.v, args, line: t.line };
      }
      return { k: "attr", name: t.v };
    }
    this.err(`Unexpected "${(t as { v?: string }).v ?? ""}".`, t.line);
    return { k: "lit", v: "" };
  }
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

const SYSTEM_STRINGS: Record<string, (row: DataRow) => string> = {
  emailaddr: (r) => pick(r, "emailaddr", "EmailAddress", "Email", "email") ?? "",
  _subscriberkey: (r) => pick(r, "_subscriberkey", "SubscriberKey", "ContactKey", "Id") ?? "",
  subscriberkey: (r) => pick(r, "SubscriberKey", "ContactKey") ?? "",
  _messagecontext: () => "PREVIEW",
  view_email_url: () => "#view-online",
  unsub_center_url: () => "#unsubscribe",
  profile_center_url: () => "#profile-center",
  subscription_center_url: () => "#subscription-center",
  member_busname: (r) => pick(r, "member_busname", "CompanyName") ?? "Your Company",
  member_addr: () => "123 Main Street",
  member_city: () => "City",
  member_state: () => "ST",
  member_postalcode: () => "00000",
  member_country: () => "Country",
  jobid: () => "0",
  _emailid: () => "0",
  emailname_: () => "Preview",
  xtmonth: () => new Date().toLocaleString("en", { month: "long" }),
  xtyear: () => String(new Date().getFullYear()),
};

function pick(row: DataRow, ...names: string[]) {
  const map = new Map(Object.entries(row).map(([k, v]) => [k.toLowerCase(), v]));
  for (const n of names) { const v = map.get(n.toLowerCase()); if (v !== undefined) return v; }
  return undefined;
}

const isRow = (v: Value): v is RowValue => !!v && typeof v === "object" && !Array.isArray(v) && "__row" in v;
const str = (v: Value): string => (v === null || v === undefined ? "" : typeof v === "boolean" ? (v ? "true" : "false") : Array.isArray(v) || isRow(v) ? "" : String(v));
const num = (v: Value) => { const n = Number(str(v).replace(/,/g, "")); return Number.isFinite(n) ? n : 0; };
const truthy = (v: Value) => (typeof v === "boolean" ? v : typeof v === "number" ? v !== 0 : /^(true|1|y|yes)$/i.test(str(v).trim()));

function compare(op: string, a: Value, b: Value) {
  const an = Number(str(a)), bn = Number(str(b));
  const numeric = str(a).trim() !== "" && str(b).trim() !== "" && Number.isFinite(an) && Number.isFinite(bn);
  const x: string | number = numeric ? an : str(a).toLowerCase();
  const y: string | number = numeric ? bn : str(b).toLowerCase();
  switch (op) {
    case "==": return x === y;
    case "!=": return x !== y;
    case "<": return x < y;
    case ">": return x > y;
    case "<=": return x <= y;
    default: return x >= y;
  }
}

function parseDate(v: Value): Date | null {
  const s = str(v).trim();
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** .NET-style date patterns, the ones AMPscript's FormatDate/Format use most. */
export function formatDatePattern(d: Date, pattern: string) {
  const p = pattern || "M/d/yyyy h:mm tt";
  return p.replace(/yyyy|yy|MMMM|MMM|MM|M|dddd|ddd|dd|d|HH|H|hh|h|mm|ss|tt/g, (t) => {
    switch (t) {
      case "yyyy": return String(d.getFullYear());
      case "yy": return pad(d.getFullYear() % 100);
      case "MMMM": return MONTHS[d.getMonth()];
      case "MMM": return MONTHS[d.getMonth()].slice(0, 3);
      case "MM": return pad(d.getMonth() + 1);
      case "M": return String(d.getMonth() + 1);
      case "dddd": return DAYS[d.getDay()];
      case "ddd": return DAYS[d.getDay()].slice(0, 3);
      case "dd": return pad(d.getDate());
      case "d": return String(d.getDate());
      case "HH": return pad(d.getHours());
      case "H": return String(d.getHours());
      case "hh": return pad(d.getHours() % 12 || 12);
      case "h": return String(d.getHours() % 12 || 12);
      case "mm": return pad(d.getMinutes());
      case "ss": return pad(d.getSeconds());
      default: return d.getHours() < 12 ? "AM" : "PM";
    }
  });
}

function formatNumber(n: number, f: string) {
  const m = /^([NCP])(\d*)$/i.exec(f.trim());
  if (!m) return String(n);
  const digits = m[2] === "" ? 2 : Number(m[2]);
  const kind = m[1].toUpperCase();
  const v = kind === "P" ? n * 100 : n;
  const s = v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return kind === "C" ? `$${s}` : kind === "P" ? `${s}%` : s;
}

/** Platform functions that need Marketing Cloud itself; reported, not faked. */
const PLATFORM_ONLY = new Set(["contentblockbykey", "contentblockbyid", "contentblockbyname", "contentareabyname", "treatascontent", "httpget", "httppost", "claimrow", "insertde", "updatede", "upsertde", "deletede", "insertdata", "updatedata", "upsertdata", "deletedata", "createsalesforceobject", "updatesingle salesforceobject", "retrievesalesforceobjects", "invokecreate", "invokeretrieve", "invokeupdate", "raiseerror", "cloudpagesurl", "microsites"]);

class Runner {
  vars = new Map<string, Value>();
  out = "";
  steps = 0;
  attributes = new Set<string>();
  missing = new Set<string>();
  constructor(private ctx: AmpContext, private issues: AmpIssue[]) {}

  warn(message: string, line: number) {
    if (!this.issues.some((i) => i.message === message && i.line === line)) this.issues.push({ message, line, severity: "warning" });
  }
  fail(message: string, line: number) {
    if (!this.issues.some((i) => i.message === message && i.line === line)) this.issues.push({ message, line, severity: "error" });
  }

  attr(name: string, line: number): string {
    this.attributes.add(name);
    const sys = SYSTEM_STRINGS[name.toLowerCase()];
    const v = pick(this.ctx.row, name);
    if (v !== undefined && v !== "") return v;
    if (sys) return sys(this.ctx.row);
    this.missing.add(name);
    if (v === undefined && !Object.keys(this.ctx.row).some((k) => k.toLowerCase() === name.toLowerCase())) this.warn(`"${name}" isn't a column in this test data, so it's empty.`, line);
    return "";
  }

  table(name: string, line: number) {
    const t = this.ctx.tables.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (!t) this.fail(`No test data table named "${name}". Add one on the Personalize page.`, line);
    return t;
  }

  match(t: DataTable, pairs: Value[], line: number) {
    if (pairs.length % 2) this.fail("Lookup filters come in pairs: column name, value.", line);
    return t.rows.filter((r) => {
      for (let i = 0; i + 1 < pairs.length; i += 2) if (!compare("==", pick(r, str(pairs[i])) ?? "", pairs[i + 1])) return false;
      return true;
    });
  }

  call(name: string, argExprs: Expr[], line: number): Value {
    const fn = name.toLowerCase();
    // IIF evaluates only the branch it needs.
    if (fn === "iif") return truthy(this.eval(argExprs[0])) ? this.eval(argExprs[1]) : this.eval(argExprs[2]);
    const a = argExprs.map((e) => this.eval(e));
    const s = (i: number) => str(a[i] ?? "");
    const n = (i: number) => num(a[i] ?? 0);
    switch (fn) {
      case "v": case "output": case "outputline": {
        const text = s(0) + (fn === "outputline" ? "\n" : "");
        if (fn === "v") return a[0] ?? "";
        this.out += text;
        return "";
      }
      case "attributevalue": return this.attr(s(0), line);
      case "concat": return a.map(str).join("");
      case "uppercase": return s(0).toUpperCase();
      case "lowercase": return s(0).toLowerCase();
      case "propercase": return s(0).toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_, p: string, c: string) => p + c.toUpperCase());
      case "trim": return s(0).trim();
      case "length": return s(0).length;
      case "substring": { const start = Math.max(1, n(1)); return a.length > 2 ? s(0).substr(start - 1, n(2)) : s(0).slice(start - 1); }
      case "replace": return s(0).split(s(1)).join(s(2));
      case "replacelist": { let r = s(0); for (let i = 2; i < a.length; i++) r = r.split(s(i)).join(s(1)); return r; }
      case "indexof": return s(0).toLowerCase().indexOf(s(1).toLowerCase()) + 1;
      case "char": return String.fromCharCode(n(0)).repeat(a.length > 1 ? Math.max(1, n(1)) : 1);
      case "empty": return s(0).trim() === "";
      case "isnull": return a[0] === null || a[0] === undefined || s(0) === "";
      case "isemailaddress": return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s(0));
      case "isphonenumber": return /^\+?[\d\s().-]{7,}$/.test(s(0));
      case "add": return n(0) + n(1);
      case "subtract": return n(0) - n(1);
      case "multiply": return n(0) * n(1);
      case "divide": return n(1) === 0 ? (this.fail("Divide by zero.", line), 0) : n(0) / n(1);
      case "mod": return n(1) === 0 ? 0 : n(0) % n(1);
      case "random": { const lo = n(0), hi = n(1); return Math.floor(lo + Math.random() * (hi - lo + 1)); }
      case "formatnumber": return formatNumber(n(0), s(1));
      case "formatcurrency": return `${a.length > 2 ? s(2) : "$"}${n(0).toLocaleString("en-US", { minimumFractionDigits: a.length > 1 && s(1) !== "" ? n(1) : 2, maximumFractionDigits: a.length > 1 && s(1) !== "" ? n(1) : 2 })}`;
      case "format": {
        const d = parseDate(a[0] ?? "");
        const f = s(1);
        if (/^[NCP]\d*$/i.test(f)) return formatNumber(n(0), f);
        return d ? formatDatePattern(d, f) : s(0);
      }
      case "formatdate": {
        const d = parseDate(a[0] ?? "");
        if (!d) return s(0);
        const datePart = s(1).toLowerCase();
        const timePart = s(2).toLowerCase();
        const date = datePart === "l" || datePart === "" ? formatDatePattern(d, "M/d/yyyy") : datePart === "iso" ? d.toISOString().slice(0, 10) : formatDatePattern(d, s(1));
        const time = timePart === "" ? "" : timePart === "l" || timePart === "s" ? formatDatePattern(d, "h:mm tt") : formatDatePattern(d, s(2));
        return time ? `${date} ${time}` : date;
      }
      case "now": case "systemdatetolocaldate": return fn === "now" ? (this.ctx.now ?? new Date()).toISOString() : s(0);
      case "dateparse": case "stringtodate": { const d = parseDate(a[0] ?? ""); return d ? d.toISOString() : ""; }
      case "dateadd": {
        const d = parseDate(a[0] ?? "");
        if (!d) return "";
        const amt = n(1), part = s(2).toUpperCase();
        if (part === "Y" || part === "YY") d.setFullYear(d.getFullYear() + amt);
        else if (part === "M" || part === "MM") d.setMonth(d.getMonth() + amt);
        else if (part === "H" || part === "HH") d.setHours(d.getHours() + amt);
        else if (part === "MI") d.setMinutes(d.getMinutes() + amt);
        else d.setDate(d.getDate() + amt);
        return d.toISOString();
      }
      case "datediff": {
        const x = parseDate(a[0] ?? ""), y = parseDate(a[1] ?? "");
        if (!x || !y) return 0;
        const ms = y.getTime() - x.getTime(), part = s(2).toUpperCase();
        if (part === "Y" || part === "YY") return y.getFullYear() - x.getFullYear();
        if (part === "M" || part === "MM") return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth();
        if (part === "H" || part === "HH") return Math.trunc(ms / 3_600_000);
        if (part === "MI") return Math.trunc(ms / 60_000);
        return Math.trunc(ms / 86_400_000);
      }
      case "datepart": {
        const d = parseDate(a[0] ?? "");
        if (!d) return "";
        const p = s(1).toLowerCase();
        return p.startsWith("y") ? d.getFullYear() : p === "m" || p === "month" ? d.getMonth() + 1 : p.startsWith("d") ? d.getDate() : p.startsWith("h") ? d.getHours() : p === "mi" || p === "minute" ? d.getMinutes() : "";
      }
      case "urlencode": return encodeURIComponent(s(0));
      case "base64encode": try { return btoa(unescape(encodeURIComponent(s(0)))); } catch { return ""; }
      case "base64decode": try { return decodeURIComponent(escape(atob(s(0)))); } catch { return ""; }
      case "redirectto": return s(0);
      case "requestparameter": case "querystringparameter": return "";
      case "guid": return crypto.randomUUID();
      case "lookup": {
        const t = this.table(s(0), line);
        if (!t) return "";
        const hit = this.match(t, a.slice(2), line)[0];
        return hit ? pick(hit, s(1)) ?? "" : "";
      }
      case "lookuprows": case "lookuporderedrows": {
        const t = this.table(s(0), line);
        if (!t) return [];
        if (fn === "lookuprows") return this.match(t, a.slice(1), line).map((r) => ({ __row: r }));
        const count = n(1), order = s(2).trim();
        let rows = this.match(t, a.slice(3), line);
        const om = /^(\S+)(?:\s+(asc|desc))?$/i.exec(order);
        if (om) {
          const col = om[1], desc = (om[2] ?? "").toLowerCase() === "desc";
          rows = [...rows].sort((x, y) => (compare("<", pick(x, col) ?? "", pick(y, col) ?? "") ? -1 : compare(">", pick(x, col) ?? "", pick(y, col) ?? "") ? 1 : 0) * (desc ? -1 : 1));
        }
        return (count > 0 ? rows.slice(0, count) : rows).map((r) => ({ __row: r }));
      }
      case "rowcount": return Array.isArray(a[0]) ? a[0].length : 0;
      case "row": {
        const rows = a[0];
        if (!Array.isArray(rows)) { this.fail("Row() needs the result of LookupRows().", line); return null; }
        const r = rows[n(1) - 1];
        if (!r) this.fail(`Row ${n(1)} doesn't exist (there are ${rows.length}).`, line);
        return r ?? null;
      }
      case "field": {
        const r = a[0];
        if (!r || !isRow(r)) { this.fail("Field() needs a row from Row().", line); return ""; }
        const v = pick(r.__row, s(1));
        if (v === undefined) this.fail(`The row has no column "${s(1)}".`, line);
        return v ?? "";
      }
    }
    if (PLATFORM_ONLY.has(fn)) this.warn(`${name}() needs Marketing Cloud itself, so the preview leaves it empty.`, line);
    else this.fail(`${name}() isn't supported in the preview yet.`, line);
    return "";
  }

  eval(e: Expr | undefined): Value {
    if (!e) return "";
    switch (e.k) {
      case "lit": return e.v;
      case "var": return this.vars.get(e.name) ?? "";
      case "attr": return this.attr(e.name, 0);
      case "not": return !truthy(this.eval(e.a));
      case "call": return this.call(e.name, e.args, e.line);
      case "bin":
        if (e.op === "and") return truthy(this.eval(e.a)) && truthy(this.eval(e.b));
        if (e.op === "or") return truthy(this.eval(e.a)) || truthy(this.eval(e.b));
        return compare(e.op, this.eval(e.a), this.eval(e.b));
    }
  }

  run(body: Stmt[]) {
    for (const st of body) {
      if (++this.steps > 50_000) { this.fail("Stopped: the script ran too long (check FOR loops).", 0); return; }
      switch (st.s) {
        case "text": this.out += st.text; break;
        case "attr": this.out += this.attr(st.name, st.line); break;
        case "out": this.out += str(this.eval(st.e)); break;
        case "set": this.vars.set(st.name, this.eval(st.e)); break;
        case "call": this.eval(st.e); break;
        case "if": {
          for (const b of st.branches) if (b.cond === null || truthy(this.eval(b.cond))) { this.run(b.body); break; }
          break;
        }
        case "for": {
          const from = Math.trunc(num(this.eval(st.from))), to = Math.trunc(num(this.eval(st.to)));
          if (Math.abs(to - from) > 1000) { this.fail("FOR loops are limited to 1,000 steps in the preview.", st.line); break; }
          for (let i = from; st.down ? i >= to : i <= to; i += st.down ? -1 : 1) { this.vars.set(st.name, i); this.run(st.body); }
          break;
        }
      }
    }
  }
}

export function hasAmpscript(source: string) {
  return /%%\[|%%=/.test(source);
}

/** Runs the AMPscript in an email against one row of test data. */
export function renderAmpscript(source: string, ctx: AmpContext): AmpResult {
  const issues: AmpIssue[] = [];
  // One token stream for the whole email, so IF and FOR can span HTML between blocks.
  const toks: Tok[] = [];
  const inline = new Map<Seg, Stmt>();
  for (const g of segment(source)) {
    if (g.kind === "block") toks.push(...tokenize(g.code, g.line, issues));
    else {
      if (g.kind === "inline") {
        const p = new Parser(tokenize(g.code, g.line, issues), issues);
        inline.set(g, { s: "out", e: p.expr(), line: g.line });
        if (p.i < p.toks.length) issues.push({ message: "Inline output %%= =%% can hold only one expression.", line: g.line, severity: "error" });
      }
      toks.push({ t: "seg", seg: g, line: g.line });
    }
  }
  const program = new InlineAwareParser(toks, issues, inline).statements([]);
  const runner = new Runner(ctx, issues);
  runner.run(program);
  return {
    html: runner.out,
    issues: issues.sort((a, b) => a.line - b.line),
    attributes: [...runner.attributes],
    missing: [...runner.missing],
    hasAmpscript: hasAmpscript(source),
  };
}

class InlineAwareParser extends Parser {
  constructor(toks: Tok[], issues: AmpIssue[], private inline: Map<Seg, Stmt>) {
    super(toks, issues);
  }
  statement(): Stmt | null {
    const t = this.peek();
    if (t?.t === "seg" && t.seg.kind === "inline") {
      this.i++;
      return this.inline.get(t.seg) ?? null;
    }
    return super.statement();
  }
}

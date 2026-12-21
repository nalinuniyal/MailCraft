"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import type { DataTable } from "@/lib/personalize/ampscript";
import type { Json } from "@/lib/types/database";
import type { ActionResult } from "./projects";

export interface DataSet extends DataTable { id: string; updatedAt: string }

const UPGRADE = "Your database needs the latest update. In Supabase, run supabase/upgrade.sql in the SQL Editor, then try again.";
const dbErr = (m: string) => (/data_sets|schema cache/.test(m) ? UPGRADE : m);

const Input = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Give the table a name.").max(80),
  columns: z.array(z.string().trim().min(1).max(100)).min(1, "Add at least one column.").max(60, "Up to 60 columns."),
  rows: z.array(z.record(z.string(), z.string().max(10_000))).max(2000, "Up to 2,000 rows per table."),
});

function toDataSet(r: { id: string; name: string; columns: Json; rows: Json; updated_at: string }): DataSet {
  return { id: r.id, name: r.name, columns: (r.columns as string[]) ?? [], rows: (r.rows as Record<string, string>[]) ?? [], updatedAt: r.updated_at };
}

export async function listDataSets(): Promise<ActionResult<{ sets: DataSet[] }>> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("data_sets").select("id, name, columns, rows, updated_at").order("updated_at", { ascending: false }).limit(50);
  if (error) return { ok: false, error: dbErr(error.message) };
  return { ok: true, data: { sets: (data ?? []).map(toDataSet) } };
}

export async function saveDataSet(input: z.input<typeof Input>): Promise<ActionResult<{ set: DataSet }>> {
  await requireUser();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const { id, name, columns } = parsed.data;
  const lower = columns.map((c) => c.toLowerCase());
  if (new Set(lower).size !== lower.length) return { ok: false, error: "Column names must be different from each other." };
  // Keep only known columns, as strings.
  const rows = parsed.data.rows.map((r) => Object.fromEntries(columns.map((c) => [c, String(r[c] ?? "")])));
  if (JSON.stringify(rows).length > 2_000_000) return { ok: false, error: "This table is too large (over 2 MB). Keep a sample of the rows you want to test." };
  const supabase = await createClient();
  const payload = { name, columns: columns as unknown as Json, rows: rows as unknown as Json };
  const q = id ? supabase.from("data_sets").update(payload).eq("id", id) : supabase.from("data_sets").insert(payload);
  const { data, error } = await q.select("id, name, columns, rows, updated_at").single();
  if (error || !data) return { ok: false, error: dbErr(error?.message ?? "Could not save the table.") };
  revalidatePath("/personalize");
  return { ok: true, data: { set: toDataSet(data) } };
}

export async function deleteDataSet(id: string): Promise<ActionResult> {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Table not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("data_sets").delete().eq("id", id);
  if (error) return { ok: false, error: dbErr(error.message) };
  revalidatePath("/personalize");
  return { ok: true, data: undefined };
}

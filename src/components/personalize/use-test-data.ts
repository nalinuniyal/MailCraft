"use client";
import * as React from "react";
import { listDataSets, type DataSet } from "@/lib/actions/data-sets";
import { SAMPLE_TABLE } from "@/lib/personalize/render";
import type { DataTable } from "@/lib/personalize/ampscript";

const KEY = "sendable.testData";
export const SAMPLE_ID = "sample";

export type TestTable = DataTable & { id: string };

/** The person's test data tables plus the built-in sample, and which table/row is selected (remembered in this browser). */
export function useTestData() {
  const [sets, setSets] = React.useState<DataSet[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [sel, setSel] = React.useState<{ id: string; row: number }>({ id: SAMPLE_ID, row: 0 });

  const reload = React.useCallback(async () => {
    const r = await listDataSets();
    setLoading(false);
    if (r.ok) { setSets(r.data.sets); setError(null); } else setError(r.error);
  }, []);

  React.useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only selection, read after hydration
      if (saved && typeof saved.id === "string") setSel({ id: saved.id, row: Number(saved.row) || 0 });
    } catch { /* ignore */ }
    void reload();
  }, [reload]);

  const tables: TestTable[] = React.useMemo(() => [{ ...SAMPLE_TABLE, id: SAMPLE_ID }, ...sets], [sets]);
  const table = tables.find((t) => t.id === sel.id) ?? tables[0];
  const rowIndex = Math.min(Math.max(0, sel.row), Math.max(0, table.rows.length - 1));
  const row = table.rows[rowIndex] ?? {};

  const select = React.useCallback((id: string, rowIdx = 0) => {
    const next = { id, row: rowIdx };
    setSel(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  return { tables, table, row, rowIndex, select, reload, loading, error, sets, setSets };
}

/** A short label for a row: a name or email if there is one. */
export function rowLabel(row: Record<string, string>, index: number) {
  const get = (...keys: string[]) => keys.map((k) => Object.entries(row).find(([c]) => c.toLowerCase() === k)?.[1]).find((v) => v && v.trim());
  const name = [get("firstname", "first_name", "fname"), get("lastname", "last_name", "lname")].filter(Boolean).join(" ");
  return name || get("emailaddress", "email", "emailaddr") || `Row ${index + 1}`;
}

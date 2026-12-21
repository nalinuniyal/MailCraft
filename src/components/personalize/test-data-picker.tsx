"use client";
import { ChevronLeft, ChevronRight, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rowLabel, type TestTable } from "./use-test-data";

/** Choose a test data table and step through its rows. */
export function TestDataPicker({ tables, table, rowIndex, onSelect, compact }: { tables: TestTable[]; table: TestTable; rowIndex: number; onSelect: (id: string, row?: number) => void; compact?: boolean }) {
  const count = table.rows.length;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="test-data-picker">
      <Database className="text-muted-foreground size-4 shrink-0" aria-hidden />
      <Select value={table.id} onValueChange={(id) => onSelect(id, 0)}>
        <SelectTrigger size="sm" className={compact ? "w-40" : "w-52"} aria-label="Test data table"><SelectValue /></SelectTrigger>
        <SelectContent>
          {tables.map((t) => <SelectItem key={t.id} value={t.id}>{t.name} ({t.rows.length})</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="icon-sm" variant="ghost" aria-label="Previous row" disabled={rowIndex <= 0} onClick={() => onSelect(table.id, rowIndex - 1)}><ChevronLeft /></Button>
      <span className="text-muted-foreground min-w-0 truncate text-xs tabular-nums" data-testid="test-data-row">
        {count ? <>{rowIndex + 1}/{count} · <span className="text-foreground">{rowLabel(table.rows[rowIndex] ?? {}, rowIndex)}</span></> : "No rows"}
      </span>
      <Button size="icon-sm" variant="ghost" aria-label="Next row" disabled={rowIndex >= count - 1} onClick={() => onSelect(table.id, rowIndex + 1)}><ChevronRight /></Button>
    </div>
  );
}

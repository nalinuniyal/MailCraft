"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronLeft, Undo2, Redo2, Save, Loader2, Monitor, Smartphone, Pencil, Code2, LayoutGrid, GripVertical, ArrowUp, ArrowDown, Copy, Trash2, Plus,
  Image as ImageIcon, Type, Heading1, MousePointerClick, Minus, MoveVertical, Columns3, ShoppingBag, Share2, FileCode2, PanelTop, Megaphone, Settings2, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PreviewFrame } from "@/components/preview/email-preview";
import { BlockInspector, SettingsInspector } from "./inspector";
import { TipsList, BUILDER_TIP_AREAS } from "@/components/tips/tips-list";
import { BLOCK_META, DESIGN_PRESETS, cloneBlock, createBlock } from "@/lib/builder/blocks";
import { renderBlock, renderDesign } from "@/lib/builder/render";
import { buildPreviewDocument } from "@/lib/rendering/preview";
import { saveDesign } from "@/lib/actions/builder";
import { sanitizeEmailHtml } from "@/lib/email/sanitize";
import type { Block, BlockType, Design } from "@/lib/builder/types";
import { cn } from "@/lib/utils";
import { useShortcut } from "@/lib/platform";

const ICONS: Record<BlockType, React.ComponentType<{ className?: string }>> = {
  logo: PanelTop, heading: Heading1, text: Type, button: MousePointerClick, image: ImageIcon, divider: Minus, spacer: MoveVertical,
  hero: Megaphone, columns: Columns3, product: ShoppingBag, social: Share2, footer: PanelTop, html: FileCode2,
};
const DRAG_NEW = "application/x-sendable-new";
const DRAG_MOVE = "application/x-sendable-move";

function useHistory(initial: Design) {
  const [state, setState] = React.useState({ past: [] as Design[], present: initial, future: [] as Design[] });
  const lastPush = React.useRef(0);
  const set = React.useCallback((next: Design | ((d: Design) => Design), opts: { coalesce?: boolean } = {}) => {
    setState((s) => {
      const value = typeof next === "function" ? next(s.present) : next;
      if (value === s.present) return s;
      const now = Date.now();
      // Typing in one field keeps a single undo step.
      const merge = opts.coalesce && now - lastPush.current < 800;
      lastPush.current = now;
      return { past: merge ? s.past : [...s.past.slice(-60), s.present], present: value, future: [] };
    });
  }, []);
  const undo = React.useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past.at(-1)!, future: [s.present, ...s.future] } : s)), []);
  const redo = React.useCallback(() => setState((s) => (s.future.length ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s)), []);
  return { design: state.present, set, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

export function EmailBuilder({ project, initialDesign, hadCodeOnly }: { project: { id: string; name: string }; initialDesign: Design; hadCodeOnly: boolean }) {
  const router = useRouter();
  const { design, set, undo, redo, canUndo, canRedo } = useHistory(initialDesign);
  const key = useShortcut();
  const [selected, setSelected] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<"edit" | "desktop" | "mobile">("edit");
  const [saving, setSaving] = React.useState(false);
  const [savedDesign, setSavedDesign] = React.useState(hadCodeOnly ? null : initialDesign);
  const [dropIndex, setDropIndex] = React.useState<number | null>(null);
  const dirty = savedDesign !== design;
  const selectedBlock = design.blocks.find((b) => b.id === selected) ?? null;

  const insertAt = React.useCallback((index: number, block: Block) => {
    set((d) => ({ ...d, blocks: [...d.blocks.slice(0, index), block, ...d.blocks.slice(index)] }));
    setSelected(block.id);
  }, [set]);

  /** Click to add: below the selected block, or at the end. */
  const addBlock = (type: BlockType) => {
    const idx = selected ? design.blocks.findIndex((b) => b.id === selected) + 1 : design.blocks.length;
    insertAt(idx, createBlock(type));
  };
  const updateBlock = (b: Block) => set((d) => ({ ...d, blocks: d.blocks.map((x) => (x.id === b.id ? b : x)) }), { coalesce: true });
  const removeBlock = React.useCallback((id: string) => {
    set((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id) }));
    setSelected(null);
  }, [set]);
  const duplicateBlock = (id: string) => {
    const i = design.blocks.findIndex((b) => b.id === id);
    if (i >= 0) insertAt(i + 1, cloneBlock(design.blocks[i]));
  };
  const moveBlock = (from: number, to: number) => {
    if (to < 0 || to > design.blocks.length) return;
    set((d) => {
      const blocks = [...d.blocks];
      const [b] = blocks.splice(from, 1);
      blocks.splice(to > from ? to - 1 : to, 0, b);
      return { ...d, blocks };
    });
  };

  const save = React.useCallback(async () => {
    setSaving(true);
    const r = await saveDesign({ id: project.id, design });
    setSaving(false);
    if (r.ok) {
      setSavedDesign(design);
      toast.success(`Saved${r.data.versionNumber ? ` as version ${r.data.versionNumber}` : ""}`);
      router.refresh();
    } else toast.error(r.error);
  }, [design, project.id, router]);

  // Keyboard: ⌘S/Ctrl+S save, ⌘Z / ⇧⌘Z (Ctrl+Z / Ctrl+Y) undo/redo, Delete removes the selected block (not while typing).
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.closest("input, textarea, [contenteditable]") !== null);
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); void save(); }
      else if (!typing && mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (!typing && e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
      else if (!typing && (e.key === "Delete" || e.key === "Backspace") && selected) { e.preventDefault(); removeBlock(selected); }
      else if (!typing && e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, undo, redo, selected, removeBlock]);

  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const onCanvasDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes(DRAG_NEW) && !e.dataTransfer.types.includes(DRAG_MOVE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = e.dataTransfer.types.includes(DRAG_MOVE) ? "move" : "copy";
    const rows = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("[data-block-row]")];
    let idx = rows.length;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) { idx = i; break; }
    }
    setDropIndex(idx);
  };
  const onCanvasDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const idx = dropIndex ?? design.blocks.length;
    setDropIndex(null);
    const type = e.dataTransfer.getData(DRAG_NEW) as BlockType;
    const moveId = e.dataTransfer.getData(DRAG_MOVE);
    if (type && BLOCK_META.some((m) => m.type === type)) insertAt(idx, createBlock(type));
    else if (moveId) {
      const from = design.blocks.findIndex((b) => b.id === moveId);
      if (from >= 0) moveBlock(from, idx);
    }
  };

  const tipsHtml = React.useMemo(() => (selected ? "" : renderDesign(design, { title: project.name })), [selected, design, project.name]);
  const previewDoc = React.useMemo(() => (mode === "edit" ? "" : buildPreviewDocument(renderDesign(design, { title: project.name }), { client: "none", dark: false, blockRemoteImages: false }).doc), [mode, design, project.name]);
  const groups = ["Content", "Layout", "Commerce", "Advanced"] as const;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5 md:px-3">
        <Button asChild variant="ghost" size="icon-sm" aria-label="Back to emails"><Link href="/projects"><ChevronLeft /></Link></Button>
        <span className="truncate text-sm font-semibold">{project.name}</span>
        <Badge variant="outline" className="ml-1">Visual builder</Badge>
        <span className={cn("ml-2 hidden text-xs sm:inline", dirty ? "text-amber-600" : "text-muted-foreground")} data-testid="builder-status">{dirty ? "Unsaved changes" : "All changes saved"}</span>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <Button size="icon-sm" variant="ghost" onClick={undo} disabled={!canUndo} aria-label="Undo" title={`Undo (${key("undo")})`}><Undo2 /></Button>
          <Button size="icon-sm" variant="ghost" onClick={redo} disabled={!canRedo} aria-label="Redo" title={`Redo (${key("redo")})`}><Redo2 /></Button>
          <div className="bg-muted mx-1 inline-flex rounded-lg p-0.5" role="radiogroup" aria-label="View">
            {([["edit", Pencil, "Edit"], ["desktop", Monitor, "Desktop"], ["mobile", Smartphone, "Phone"]] as const).map(([m, Icon, label]) => (
              <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cn("flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}><Icon className="size-3.5" /> {label}</button>
            ))}
          </div>
          <Button size="sm" variant="ghost" asChild><Link href={`/studio/${project.id}`}><Code2 /> <span className="hidden lg:inline">Code</span></Link></Button>
          <Button size="sm" variant="outline" asChild><Link href={`/test/${project.id}`}><LayoutGrid /> Test</Link></Button>
          <Button size="sm" onClick={save} disabled={saving || !dirty} title={`Save (${key("save")})`} data-testid="builder-save">{saving ? <Loader2 className="animate-spin" /> : <Save />} Save</Button>
        </div>
      </div>
      {hadCodeOnly && !savedDesign && (
        <p className="border-b bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">This email was written in code. Saving here replaces its HTML with the design below. The current HTML stays in version history.</p>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[220px_1fr_300px] max-lg:grid-cols-[180px_1fr]">
        {/* Palette */}
        <aside className="min-h-0 overflow-y-auto border-r p-3" aria-label="Blocks">
          <p className="text-muted-foreground mb-2 text-[11px]">Drag a block onto the email, or click to add it below the selected block.</p>
          {groups.map((g) => (
            <div key={g} className="mb-3">
              <p className="text-muted-foreground mb-1.5 text-[11px] font-semibold tracking-wide uppercase">{g}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {BLOCK_META.filter((m) => m.group === g).map((m) => {
                  const Icon = ICONS[m.type];
                  return (
                    <button key={m.type} type="button" draggable data-testid={`palette-${m.type}`}
                      onDragStart={(e) => { e.dataTransfer.setData(DRAG_NEW, m.type); e.dataTransfer.effectAllowed = "copy"; }}
                      onDragEnd={() => setDropIndex(null)}
                      onClick={() => addBlock(m.type)} title={m.description}
                      className="bg-card hover:border-primary/60 hover:bg-primary/5 flex cursor-grab flex-col items-center gap-1 rounded-lg border px-1 py-2.5 text-[11px] font-medium transition active:cursor-grabbing">
                      <Icon className="text-primary size-4" /> {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Canvas */}
        <main className="bg-muted/40 min-h-0 overflow-y-auto" onClick={() => setSelected(null)}>
          {mode !== "edit" ? (
            <div className="flex justify-center p-6"><PreviewFrame doc={previewDoc} width={mode === "mobile" ? 390 : "100%"} title="Builder preview" className={cn("min-h-[80vh] rounded-lg shadow", mode === "desktop" && "max-w-[900px]")} /></div>
          ) : (
            <div className="px-4 py-6" style={{ backgroundColor: design.settings.backgroundColor }}>
              <div className="mx-auto shadow-sm" style={{ maxWidth: design.settings.width, backgroundColor: design.settings.contentColor }}
                onDragOver={onCanvasDragOver} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropIndex(null); }} onDrop={onCanvasDrop} data-testid="builder-canvas">
                {design.blocks.length === 0 ? (
                  <EmptyCanvas dropping={dropIndex !== null} onPreset={(id) => { const p = DESIGN_PRESETS.find((x) => x.id === id)!; set(p.build()); }} />
                ) : (
                  design.blocks.map((b, i) => (
                    <React.Fragment key={b.id}>
                      {dropIndex === i && <DropLine />}
                      <CanvasBlock block={b} index={i} count={design.blocks.length} design={design} selected={selected === b.id}
                        onSelect={() => setSelected(b.id)} onMove={(to) => moveBlock(i, to)} onDuplicate={() => duplicateBlock(b.id)} onDelete={() => removeBlock(b.id)} />
                    </React.Fragment>
                  ))
                )}
                {dropIndex === design.blocks.length && design.blocks.length > 0 && <DropLine />}
              </div>
              {design.blocks.length > 0 && (
                <div className="mx-auto mt-3 flex justify-center" style={{ maxWidth: design.settings.width }}>
                  <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setSelected(null); addBlock("text"); }}><Plus /> Add text block</Button>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Inspector */}
        <aside className="min-h-0 overflow-y-auto border-l max-lg:hidden" aria-label="Properties">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold">{selectedBlock ? <><Pencil className="size-4" /> Edit block</> : <><Settings2 className="size-4" /> Email settings</>}</h2>
            {selectedBlock && <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>Done</Button>}
          </div>
          {selectedBlock ? <BlockInspector key={selectedBlock.id} block={selectedBlock} onChange={updateBlock} /> : <SettingsInspector settings={design.settings} onChange={(s) => set((d) => ({ ...d, settings: s }), { coalesce: true })} />}
          {!selectedBlock && <BuilderTips html={tipsHtml} />}
        </aside>
      </div>
    </div>
  );
}

function DropLine() {
  return <div className="bg-primary pointer-events-none relative z-10 mx-2 h-1 rounded-full" aria-hidden />;
}

function EmptyCanvas({ dropping, onPreset }: { dropping: boolean; onPreset: (id: string) => void }) {
  return (
    <div className={cn("m-4 rounded-xl border-2 border-dashed p-8 text-center", dropping ? "border-primary bg-primary/5" : "border-muted-foreground/30")}>
      <Sparkles className="text-primary mx-auto size-6" />
      <p className="mt-2 font-semibold text-slate-900">Drop your first block here</p>
      <p className="mt-1 text-sm text-slate-500">or start from a layout:</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {DESIGN_PRESETS.slice(1).map((p) => (
          <button key={p.id} type="button" onClick={(e) => { e.stopPropagation(); onPreset(p.id); }} className="rounded-lg border bg-white px-3 py-2 text-left text-sm text-slate-800 shadow-xs hover:border-indigo-400">
            <span className="block font-medium">{p.name}</span><span className="text-xs text-slate-500">{p.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function CanvasBlock({ block, index, count, design, selected, onSelect, onMove, onDuplicate, onDelete }: {
  block: Block; index: number; count: number; design: Design; selected: boolean; onSelect: () => void; onMove: (to: number) => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const html = React.useMemo(() => (block.type === "html" ? "" : renderBlock(block, design.settings)), [block, design.settings]);
  const customDoc = React.useMemo(() => (block.type === "html" ? sanitizeEmailHtml(`<div style="font-family:${design.settings.fontFamily}">${renderBlock(block, design.settings)}</div>`).html : ""), [block, design.settings]);
  const meta = BLOCK_META.find((m) => m.type === block.type)!;
  return (
    <div data-block-row className={cn("group relative outline-offset-[-2px]", selected ? "outline-primary outline-2 outline" : "hover:outline-primary/50 hover:outline-1 hover:outline-dashed")}
      onClick={(e) => { e.stopPropagation(); onSelect(); }} data-testid="builder-block" data-type={block.type}>
      {/* Links in the canvas must not navigate away. */}
      {block.type === "html" ? (
        <iframe title="Custom HTML block" sandbox="" srcDoc={customDoc} className="pointer-events-none block h-32 w-full border-0" />
      ) : (
        <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest("a")) e.preventDefault(); }} dangerouslySetInnerHTML={{ __html: html }} />
      )}
      <div className={cn("absolute -top-3 right-2 z-20 items-center gap-0.5 rounded-md border bg-white p-0.5 text-slate-700 shadow-sm", selected ? "flex" : "hidden group-hover:flex")}>
        <span draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG_MOVE, block.id); e.dataTransfer.effectAllowed = "move"; }} className="flex cursor-grab items-center px-1 active:cursor-grabbing" title="Drag to move" aria-label="Drag to move"><GripVertical className="size-3.5" /></span>
        <span className="px-1 text-[10px] font-semibold uppercase">{meta.label}</span>
        <IconBtn label="Move up" disabled={index === 0} onClick={() => onMove(index - 1)}><ArrowUp /></IconBtn>
        <IconBtn label="Move down" disabled={index === count - 1} onClick={() => onMove(index + 2)}><ArrowDown /></IconBtn>
        <IconBtn label="Duplicate" onClick={onDuplicate}><Copy /></IconBtn>
        <IconBtn label="Delete" onClick={onDelete} danger><Trash2 /></IconBtn>
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cn("rounded p-1 hover:bg-slate-100 disabled:opacity-30 [&_svg]:size-3.5", danger && "text-red-600 hover:bg-red-50")}>{children}</button>
  );
}

function BuilderTips({ html }: { html: string }) {
  return (
    <details className="border-t px-4 py-3" open>
      <summary className="cursor-pointer text-sm font-semibold">Design tips</summary>
      <TipsList html={html} areas={BUILDER_TIP_AREAS} limit={4} className="mt-2" />
    </details>
  );
}

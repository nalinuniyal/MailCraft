"use client";
import * as React from "react";
import { Copy, Download, Loader2, Wand2, Minimize2, FileText, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { inlineCss, minifyHtml, toPlainText } from "@/lib/tools/transform";
import { saveProject } from "@/lib/actions/projects";
import { byteLength, cn, formatBytes } from "@/lib/utils";

type Tool = "inline" | "minify" | "text";
const TOOLS: { id: Tool; label: string; icon: React.ComponentType<{ className?: string }>; help: string }[] = [
  { id: "inline", label: "Inline CSS", icon: Wand2, help: "Moves <style> rules into style attributes, which clients that strip <style> (some Gmail and Outlook views) still read. Media queries stay in <style>." },
  { id: "minify", label: "Minify", icon: Minimize2, help: "Removes comments and extra whitespace. Outlook conditional comments are kept. Helps you stay under Gmail's ~102 KB clipping limit." },
  { id: "text", label: "Plain-text version", icon: FileText, help: "A text/plain part for multipart sends. Some spam filters penalise HTML-only mail." },
];

export function CodeTools({ projectId, html, onApplied }: { projectId: string; html: string; onApplied: (html: string) => void }) {
  const [tool, setTool] = React.useState<Tool>("inline");
  const [busy, setBusy] = React.useState(false);
  const { output, error } = React.useMemo(() => {
    try {
      return { output: tool === "inline" ? inlineCss(html) : tool === "minify" ? minifyHtml(html) : toPlainText(html), error: null };
    } catch (e) {
      return { output: "", error: (e as Error).message };
    }
  }, [tool, html]);

  const meta = TOOLS.find((t) => t.id === tool)!;
  const copy = async () => {
    await navigator.clipboard.writeText(output);
    toast.success("Copied");
  };
  const download = () => {
    const blob = new Blob([output], { type: tool === "text" ? "text/plain" : "text/html" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = tool === "text" ? "email.txt" : `email-${tool}.html`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const apply = async () => {
    setBusy(true);
    const r = await saveProject({ id: projectId, html: output, message: tool === "inline" ? "Inlined CSS" : "Minified HTML" });
    setBusy(false);
    if (r.ok) {
      onApplied(output);
      toast.success(`Saved as version ${r.data.versionNumber ?? ""}`.trim());
    } else toast.error(r.error);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TOOLS.map((t) => (
          <Button key={t.id} size="sm" variant={tool === t.id ? "default" : "outline"} onClick={() => setTool(t.id)}>
            <t.icon /> {t.label}
          </Button>
        ))}
      </div>
      <p className="text-muted-foreground text-sm">{meta.help}</p>
      {error && <p className="text-destructive text-sm">Could not transform this HTML: {error}</p>}
      <div className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
        <span>Original {formatBytes(byteLength(html))}</span>
        <span>→</span>
        <span className={cn(byteLength(output) < byteLength(html) && "font-medium text-emerald-600")}>Result {formatBytes(byteLength(output))}</span>
      </div>
      <Textarea value={output} readOnly className="h-[420px] font-mono text-xs" aria-label={`${meta.label} output`} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={copy} disabled={!output}><Copy /> Copy</Button>
        <Button size="sm" variant="outline" onClick={download} disabled={!output}><Download /> Download</Button>
        {tool !== "text" && <Button size="sm" onClick={apply} disabled={!output || busy || output === html}>{busy ? <Loader2 className="animate-spin" /> : <Save />} Save as new version</Button>}
      </div>
    </div>
  );
}

"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Code2, FileImage, Link2, LayoutPanelTop, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createProject } from "@/lib/actions/projects";
import { createDesignedEmail } from "@/lib/actions/builder";
import { DESIGN_ACCEPT, readDesignFile, type DesignFile } from "@/lib/design-file";
import { cn } from "@/lib/utils";

type Output = "html" | "blocks";

/**
 * "From a design": upload an image/PDF export (or paste a Figma link) and AI
 * turns it into an email, as HTML code or editable blocks. HTML and .eml files
 * are imported as they are.
 */
export function DesignImport({ name, onDone, onCancel }: { name: string; onDone: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [file, setFile] = React.useState<DesignFile | null>(null);
  const [reading, setReading] = React.useState(false);
  const [linkUrl, setLinkUrl] = React.useState("");
  const [figmaNeedsToken, setFigmaNeedsToken] = React.useState(false);
  const [output, setOutput] = React.useState<Output>("html");
  const [notes, setNotes] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [stage, setStage] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function accept(f: File) {
    setReading(true);
    const r = await readDesignFile(f);
    setReading(false);
    if (!r.ok) return void toast.error(r.error);
    setFile(r.file);
  }

  async function loadLink() {
    setReading(true);
    setFigmaNeedsToken(false);
    try {
      const res = await fetch("/api/design/link", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: linkUrl.trim() }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (json.code === "figma_not_connected") setFigmaNeedsToken(true);
        return void toast.error(json.error ?? `Couldn't load the link (${res.status})`);
      }
      // Decode by hand: the app's security policy doesn't allow fetch() on data: URLs.
      const m = /^data:([^;]+);base64,(.*)$/.exec(String(json.dataUrl ?? ""));
      if (!m) return void toast.error("The link didn't return a readable file.");
      const bin = atob(m[2]);
      const blob = new Blob([Uint8Array.from(bin, (c) => c.charCodeAt(0))], { type: m[1] });
      const ext = blob.type === "application/pdf" ? "pdf" : blob.type === "image/svg+xml" ? "svg" : blob.type.split("/")[1] || "png";
      const r = await readDesignFile(new File([blob], `${json.name || "Linked design"}.${ext}`, { type: blob.type }));
      if (!r.ok) return void toast.error(r.error);
      setFile(r.file);
      if (json.note) toast.message(json.note);
    } finally {
      setReading(false);
    }
  }

  async function create() {
    if (!file) return void toast.error("Upload a design or load a Figma frame first.");
    setPending(true);
    try {
      if (file.kind === "html") {
        setStage("Creating the email…");
        const res = await createProject({ name: name.trim() || file.name, html: file.html, source: "upload" });
        if (!res.ok) return void toast.error(res.error);
        toast.success("Email imported");
        onDone();
        return router.push(`/studio/${res.data.id}`);
      }
      setStage("Reading the design… this can take up to a minute");
      const res = await fetch("/api/ai/import-design", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ images: file.slices, output, notes: notes.trim() || undefined }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return void toast.error(json.error ?? `Import failed (${res.status})`);
      setStage("Creating the email…");
      const emailName = name.trim() || json.name || file.name;
      if (json.output === "blocks") {
        const created = await createDesignedEmail({ name: emailName, design: json.design, subject: json.subject, description: `Imported from ${file.name}` });
        if (!created.ok) return void toast.error(created.error);
        toast.success("Design imported. Swap in your real images and links before sending.");
        onDone();
        return router.push(`/builder/${created.data.id}`);
      }
      const created = await createProject({ name: emailName, html: json.html, source: "upload", description: `Imported from ${file.name}` });
      if (!created.ok) return void toast.error(created.error);
      toast.success(json.simplified ? "Email code ready, built from a simpler layout because the AI was busy. Swap in your real images and links." : "Email code ready. Swap in your real images and links, then check the Issues and Tips tabs.");
      onDone();
      router.push(`/studio/${created.data.id}`);
    } finally {
      setPending(false);
      setStage("");
    }
  }

  return (
    <div className="space-y-3" data-testid="design-import">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) void accept(f); }}
        className={cn("flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-4 transition-colors", dragging ? "border-primary bg-primary/5" : "hover:bg-muted/50")}
      >
        {reading ? <Loader2 className="text-muted-foreground size-6 shrink-0 animate-spin" /> : file?.kind === "images" ? (
          // eslint-disable-next-line @next/next/no-img-element -- local data URL preview
          <img src={file.slices[0]} alt="" className="h-16 w-12 shrink-0 rounded border object-cover object-top" />
        ) : file ? <Code2 className="text-primary size-6 shrink-0" /> : <Upload className="text-muted-foreground size-6 shrink-0" />}
        <div className="min-w-0 text-sm">
          {file ? (
            <>
              <p className="truncate font-medium">{file.name}</p>
              <p className="text-muted-foreground text-xs">{file.kind === "html" ? "HTML email, imported as code (no AI needed)" : `${file.width}×${file.height}px design · ${file.slices.length} part${file.slices.length > 1 ? "s" : ""} · click to replace`}</p>
            </>
          ) : (
            <>
              <p className="font-medium">Drop a design file or click to browse</p>
              <p className="text-muted-foreground text-xs">A design export from Figma, Adobe XD, Sketch, Canva or Photoshop (PNG, JPG, WebP, SVG or PDF), or an HTML/.eml email · up to 25 MB</p>
            </>
          )}
        </div>
        <input ref={inputRef} type="file" accept={DESIGN_ACCEPT} className="hidden" data-testid="design-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void accept(f); e.target.value = ""; }} />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="figma-url" className="flex items-center gap-1.5"><Link2 className="size-3.5" /> Or paste a design link</Label>
        <div className="flex gap-2">
          <Input id="figma-url" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="Figma, Adobe XD, Google Drive, Dropbox, or an image/PDF link" className="min-w-0" />
          <Button type="button" variant="outline" disabled={reading || !linkUrl.trim()} onClick={() => void loadLink()} data-testid="design-link-load">Load</Button>
        </div>
        <p className="text-muted-foreground text-xs">
          Figma: right-click the email frame → Copy link to selection (needs a token in Settings, one-time).{" "}
          {figmaNeedsToken && <Link href="/settings#figma" className="text-primary font-medium hover:underline">Connect Figma in Settings. </Link>}
          Other links must be public. Adobe XD only shares a preview image, so for the best result export artboards as PNG or PDF and upload them.
        </p>
      </div>

      {file?.kind === "images" && (
        <>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="What to create">
            {([
              { id: "html", icon: Code2, label: "HTML code", desc: "Closest match to the design. Opens in the code editor." },
              { id: "blocks", icon: LayoutPanelTop, label: "Editable blocks", desc: "Opens in drag & drop. Easier to edit, looser match." },
            ] as const).map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={output === o.id} onClick={() => setOutput(o.id)} className={cn("rounded-lg border p-3 text-left text-sm transition", output === o.id ? "border-primary bg-primary/5" : "hover:bg-muted/50")}>
                <span className="flex items-center gap-1.5 font-medium"><o.icon className="size-4" /> {o.label}</span>
                <span className="text-muted-foreground text-xs">{o.desc}</span>
              </button>
            ))}
          </div>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes, e.g. use our font Inter, buttons link to https://shop.example.com" className="h-16 text-sm" maxLength={2000} />
          <p className="text-muted-foreground flex items-start gap-1.5 text-xs"><FileImage className="mt-0.5 size-3.5 shrink-0" /> AI rebuilds the layout and copies the text. Pictures in the design become placeholders for you to swap, and links point to example.com. Always review before sending.</p>
        </>
      )}

      <div className="flex items-center justify-end gap-2">
        {stage && <span className="text-muted-foreground mr-auto text-xs" role="status">{stage}</span>}
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={() => void create()} disabled={pending || reading || !file} data-testid="design-create">
          {pending && <Loader2 className="animate-spin" />} {file?.kind === "html" ? "Import & open" : "Create email"}
        </Button>
      </div>
    </div>
  );
}

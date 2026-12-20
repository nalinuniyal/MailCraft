"use client";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlignField, ColorField, Field, NumberField, SegmentField, SwitchField, TextField } from "./fields";
import { BLOCK_META, FONT_STACKS } from "@/lib/builder/blocks";
import type { Block, BlockProps, BlockType, DesignSettings } from "@/lib/builder/types";

type Patch<T extends BlockType> = (p: Partial<BlockProps[T]>) => void;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 border-b px-4 py-4 last:border-b-0">
      <h3 className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">{title}</h3>
      {children}
    </section>
  );
}

const IMG_HINT = "Use a public https URL. Upload images to your CDN or email platform first.";

function BlockFields({ block, set }: { block: Block; set: (p: Record<string, unknown>) => void }) {
  switch (block.type) {
    case "logo": {
      const p = block.props; const s = set as Patch<"logo">;
      return (<>
        <TextField label="Image URL" value={p.src} onChange={(v) => s({ src: v })} hint={IMG_HINT} />
        <TextField label="Alt text" value={p.alt} onChange={(v) => s({ alt: v })} />
        <TextField label="Link" value={p.href} onChange={(v) => s({ href: v })} />
        <NumberField label="Width" value={p.width} min={40} max={400} onChange={(v) => s({ width: v })} />
        <AlignField value={p.align} onChange={(v) => s({ align: v })} />
      </>);
    }
    case "heading": {
      const p = block.props; const s = set as Patch<"heading">;
      return (<>
        <TextField label="Text" value={p.text} onChange={(v) => s({ text: v })} multiline rows={2} />
        <SegmentField label="Size" value={p.level} options={[{ value: 1, label: "Large" }, { value: 2, label: "Medium" }, { value: 3, label: "Small" }]} onChange={(v) => s({ level: v })} />
        <AlignField value={p.align} onChange={(v) => s({ align: v })} />
        <ColorField label="Colour" value={p.color} onChange={(v) => s({ color: v })} allowEmpty emptyLabel="Heading colour" />
      </>);
    }
    case "text": {
      const p = block.props; const s = set as Patch<"text">;
      return (<>
        <TextField label="Text" value={p.text} onChange={(v) => s({ text: v })} multiline rows={7} hint="**bold**, *italic*, [link text](https://…). A blank line starts a new paragraph. Merge tags like {{ first_name }} work." />
        <AlignField value={p.align} onChange={(v) => s({ align: v })} />
        <NumberField label="Font size" value={p.fontSize || 16} min={12} max={24} onChange={(v) => s({ fontSize: v })} />
        <ColorField label="Colour" value={p.color} onChange={(v) => s({ color: v })} allowEmpty emptyLabel="Text colour" />
      </>);
    }
    case "button": {
      const p = block.props; const s = set as Patch<"button">;
      return (<>
        <TextField label="Label" value={p.label} onChange={(v) => s({ label: v })} />
        <TextField label="Link" value={p.href} onChange={(v) => s({ href: v })} />
        <AlignField value={p.align} onChange={(v) => s({ align: v })} />
        <SwitchField label="Full width" checked={p.fullWidth} onChange={(v) => s({ fullWidth: v })} />
        <ColorField label="Button colour" value={p.backgroundColor} onChange={(v) => s({ backgroundColor: v })} allowEmpty emptyLabel="Accent colour" />
        <ColorField label="Text colour" value={p.textColor} onChange={(v) => s({ textColor: v })} />
      </>);
    }
    case "image": {
      const p = block.props; const s = set as Patch<"image">;
      return (<>
        <TextField label="Image URL" value={p.src} onChange={(v) => s({ src: v })} hint={IMG_HINT} />
        <TextField label="Alt text" value={p.alt} onChange={(v) => s({ alt: v })} hint="Describe the image for screen readers and for inboxes that block images." />
        <TextField label="Link (optional)" value={p.href} onChange={(v) => s({ href: v })} />
        <NumberField label="Width" value={p.width} min={10} max={100} unit="%" onChange={(v) => s({ width: v })} />
        <AlignField value={p.align} onChange={(v) => s({ align: v })} />
      </>);
    }
    case "divider": {
      const p = block.props; const s = set as Patch<"divider">;
      return (<>
        <ColorField label="Colour" value={p.color} onChange={(v) => s({ color: v })} />
        <NumberField label="Thickness" value={p.thickness} min={1} max={6} onChange={(v) => s({ thickness: v })} />
        <NumberField label="Space around" value={p.padding} min={0} max={48} onChange={(v) => s({ padding: v })} />
      </>);
    }
    case "spacer":
      return <NumberField label="Height" value={block.props.height} min={8} max={120} onChange={(v) => (set as Patch<"spacer">)({ height: v })} />;
    case "hero": {
      const p = block.props; const s = set as Patch<"hero">;
      return (<>
        <TextField label="Image URL (optional)" value={p.image} onChange={(v) => s({ image: v })} hint={IMG_HINT} />
        <TextField label="Image alt text" value={p.alt} onChange={(v) => s({ alt: v })} />
        <TextField label="Title" value={p.title} onChange={(v) => s({ title: v })} />
        <TextField label="Text" value={p.text} onChange={(v) => s({ text: v })} multiline rows={3} />
        <TextField label="Button label (empty hides it)" value={p.buttonLabel} onChange={(v) => s({ buttonLabel: v })} />
        <TextField label="Button link" value={p.buttonUrl} onChange={(v) => s({ buttonUrl: v })} />
        <AlignField value={p.align} onChange={(v) => s({ align: v })} />
        <ColorField label="Background" value={p.backgroundColor} onChange={(v) => s({ backgroundColor: v })} allowEmpty emptyLabel="None" />
        <ColorField label="Text colour" value={p.textColor} onChange={(v) => s({ textColor: v })} allowEmpty />
      </>);
    }
    case "columns": {
      const p = block.props; const s = set as Patch<"columns">;
      const setItem = (i: number, patch: Partial<(typeof p.items)[number]>) => s({ items: p.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) });
      return (<>
        <SegmentField label="Columns" value={p.count} options={[{ value: 2, label: "2" }, { value: 3, label: "3" }]} onChange={(v) => s({ count: v })} />
        <SwitchField label="Stack on phones" checked={p.stackOnMobile} onChange={(v) => s({ stackOnMobile: v })} />
        {p.items.slice(0, p.count).map((it, i) => (
          <div key={i} className="space-y-2.5 rounded-lg border p-3">
            <p className="text-xs font-semibold">Column {i + 1}</p>
            <TextField label="Image URL (optional)" value={it.image} onChange={(v) => setItem(i, { image: v })} />
            <TextField label="Alt text" value={it.alt} onChange={(v) => setItem(i, { alt: v })} />
            <TextField label="Title" value={it.title} onChange={(v) => setItem(i, { title: v })} />
            <TextField label="Text" value={it.text} onChange={(v) => setItem(i, { text: v })} multiline rows={2} />
            <TextField label="Link label" value={it.buttonLabel} onChange={(v) => setItem(i, { buttonLabel: v })} />
            <TextField label="Link" value={it.buttonUrl} onChange={(v) => setItem(i, { buttonUrl: v })} />
          </div>
        ))}
      </>);
    }
    case "product": {
      const p = block.props; const s = set as Patch<"product">;
      return (<>
        <TextField label="Image URL" value={p.image} onChange={(v) => s({ image: v })} hint={IMG_HINT} />
        <TextField label="Alt text" value={p.alt} onChange={(v) => s({ alt: v })} />
        <TextField label="Name" value={p.name} onChange={(v) => s({ name: v })} />
        <TextField label="Price" value={p.price} onChange={(v) => s({ price: v })} />
        <TextField label="Description" value={p.description} onChange={(v) => s({ description: v })} multiline rows={2} />
        <TextField label="Button label" value={p.buttonLabel} onChange={(v) => s({ buttonLabel: v })} />
        <TextField label="Button link" value={p.buttonUrl} onChange={(v) => s({ buttonUrl: v })} />
      </>);
    }
    case "social": {
      const p = block.props; const s = set as Patch<"social">;
      return (<>
        <AlignField value={p.align} onChange={(v) => s({ align: v })} />
        {p.links.map((l, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1 space-y-1.5"><TextField label={`Link ${i + 1} label`} value={l.label} onChange={(v) => s({ links: p.links.map((x, j) => (j === i ? { ...x, label: v } : x)) })} /><TextField label="URL" value={l.url} onChange={(v) => s({ links: p.links.map((x, j) => (j === i ? { ...x, url: v } : x)) })} /></div>
            <Button size="icon-sm" variant="ghost" aria-label="Remove link" onClick={() => s({ links: p.links.filter((_, j) => j !== i) })}><Trash2 /></Button>
          </div>
        ))}
        {p.links.length < 8 && <Button size="sm" variant="outline" onClick={() => s({ links: [...p.links, { label: "Website", url: "https://example.com" }] })}><Plus /> Add link</Button>}
      </>);
    }
    case "footer": {
      const p = block.props; const s = set as Patch<"footer">;
      return (<>
        <TextField label="Company" value={p.company} onChange={(v) => s({ company: v })} />
        <TextField label="Postal address" value={p.address} onChange={(v) => s({ address: v })} hint="Required by anti-spam laws such as CAN-SPAM." />
        <TextField label="Why they get this email" value={p.note} onChange={(v) => s({ note: v })} multiline rows={2} />
        <TextField label="Unsubscribe link" value={p.unsubscribeUrl} onChange={(v) => s({ unsubscribeUrl: v })} hint="Use your platform's merge tag, e.g. {{ unsubscribe_url }}." />
        <TextField label="Preferences link" value={p.preferencesUrl} onChange={(v) => s({ preferencesUrl: v })} />
      </>);
    }
    case "html":
      return <TextField label="HTML" value={block.props.code} onChange={(v) => (set as Patch<"html">)({ code: v })} multiline rows={12} hint="Inserted as is. Use table-based, inline-styled HTML." />;
  }
}

export function BlockInspector({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
  const meta = BLOCK_META.find((m) => m.type === block.type)!;
  const setProps = (p: Record<string, unknown>) => onChange({ ...block, props: { ...block.props, ...p } } as Block);
  return (
    <div>
      <Section title={meta.label}><BlockFields block={block} set={setProps} /></Section>
      <Section title="Spacing and background">
        <NumberField label="Top" value={block.padding.top} min={0} max={80} onChange={(v) => onChange({ ...block, padding: { ...block.padding, top: v } })} />
        <NumberField label="Bottom" value={block.padding.bottom} min={0} max={80} onChange={(v) => onChange({ ...block, padding: { ...block.padding, bottom: v } })} />
        <NumberField label="Sides" value={block.padding.x} min={0} max={64} onChange={(v) => onChange({ ...block, padding: { ...block.padding, x: v } })} />
        <ColorField label="Row background" value={block.backgroundColor} onChange={(v) => onChange({ ...block, backgroundColor: v })} allowEmpty emptyLabel="Transparent" />
        <SwitchField label="Hide on phones" checked={block.hideOnMobile} onChange={(v) => onChange({ ...block, hideOnMobile: v })} />
      </Section>
    </div>
  );
}

export function SettingsInspector({ settings, onChange }: { settings: DesignSettings; onChange: (s: DesignSettings) => void }) {
  const set = (p: Partial<DesignSettings>) => onChange({ ...settings, ...p });
  return (
    <div>
      <Section title="Email">
        <TextField label="Preview text (preheader)" value={settings.preheader} onChange={(v) => set({ preheader: v })} hint="Shown after the subject line in the inbox." />
        <NumberField label="Content width" value={settings.width} min={480} max={800} step={10} onChange={(v) => set({ width: v })} />
        <SwitchField label="Dark mode styles" checked={settings.darkMode} onChange={(v) => set({ darkMode: v })} hint="Adds colours for clients that support prefers-color-scheme." />
      </Section>
      <Section title="Typography">
        <Field label="Font">
          <Select value={settings.fontFamily} onValueChange={(v) => set({ fontFamily: v })}>
            <SelectTrigger className="h-8 w-full text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>{FONT_STACKS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <NumberField label="Body size" value={settings.baseFontSize} min={13} max={20} onChange={(v) => set({ baseFontSize: v })} />
      </Section>
      <Section title="Colours">
        <ColorField label="Accent (buttons)" value={settings.accentColor} onChange={(v) => set({ accentColor: v })} />
        <ColorField label="Links" value={settings.linkColor} onChange={(v) => set({ linkColor: v })} />
        <ColorField label="Headings" value={settings.headingColor} onChange={(v) => set({ headingColor: v })} />
        <ColorField label="Text" value={settings.textColor} onChange={(v) => set({ textColor: v })} />
        <ColorField label="Email background" value={settings.contentColor} onChange={(v) => set({ contentColor: v })} />
        <ColorField label="Page background" value={settings.backgroundColor} onChange={(v) => set({ backgroundColor: v })} />
        <NumberField label="Corner radius" value={settings.radius} min={0} max={24} onChange={(v) => set({ radius: v })} />
      </Section>
    </div>
  );
}

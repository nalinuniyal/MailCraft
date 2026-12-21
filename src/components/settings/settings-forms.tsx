"use client";
import * as React from "react";
import { useTheme } from "next-themes";
import { Camera, Download, KeyRound, Loader2, LogOut, Save, Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { changePassword, exportMyData, savePreferences, saveProfile, saveAccent, saveAvatar } from "@/lib/actions/settings";
import { ACCENTS, setAccentClient, type AccentId } from "@/lib/theme/accents";
import { cn } from "@/lib/utils";
import { initialsFor } from "@/lib/initials";
import { useRouter } from "next/navigation";
import { AUTO_FULLSCREEN_KEY } from "@/components/layout/app-mode";
import { signOut } from "@/lib/actions/auth";
import { downloadText } from "@/lib/download";
import type { PreferencesRow } from "@/lib/types/database";

type Prefs = Pick<PreferencesRow, "theme" | "editor_font_size" | "editor_word_wrap" | "editor_minimap" | "autosave" | "default_viewport">;


export function SettingsForms({ profile, prefs, accent, system }: { profile: ProfileInfo; prefs: Prefs; accent: AccentId; system: { aiEnabled: boolean; aiPerHour: number; linksPerHour: number } }) {
  return (
    <div className="grid gap-5">
      <ProfileCard profile={profile} />
      <AccentCard initial={accent} />
      <PreferencesCard initial={prefs} />
      <DisplayCard />
      <PasswordCard />
      <Card>
        <CardHeader><CardTitle>Workspace limits</CardTitle><CardDescription>Set by this deployment&apos;s environment.</CardDescription></CardHeader>
        <CardContent className="grid gap-2 text-sm">
          <p className="flex items-center justify-between">AI features {system.aiEnabled ? <Badge variant="success">On</Badge> : <Badge variant="outline">Off</Badge>}</p>
          <p className="flex items-center justify-between">AI requests per hour <span className="tabular-nums">{system.aiPerHour}</span></p>
          <p className="flex items-center justify-between">Link checks per hour <span className="tabular-nums">{system.linksPerHour}</span></p>
        </CardContent>
      </Card>
      <DataCard />
    </div>
  );
}

export interface ProfileInfo { email: string; firstName: string; lastName: string; displayName: string; avatarUrl: string | null }

/** Resizes and centre-crops a picked image to a 256px JPEG data URL in the browser. */
async function resizeImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = 256;
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

function ProfileCard({ profile }: { profile: ProfileInfo }) {
  const router = useRouter();
  const fallback = profile.displayName.trim().split(/\s+/);
  const [first, setFirst] = React.useState(profile.firstName || (profile.lastName ? "" : fallback[0] ?? ""));
  const [last, setLast] = React.useState(profile.lastName || (profile.firstName ? "" : fallback.slice(1).join(" ")));
  const [avatar, setAvatar] = React.useState(profile.avatarUrl);
  const [pending, setPending] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const initials = initialsFor({ firstName: first, lastName: last, email: profile.email });
  const dirty = first !== (profile.firstName || (profile.lastName ? "" : fallback[0] ?? "")) || last !== (profile.lastName || (profile.firstName ? "" : fallback.slice(1).join(" ")));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const res = await saveProfile({ first_name: first, last_name: last });
    setPending(false);
    if (res.ok) {
      toast.success("Profile saved");
      router.refresh();
    } else toast.error(res.error);
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif|heic|heif)$/.test(file.type)) return void toast.error("Choose a JPG, PNG or WebP image.");
    if (file.size > 15 * 1024 * 1024) return void toast.error("That image is over 15 MB.");
    setUploading(true);
    try {
      const url = await resizeImage(file);
      const res = await saveAvatar(url);
      if (!res.ok) throw new Error(res.error);
      setAvatar(url);
      toast.success("Photo updated");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't read that image.");
    } finally {
      setUploading(false);
    }
  }

  async function removePhoto() {
    setUploading(true);
    const res = await saveAvatar(null);
    setUploading(false);
    if (!res.ok) return void toast.error(res.error);
    setAvatar(null);
    router.refresh();
  }

  return (
    <Card id="profile" className="scroll-mt-20">
      <CardHeader><CardTitle>Profile</CardTitle><CardDescription>Your photo and name appear in the header. Without a photo, your initials are shown.</CardDescription></CardHeader>
      <CardContent className="grid gap-5">
        <div className="flex items-center gap-4">
          <span className="bg-primary/15 text-primary relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full text-lg font-semibold" data-testid="profile-avatar">
            {/* eslint-disable-next-line @next/next/no-img-element -- small data: URL, nothing to optimise */}
            {avatar ? <img src={avatar} alt="" className="size-full object-cover" /> : initials}
            {uploading && <span className="absolute inset-0 flex items-center justify-center bg-black/40"><Loader2 className="size-5 animate-spin text-white" /></span>}
          </span>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic" className="sr-only" onChange={pick} data-testid="avatar-input" aria-label="Upload a profile photo" />
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}><Camera /> {avatar ? "Change photo" : "Upload photo"}</Button>
            {avatar && <Button type="button" size="sm" variant="ghost" onClick={removePhoto} disabled={uploading}><Trash2 /> Remove</Button>}
          </div>
        </div>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5"><Label htmlFor="s-first">First name</Label><Input id="s-first" value={first} onChange={(e) => setFirst(e.target.value)} maxLength={60} autoComplete="given-name" /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-last">Last name</Label><Input id="s-last" value={last} onChange={(e) => setLast(e.target.value)} maxLength={60} autoComplete="family-name" /></div>
          <div className="grid gap-1.5 sm:col-span-2"><Label htmlFor="s-email">Email</Label><Input id="s-email" value={profile.email} readOnly disabled /></div>
          <Button type="submit" size="sm" className="justify-self-start" disabled={pending || !dirty} data-testid="save-profile">{pending ? <Loader2 className="animate-spin" /> : <Save />} Save profile</Button>
        </form>
      </CardContent>
    </Card>
  );
}

function DisplayCard() {
  const [auto, setAuto] = React.useState(true);
  React.useEffect(() => {
    // Browser-only setting, read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAuto(localStorage.getItem(AUTO_FULLSCREEN_KEY) !== "off");
  }, []);
  const change = (v: boolean) => {
    setAuto(v);
    localStorage.setItem(AUTO_FULLSCREEN_KEY, v ? "on" : "off");
    toast.success(v ? "Sendable will go full screen when you start working" : "Full screen is now off by default");
  };
  return (
    <Card>
      <CardHeader><CardTitle>Display</CardTitle><CardDescription>Use the whole screen for building and testing.</CardDescription></CardHeader>
      <CardContent className="grid gap-3">
        <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Open in full screen</p>
            <p className="text-muted-foreground text-xs">Hides the browser&apos;s tabs and toolbars from your first click. Press Esc to leave full screen. Browsers don&apos;t allow full screen before you click, for safety.</p>
          </div>
          <Switch checked={auto} onCheckedChange={change} aria-label="Open in full screen" data-testid="auto-fullscreen" />
        </div>
        <p className="text-muted-foreground text-xs">For a permanent app window without browser bars, use the install button in the header (Chrome or Edge) or File › Add to Dock (Safari).</p>
      </CardContent>
    </Card>
  );
}

function PreferencesCard({ initial }: { initial: Prefs }) {
  const [prefs, setPrefs] = React.useState(initial);
  const [pending, setPending] = React.useState(false);
  const { setTheme } = useTheme();
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => setPrefs((p) => ({ ...p, [k]: v }));
  const dirty = JSON.stringify(prefs) !== JSON.stringify(initial);
  async function submit() {
    setPending(true);
    const res = await savePreferences(prefs);
    setPending(false);
    if (!res.ok) return void toast.error(res.error);
    setTheme(prefs.theme);
    toast.success("Preferences saved. Editor changes apply the next time you open the studio.");
  }
  return (
    <Card>
      <CardHeader><CardTitle>Appearance & editor</CardTitle></CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label>Theme</Label>
            <Select value={prefs.theme} onValueChange={(v) => set("theme", v as Prefs["theme"])}>
              <SelectTrigger className="w-full" aria-label="Theme"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="dark">Dark</SelectItem><SelectItem value="light">Light</SelectItem><SelectItem value="system">System</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="s-font">Editor font size</Label>
            <Input id="s-font" type="number" min={10} max={24} value={prefs.editor_font_size} onChange={(e) => set("editor_font_size", Math.min(24, Math.max(10, Number(e.target.value) || 13)))} />
          </div>
          <div className="grid gap-1.5">
            <Label>Default preview</Label>
            <Select value={prefs.default_viewport} onValueChange={(v) => set("default_viewport", v as Prefs["default_viewport"])}>
              <SelectTrigger className="w-full" aria-label="Default preview"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="desktop">Desktop</SelectItem><SelectItem value="tablet">Tablet</SelectItem><SelectItem value="mobile">Mobile</SelectItem></SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {([["editor_word_wrap", "Word wrap"], ["editor_minimap", "Minimap"], ["autosave", "Autosave"]] as const).map(([k, label]) => (
            <label key={k} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
              {label}
              <Switch checked={prefs[k]} onCheckedChange={(v) => set(k, v)} aria-label={label} />
            </label>
          ))}
        </div>
        <Button size="sm" className="justify-self-start" onClick={submit} disabled={pending || !dirty} data-testid="save-prefs">{pending ? <Loader2 className="animate-spin" /> : <Save />} Save preferences</Button>
      </CardContent>
    </Card>
  );
}

function PasswordCard() {
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [pending, setPending] = React.useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const res = await changePassword({ password: pw, confirm });
    setPending(false);
    if (!res.ok) return void toast.error(res.error);
    setPw("");
    setConfirm("");
    toast.success("Password changed");
  }
  return (
    <Card>
      <CardHeader><CardTitle>Account</CardTitle></CardHeader>
      <CardContent className="grid gap-4">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5"><Label htmlFor="s-pw">New password</Label><Input id="s-pw" type="password" autoComplete="new-password" minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-pw2">Confirm password</Label><Input id="s-pw2" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></div>
          <Button type="submit" size="sm" variant="outline" className="justify-self-start" disabled={pending || pw.length < 8}>{pending ? <Loader2 className="animate-spin" /> : <KeyRound />} Change password</Button>
        </form>
        <form action={signOut}><Button type="submit" variant="ghost" size="sm"><LogOut /> Sign out</Button></form>
      </CardContent>
    </Card>
  );
}

function DataCard() {
  const [pending, setPending] = React.useState(false);
  async function exportData() {
    setPending(true);
    const res = await exportMyData();
    setPending(false);
    if (!res.ok) return void toast.error(res.error);
    downloadText(`sendable-export-${new Date().toISOString().slice(0, 10)}.json`, res.data.json, "application/json");
  }
  return (
    <Card>
      <CardHeader><CardTitle>Your data</CardTitle><CardDescription>Download every project, version, template, component and report you own as JSON.</CardDescription></CardHeader>
      <CardContent><Button variant="outline" size="sm" onClick={exportData} disabled={pending} data-testid="export-data">{pending ? <Loader2 className="animate-spin" /> : <Download />} Export my data</Button></CardContent>
    </Card>
  );
}

function AccentCard({ initial }: { initial: AccentId }) {
  const [accent, setAccent] = React.useState<AccentId>(initial);
  const pick = async (id: AccentId) => {
    setAccent(id);
    setAccentClient(id);
    const r = await saveAccent(id);
    if (!r.ok) toast.error(r.error);
  };
  return (
    <Card>
      <CardHeader><CardTitle>Colour</CardTitle><CardDescription>The accent colour for buttons, highlights and the logo. Applies instantly.</CardDescription></CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Accent colour">
          {ACCENTS.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} onClick={() => pick(a.id)} data-testid={`accent-${a.id}`}
              className={cn("flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-sm transition", accent === a.id ? "border-foreground/40 bg-muted" : "hover:bg-muted/60")}>
              <span className="flex size-6 items-center justify-center rounded-full text-white" style={{ backgroundColor: a.swatch }}>{accent === a.id && <Check className="size-3.5" />}</span>
              {a.label}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}


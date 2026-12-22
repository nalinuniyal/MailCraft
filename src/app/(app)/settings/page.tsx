import type { Metadata } from "next";
import { createClient, requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsForms } from "@/components/settings/settings-forms";
import Link from "next/link";
import { loadSmtpSummary } from "@/lib/mail/summary";
import { isTestSendConfigured } from "@/lib/mail/smtp";
import { SmtpForm } from "@/components/mail/smtp-form";
import { FigmaCard } from "@/components/settings/figma-card";
import { Mail } from "lucide-react";
import { AiUsageCard, type UsageRow } from "@/components/settings/ai-usage-card";
import { AdminArea, type AdminUser } from "@/components/settings/admin-area";
import type { LogRow } from "@/lib/admin/log";
import { ServerKeysCard, type ServerKeyState } from "@/components/settings/server-keys-card";
import { SERVER_KEY_FIELDS } from "@/lib/server-keys/fields";
import { loadServerKeys, storedValue } from "@/lib/server-keys/store";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: prefs } = await supabase.from("user_preferences").select("theme, editor_font_size, editor_word_wrap, editor_minimap, autosave, default_viewport").eq("user_id", user.id).maybeSingle();
  const { summary: smtp, tableMissing } = await loadSmtpSummary(supabase, user.id);
  const { data: figma, error: figmaErr } = await supabase.from("figma_settings").select("figma_user").eq("user_id", user.id).maybeSingle();
  const { data: isAdmin } = await supabase.rpc("is_app_admin");
  let keys: ServerKeyState | null = null;
  let usage: { rows: UsageRow[]; tableMissing: boolean } | null = null;
  let adminUsers: AdminUser[] | null = null;
  let adminLog: LogRow[] = [];
  await loadServerKeys({ force: !!isAdmin });
  if (isAdmin) {
    keys = Object.fromEntries(SERVER_KEY_FIELDS.map((f) => {
      const saved = storedValue(f.name);
      const status = process.env[f.name]?.trim() ? "hosting" : saved ? "app" : null;
      return [f.name, { status, value: !f.secret && status === "app" ? saved : undefined }];
    }));
    const { data, error } = await supabase.rpc("ai_usage_summary", { p_days: 30 });
    usage = { rows: data ?? [], tableMissing: !!error && /ai_usage/.test(error.message) };
    const [u, l] = await Promise.all([supabase.rpc("admin_list_users"), supabase.rpc("admin_user_log", { p_limit: 200 })]);
    adminUsers = u.error ? null : (u.data as AdminUser[]);
    adminLog = (l.data ?? []) as LogRow[];
  }
  return (
    <div className="mx-auto grid max-w-3xl gap-5 p-4 md:p-6">
      <PageHeader title="Settings" description={<>Editor, test sending, connections and your data. Your photo, name, password and colours are on your <Link href="/profile" className="text-primary hover:underline">Profile</Link>.</>} />
      <SettingsForms prefs={prefs ?? { theme: "light", editor_font_size: 13, editor_word_wrap: false, editor_minimap: true, autosave: true, default_viewport: "desktop" }} />
      <section id="test-sending" className="bg-card scroll-mt-20 space-y-4 rounded-xl border p-6">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><Mail className="text-primary size-4" /> Test sending</h2>
          <p className="text-muted-foreground text-sm">The mail account your test emails are sent from. Only you can see or use it.</p>
        </div>
        {tableMissing ? (
          <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">Run <code>supabase/upgrade.sql</code> in the Supabase SQL Editor to save a mail server here.</p>
        ) : (
          <SmtpForm current={smtp} serverConfigured={isTestSendConfigured()} />
        )}
      </section>
      {keys && usage && (
        <AdminArea
          users={adminUsers}
          log={adminLog}
          usage={<AiUsageCard rows={usage.rows} tableMissing={usage.tableMissing} />}
          keys={<ServerKeysCard state={keys} />}
        />
      )}
      <FigmaCard connectedAs={figma ? figma.figma_user || "your Figma account" : null} tableMissing={!!figmaErr && /figma_settings/.test(figmaErr.message)} />
    </div>
  );
}

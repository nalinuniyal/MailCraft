import type { Metadata } from "next";
import { createClient, requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsForms } from "@/components/settings/settings-forms";
import { isAiConfigured } from "@/lib/ai/client";
import { envInt } from "@/lib/rate-limit";
import { DEFAULT_ACCENT, isAccent } from "@/lib/theme/accents";
import { loadSmtpSummary } from "@/lib/mail/summary";
import { isTestSendConfigured } from "@/lib/mail/smtp";
import { SmtpForm } from "@/components/mail/smtp-form";
import { FigmaCard } from "@/components/settings/figma-card";
import { Mail } from "lucide-react";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: prefs }, { data: extra }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    supabase.from("user_preferences").select("theme, editor_font_size, editor_word_wrap, editor_minimap, autosave, default_viewport").eq("user_id", user.id).maybeSingle(),
    // Separate query so Settings still loads on a database without the newer columns.
    supabase.from("user_preferences").select("accent").eq("user_id", user.id).maybeSingle(),
  ]);
  // Separate query: the name and photo columns arrived in a later database update.
  const { data: names } = await supabase.from("profiles").select("first_name, last_name, avatar_url").eq("id", user.id).maybeSingle();
  const { summary: smtp, tableMissing } = await loadSmtpSummary(supabase, user.id);
  const { data: figma, error: figmaErr } = await supabase.from("figma_settings").select("figma_user").eq("user_id", user.id).maybeSingle();
  return (
    <div className="mx-auto grid max-w-3xl gap-5 p-4 md:p-6">
      <PageHeader title="Settings" description="Your profile, colours, editor, connections, account and data." />
      <SettingsForms
        profile={{ email: user.email ?? "", displayName: profile?.display_name ?? "", firstName: names?.first_name ?? "", lastName: names?.last_name ?? "", avatarUrl: names?.avatar_url ?? null }}
        accent={isAccent(extra?.accent) ? extra.accent : DEFAULT_ACCENT}
        prefs={prefs ?? { theme: "light", editor_font_size: 13, editor_word_wrap: false, editor_minimap: true, autosave: true, default_viewport: "desktop" }}
        system={{
          aiEnabled: isAiConfigured(),
          aiPerHour: envInt("AI_RATE_LIMIT_PER_HOUR", 30),
          linksPerHour: envInt("LINK_CHECK_RATE_LIMIT_PER_HOUR", 20),
        }}
      />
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
      <FigmaCard connectedAs={figma ? figma.figma_user || "your Figma account" : null} tableMissing={!!figmaErr && /figma_settings/.test(figmaErr.message)} />
    </div>
  );
}

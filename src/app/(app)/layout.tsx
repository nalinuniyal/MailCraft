import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/app-shell";
import { createClient, requireUser } from "@/lib/supabase/server";
import { DatabaseSetupRequired, isMissingSchemaError } from "@/components/setup/database-setup-required";
import { AccentSync } from "@/components/providers/accent-sync";
import { ACCENT_COOKIE, isAccent } from "@/lib/theme/accents";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile, error }, cookieStore, { data: prefs }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    cookies(),
    supabase.from("user_preferences").select("accent").eq("user_id", user.id).maybeSingle(),
  ]);
  if (isMissingSchemaError(error)) return <DatabaseSetupRequired />;
  // Name parts and photo come from a later database update; ignore the error if it hasn't run yet.
  const { data: extra } = await supabase.from("profiles").select("first_name, last_name, avatar_url").eq("id", user.id).maybeSingle();
  return (
    <>
    {/* The accent saved on the account wins over this browser's cookie (e.g. on a new device). */}
    {isAccent(prefs?.accent) && prefs.accent !== cookieStore.get(ACCENT_COOKIE)?.value && <AccentSync accent={prefs.accent} />}
    <AppShell
      initialCollapsed={cookieStore.get("mc_sidebar_collapsed")?.value === "1"}
      user={{ email: user.email, name: profile?.display_name ?? null, firstName: extra?.first_name ?? null, lastName: extra?.last_name ?? null, avatarUrl: extra?.avatar_url ?? null }}
    >
      {children}
    </AppShell>
    </>
  );
}

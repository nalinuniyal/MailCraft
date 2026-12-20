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
  return (
    <>
    {/* The accent saved on the account wins over this browser's cookie (e.g. on a new device). */}
    {isAccent(prefs?.accent) && prefs.accent !== cookieStore.get(ACCENT_COOKIE)?.value && <AccentSync accent={prefs.accent} />}
    <AppShell
      initialCollapsed={cookieStore.get("mc_sidebar_collapsed")?.value === "1"}
      user={{ email: user.email, name: profile?.display_name ?? null }}
    >
      {children}
    </AppShell>
    </>
  );
}

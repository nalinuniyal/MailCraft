import type { Metadata } from "next";
import { createClient, requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { ProfileForms } from "@/components/settings/settings-forms";
import { DEFAULT_ACCENT, isAccent } from "@/lib/theme/accents";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: extra }] = await Promise.all([
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
    // Separate query so the page still loads on a database without the newer columns.
    supabase.from("user_preferences").select("accent").eq("user_id", user.id).maybeSingle(),
  ]);
  // Separate query: the name and photo columns arrived in a later database update.
  const { data: names } = await supabase.from("profiles").select("first_name, last_name, avatar_url").eq("id", user.id).maybeSingle();
  return (
    <div className="mx-auto grid max-w-3xl gap-5 p-4 md:p-6">
      <PageHeader title="Profile" description="Your photo and name, colours, display and password." />
      <ProfileForms
        profile={{ email: user.email ?? "", displayName: profile?.display_name ?? "", firstName: names?.first_name ?? "", lastName: names?.last_name ?? "", avatarUrl: names?.avatar_url ?? null }}
        accent={isAccent(extra?.accent) ? extra.accent : DEFAULT_ACCENT}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { PersonalizeWorkbench } from "@/components/personalize/personalize-workbench";

export const metadata: Metadata = { title: "Personalize" };

export default async function PersonalizePage() {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select("id, name").order("updated_at", { ascending: false }).limit(100);
  return (
    <div className="mx-auto grid max-w-7xl gap-5 p-4 md:p-6">
      <PageHeader title="Personalize" description="Preview merge tags with sample subscriber data, test empty fields and catch broken tags before you send." />
      <PersonalizeWorkbench projects={data ?? []} />
    </div>
  );
}

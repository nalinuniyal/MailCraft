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
      <PageHeader title="Personalize" description="Check personalised emails against your own test data. Upload or paste a table, step through each subscriber and see exactly what they get, including AMPscript, merge tags and empty fields." />
      <PersonalizeWorkbench projects={data ?? []} />
    </div>
  );
}

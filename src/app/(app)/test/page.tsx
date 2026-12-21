import Link from "next/link";
import type { Metadata } from "next";
import { formatDistanceToNow } from "date-fns";
import { LayoutGrid, Mail, Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { EMAIL_CLIENTS } from "@/lib/rendering/clients";

export const metadata: Metadata = { title: "Inbox previews" };

export default async function TestIndexPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").select("id, name, subject, updated_at").order("updated_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  const projects = data ?? [];
  return (
    <div className="mx-auto grid max-w-6xl gap-5 p-4 md:p-6">
      <PageHeader
        title="Inbox previews"
        description={`Pick an email to preview it in ${EMAIL_CLIENTS.length} simulated email clients, in light and dark mode, check it and send a test.`}
        actions={<Button asChild><Link href="/projects?new=1"><Plus /> New email</Link></Button>}
      />
      {projects.length === 0 ? (
        <EmptyState icon={Mail} title="No emails yet" description="Create an email or upload your HTML first, then test it here." />
      ) : (
        <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/test/${p.id}`} className="bg-card hover:border-primary/50 group flex flex-col gap-3 rounded-xl border p-4 transition hover:shadow-sm">
              <div className="flex items-center gap-3">
                <span className="bg-primary/10 text-primary flex size-9 items-center justify-center rounded-lg"><LayoutGrid className="size-4" /></span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="text-muted-foreground truncate text-xs">{p.subject || "No subject yet"}</p>
                </div>
              </div>
              <p className="text-muted-foreground text-xs">Edited {formatDistanceToNow(new Date(p.updated_at), { addSuffix: true })}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

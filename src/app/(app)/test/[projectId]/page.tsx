import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { isAiConfigured } from "@/lib/ai/client";
import { loadServerKeys } from "@/lib/server-keys/store";
import { isTestSendConfigured } from "@/lib/mail/smtp";
import { loadSmtpSummary } from "@/lib/mail/summary";
import { TestSuite } from "@/components/test/test-suite";

export const metadata: Metadata = { title: "Test email" };

const TABS = ["previews", "inbox", "checks", "tools", "send", "agent"];

export default async function TestProjectPage({ params, searchParams }: PageProps<"/test/[projectId]">) {
  const { projectId } = await params;
  const { tab } = await searchParams;
  if (!z.uuid().safeParse(projectId).success) notFound();
  const user = await requireUser();
  await loadServerKeys();
  const supabase = await createClient();
  const [{ data: project }, { data: sf }] = await Promise.all([
    supabase.from("projects").select("id, name, html, subject, preheader").eq("id", projectId).maybeSingle(),
    supabase.from("salesforce_connections").select("agent_id").eq("user_id", user.id).maybeSingle(),
  ]);
  if (!project) notFound();
  const { summary: smtp, tableMissing } = await loadSmtpSummary(supabase, user.id);
  const initialTab = typeof tab === "string" && TABS.includes(tab) && (tab !== "agent" || sf?.agent_id) ? tab : "previews";
  return <TestSuite key={project.id} project={project} aiConfigured={isAiConfigured()} smtp={{ account: smtp, server: isTestSendConfigured(), tableMissing }} salesforce={{ connected: !!sf, agent: !!sf?.agent_id }} initialTab={initialTab} />;
}

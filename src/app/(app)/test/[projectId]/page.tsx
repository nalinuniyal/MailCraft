import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { isAiConfigured } from "@/lib/ai/client";
import { isTestSendConfigured } from "@/lib/mail/smtp";
import { TestSuite } from "@/components/test/test-suite";

export const metadata: Metadata = { title: "Test email" };

const TABS = ["previews", "inbox", "checks", "tools", "send"];

export default async function TestProjectPage({ params, searchParams }: PageProps<"/test/[projectId]">) {
  const { projectId } = await params;
  const { tab } = await searchParams;
  if (!z.uuid().safeParse(projectId).success) notFound();
  await requireUser();
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name, html, subject, preheader").eq("id", projectId).maybeSingle();
  if (!project) notFound();
  const initialTab = typeof tab === "string" && TABS.includes(tab) ? tab : "previews";
  return <TestSuite key={project.id} project={project} aiConfigured={isAiConfigured()} smtpConfigured={isTestSendConfigured()} initialTab={initialTab} />;
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient, requireUser } from "@/lib/supabase/server";
import { EmailBuilder } from "@/components/builder/email-builder";
import { DESIGN_PRESETS, isDesign } from "@/lib/builder/blocks";

export const metadata: Metadata = { title: "Visual builder" };

export default async function BuilderPage({ params }: PageProps<"/builder/[projectId]">) {
  const { projectId } = await params;
  if (!z.uuid().safeParse(projectId).success) notFound();
  await requireUser();
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name, design").eq("id", projectId).maybeSingle();
  if (!project) notFound();
  const has = isDesign(project.design);
  const design = has ? project.design : DESIGN_PRESETS[0].build();
  return <EmailBuilder key={project.id} project={{ id: project.id, name: project.name }} initialDesign={design as never} hadCodeOnly={!has} />;
}

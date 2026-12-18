"use client";
import * as React from "react";
import Link from "next/link";
import { LayoutGrid, Inbox, ListChecks, Wrench, Send, Code2, CloudUpload, Bot } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { PreviewGrid, DEFAULT_GRID_SETTINGS, type GridSettings } from "./preview-grid";
import { PrepareForSend } from "./prepare-for-send";
import { InboxView } from "./inbox-view";
import { CodeTools } from "./code-tools";
import { SendTest } from "./send-test";
import { PushToSalesforceDialog } from "@/components/salesforce/push-dialog";
import { AgentforceChat } from "@/components/salesforce/agentforce-chat";

export interface TestProject { id: string; name: string; html: string; subject: string | null; preheader: string | null }

const GRID_KEY = "sendable.grid";

export function TestSuite({ project, aiConfigured, smtpConfigured, salesforce, initialTab = "previews" }: { project: TestProject; aiConfigured: boolean; smtpConfigured: boolean; salesforce: { connected: boolean; agent: boolean }; initialTab?: string }) {
  const [sfOpen, setSfOpen] = React.useState(false);
  const [tab, setTab] = React.useState(initialTab);
  const [html, setHtml] = React.useState(project.html);
  const [meta, setMeta] = React.useState({ subject: project.subject ?? "", preheader: project.preheader ?? "" });
  const [grid, setGrid] = React.useState<GridSettings>(DEFAULT_GRID_SETTINGS);

  // Remember the user's grid choice between visits.
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(GRID_KEY);
      // Restoring a saved preference after hydration; reading it during render would mismatch the server HTML.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setGrid({ ...DEFAULT_GRID_SETTINGS, ...JSON.parse(saved) });
    } catch {}
  }, []);
  const updateGrid = (g: GridSettings) => {
    setGrid(g);
    try { localStorage.setItem(GRID_KEY, JSON.stringify(g)); } catch {}
  };

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Test</p>
          <h1 className="truncate text-2xl font-semibold tracking-tight">{project.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><Link href={`/studio/${project.id}`}><Code2 /> Open in editor</Link></Button>
          {salesforce.connected ? (
            <Button variant="outline" onClick={() => setSfOpen(true)}><CloudUpload /> Send to Salesforce</Button>
          ) : (
            <Button variant="ghost" asChild><Link href="/salesforce"><CloudUpload /> Connect Salesforce</Link></Button>
          )}
        </div>
      </div>
      <Tabs value={tab} onValueChange={setTab} className="gap-5">
        <TabsList className="h-10 w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="previews" className="px-3"><LayoutGrid /> Inbox previews</TabsTrigger>
          <TabsTrigger value="inbox" className="px-3"><Inbox /> Subject &amp; preview</TabsTrigger>
          <TabsTrigger value="checks" className="px-3"><ListChecks /> Prepare for send</TabsTrigger>
          <TabsTrigger value="tools" className="px-3"><Wrench /> Code tools</TabsTrigger>
          <TabsTrigger value="send" className="px-3"><Send /> Send test</TabsTrigger>
          {salesforce.agent && <TabsTrigger value="agent" className="px-3"><Bot /> Agentforce</TabsTrigger>}
        </TabsList>
        <TabsContent value="previews"><PreviewGrid html={html} settings={grid} onSettingsChange={updateGrid} /></TabsContent>
        <TabsContent value="inbox"><InboxView projectId={project.id} html={html} subject={meta.subject} preheader={meta.preheader} onChange={setMeta} /></TabsContent>
        <TabsContent value="checks" forceMount hidden={tab !== "checks"}><PrepareForSend html={html} projectId={project.id} subject={meta.subject} preheader={meta.preheader} aiConfigured={aiConfigured} onGoTo={setTab} /></TabsContent>
        <TabsContent value="tools"><CodeTools projectId={project.id} html={html} onApplied={setHtml} /></TabsContent>
        <TabsContent value="send"><SendTest projectId={project.id} html={html} subject={meta.subject} configured={smtpConfigured} /></TabsContent>
        {salesforce.agent && <TabsContent value="agent" forceMount hidden={tab !== "agent"}><AgentforceChat email={{ name: project.name, subject: meta.subject, html }} className="h-[600px]" /></TabsContent>}
      </Tabs>
      {salesforce.connected && <PushToSalesforceDialog open={sfOpen} onOpenChange={setSfOpen} projectId={project.id} name={project.name} />}
    </div>
  );
}

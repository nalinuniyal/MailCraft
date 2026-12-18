import type { Metadata } from "next";
import { createClient, requireUser } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/page-header";
import { ConnectionForm, type ConnectionSummary } from "@/components/salesforce/connection-form";
import { AgentforceChat } from "@/components/salesforce/agentforce-chat";
import { isSecretKeyConfigured } from "@/lib/crypto/secret";

export const metadata: Metadata = { title: "Salesforce" };

const STEPS = [
  { title: "Create an External Client App", body: "In Salesforce Setup, open External Client App Manager and create a new app (a Connected App also works). Turn on OAuth." },
  { title: "Add OAuth scopes", body: "Add: Manage user data via APIs (api), Perform requests at any time (refresh_token, offline_access), Access chatbot services (chatbot_api) and Access the Salesforce API Platform (sfap_api). The last two are only needed for Agentforce." },
  { title: "Enable the client credentials flow", body: "Tick Enable Client Credentials Flow. In the app's policies, set a Run As user. Sendable acts as this user, so give it API access and permission to manage email templates." },
  { title: "Copy the key and secret", body: "Open the app's consumer details and copy the consumer key and secret into the form. Your My Domain URL is under Setup › My Domain." },
  { title: "Optional: connect an agent", body: "In Setup › Agentforce Agents, open your agent and add this app under Connections. The agent ID is the 0Xx… ID in the agent's URL." },
];

export default async function SalesforcePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("salesforce_connections").select("my_domain_url, client_id, agent_id, folder_id, org_name, last_verified_at").eq("user_id", user.id).maybeSingle();
  if (error && (error.code === "PGRST205" || error.code === "42P01")) {
    return (
      <div className="mx-auto grid max-w-3xl gap-5 p-4 md:p-6">
        <PageHeader title="Salesforce" description="One more database step is needed." />
        <p className="bg-card rounded-xl border p-5 text-sm">Your database is missing the Salesforce table. In Supabase, open <strong>SQL Editor</strong> and run <code>supabase/upgrade.sql</code> from the repository, then reload this page.</p>
      </div>
    );
  }
  const connection: ConnectionSummary | null = data ? { myDomainUrl: data.my_domain_url, clientId: data.client_id, agentId: data.agent_id, folderId: data.folder_id, orgName: data.org_name, lastVerifiedAt: data.last_verified_at } : null;
  return (
    <div className="mx-auto grid max-w-6xl gap-6 p-4 md:p-6">
      <PageHeader title="Salesforce" description="Send finished emails to Salesforce as email templates, and chat with your Agentforce agent while you build." />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <ConnectionForm connection={connection} keyConfigured={isSecretKeyConfigured()} />
          {connection?.agentId ? (
            <AgentforceChat />
          ) : (
            <div className="text-muted-foreground rounded-xl border border-dashed p-6 text-sm">
              {connection ? "Add your Agentforce agent ID above to chat with your agent here and on each email's Test page." : "Once you connect, you can chat with your Agentforce agent here."}
            </div>
          )}
        </div>
        <aside className="bg-card h-fit rounded-xl border p-5">
          <h2 className="font-semibold">Set-up guide</h2>
          <ol className="mt-4 space-y-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="bg-primary/10 text-primary flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold">{i + 1}</span>
                <div>
                  <p className="text-sm font-medium">{s.title}</p>
                  <p className="text-muted-foreground text-xs leading-relaxed">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-muted-foreground mt-5 border-t pt-4 text-xs">Your consumer secret is encrypted (AES-256-GCM) before it&apos;s stored, and Salesforce access tokens stay on the server.</p>
        </aside>
      </div>
    </div>
  );
}

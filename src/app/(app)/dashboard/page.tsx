import Link from "next/link";
import type { Metadata } from "next";
import { formatDistanceToNow } from "date-fns";
import { FileCheck2, AlertTriangle, ArrowRight, Mail, MonitorSmartphone } from "lucide-react";
import { getDashboardData } from "@/lib/data/dashboard";
import { StatCard } from "@/components/dashboard/stat-card";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { TipsCarousel } from "@/components/tips/tips-list";
import { Card, CardContent, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatBytes } from "@/lib/utils";

export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage() {
  const { stats, recent, reports, tips } = await getDashboardData();

  return (
    <div className="stagger mx-auto grid max-w-6xl gap-8 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">What are you sending today?</h1>
        <p className="text-muted-foreground mt-1.5">Start an email, or pick up where you left off.</p>
      </div>

      <QuickActions />

      <TipsCarousel tips={tips} />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Recent emails</CardTitle>
            <CardAction><Button asChild variant="ghost" size="xs"><Link href="/projects">See all <ArrowRight /></Link></Button></CardAction>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <EmptyState icon={Mail} title="No emails yet" description="Create a new email, paste HTML or start from a template." />
            ) : (
              <ul className="divide-y">
                {recent.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2.5">
                    <Link href={`/studio/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="bg-accent text-accent-foreground flex size-9 items-center justify-center rounded-lg"><Mail className="size-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{p.name}</span>
                        <span className="text-muted-foreground block text-xs">Edited {formatDistanceToNow(new Date(p.updated_at), { addSuffix: true })} · {formatBytes(p.size)}</span>
                      </span>
                    </Link>
                    <Button asChild size="xs" variant="outline"><Link href={`/test/${p.id}`}><MonitorSmartphone /> Test</Link></Button>
                    <Button asChild size="xs" variant="ghost"><Link href={`/studio/${p.id}`}>Edit</Link></Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="grid content-start gap-6">
          <div className="grid grid-cols-3 gap-3">
            <StatCard label="Emails" value={stats.projects} icon={Mail} href="/projects" />
            <StatCard label="Reports" value={stats.reports} icon={FileCheck2} href="/reports" />
            <StatCard label="Open issues" value={stats.open_issues} icon={AlertTriangle} tone="warning" />
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Latest QA reports</CardTitle>
              <CardAction><Button asChild variant="ghost" size="xs"><Link href="/reports">All <ArrowRight /></Link></Button></CardAction>
            </CardHeader>
            <CardContent>
              {reports.length === 0 ? (
                <EmptyState icon={FileCheck2} title="No reports yet" description="Run the checks on an email to see its readiness here." />
              ) : (
                <ul className="divide-y">
                  {reports.map((r) => {
                    const c = r.counts ?? {};
                    return (
                      <li key={r.id}>
                        <Link href={`/reports/${r.id}`} className="hover:bg-muted/40 -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{r.title}</span>
                            <span className="text-muted-foreground block text-xs">{r.projects?.name ?? "Ad-hoc check"} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</span>
                          </span>
                          {c.critical ? <Badge variant="critical">{c.critical} critical</Badge> : null}
                          {r.score !== null && <Badge variant="outline">{r.score}/100</Badge>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

import { Home, Mail, LayoutTemplate, Blocks, MonitorSmartphone, Braces, Cloud, FileCheck2, ShieldCheck, Settings } from "lucide-react";

export const NAV_SECTIONS = [
  {
    label: "Create",
    items: [
      { href: "/dashboard", label: "Home", icon: Home },
      { href: "/projects", label: "Emails", icon: Mail },
      { href: "/templates", label: "Templates", icon: LayoutTemplate },
      { href: "/components", label: "Blocks", icon: Blocks },
    ],
  },
  {
    label: "Test",
    items: [
      { href: "/test", label: "Inbox previews", icon: MonitorSmartphone },
      { href: "/reports", label: "QA reports", icon: FileCheck2 },
      { href: "/compatibility", label: "CSS support", icon: ShieldCheck },
    ],
  },
  {
    label: "Connect",
    items: [
      { href: "/personalize", label: "Personalize", icon: Braces },
      { href: "/salesforce", label: "Salesforce", icon: Cloud },
    ],
  },
] as const;

export const SETTINGS_ITEM = { href: "/settings", label: "Settings", icon: Settings };

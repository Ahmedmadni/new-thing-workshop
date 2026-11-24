import { Link, useLocation } from "@tanstack/react-router";
import { Home, ClipboardList, Package, ScanLine, Building2, Upload, BarChart3, Settings, PanelLeftClose, PanelLeftOpen, Scale } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Logo } from "./Logo";
import { usePrefs } from "@/lib/prefs";
import { Button } from "./ui/button";
import type { Key } from "@/lib/i18n";

const nav: { to: string; k: Key; icon: typeof Home }[] = [
  { to: "/", k: "home", icon: Home },
  { to: "/sessions", k: "sessions", icon: ClipboardList },
  { to: "/items", k: "items", icon: Package },
  { to: "/scan", k: "scan", icon: ScanLine },
  { to: "/companies", k: "companies", icon: Building2 },
  { to: "/import", k: "import", icon: Upload },
  { to: "/reports", k: "reports", icon: BarChart3 },
  { to: "/settings", k: "settings", icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { t, lang } = usePrefs();
  const [collapsed, setCollapsed] = useState(false);
  const path = useLocation({ select: (l) => l.pathname });
  const active = (to: string) => (to === "/" ? path === "/" : path.startsWith(to));
  const mobile = nav.filter((n) => ["/", "/sessions", "/items", "/reports"].includes(n.to));

  return (
    <div className="flex min-h-screen">
      <aside className={`sticky top-0 hidden h-screen shrink-0 flex-col border-e bg-muted/40 p-3 md:flex ${collapsed ? "w-[68px]" : "w-60"}`}>
        <div className="mb-6 flex items-center gap-2 px-1">
          <Logo />
          {!collapsed && <div className="leading-tight"><div className="font-semibold tracking-normal">JARD</div><div className="label-xs">جرد</div></div>}
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {nav.map((n) => (
            <Link key={n.to} to={n.to} title={t(n.k)}
              className={`flex h-10 items-center gap-3 rounded-md px-3 text-sm ${active(n.to) ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
              <n.icon className="size-[18px] shrink-0" />{!collapsed && t(n.k)}
            </Link>
          ))}
          <Link to="/accounting" title={lang === "ar" ? "المطابقة المحاسبية" : "Accounting reconciliation"} className={`flex h-10 items-center gap-3 rounded-md px-3 text-sm ${active("/accounting") ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary"}`}><Scale className="size-[18px] shrink-0" />{!collapsed && (lang === "ar" ? "المطابقة المحاسبية" : "Reconciliation")}</Link>
        </nav>
        <Button variant="ghost" className="btn btn-ghost" onClick={() => setCollapsed(!collapsed)} aria-label="toggle sidebar">
          {collapsed ? <PanelLeftOpen className="size-4 rtl:rotate-180" /> : <PanelLeftClose className="size-4 rtl:rotate-180" />}
        </Button>
      </aside>

      <main className="min-w-0 flex-1 pb-24 md:pb-0">
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background/90 px-4 backdrop-blur md:hidden">
          <Logo size={24} /><span className="font-semibold">JARD</span>
          <Link to="/settings" className="btn btn-ghost ms-auto px-3" aria-label={t("settings")}><Settings className="size-4" /></Link>
        </header>
        <div className="mx-auto max-w-7xl p-4 md:p-8">{children}</div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
        {mobile.slice(0, 2).map((n) => <MobileItem key={n.to} {...n} label={t(n.k)} on={active(n.to)} />)}
        <Link to="/scan" className="flex items-center justify-center" aria-label={t("scan")}>
          <span className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"><ScanLine className="size-6" /></span>
        </Link>
        {mobile.slice(2).map((n) => <MobileItem key={n.to} {...n} label={t(n.k)} on={active(n.to)} />)}
      </nav>
    </div>
  );
}

function MobileItem({ to, icon: Icon, label, on }: { to: string; icon: typeof Home; label: string; on: boolean }) {
  return (
    <Link to={to} className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${on ? "text-foreground" : "text-muted-foreground"}`}>
      <Icon className="size-5" />{label}
    </Link>
  );
}

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-normal">{title}</h1>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

export function StatusBadge({ s }: { s: string }) {
  const { t } = usePrefs();
  const cls: Record<string, string> = {
    matched: "text-success", shortage: "text-destructive", surplus: "text-warning", discovered: "text-info",
    pending_recount: "text-warning", not_counted: "text-muted-foreground",
  };
  return <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cls[s] ?? ""}`}><span className="size-1.5 rounded-full bg-current" />{t(s as Key)}</span>;
}

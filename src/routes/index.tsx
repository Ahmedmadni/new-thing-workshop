import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Play, Upload, ScanLine } from "lucide-react";
import { db } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { sessionStats } from "@/lib/services";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/")({
  head: () => meta("Dashboard", "Live overview of the active inventory and fixed asset audit."),
  component: Dashboard,
});

function Dashboard() {
  const { t } = usePrefs();
  const { company, loading } = useCompany();
  const sessions = useLiveQuery(
    async () => (company ? (await db.sessions.where("companyId").equals(company.id).sortBy("createdAt")).reverse() : []),
    [company?.id],
  );
  const active = sessions?.find((s) => !["closed", "archived", "approved"].includes(s.status));
  const stats = useLiveQuery(() => (active ? sessionStats(active.id) : undefined), [active?.id]);

  if (loading) return null;
  if (!company)
    return (
      <div className="panel mx-auto mt-16 max-w-md p-8 text-center">
        <p className="mb-4 text-muted-foreground">{t("noCompany")}</p>
        <Link to="/companies" className="btn btn-primary"><Plus className="size-4" />{t("addCompany")}</Link>
      </div>
    );

  const kpis = [
    { k: "total", v: stats?.total ?? 0 }, { k: "counted", v: stats?.counted ?? 0 },
    { k: "remaining", v: stats?.remaining ?? 0 }, { k: "diffs", v: stats?.diffs ?? 0 },
  ] as const;

  return (
    <>
      <PageHeader title={t("home")} />
      <div className="mb-6 grid gap-1 text-sm">
        <span className="label-xs">{t("currentCompany")}</span>
        <span className="text-lg font-medium">{company.nameAr}{company.nameEn ? ` · ${company.nameEn}` : ""}</span>
      </div>

      <section className="panel mb-6 p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div><div className="label-xs">{t("activeSession")}</div><div className="font-medium">{active?.name ?? t("none")}</div></div>
          {active && <div className="num text-3xl font-semibold">{stats?.progress ?? 0}%</div>}
        </div>
        <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-primary transition-all" style={{ width: `${stats?.progress ?? 0}%` }} /></div>
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border md:grid-cols-4">
          {kpis.map((x) => (
            <div key={x.k} className="bg-card p-4"><div className="label-xs">{t(x.k)}</div><div className="num mt-1 text-2xl font-semibold">{x.v}</div></div>
          ))}
        </div>
      </section>

      <div className="mb-8 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Link to="/sessions/new" className="btn btn-primary"><Plus className="size-4" />{t("newSession")}</Link>
        {active ? <Link to="/sessions/$id" params={{ id: active.id }} className="btn"><Play className="size-4 rtl:rotate-180" />{t("resume")}</Link> : <span className="btn opacity-45"><Play className="size-4" />{t("resume")}</span>}
        <Link to="/import" className="btn"><Upload className="size-4" />{t("importExcel")}</Link>
        <Link to="/scan" className="btn"><ScanLine className="size-4" />{t("scanCamera")}</Link>
      </div>

      <h2 className="mb-3 text-sm font-medium text-muted-foreground">{t("recent")}</h2>
      <div className="panel divide-y">
        {sessions?.length ? sessions.slice(0, 6).map((s) => (
          <Link key={s.id} to="/sessions/$id" params={{ id: s.id }} className="flex items-center justify-between p-4 hover:bg-muted/50">
            <span>{s.name}</span><span className="label-xs num">{s.date} · {s.status}</span>
          </Link>
        )) : <p className="p-4 text-sm text-muted-foreground">{t("none")}</p>}
      </div>
    </>
  );
}

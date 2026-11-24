import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/sessions/")({
  head: () => meta("Audits", "All inventory and asset audit sessions."),
  component: Sessions,
});

function Sessions() {
  const { t } = usePrefs();
  const { company } = useCompany();
  const sessions = useLiveQuery(async () => (company ? (await db.sessions.where("companyId").equals(company.id).sortBy("createdAt")).reverse() : []), [company?.id]) ?? [];
  return (
    <>
      <PageHeader title={t("sessions")} actions={<Link to="/sessions/new" className="btn btn-primary"><Plus className="size-4" />{t("newSession")}</Link>} />
      <div className="panel divide-y">
        {sessions.map((s) => (
          <Link key={s.id} to="/sessions/$id" params={{ id: s.id }} className="grid gap-1 p-4 hover:bg-muted/50 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center sm:gap-6">
            <span className="font-medium">{s.name}</span><span className="label-xs">{s.type}</span><span className="label-xs">{s.method}</span><span className="label-xs num">{s.date} · {s.status}</span>
          </Link>
        ))}
        {!sessions.length && <p className="p-6 text-center text-sm text-muted-foreground">{t("none")}</p>}
      </div>
    </>
  );
}

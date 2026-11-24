import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import * as XLSX from "xlsx";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { sessionStats } from "@/lib/services";
import { PageHeader, StatusBadge } from "@/components/AppShell";

export const Route = createFileRoute("/reports")({
  head: () => meta("Reports", "Discrepancy and reconciliation reports with Excel export."),
  component: Reports,
});

function Reports() {
  const { t } = usePrefs();
  const { company } = useCompany();
  const sessions = useLiveQuery(() => (company ? db.sessions.where("companyId").equals(company.id).toArray() : []), [company?.id]) ?? [];
  const [sid, setSid] = useState(""); const id = sid || sessions[0]?.id || "";
  const stats = useLiveQuery(() => (id ? sessionStats(id) : undefined), [id]);
  const diffs = stats?.rows.filter((r) => ["shortage", "surplus", "discovered"].includes(r.status)) ?? [];
  const exportX = () => {
    if (!stats) return;
    const ws = XLSX.utils.json_to_sheet(stats.rows.map((r) => ({ [t("code")]: r.line.code ?? "", [t("barcode")]: r.line.barcode ?? "", [t("name")]: r.line.name, [t("bookQty")]: r.line.bookQty ?? "", [t("physQty")]: r.physical ?? "", [t("diff")]: r.diffQty ?? "", [t("diffValue")]: r.diffValue ?? "", [t("status")]: t(r.status) })));
    const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, ws, "Audit"); XLSX.writeFile(w, "jard-report.xlsx");
  };
  return (
    <>
      <PageHeader title={t("reports")} actions={<button className="btn btn-primary" onClick={exportX} disabled={!stats}><Download className="size-4" />{t("exportExcel")}</button>} />
      <select className="field mb-4 max-w-sm" value={id} onChange={(e) => setSid(e.target.value)}>{sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      {stats && <div className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border md:grid-cols-4">
        {([["total", stats.total], ["counted", stats.counted], ["diffs", stats.diffs], ["diffValue", stats.diffValue.toFixed(2)]] as const).map(([k, v]) => <div key={k} className="bg-card p-4"><div className="label-xs">{t(k)}</div><div className="num mt-1 text-2xl font-semibold">{v}</div></div>)}
      </div>}
      <div className="panel divide-y">
        {diffs.map((r) => <div key={r.line.id} className="flex items-center justify-between gap-3 p-3 text-sm"><span>{r.line.name}</span><span className="num">{r.diffQty}</span><StatusBadge s={r.status} /></div>)}
        {!diffs.length && <p className="p-6 text-center text-sm text-muted-foreground">{t("none")}</p>}
      </div>
    </>
  );
}

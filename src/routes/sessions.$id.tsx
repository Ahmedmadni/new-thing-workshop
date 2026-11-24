import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { ScanLine, RotateCcw } from "lucide-react";
import { db } from "@/lib/db";
import { meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { addCount, sessionStats } from "@/lib/services";
import { PageHeader, StatusBadge } from "@/components/AppShell";

export const Route = createFileRoute("/sessions/$id")({
  head: () => meta("Audit workspace", "Count items, review discrepancies and manage the audit."),
  component: Workspace,
});

function Workspace() {
  const { id } = Route.useParams();
  const { t } = usePrefs();
  const session = useLiveQuery(() => db.sessions.get(id), [id]);
  const stats = useLiveQuery(() => sessionStats(id), [id]);
  const [q, setQ] = useState(""); const [st, setSt] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  if (!session) return null;
  const blind = session.method === "blind";
  const rows = (stats?.rows ?? []).filter((r) => (!st || r.status === st) && (!q || [r.line.name, r.line.code, r.line.barcode].some((x) => x?.toLowerCase().includes(q.toLowerCase()))));
  const selected = stats?.rows.find((r) => r.line.id === sel);

  return (
    <>
      <PageHeader title={session.name} actions={<>
        <Link to="/scan" search={{ s: id }} className="btn btn-primary"><ScanLine className="size-4" />{t("scan")}</Link>
        {session.status !== "review" && <button className="btn" onClick={() => db.sessions.update(id, { status: "review" })}>{t("toReview")}</button>}
        {session.status === "review" && <button className="btn" onClick={() => db.sessions.update(id, { status: "approved" })}>{t("approve")}</button>}
      </>} />
      <div className="mb-4 flex flex-wrap gap-4 text-sm">
        <span>{t("progress")}: <b className="num">{stats?.progress ?? 0}%</b></span>
        <span>{t("counted")}: <b className="num">{stats?.counted}/{stats?.total}</b></span>
        <span>{t("diffs")}: <b className="num">{stats?.diffs}</b></span>
        <span className="label-xs">{session.status}</span>
        {blind && <span className="text-warning">{t("blindNote")}</span>}
      </div>
      <div className="mb-4 flex gap-2">
        <input className="field" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field w-44" value={st} onChange={(e) => setSt(e.target.value)}><option value="">{t("status")}</option>
          {(["not_counted", "matched", "shortage", "surplus", "discovered", "pending_recount"] as const).map((s) => <option key={s} value={s}>{t(s)}</option>)}</select>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="panel overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50"><tr className="[&>th]:p-3 [&>th]:text-start [&>th]:font-medium [&>th]:text-muted-foreground">
              <th>#</th><th>{t("code")}</th><th>{t("name")}</th>{!blind && <th>{t("bookQty")}</th>}<th>{t("physQty")}</th>{!blind && <th>{t("diff")}</th>}<th>{t("status")}</th></tr></thead>
            <tbody className="divide-y">
              {rows.map((r, i) => (
                <tr key={r.line.id} onClick={() => setSel(r.line.id)} className={`cursor-pointer [&>td]:p-3 ${sel === r.line.id ? "bg-muted" : "hover:bg-muted/50"}`}>
                  <td className="num">{i + 1}</td><td className="num">{r.line.code ?? r.line.barcode}</td><td>{r.line.name}</td>
                  {!blind && <td className="num">{r.line.bookQty ?? "—"}</td>}
                  <td className="num">{r.physical ?? "—"}</td>
                  {!blind && <td className="num">{r.diffQty ?? ""}</td>}
                  <td><StatusBadge s={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="p-6 text-center text-sm text-muted-foreground">{t("none")}</p>}
        </div>
        {selected && <CountPanel key={selected.line.id} sessionId={id} row={selected} />}
      </div>
    </>
  );
}

function CountPanel({ sessionId, row }: { sessionId: string; row: { line: { id: string; name: string; kind: string; pendingRecount?: boolean | undefined }; counts: { qty: number; at: number; source: string; isRecount?: boolean | undefined }[] } }) {
  const { t } = usePrefs();
  const [qty, setQty] = useState(""); const [err, setErr] = useState("");
  const submit = async () => {
    if (qty.trim() === "" || isNaN(Number(qty))) return;
    const recount = !!row.line.pendingRecount;
    if (row.line.kind === "asset" && row.counts.length && !recount) return setErr(t("alreadyCounted"));
    await addCount(sessionId, row.line.id, Number(qty), "manual", recount); setQty(""); setErr("");
  };
  return (
    <div className="panel self-start p-4">
      <div className="mb-3 font-medium">{row.line.name}</div>
      <div className="flex gap-2">
        <input className="field num" inputMode="decimal" placeholder={t("qty")} value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        <button className="btn btn-primary" onClick={submit}>{t("record")}</button>
      </div>
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      <button className="btn btn-ghost mt-2 w-full" onClick={() => db.lines.update(row.line.id, { pendingRecount: true })}><RotateCcw className="size-4" />{t("recount")}</button>
      <div className="mt-3 divide-y text-xs">
        {row.counts.map((c) => <div key={c.at} className="num flex justify-between py-2"><span>{c.qty}{c.isRecount ? " ↻" : ""}</span><span className="text-muted-foreground">{c.source} · {new Date(c.at).toLocaleString("en-GB")}</span></div>)}
      </div>
    </div>
  );
}

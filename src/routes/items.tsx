import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/AppShell";
import { ItemForm } from "@/components/ItemForm";

export const Route = createFileRoute("/items")({
  head: () => meta("Items & Assets", "Master list of inventory items and fixed assets with barcodes."),
  component: Items,
});

function Items() {
  const { t } = usePrefs();
  const { company } = useCompany();
  const [q, setQ] = useState(""); const [kind, setKind] = useState(""); const [adding, setAdding] = useState(false);
  const items = useLiveQuery(() => (company ? db.items.where("companyId").equals(company.id).toArray() : []), [company?.id]) ?? [];
  const locs = useLiveQuery(() => db.locations.toArray(), []) ?? [];
  const locName = (id?: string) => locs.find((l) => l.id === id)?.name ?? "";
  const shown = useMemo(() => items.filter((i) => (!kind || i.kind === kind) && (!q || [i.name, i.code, ...i.barcodes].some((x) => x?.toLowerCase().includes(q.toLowerCase())))), [items, q, kind]);

  if (!company) return <p className="text-muted-foreground">{t("noCompany")}</p>;
  return (
    <>
      <PageHeader title={t("items")} actions={<button className="btn btn-primary" onClick={() => setAdding(true)}><Plus className="size-4" />{t("addItem")}</button>} />
      {adding && <div className="panel mb-6 p-5"><ItemForm companyId={company.id} onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} /></div>}
      <div className="mb-4 flex gap-2">
        <input className="field" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field w-40" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">{t("kind")}</option><option value="inventory">{t("inventory")}</option><option value="asset">{t("asset")}</option></select>
      </div>
      <div className="panel overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-start"><tr className="[&>th]:p-3 [&>th]:text-start [&>th]:font-medium [&>th]:text-muted-foreground">
            <th>{t("code")}</th><th>{t("name")}</th><th>{t("barcode")}</th><th>{t("kind")}</th><th>{t("location")}</th><th>{t("bookQty")}</th><th /></tr></thead>
          <tbody className="divide-y">
            {shown.map((i) => (
              <tr key={i.id} className="[&>td]:p-3">
                <td className="num">{i.code}</td><td>{i.name}</td><td className="num">{i.barcodes.join(", ")}</td>
                <td>{t(i.kind)}</td><td>{locName(i.locationId)}</td><td className="num">{i.bookQty ?? ""} {i.unit}</td>
                <td><button className="btn-danger rounded p-1" onClick={() => db.items.delete(i.id)} aria-label={t("delete")}><Trash2 className="size-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="p-6 text-center text-sm text-muted-foreground">{t("none")}</p>}
      </div>
    </>
  );
}

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, uid, log, type Item, type ItemKind } from "@/lib/db";
import { usePrefs } from "@/lib/prefs";

export function ItemForm({ companyId, initialBarcode, onSaved, onCancel }: { companyId: string; initialBarcode?: string; onSaved: (i: Item) => void; onCancel: () => void }) {
  const { t } = usePrefs();
  const locs = useLiveQuery(() => db.locations.where("companyId").equals(companyId).toArray(), [companyId]) ?? [];
  const [kind, setKind] = useState<ItemKind>("inventory");
  const [f, setF] = useState<Record<string, string>>({ barcode: initialBarcode ?? "" });
  const [err, setErr] = useState("");
  const v = (k: string) => f[k] ?? "";
  const num = (k: string) => (v(k).trim() === "" ? undefined : Number(v(k)));

  const save = async () => {
    if (!v("name").trim()) return setErr(t("name") + " *");
    const bc = v("barcode").trim();
    if (bc) {
      const clash = await db.items.where("barcodes").equals(bc).filter((i) => i.companyId === companyId).first();
      if (clash) return setErr(`${t("barcode")} → ${clash.name}`);
    }
    const item: Item = {
      id: uid(), companyId, kind, name: v("name").trim(), barcodes: bc ? [bc] : [], createdAt: Date.now(),
      ...(v("code") && { code: v("code").trim() }), ...(v("unit") && { unit: v("unit") }), ...(v("category") && { category: v("category") }),
      ...(num("bookQty") !== undefined && { bookQty: num("bookQty") }), ...(num("unitCost") !== undefined && { unitCost: num("unitCost") }),
      ...(v("locationId") && { locationId: v("locationId") }), ...(v("serial") && { serial: v("serial") }),
      ...(v("custodian") && { custodian: v("custodian") }), ...(v("notes") && { notes: v("notes") }),
    };
    await db.items.add(item); await log("create", "item", item.id);
    onSaved(item);
  };

  const input = (k: string, label: string, type = "text") => (
    <label className="grid gap-1"><span className="label-xs">{label}</span>
      <input className="field num" type={type} inputMode={type === "number" ? "decimal" : undefined} value={v(k)} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  );

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="flex gap-1 sm:col-span-2">
        {(["inventory", "asset"] as const).map((k) => <button key={k} className={`btn flex-1 ${kind === k ? "btn-primary" : ""}`} onClick={() => setKind(k)}>{t(k)}</button>)}
      </div>
      <div className="sm:col-span-2">{input("name", t("name") + " *")}</div>
      {input("code", t("code"))}{input("barcode", t("barcode"))}
      {input("category", t("category"))}{input("unit", t("unit"))}
      {input("bookQty", t("bookQty"), "number")}{input("unitCost", t("cost"), "number")}
      <label className="grid gap-1"><span className="label-xs">{t("location")}</span>
        <select className="field" value={v("locationId")} onChange={(e) => setF({ ...f, locationId: e.target.value })}><option value="">—</option>{locs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
      {kind === "asset" ? input("serial", t("serial")) : <span />}
      {kind === "asset" && input("custodian", t("custodian"))}
      <div className="sm:col-span-2">{input("notes", t("notes"))}</div>
      {err && <p className="text-sm text-destructive sm:col-span-2">{err}</p>}
      <div className="flex gap-2 sm:col-span-2"><button className="btn btn-primary" onClick={save}>{t("save")}</button><button className="btn btn-ghost" onClick={onCancel}>{t("cancel")}</button></div>
    </div>
  );
}

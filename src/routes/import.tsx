import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import * as XLSX from "xlsx";
import { Download } from "lucide-react";
import { db, uid, log, type Item, type ItemKind } from "@/lib/db";
import { useCompany, meta } from "@/lib/hooks";
import { usePrefs } from "@/lib/prefs";
import { PageHeader } from "@/components/AppShell";

export const Route = createFileRoute("/import")({
  head: () => meta("Import", "Import inventory and assets from Excel or CSV with column mapping."),
  component: Import,
});

const FIELDS = ["code", "barcode", "name", "category", "unit", "bookQty", "unitCost", "serial", "custodian", "notes"] as const;
type Field = (typeof FIELDS)[number];
const GUESS: Record<Field, RegExp> = {
  code: /code|كود|رمز/i, barcode: /bar|باركود/i, name: /name|desc|اسم|بيان|صنف/i, category: /categ|تصنيف|فئة/i, unit: /unit|uom|وحدة/i,
  bookQty: /qty|quant|كمية|رصيد/i, unitCost: /cost|price|تكلفة|سعر/i, serial: /serial|تسلسل/i, custodian: /custod|عهدة|مسؤول/i, notes: /note|ملاحظ/i,
};

function Import() {
  const { t } = usePrefs();
  const { company } = useCompany();
  const [wb, setWb] = useState<XLSX.WorkBook | null>(null); const [sheet, setSheet] = useState("");
  const [headerRow, setHeaderRow] = useState(1); const [map, setMap] = useState<Record<number, Field | "">>({});
  const [kind, setKind] = useState<ItemKind>("inventory"); const [msg, setMsg] = useState("");
  const rows: string[][] = wb && sheet ? XLSX.utils.sheet_to_json<string[]>(wb.Sheets[sheet]!, { header: 1, raw: false, defval: "" }) : [];
  const headers = rows[headerRow - 1] ?? []; const body = rows.slice(headerRow).filter((r) => r.some((c) => String(c).trim()));

  const autoMap = (h: string[]) => { const m: Record<number, Field | ""> = {}; h.forEach((x, i) => { m[i] = FIELDS.find((f) => GUESS[f].test(String(x))) ?? ""; }); setMap(m); };
  const onFile = async (f: File) => {
    const w = XLSX.read(await f.arrayBuffer(), { type: "array", raw: true, cellText: true });
    setWb(w); const s = w.SheetNames[0] ?? ""; setSheet(s); setHeaderRow(1); setMsg("");
    autoMap((XLSX.utils.sheet_to_json<string[]>(w.Sheets[s]!, { header: 1, raw: false, defval: "" })[0]) ?? []);
  };
  const build = () => body.map((r) => { const o: Partial<Record<Field, string>> = {}; Object.entries(map).forEach(([i, f]) => { if (f) o[f] = String(r[Number(i)] ?? "").trim(); }); return o; });
  const doImport = async () => {
    if (!company) return;
    const existing = await db.items.where("companyId").equals(company.id).toArray();
    const seen = new Set([...existing.flatMap((i) => i.barcodes), ...existing.map((i) => i.code).filter(Boolean)] as string[]);
    let ok = 0, dup = 0; const items: Item[] = [];
    for (const o of build()) {
      if (!o.name) continue;
      if ((o.barcode && seen.has(o.barcode)) || (o.code && seen.has(o.code))) { dup++; continue; }
      if (o.barcode) seen.add(o.barcode); if (o.code) seen.add(o.code);
      const n = (s?: string) => (s && !isNaN(Number(s)) ? Number(s) : undefined);
      items.push({ id: uid(), companyId: company.id, kind, name: o.name, barcodes: o.barcode ? [o.barcode] : [], createdAt: Date.now(),
        ...(o.code && { code: o.code }), ...(o.category && { category: o.category }), ...(o.unit && { unit: o.unit }),
        ...(n(o.bookQty) !== undefined && { bookQty: n(o.bookQty) }), ...(n(o.unitCost) !== undefined && { unitCost: n(o.unitCost) }),
        ...(o.serial && { serial: o.serial }), ...(o.custodian && { custodian: o.custodian }), ...(o.notes && { notes: o.notes }) });
      ok++;
    }
    await db.items.bulkAdd(items); await log("import", "items", company.id, `${ok}`);
    setMsg(`${ok} ${t("rowsReady")} · ${dup} ${t("duplicates")}`); setWb(null);
  };
  const template = () => {
    const ws = XLSX.utils.aoa_to_sheet([["كود الصنف", "الباركود", "اسم الصنف", "التصنيف", "الوحدة", "الكمية الدفترية", "تكلفة الوحدة"]]);
    const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, ws, "Items"); XLSX.writeFile(w, "jard-template.xlsx");
  };

  if (!company) return <p className="text-muted-foreground">{t("noCompany")}</p>;
  return (
    <>
      <PageHeader title={t("import")} actions={<button className="btn" onClick={template}><Download className="size-4" />{t("template")}</button>} />
      <p className="mb-4 text-sm text-muted-foreground">{t("importHint")}</p>
      <div className="panel mb-4 grid gap-3 p-5 sm:grid-cols-4">
        <input className="field pt-2 sm:col-span-2" type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <select className="field" value={kind} onChange={(e) => setKind(e.target.value as ItemKind)}><option value="inventory">{t("inventory")}</option><option value="asset">{t("asset")}</option></select>
        {wb && <select className="field" value={sheet} onChange={(e) => setSheet(e.target.value)}>{wb.SheetNames.map((s) => <option key={s}>{s}</option>)}</select>}
        {wb && <label className="grid gap-1"><span className="label-xs">{t("headerRow")}</span><input className="field num" type="number" min={1} value={headerRow} onChange={(e) => { const v = Math.max(1, Number(e.target.value)); setHeaderRow(v); autoMap(rows[v - 1] ?? []); }} /></label>}
      </div>
      {msg && <div className="panel mb-4 p-4 text-sm">{msg}</div>}
      {wb && (
        <>
          <div className="panel mb-4 overflow-x-auto">
            <table className="text-sm"><thead><tr>{headers.map((h, i) => (
              <th key={i} className="min-w-36 p-2 text-start align-top"><div className="mb-1 truncate font-medium">{String(h)}</div>
                <select className="field" value={map[i] ?? ""} onChange={(e) => setMap({ ...map, [i]: e.target.value as Field })}><option value="">{t("ignore")}</option>{FIELDS.map((f) => <option key={f} value={f}>{f}</option>)}</select></th>))}</tr></thead>
              <tbody className="divide-y">{body.slice(0, 8).map((r, i) => <tr key={i}>{headers.map((_, j) => <td key={j} className="num p-2">{String(r[j] ?? "")}</td>)}</tr>)}</tbody></table>
          </div>
          <button className="btn btn-primary" onClick={doImport}>{t("importNow")} ({body.length})</button>
        </>
      )}
    </>
  );
}

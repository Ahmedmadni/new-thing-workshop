import { useState } from "react";
import * as XLSX from "xlsx";
import { guessColumns, labels, mapRows, readRows, readWorkbook } from "@/lib/field/spreadsheet";
import { usePrefs } from "@/lib/prefs";
import { Button } from "./ui/button";
export function SpreadsheetImport({
  fields,
  onImport,
  inputLabel,
}: {
  fields: readonly string[];
  inputLabel?: string;
  onImport: (rows: Record<string, unknown>[]) => Promise<string>;
}) {
  const { lang } = usePrefs();
  const l = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [wb, setWb] = useState<XLSX.WorkBook | null>(null);
  const [sheet, setSheet] = useState("");
  const [header, setHeader] = useState(1);
  const [mapping, setMapping] = useState<Record<number, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = wb ? readRows(wb, sheet) : [];
  const headers = rows[header - 1] ?? [];
  const body = rows.slice(header);
  const mapped = mapRows(body, mapping, fields);
  const previewFields = fields.filter((f) => Object.values(mapping).includes(f));
  const file = async (f: File) => {
    try {
      const w = readWorkbook(await f.arrayBuffer(), f.name);
      const s = w.SheetNames[0] ?? "";
      setWb(w);
      setSheet(s);
      setHeader(1);
      setMapping(guessColumns(readRows(w, s)[0] ?? [], fields));
      setMessage("");
    } catch (e) {
      setMessage(String(e));
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      setMessage(await onImport(mapped));
      setWb(null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="grid gap-4">
      <input
        aria-label={inputLabel ?? l("ملف الاستيراد", "Import file")}
        className="field py-2"
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void file(f);
          e.target.value = "";
        }}
      />
      {wb && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">
              <span className="label-xs">{l("ورقة العمل", "Worksheet")}</span>
              <select
                className="field"
                value={sheet}
                onChange={(e) => {
                  const s = e.target.value;
                  setSheet(s);
                  setMapping(guessColumns(readRows(wb, s)[header - 1] ?? [], fields));
                }}
              >
                {wb.SheetNames.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              <span className="label-xs">{l("صف العناوين", "Header row")}</span>
              <input
                className="field"
                type="number"
                min={1}
                value={header}
                onChange={(e) => {
                  const n = Math.max(1, Number(e.target.value));
                  setHeader(n);
                  setMapping(guessColumns(rows[n - 1] ?? [], fields));
                }}
              />
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {headers.map((h, index) => (
              <label key={index} className="grid gap-1">
                <span className="label-xs break-words">{h}</span>
                <select
                  aria-label={h}
                  className="field"
                  value={mapping[index] ?? ""}
                  onChange={(e) => setMapping({ ...mapping, [index]: e.target.value })}
                >
                  <option value="">{l("تجاهل", "Ignore")}</option>
                  {fields.map((f) => (
                    <option key={f} value={f}>
                      {labels[f]?.[lang === "ar" ? 0 : 1] ?? f}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="overflow-x-auto border">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  {previewFields.map((f) => (
                    <th key={f} className="p-2 text-start">
                      {labels[f]?.[lang === "ar" ? 0 : 1] ?? f}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {mapped.slice(0, 8).map((r, i) => (
                  <tr key={i} className="border-t">
                    {previewFields.map((f) => (
                      <td key={f} className="p-2">
                        {String(r[f] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {Object.values(mapping).filter(Boolean).length !==
            new Set(Object.values(mapping).filter(Boolean)).size && (
            <p className="text-destructive">
              {l("حقل معين أكثر من مرة", "A field is mapped more than once")}
            </p>
          )}
          <Button
            disabled={
              busy ||
              !mapped.length ||
              !previewFields.includes("name") ||
              Object.values(mapping).filter(Boolean).length !==
                new Set(Object.values(mapping).filter(Boolean)).size
            }
            onClick={() => void save()}
          >
            {l("اعتماد الاستيراد", "Confirm import")} ({mapped.length})
          </Button>
        </>
      )}
      {message && (
        <p role="status" className="whitespace-pre-line border-s-2 ps-3 text-sm">
          {message}
        </p>
      )}
    </section>
  );
}

import * as XLSX from "xlsx";
import JSZip from "jszip";
import {isAndroidBuild,saveNativeBlob} from "../native-platform";
export const catalogFields = [
  "name",
  "nameEn",
  "code",
  "assetNumber",
  "barcode",
  "category",
  "unit",
  "serial",
  "manufacturer",
  "model",
  "notes",
] as const;
export const bookFields = [
  "id",
  "kind",
  ...catalogFields,
  "bookQty",
  "unitCost",
  "totalValue",
  "acquisitionCost",
  "depreciation",
  "netValue",
  "location",
  "custodian",
  "balanceDate",
  "currency",
] as const;
export const labels: Record<string, [string, string]> = {
  physicalQty: ["الكمية الفعلية", "Physical quantity"],
  countedAt: ["وقت العد", "Count time"],
  countedBy: ["القائم بالجرد", "Counted by"],
  condition: ["الحالة", "Condition"],
  originalId: ["معرف الدليل", "Catalog ID"],
  recordId: ["معرف العد", "Count ID"],
  name: ["البيان", "Description"],
  nameEn: ["البيان الإنجليزي", "English description"],
  code: ["كود الصنف", "Item code"],
  assetNumber: ["رقم الأصل", "Asset number"],
  barcode: ["الباركود", "Barcode"],
  category: ["التصنيف", "Category"],
  unit: ["الوحدة", "Unit"],
  serial: ["الرقم التسلسلي", "Serial number"],
  manufacturer: ["الشركة المصنعة", "Manufacturer"],
  model: ["الموديل", "Model"],
  notes: ["الملاحظات", "Notes"],
  bookQty: ["الكمية الدفترية", "Book quantity"],
  unitCost: ["تكلفة الوحدة", "Unit cost"],
  totalValue: ["إجمالي القيمة", "Total value"],
  acquisitionCost: ["تكلفة الاقتناء", "Acquisition cost"],
  depreciation: ["مجمع الإهلاك", "Accumulated depreciation"],
  netValue: ["صافي القيمة الدفترية", "Net book value"],
  location: ["الموقع الدفتري", "Book location"],
  custodian: ["العهدة", "Custodian"],
  balanceDate: ["تاريخ الرصيد", "Balance date"],
  currency: ["العملة", "Currency"],
  id: ["معرف السجل", "Record ID"],
  kind: ["نوع السجل", "Record kind"],
};
const aliases: Record<string, RegExp> = {
  physicalQty: /physical.?qty|actual.?qty|الكمية الفعلية/i,
  countedAt: /counted.?at|وقت العد/i,
  countedBy: /counted.?by|القائم بالجرد/i,
  condition: /condition|الحالة/i,
  originalId: /original.?id|معرف الدليل/i,
  recordId: /record.?id|معرف العد/i,
  nameEn: /english|الإنجليزي|الانجليزي/i,
  assetNumber: /asset\s*(number|id)|رقم\s*الأصل|رقم\s*الاصل/i,
  code: /item\s*code|sku|^code$|كود|رمز/i,
  barcode: /bar.?code|باركود/i,
  serial: /serial|تسلسلي/i,
  bookQty: /book.*(qty|quant)|balance.*qty|الكمية.*الدفتر|رصيد|^quantity$|^qty$/i,
  unitCost: /unit.?cost|تكلفة الوحدة|^cost$/i,
  acquisitionCost: /acquisition|اقتناء/i,
  depreciation: /depreciation|إهلاك|اهلاك/i,
  netValue: /net.*value|صافي.*قيمة/i,
  totalValue: /total.*value|إجمالي.*قيمة/i,
  location: /location|موقع/i,
  balanceDate: /balance.*date|تاريخ.*رصيد/i,
  name: /desc|item.?name|asset.?name|^name$|بيان|اسم/i,
  category: /category|تصنيف|فئة/i,
  unit: /^unit$|uom|وحدة/i,
  manufacturer: /manufact|مصنع|صانع/i,
  model: /model|موديل|طراز/i,
  notes: /notes|ملاحظ/i,
  custodian: /custod|عهدة/i,
  currency: /currency|عملة/i,
  id: /^id$|معرف/i,
  kind: /kind|نوع.*سجل/i,
};
function normalizeHeader(s: string) { return s.normalize('NFKC').trim().toLowerCase().replace(/\p{M}/gu,'').replace(/[ـ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/[\s_-]+/g,''); }
export function guessColumns(headers: string[], fields: readonly string[]) {
  const result: Record<number, string> = {};
  const used = new Set<string>();
  for (const [i, h] of headers.entries()) {
    const normalized = normalizeHeader(h);
    if (!normalized) continue;
    // Resolve semantics before checking allowed fields. A financial heading
    // must not fall through to a broad identity alias (e.g. تكلفة الوحدة).
    const exact = Object.keys(labels).find(f =>
      [f, ...labels[f]!].some(value => normalizeHeader(value) === normalized));
    const field = exact ?? Object.keys(aliases).find(f => aliases[f]?.test(h.trim()));
    if (field && fields.includes(field) && !used.has(field)) {
      result[i] = field;
      used.add(field);
    }
  }
  return result;
}
export function readRows(workbook: XLSX.WorkBook, sheet: string): string[][] {
  const ws = workbook.Sheets[sheet];
  return ws ? XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: "" }) : [];
}
export function readWorkbook(bytes: ArrayBuffer, filename: string): XLSX.WorkBook {
  if (/\.csv$/i.test(filename)) {
    const prefix = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
    const encoding =
      prefix[0] === 255 && prefix[1] === 254
        ? "utf-16le"
        : prefix[0] === 254 && prefix[1] === 255
          ? "utf-16be"
          : "utf-8";
    return XLSX.read(new TextDecoder(encoding).decode(bytes), { type: "string", raw: true });
  }
  return XLSX.read(bytes, { type: "array", cellText: true, cellNF: true });
}
export function mapRows(
  rows: string[][],
  mapping: Record<number, string>,
  fields: readonly string[],
) {
  return rows
    .filter((r) => r.some((c) => c.trim()))
    .map((r) => {
      const out: Record<string, unknown> = {};
      for (const [index, field] of Object.entries(mapping))
        if (fields.includes(field)) out[field] = String(r[Number(index)] ?? "").trim();
      return out;
    });
}
export function safeText(s: string) {
  return /^[\s]*[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}
export function addSheet(w: XLSX.WorkBook, name: string, rows: Record<string, unknown>[]) {
  const safe = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([k, v]) => [k, typeof v === "string" ? safeText(v) : v]),
    ),
  );
  const ws = XLSX.utils.json_to_sheet(safe.length ? safe : [{ "لا توجد سجلات / No records": "" }]);
  ws["!autofilter"] = { ref: ws["!ref"] ?? "A1" };
  ws["!cols"] = Object.keys(safe[0] ?? {}).map(() => ({ wch: 23 }));
  XLSX.utils.book_append_sheet(w, ws, name.slice(0, 31));
  w.Workbook = { ...w.Workbook, Views: [{ RTL: true }] };
}
export async function download(data: BlobPart, name: string, type = "application/octet-stream") {
  const blob=new Blob([data],{type});if(isAndroidBuild){await saveNativeBlob(blob,name);return;}
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function template(kind: string, accounting = false) {
  const w = XLSX.utils.book_new();
  const fields = accounting ? bookFields : catalogFields;
  XLSX.utils.book_append_sheet(
    w,
    XLSX.utils.aoa_to_sheet([fields.map((f) => labels[f]?.[0] ?? f)]),
    kind.slice(0, 31),
  );
  void downloadWorkbook(w,`jard-${accounting ? "balances" : "catalog"}-${kind}.xlsx`).catch(e=>window.alert(String(e)));
}

/**
 * The free xlsx build writes sheet views without a frozen pane, so headers
 * scroll away. Inject the pane into each worksheet part after writing; the
 * result is still a plain workbook that reads back unchanged.
 */
const PANE = '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>';
const SHEET_VIEW = /<sheetView\b([^>]*?)(\/?)>/;
export async function freezeHeaderRows(input: ArrayBuffer | Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const zip = await JSZip.loadAsync(input);
  const sheets = Object.keys(zip.files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n));
  for (const name of sheets) {
    const file = zip.file(name);
    if (!file) continue;
    const xml = await file.async('string');
    if (xml.includes('<pane ')) continue;
    const match = SHEET_VIEW.exec(xml);
    if (!match) continue;
    const [, attrs, selfClosing] = match;
    const patched = selfClosing
      ? xml.replace(SHEET_VIEW, `<sheetView${attrs}>${PANE}</sheetView>`)
      : xml.replace(SHEET_VIEW, `<sheetView${attrs}>${PANE}`);
    zip.file(name, patched);
  }
  return new Uint8Array(await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }));
}
export async function workbookBytes(w: XLSX.WorkBook): Promise<Uint8Array<ArrayBuffer>> {
  const raw = XLSX.write(w, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return freezeHeaderRows(new Uint8Array(raw));
}
export async function downloadWorkbook(w:XLSX.WorkBook,name:string){await download(await workbookBytes(w),name,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');}

// @vitest-environment node
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import JSZip from "jszip";
import { fieldDb } from "../field/db";
import {
  sanitizeCatalog,
  validateCount,
  activeCounts,
  type FieldSession,
  type FieldCount,
  type FieldBundle,
} from "../field/model";
import {
  createFieldSession,
  importCatalog,
  recordCount,
  transitionSession,
  reopenSession,
  lookupItems,
  linkFieldBarcode,
} from "../field/services";
import { createPackage, parsePackage, validateBundle, fieldWorkbook, bundleFor } from "../field/package";
import {
  mapRows,
  readRows,
  readWorkbook,
  guessColumns,
  catalogFields,
  safeText,
} from "../field/spreadsheet";
import {
  parseBalances,
  discrepancy,
  suggestMatches,
  refreshMatches,
  importField,
  reviewMatch,
  mergeCounts,
  approveAccounting,
  accountingRows,
  normalizeName,
} from "./engine";
import { accountingWorkbook } from "./reports";
import { lockVault, unlockVault, saveVault } from "./vault";
import { db } from "../db";
import { migrateLegacy } from "../migration";
import type { AccountingSession, BookBalance } from "./model";
const item = (kind: "inventory" | "asset" = "inventory") =>
  sanitizeCatalog(
    { id: "item", name: "مضخة", code: "00012", barcode: "001234", unit: "قطعة" },
    "company",
    kind,
  );
const session = (): FieldSession => ({
  id: "field",
  companyId: "company",
  name: "جرد الاختبار",
  date: "2026-11-24",
  owner: "Tester",
  committee: "",
  type: "mixed",
  mode: "quantity",
  status: "active",
  locationIds: ["A"],
  revision: 1,
  catalog: [item()],
  createdAt: Date.now(),
  catalogVersion: "catalog",
});
const count = (qty = 7): FieldCount => ({
  id: "count",
  sessionId: "field",
  item: item(),
  qty,
  locationId: "A",
  condition: "",
  notes: "",
  fieldDescription: "",
  custodian: "",
  unit: "قطعة",
  at: Date.parse("2026-11-24T10:00:00Z"),
  by: "Tester",
  source: "manual",
  recountOf: "",
  discovered: false,
  needsReview: false,
});
const bundle = (): FieldBundle => ({
  schemaVersion: 2,
  exportId: "export",
  exportedAt: "2026-11-24T10:00:00Z",
  company: { id: "company", name: "شركة الاختبار" },
  session: {...session(),status:'delivered'},
  catalog: [item()],
  counts: [count()],
  locations: [{ id: "A", companyId: "company", name: "A", type: "warehouse" }],
  auditLog: [],
});
const book = (): BookBalance =>
  parseBalances([
    {
      id: "book",
      name: "مضخة",
      code: "00012",
      barcode: "001234",
      unit: "قطعة",
      bookQty: 10,
      unitCost: 5,
      balanceDate: "2026-11-24",
      currency: "SAR",
    },
  ])[0] ??
  (() => {
    throw new Error("Missing fixture");
  })();
const accounting = (): AccountingSession => ({
  id: "rec",
  companyId: "company",
  companyName: "شركة الاختبار",
  name: "مطابقة الاختبار",
  cutoff: "2026-11-24",
  scope: "A",
  createdAt: Date.now(),
  status: "review",
  fields: [bundle()],
  snapshots: [{ id: "snapshot", importedAt: Date.now(), rows: [book()] }],
  matches: [{ fieldId: "count", bookId: "book", state: "exact", reason: "code", approved: true }],
  reviews: [],
  movementsReviewed: false,
});
beforeEach(async () => {
  await Promise.all(fieldDb.tables.map((t) => t.clear()));
  await Promise.all(db.tables.map((t) => t.clear()));
  lockVault();
});
afterEach(() => lockVault());
describe("Phase 02 business rules", () => {
  it("blocks barcode changes after field delivery", async () => {
    await fieldDb.sessions.add({ ...session(), status: "delivered" });
    await expect(linkFieldBarcode("field", "item", "00999")).rejects.toThrow(/locked/);
    expect((await fieldDb.sessions.get("field"))?.catalog[0]?.barcodes).toEqual(["001234"]);
  });
  it("records confirmed barcode linking without changing the original description", async () => {
    await fieldDb.sessions.add(session());
    const result = await linkFieldBarcode("field", "item", "00999");
    expect(result.name).toBe("مضخة");
    expect(result.barcodes).toEqual(["001234", "00999"]);
    expect((await fieldDb.auditLog.toArray())[0]?.action).toBe("barcode-linked");
  });
  it("reads UTF-8 Arabic CSV and preserves barcode leading zeros", () => {
    const bytes = new TextEncoder().encode("Description,Barcode\nمضخة,001234\n");
    const w = readWorkbook(bytes.buffer, "catalog.csv");
    expect(readRows(w, w.SheetNames[0] ?? "")[1]).toEqual(["مضخة", "001234"]);
  });
  it("imports description-only catalog with a unique UUID", async () => {
    await importCatalog([{ name: "بدون باركود" }, { name: "بدون باركود" }], "company", "inventory");
    const rows = await fieldDb.catalog.toArray();
    expect(rows).toHaveLength(2);
    expect(rows[0]?.id).not.toBe(rows[1]?.id);
    expect(rows[0]?.barcodes).toEqual([]);
  });
  it("never persists financial columns in catalog", async () => {
    await importCatalog(
      [{ name: "مضخة", bookQty: 100, unitCost: 400, netValue: 500, price: 600 }],
      "company",
      "inventory",
    );
    const rows = await fieldDb.catalog.toArray();
    expect(rows[0]).not.toHaveProperty("bookQty");
    expect(rows[0]).not.toHaveProperty("unitCost");
    expect(rows[0]).not.toHaveProperty("netValue");
  });
  it("retains leading zeros in formatted workbook cells", () => {
    const w = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["Item Code", "Description"],
      [12, "مضخة"],
    ]);
    ws["A2"] = { t: "n", v: 12, z: "00000" };
    XLSX.utils.book_append_sheet(w, ws, "Catalog");
    const imported = XLSX.read(XLSX.write(w, { type: "array", bookType: "xlsx" }), {
      type: "array",
      cellNF: true,
    });
    expect(readRows(imported, "Catalog")[1]?.[0]).toBe("00012");
  });
  it("mapping omits book columns entirely for field catalog", () => {
    const headers = ["Description", "Item Code", "Book Qty", "Unit Cost"];
    const mapped = mapRows(
      [["مضخة", "00012", "100", "500"]],
      guessColumns(headers, catalogFields),
      catalogFields,
    );
    expect(mapped).toEqual([{ name: "مضخة", code: "00012" }]);
  });
  it("finds a barcode and preserves the imported description", () => {
    expect(lookupItems(session(), "001234")[0]?.name).toBe("مضخة");
  });
  it("counts an individual asset without barcode or asset number", async () => {
    const s = { ...session(), catalog: [] };
    await fieldDb.sessions.add(s);
    const i = sanitizeCatalog({ name: "أصل بلا رقم" }, "company", "asset");
    const c = await recordCount(s.id, i, { ...count(1), source: "manual", recountOf: "" });
    expect(c.qty).toBe(1);
    expect(c.item.barcodes).toEqual([]);
  });
  it("prevents repeated individual assets", () => {
    const i = item("asset");
    expect(() => validateCount(session(), i, 1, [{ ...count(1), item: i }])).toThrow(
      /already counted/,
    );
  });
  it("rejects negative quantities", () => {
    expect(() => validateCount(session(), item(), -1, [])).toThrow(/nonnegative/);
  });
  it("rejects fractional individual assets", () => {
    expect(() => validateCount(session(), item("asset"), 0.5, [])).toThrow(/0 or 1/);
  });
  it("allows decimal quantities for inventory", () => {
    expect(() => validateCount(session(), item(), 0.75, [])).not.toThrow();
  });
  it("allows intentional repeated units with same barcode", () => {
    expect(() => validateCount(session(), item(), 1, [count(1)])).not.toThrow();
  });
  it("keeps separate counts at different locations", () => {
    expect(activeCounts([count(2), { ...count(3), id: "countB", locationId: "B" }])).toHaveLength(
      2,
    );
  });
  it("distinguishes explicit zero from uncounted", () => {
    expect(discrepancy(count(0), book(), true).diff).toBe(-10);
    expect(discrepancy(undefined, book(), true)).toEqual({
      state: "not_counted",
      diff: null,
      value: null,
    });
  });
  it("recount retains prior event and replaces only its effective result", () => {
    const prior = count(7);
    const next = { ...count(8), id: "new", recountOf: prior.id };
    const events = [prior, next];
    expect(events).toHaveLength(2);
    expect(activeCounts(events).map((c) => c.qty)).toEqual([8]);
  });
  it("locks delivered sessions", () => {
    expect(() => validateCount({ ...session(), status: "delivered" }, item(), 1, [])).toThrow(
      /locked/,
    );
  });
  it("freezes catalog at session creation", async () => {
    const i = item();
    await fieldDb.catalog.add(i);
    const {
      id: _id,
      createdAt: _at,
      catalog: _catalog,
      revision: _revision,
      catalogVersion: _version,
      ...s
    } = session();
    const id = await createFieldSession(s, true);
    await fieldDb.catalog.update(i.id, { name: "Modified" });
    expect((await fieldDb.sessions.get(id))?.catalog[0]?.name).toBe("مضخة");
  });
  it("reopening creates a new revision and preserves delivered original", async () => {
    await fieldDb.sessions.add({ ...session(), status: "delivered" });
    await fieldDb.counts.add(count());
    const id = await reopenSession("field", "تصحيح موثق");
    expect((await fieldDb.sessions.get(id))?.revision).toBe(2);
    expect((await fieldDb.sessions.get("field"))?.status).toBe("delivered");
  });
  it("persists counts across closing and reopening local storage", async () => {
    await fieldDb.sessions.add(session());
    await fieldDb.counts.add(count());
    fieldDb.close();
    await fieldDb.open();
    expect((await fieldDb.counts.get("count"))?.qty).toBe(7);
  });
  it("exports seven field worksheets without financial values", () => {
    const w = fieldWorkbook(bundle());
    expect(w.SheetNames).toHaveLength(7);
    expect(JSON.stringify(w)).not.toContain("bookQty");
    expect(JSON.stringify(w)).not.toContain("unitCost");
  });
  it("round-trips a checksummed JARD package", async () => {
    const bytes = await createPackage(bundle());
    const restored = await parsePackage(bytes.buffer);
    expect(restored.counts[0]?.qty).toBe(7);
    expect(restored.session.id).toBe("field");
  });
  it("keeps the header row frozen in the workbook stored inside a JARD package", async () => {
    const pkg = await JSZip.loadAsync(await createPackage(bundle()));
    const inner = await JSZip.loadAsync(await pkg.file("field-results.xlsx")!.async("arraybuffer"));
    const sheets = Object.keys(inner.files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n));
    expect(sheets.length).toBeGreaterThan(0);
    for (const n of sheets) expect(await inner.file(n)!.async("string")).toContain('state="frozen"');
  });
  it("saves photo evidence atomically with the count, and transfers it via JARD", async () => {
    await fieldDb.sessions.add(session());
    const data = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aPp0AAAAASUVORK5CYII=";
    const blob = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: "image/png" });
    const saved = await recordCount("field", item(), count(), [blob]);
    expect(await fieldDb.evidence.where("countId").equals(saved.id).count()).toBe(1);
    const exported = await bundleFor("field");
    expect(exported.photos?.[0]?.data).toBe(data);
    const bytes = await createPackage(exported);
    const restored = await parsePackage(bytes.buffer);
    expect(restored.photos?.[0]).toMatchObject({ countId: saved.id, data, mime: "image/png" });
    await transitionSession("field", "completed");
    await transitionSession("field", "delivered");
    await expect(recordCount("field", item(), count(), [blob])).rejects.toThrow(/locked/);
    expect(await fieldDb.evidence.count()).toBe(1);
    const next = await reopenSession("field", "revision");
    expect((await bundleFor(next)).photos).toHaveLength(1);
  });
  it("rejects invalid and orphaned photos without writing a count", async () => {
    await fieldDb.sessions.add(session());
    await expect(recordCount("field", item(), count(), [new Blob(["bad"], { type: "image/png" })])).rejects.toThrow(/Invalid image/);
    expect(await fieldDb.counts.count()).toBe(0);
    expect(() => validateBundle({ ...bundle(), photos: [{ id: "photo", countId: "missing", mime: "image/png", at: 1, data: "AAAA" }] })).toThrow(/Invalid photo reference/);
  });
  it("rejects damaged JARD files", async () => {
    const zip = await JSZip.loadAsync(await createPackage(bundle()));
    zip.file("counts.json", "[]");
    const bytes = await zip.generateAsync({ type: "arraybuffer" });
    await expect(parsePackage(bytes)).rejects.toThrow(/Checksum/);
  });
  it("strips injected financial data from incoming field packages", () => {
    const b = bundle();
    const restored = validateBundle({
      ...b,
      catalog: [{ ...item(), bookQty: 100 }],
      session: { ...b.session, bookQty: 50 },
      counts: [{ ...count(), unitCost: 400 }],
    });
    expect(restored.catalog[0]).not.toHaveProperty("bookQty");
    expect(restored.session).not.toHaveProperty("bookQty");
    expect(restored.counts[0]).not.toHaveProperty("unitCost");
  });
  it("detects duplicate import of a session revision", () => {
    expect(() => importField(accounting(), bundle())).toThrow(/Duplicate session/);
  });
  it("rejects overlapping scopes without merging", () => {
    const b = bundle();
    b.session = { ...b.session, id: "other", catalogVersion: "other" };
    expect(() => importField(accounting(), b)).toThrow(/Overlapping/);
  });
  it("rejects duplicate count IDs even across disjoint sessions", () => {
    const b = bundle();
    b.session = { ...b.session, id: "other", catalogVersion: "other", locationIds: ["B"] };
    b.counts = b.counts.map(c => ({ ...c, sessionId: "other", locationId: "B" }));
    expect(() => importField(accounting(), b)).toThrow(/Duplicate count ID/);
  });
  it("imports optional financial values as unavailable", () => {
    expect(parseBalances([{ name: "مضخة", bookQty: 10 }])[0]?.unitCost).toBeNull();
  });
  it("matches exact item code", () => {
    expect(suggestMatches([count()], [book()])[0]?.state).toBe("exact");
  });
  it("matches barcode when no matching code is available", () => {
    expect(
      suggestMatches([{ ...count(), item: { ...item(), code: "" } }], [book()])[0]?.reason,
    ).toBe("barcode");
  });
  it("detects ambiguous shared barcodes", () => {
    const b = book();
    expect(
      suggestMatches(
        [{ ...count(), item: { ...item(), code: "" } }],
        [b, { ...b, id: "book2", code: "other" }],
      )[0]?.state,
    ).toBe("ambiguous");
  });
  it("names only produce suggestions, not approved automatic matches", () => {
    const f = { ...count(), item: { ...item(), code: "", barcodes: [] } };
    expect(suggestMatches([f], [book()])[0]).toMatchObject({ state: "suggested", approved: false });
  });
  it("normalizes Arabic suggestions without changing original name", () => {
    expect(normalizeName("أَصْل")).toBe("اصل");
    expect(item().name).toBe("مضخة");
  });
  it("manual approval records reason and review history", () => {
    const next = reviewMatch(accounting(), "count", "book", "تأكيد الكود");
    expect(next.matches[0]?.state).toBe("manual");
    expect(next.reviews[0]?.reason).toBe("تأكيد الكود");
  });
  it("computes shortage -3 and value -15 from physical 7 and book 10 at cost 5", () => {
    expect(discrepancy(count(7), book(), true)).toEqual({
      state: "shortage",
      diff: -3,
      value: -15,
    });
  });
  it("computes surplus 2 and value 10 from physical 12", () => {
    expect(discrepancy(count(12), book(), true)).toEqual({ state: "surplus", diff: 2, value: 10 });
  });
  it("missing cost remains null, never financial zero", () => {
    expect(discrepancy(count(7), { ...book(), unitCost: null }, true).value).toBeNull();
  });
  it("does not calculate across conflicting units", () => {
    expect(discrepancy({ ...count(), unit: "kg" }, book(), true).state).toBe("unit_conflict");
  });
  it("requires movement review when dates differ", () => {
    const a = accounting();
    const b = a.snapshots[0];
    if (!b) throw new Error("Missing snapshot");
    b.rows = [{ ...book(), balanceDate: "2026-11-20" }];
    expect(() => approveAccounting(a, "اعتماد")).toThrow(/intervening/);
  });
  it("does not automatically merge overlapping counts", () => {
    const matches = suggestMatches([count(3), { ...count(4), id: "second" }], [book()]);
    expect(matches.every((m) => m.state === "duplicate" && !m.approved)).toBe(true);
  });
  it("explicit scope review consolidates quantities once", () => {
    const a = accounting();
    const b = a.fields[0];
    if (!b) throw new Error("Missing field");
    b.counts.push({ ...count(4), id: "second" });
    a.matches = suggestMatches(fieldRowsForTest(a), [book()]);
    const merged = mergeCounts(a, "book", "تمت مراجعة عدم التداخل");
    expect(accountingRows(merged)[0]?.diff).toBe(1);
  });
  it("does not approve a rerun match against a manually reserved balance", () => {
    const a = accounting();
    const b = a.fields[0]!;
    b.counts[0] = { ...count(), item: { ...item(), name: "Manual identification", code: "manual-only", barcodes: [] } };
    b.counts.push({ ...count(2), id: "second" });
    a.matches = [{ fieldId: "count", bookId: "book", state: "manual", reason: "reviewed", approved: true }];
    const next = refreshMatches(a);
    expect(next.find(m => m.fieldId === "count")?.approved).toBe(true);
    expect(next.find(m => m.fieldId === "second")).toMatchObject({ state: "duplicate", approved: false });
    expect(() => approveAccounting({ ...a, matches: next }, "review")).toThrow(/Pending/);
  });
  it("blocks duplicate approved balance matches and suppresses their financial values", () => {
    const a = accounting();
    a.fields[0]!.counts.push({ ...count(2), id: "second" });
    a.matches.push({ fieldId: "second", bookId: "book", state: "exact", reason: "code", approved: true });
    expect(accountingRows(a).every(r => r.value === null)).toBe(true);
    expect(() => approveAccounting(a, "review")).toThrow(/Duplicate matches/);
  });
  it("undoing a consolidated match restores separate pending counts", () => {
    const a = accounting();
    a.fields[0]!.counts.push({ ...count(4), id: "second" });
    a.matches = suggestMatches(fieldRowsForTest(a), [book()]);
    const merged = mergeCounts(a, "book", "reviewed");
    expect(() => reviewMatch(merged, "count", "book", "review")).toThrow(/Undo consolidation/);
    const undone = reviewMatch(merged, "count", "book", "undo", "reject");
    expect(undone.matches.map(m => m.fieldId).sort()).toEqual(["count", "second"]);
    expect(undone.matches.every(m => !m.approved)).toBe(true);
  });
  it("exports accounting report values and review sheets", () => {
    const w = accountingWorkbook(accounting());
    const ws = w.Sheets["Reconciliation"];
    if (!ws) throw new Error("Missing report");
    const rows = XLSX.utils.sheet_to_json<{ differenceValue: number }>(ws);
    expect(rows[0]?.differenceValue).toBe(-15);
    expect(w.SheetNames).toContain("Review log");
  });
  it("neutralizes CSV/Excel formula injection", () => {
    expect(safeText('=HYPERLINK("bad")')).toBe('\'=HYPERLINK("bad")');
  });
  it("preserves legacy data and migrates no financial fields", async () => {
    await db.companies.add({ id: "company", nameAr: "Legacy", currency: "SAR", createdAt: 1 });
    await db.items.add({
      id: "item",
      companyId: "company",
      kind: "inventory",
      name: "Legacy pump",
      barcodes: [],
      bookQty: 10,
      unitCost: 500,
      createdAt: 1,
    });
    await migrateLegacy();
    expect((await db.items.get("item"))?.unitCost).toBe(500);
    expect(await fieldDb.catalog.get("item")).not.toHaveProperty("unitCost");
    expect(await fieldDb.meta.get("legacy-v1")).toBeDefined();
  });
  it("vault requires password to read saved data after locking", async () => {
    const data = await unlockVault("phase02-test-password");
    await saveVault({ ...data, sessions: [accounting()] });
    lockVault();
    await expect(saveVault({ sessions: [] })).rejects.toThrow(/locked/);
    await expect(unlockVault("wrong-test-password")).rejects.toThrow(/Incorrect password/);
    const restored = await unlockVault("phase02-test-password");
    expect(restored.sessions[0]?.name).toBe("مطابقة الاختبار");
  });
});
function fieldRowsForTest(a: AccountingSession) {
  return a.fields.flatMap((b) => b.counts);
}

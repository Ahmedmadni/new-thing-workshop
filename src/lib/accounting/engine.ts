import { activeCounts } from '../field/model';
import type { AccountingSession, BookBalance, Match } from './model';
import type { FieldCount } from '../field/model';
export function normalizeName(v: string) { return v.normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
export function balances(session: AccountingSession) { return session.snapshots.flatMap(s => s.rows); }
export function fieldRows(session: AccountingSession) { return session.fields.flatMap(b => activeCounts(b.counts)); }
export function suggestMatches(fields: FieldCount[], books: BookBalance[]): Match[] {
  const matches = fields.map(f => {
    const i = f.item;
    const rules: [string, (b: BookBalance) => boolean][] = [
      ['original ID', b => b.id === i.id], ['code/asset number', b => !!(i.code && b.code === i.code) || !!(i.assetNumber && b.assetNumber === i.assetNumber)],
      ['barcode', b => !!b.barcode && i.barcodes.includes(b.barcode)], ['serial', b => !!i.serial && b.serial === i.serial],
    ];
    for (const [reason, test] of rules) {
      const candidates = books.filter(b => b.kind === i.kind && test(b));
      if (!candidates.length) continue;
      if (candidates.length > 1) return { fieldId: f.id, bookId: '', state: 'ambiguous' as const, reason, approved: false };
      const b = candidates[0]; if (!b) continue;
      if (f.unit && b.unit && f.unit !== b.unit) return { fieldId: f.id, bookId: b.id, state: 'unit_conflict' as const, reason, approved: false };
      if (f.needsReview) return { fieldId: f.id, bookId: b.id, state: 'pending' as const, reason: 'Field count needs review', approved: false };
      return { fieldId: f.id, bookId: b.id, state: 'exact' as const, reason, approved: true };
    }
    const names = books.filter(b => normalizeName(b.name) === normalizeName(i.name));
    return { fieldId: f.id, bookId: names.length === 1 ? names[0]?.id ?? '' : '', state: names.length ? 'suggested' as const : 'unmatched_field' as const, reason: names.length ? 'name only — review required' : 'No identifier match', approved: false };
  });
  // Multiple field events to one balance may overlap; never sum silently.
  const used = new Map<string, number>(); for (const m of matches) if (m.bookId) used.set(m.bookId, (used.get(m.bookId) ?? 0) + 1);
  return matches.map(m => m.bookId && (used.get(m.bookId) ?? 0) > 1 ? { ...m, state: 'duplicate', approved: false, reason: 'Multiple field counts target one balance — scope review required' } : m);
}
export function parseBalances(rows: Record<string, unknown>[]): BookBalance[] {
  const str = (r: Record<string, unknown>, k: string) => String(r[k] ?? '').trim();
  const number = (r: Record<string, unknown>, k: string): number | null => { const s = str(r, k); if (!s) return null; const n = Number(s.replace(/,/g, '')); if (!Number.isFinite(n)) throw new Error(`Invalid number: ${k}`); return n; };
  return rows.map((r, index) => {
    const name = str(r, 'name'); const bookQty = number(r, 'bookQty'); if (!name || bookQty === null || bookQty < 0) throw new Error(`صف ${index + 1}: البيان والرصيد غير السالب مطلوبان / Description and nonnegative book quantity required`);
    return { id: str(r, 'id') || crypto.randomUUID(), kind: str(r, 'kind') === 'asset' || str(r, 'assetNumber') ? 'asset' : 'inventory', name,
      code: str(r, 'code'), assetNumber: str(r, 'assetNumber'), barcode: str(r, 'barcode'), serial: str(r, 'serial'), unit: str(r, 'unit'), category: str(r, 'category'), location: str(r, 'location'), custodian: str(r, 'custodian'), balanceDate: str(r, 'balanceDate'), currency: str(r, 'currency'), bookQty,
      unitCost: number(r, 'unitCost'), totalValue: number(r, 'totalValue'), acquisitionCost: number(r, 'acquisitionCost'), depreciation: number(r, 'depreciation'), netValue: number(r, 'netValue') };
  });
}
export function importField(session: AccountingSession, bundle: AccountingSession['fields'][number]) {
  if (bundle.company.id !== session.companyId) throw new Error('الشركة لا تطابق شركة العملية / Company mismatch');
  if (session.fields.some(b => b.session.id === bundle.session.id && b.session.revision === bundle.session.revision)) throw new Error('تم استيراد الجلسة والإصدار بالفعل / Duplicate session/revision');
  if (session.fields.some(b => b.session.id === bundle.session.id || (b.session.catalogVersion === bundle.session.catalogVersion && b.session.catalogVersion))) throw new Error('إصدار بديل أو نطاق متداخل — يلزم استبدال المصدر بعد المراجعة / Overlapping session/version');
  const overlap = session.fields.some(b => b.session.date === bundle.session.date && (!b.session.locationIds.length || !bundle.session.locationIds.length || b.session.locationIds.some(id => bundle.session.locationIds.includes(id))));
  if (overlap) throw new Error('نطاق الجرد متداخل أو غير محدد؛ لم يتم دمج النتائج / Overlapping or unspecified scope');
  return { ...session, fields: [...session.fields, bundle], matches: [], movementsReviewed: false };
}
export function discrepancy(field: FieldCount | undefined, book: BookBalance | undefined, approved: boolean) {
  if (!field) return { state: 'not_counted', diff: null, value: null };
  if (!approved || field.needsReview) return { state: 'pending', diff: null, value: null };
  if (!book) return { state: 'discovered', diff: null, value: null };
  if (field.unit && book.unit && field.unit !== book.unit) return { state: 'unit_conflict', diff: null, value: null };
  const diff = field.qty - book.bookQty;
  return { state: diff === 0 ? 'matched' : diff < 0 ? 'shortage' : 'surplus', diff, value: book.unitCost === null ? null : diff * book.unitCost };
}
export const matchLabels: Record<string, [string, string]> = {
  exact: ['مطابقة دقيقة', 'Exact match'], suggested: ['اقتراح بالاسم', 'Suggested match'], ambiguous: ['مطابقة ملتبسة', 'Ambiguous match'], manual: ['مطابقة يدوية', 'Manual match'],
  unmatched_field: ['سجل ميداني غير مطابق', 'Unmatched field'], unmatched_book: ['سجل دفتري غير مجرد', 'Unmatched book'], duplicate: ['تعارض عد متداخل', 'Duplicate conflict'],
  unit_conflict: ['اختلاف الوحدة', 'Unit conflict'], location_conflict: ['اختلاف الموقع', 'Location conflict'], pending: ['بانتظار المراجعة', 'Pending review'],
  not_counted: ['غير مجرد', 'Not counted'], discovered: ['مكتشف', 'Discovered'], matched: ['مطابق', 'Matched'], shortage: ['عجز', 'Shortage'], surplus: ['زيادة', 'Surplus'],
};
export function accountingRows(session: AccountingSession) {
  const fields = fieldRows(session); const books = balances(session);
  const rows = session.matches.map(m => { const f = fields.find(f => f.id === m.fieldId); const b = books.find(b => b.id === m.bookId); return { match: m, field: f, book: b, ...discrepancy(f, b, m.approved) }; });
  const matchedBook = new Set(session.matches.filter(m => m.approved).map(m => m.bookId));
  for (const b of books) if (!matchedBook.has(b.id)) rows.push({ match: { fieldId: '', bookId: b.id, state: 'unmatched_book', reason: '', approved: false }, field: undefined, book: b, ...discrepancy(undefined, b, false) });
  return rows;
}

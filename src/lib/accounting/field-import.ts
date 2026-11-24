import { sanitizeCatalog, type FieldBundle, type FieldCount } from '../field/model';
import { validateBundle, parsePackage } from '../field/package';
import type { AccountingSession } from './model';
export async function readFieldPackage(file: File): Promise<FieldBundle> {
  if (file.name.toLowerCase().endsWith('.jard')) return parsePackage(await file.arrayBuffer());
  return validateBundle(JSON.parse(await file.text()) as unknown);
}
export const fieldResultFields = ['kind', 'name', 'code', 'assetNumber', 'barcode', 'serial', 'category', 'unit', 'physicalQty', 'location', 'condition', 'custodian', 'countedBy', 'countedAt', 'originalId', 'recordId', 'notes'] as const;
export function fieldBundleFromRows(rows: Record<string, unknown>[], session: AccountingSession, sourceName: string, sourceId: string, sourceDate: string): FieldBundle {
  if (!sourceName.trim() || !sourceId.trim() || !sourceDate) throw new Error('اسم ومعرف وتاريخ جلسة المصدر مطلوبة / Source session name, ID and date required');
  const locations = new Map<string, string>();
  const str = (r: Record<string, unknown>, k: string) => String(r[k] ?? '').trim();
  const counts: FieldCount[] = rows.map(r => {
    const quantity = str(r, 'physicalQty'); const qty = Number(quantity); const item = sanitizeCatalog({ ...r, id: str(r, 'originalId') || crypto.randomUUID() }, session.companyId, str(r,'kind') === 'asset' || str(r, 'assetNumber') ? 'asset' : 'inventory');
    if (!quantity || !Number.isFinite(qty) || qty < 0 || (item.kind === 'asset' && (!Number.isInteger(qty) || qty > 1))) throw new Error('كمية فعلية غير صالحة / Invalid physical quantity');
    const location = str(r, 'location'); if (location) locations.set(location, location);
    const at = Date.parse(str(r, 'countedAt') || `${sourceDate}T00:00:00Z`); if (!Number.isFinite(at)) throw new Error('تاريخ عد غير صالح / Invalid count date');
    return { id: str(r, 'recordId') || crypto.randomUUID(), sessionId: sourceId, item, qty, locationId: location, condition: str(r, 'condition'), notes: str(r, 'notes'), fieldDescription: '', custodian: str(r, 'custodian'), unit: item.unit, at, by: str(r, 'countedBy'), source: 'manual', recountOf: '', discovered: false, needsReview: false };
  });
  const catalog = counts.map(c => c.item);
  return validateBundle({ schemaVersion: 2, exportId: crypto.randomUUID(), exportedAt: new Date().toISOString(), company: { id: session.companyId, name: session.companyName }, session: { id: sourceId, companyId: session.companyId, name: sourceName, date: sourceDate, owner: '', committee: '', type: 'mixed', mode: 'quantity', status: 'delivered', locationIds: Array.from(locations.keys()), revision: 1, catalog, catalogVersion: sourceId, createdAt: Date.now() }, catalog, counts, locations: Array.from(locations, ([id, name]) => ({ id, companyId: session.companyId, name, type: 'imported' })), auditLog: [] });
}

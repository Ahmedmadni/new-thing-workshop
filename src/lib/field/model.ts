export type Kind = 'inventory' | 'asset';
export type FieldStatus = 'draft' | 'active' | 'paused' | 'completed' | 'delivered' | 'archived';
export type CountMode = 'quantity' | 'continuous' | 'individual' | 'search';
export interface CatalogItem {
  id: string; companyId: string; kind: Kind; name: string; nameEn: string; code: string; assetNumber: string;
  barcodes: string[]; category: string; unit: string; serial: string; model: string; manufacturer: string; notes: string;
  createdAt: number; custom: Record<string, string>;
}
export interface FieldSession {
  id: string; companyId: string; name: string; date: string; owner: string; committee: string; type: string;
  mode: CountMode; status: FieldStatus; locationIds: string[]; revision: number; catalog: CatalogItem[];
  createdAt: number; catalogVersion: string;
}
export interface FieldCount {
  id: string; sessionId: string; item: CatalogItem; qty: number; locationId: string; condition: string;
  notes: string; fieldDescription: string; custodian: string; unit: string; at: number; by: string;
  source: 'manual' | 'scan' | 'image' | 'keyboard' | 'migration'; recountOf: string; discovered: boolean; needsReview: boolean;
}
export interface FieldLocation { id: string; companyId: string; parentId?: string | undefined; name: string; type: string }
export interface FieldLog { id: string; sessionId: string; at: number; action: string; detail: string }
export type PhotoMime = 'image/jpeg' | 'image/png' | 'image/webp';
export interface FieldPhoto { id: string; countId: string; mime: PhotoMime; at: number; data: string }
export interface StoredPhoto { id: string; countId: string; blob: Blob; at: number }
export type AudioMime = 'audio/webm' | 'audio/ogg' | 'audio/mp4';
export interface FieldAudio { id:string; countId:string; mime:AudioMime; at:number; data:string }
export interface StoredAudio { id:string; countId:string; blob:Blob; at:number }
export interface FieldBundle {
  schemaVersion: 2; exportId: string; exportedAt: string; company: { id: string; name: string };
  session: FieldSession; catalog: CatalogItem[]; counts: FieldCount[]; locations: FieldLocation[]; auditLog: FieldLog[]; photos?: FieldPhoto[]; audio?: FieldAudio[];
}
export const fieldStatuses: Record<FieldStatus, [string, string]> = {
  draft: ['مسودة', 'Draft'], active: ['جارية', 'Active'], paused: ['متوقفة مؤقتًا', 'Paused'],
  completed: ['مكتملة', 'Completed'], delivered: ['مسلمة', 'Delivered'], archived: ['مؤرشفة', 'Archived'],
};
const text = (v: unknown) => typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
/** Deliberate allowlist: unknown and financial columns never enter the field store. */
export function sanitizeCatalog(row: Record<string, unknown>, companyId: string, kind: Kind = 'inventory'): CatalogItem {
  const name = text(row['name']) || text(row['nameEn']);
  if (!name) throw new Error('البيان مطلوب / Description is required');
  const barcodes = Array.isArray(row['barcodes']) ? row['barcodes'].map(text).filter(Boolean) : [text(row['barcode'])].filter(Boolean);
  return { id: text(row['id']) || crypto.randomUUID(), companyId, kind, name, nameEn: text(row['nameEn']),
    code: text(row['code']), assetNumber: text(row['assetNumber']), barcodes,
    category: text(row['category']), unit: text(row['unit']), serial: text(row['serial']), model: text(row['model']),
    manufacturer: text(row['manufacturer']), notes: text(row['notes']), createdAt: Date.now(), custom: {} };
}
export function activeCounts(events: FieldCount[]): FieldCount[] {
  const replaced = new Set(events.map(e => e.recountOf).filter(Boolean));
  return events.filter(e => !replaced.has(e.id));
}
export function validateCount(session: FieldSession, item: CatalogItem, qty: number, events: FieldCount[], recountOf = '') {
  if (!['draft', 'active'].includes(session.status)) throw new Error('الجلسة مقفلة أو متوقفة / Session is locked or paused');
  if (!Number.isFinite(qty) || qty < 0) throw new Error('الكمية يجب أن تكون صفرًا أو موجبة / Quantity must be nonnegative');
  if ((item.kind === 'asset' || session.mode === 'individual') && (!Number.isInteger(qty) || qty > 1)) throw new Error('الأصل الفردي يقبل 0 أو 1 فقط / Individual assets accept 0 or 1');
  if (item.kind === 'asset' || session.mode === 'individual') {
    if (activeCounts(events).some(e => e.item.id === item.id && e.id !== recountOf)) throw new Error('تم جرد الأصل بالفعل؛ استخدم إعادة الجرد / Asset already counted');
  }
  if (recountOf && !activeCounts(events).some(e => e.id === recountOf && e.item.id === item.id)) throw new Error('إعادة الجرد غير صالحة / Invalid recount');
}

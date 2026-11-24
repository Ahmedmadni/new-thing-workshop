import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { fieldDb, uid } from './db';
import { activeCounts, sanitizeCatalog, type FieldBundle, type FieldCount, type FieldSession } from './model';
import { addSheet, download, safeText } from './spreadsheet';
import { serializePhoto, validatePhotos, decodePhoto, encodePhoto, MAX_PHOTO_BYTES, MAX_SESSION_PHOTO_BYTES } from './photos';
export async function bundleFor(sessionId: string): Promise<FieldBundle> {
  const session = await fieldDb.sessions.get(sessionId); if (!session) throw new Error('Missing session');
  const company = await fieldDb.companies.get(session.companyId);
  const [counts, locations, auditLog] = await Promise.all([fieldDb.counts.where('sessionId').equals(sessionId).toArray(), fieldDb.locations.where('companyId').equals(session.companyId).toArray(), fieldDb.auditLog.where('sessionId').equals(sessionId).toArray()]);
  const evidence = counts.length ? await fieldDb.evidence.where('countId').anyOf(counts.map(c => c.id)).toArray() : [];
  const photos = await Promise.all(evidence.map(serializePhoto));
  return { schemaVersion: 2, photos, exportId: uid(), exportedAt: new Date().toISOString(), company: { id: session.companyId, name: company?.nameAr ?? '' }, session, catalog: session.catalog, counts, locations, auditLog };
}
export function resultRows(bundle: FieldBundle) {
  return activeCounts(bundle.counts).map(c => ({ recordId: c.id, originalId: c.item.id, kind: c.item.kind, code: c.item.code, assetNumber: c.item.assetNumber,
    barcode: c.item.barcodes.join(' | '), name: c.item.name, category: c.item.category, unit: c.unit,
    physicalQty: c.qty, location: bundle.locations.find(l => l.id === c.locationId)?.name ?? c.locationId,
    condition: c.condition, serial: c.item.serial, notes: c.notes, fieldDescription: c.fieldDescription,
    photoCount: bundle.photos?.filter(p => p.countId === c.id).length ?? 0,
    custodian: c.custodian, countedBy: c.by, countedAt: new Date(c.at).toISOString(), discovered: c.discovered, needsReview: c.needsReview }));
}
export function fieldWorkbook(bundle: FieldBundle) {
  const w = XLSX.utils.book_new(); const rows = resultRows(bundle);
  addSheet(w, 'Session', [{ company: bundle.company.name, session: bundle.session.name, date: bundle.session.date, revision: bundle.session.revision, owner: bundle.session.owner, committee: bundle.session.committee, exportId: bundle.exportId }]);
  addSheet(w, 'Inventory', rows.filter(r => r.kind === 'inventory')); addSheet(w, 'Assets', rows.filter(r => r.kind === 'asset'));
  addSheet(w, 'Discovered', rows.filter(r => r.discovered));
  addSheet(w, 'Locations', bundle.locations.map(l => ({ location: l.name, records: rows.filter(r => r.location === l.name).length })));
  addSheet(w, 'Notes', rows.filter(r => r.notes || r.fieldDescription));
  addSheet(w, 'Count events', bundle.counts.map(c => ({ id: c.id, item: c.item.name, qty: c.qty, unit: c.unit, locationId: c.locationId, at: new Date(c.at).toISOString(), source: c.source, by: c.by, recountOf: c.recountOf })));
  return w;
}
async function hash(bytes: Uint8Array<ArrayBuffer>) { const digest = await crypto.subtle.digest('SHA-256', bytes); return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join(''); }
export async function createPackage(bundle: FieldBundle): Promise<Uint8Array<ArrayBuffer>> {
  const zip = new JSZip(); const encoder = new TextEncoder(); const checksums: Record<string, string> = {};
  const files: Record<string, string | Uint8Array<ArrayBuffer>> = {
    'session.json': JSON.stringify(bundle.session), 'catalog.json': JSON.stringify(bundle.catalog), 'counts.json': JSON.stringify(bundle.counts),
    'locations.json': JSON.stringify(bundle.locations), 'audit-log.json': JSON.stringify(bundle.auditLog),
    'field-results.xlsx': new Uint8Array(XLSX.write(fieldWorkbook(bundle), { type: 'array', bookType: 'xlsx' }) as ArrayBuffer),
  };
  const photos = validatePhotos(bundle.photos, new Set(bundle.counts.map(c => c.id)));
  if (photos.length) {
    files['photos/index.json'] = JSON.stringify(photos.map(({ data: _data, ...p }) => ({ ...p, path: 'photos/' + p.id + '.' + (p.mime === 'image/jpeg' ? 'jpg' : p.mime === 'image/png' ? 'png' : 'webp') })));
    for (const p of photos) files['photos/' + p.id + '.' + (p.mime === 'image/jpeg' ? 'jpg' : p.mime === 'image/png' ? 'png' : 'webp')] = decodePhoto(p.data);
  }
  for (const [name, data] of Object.entries(files)) { const bytes = typeof data === 'string' ? encoder.encode(data) : data; zip.file(name, bytes); checksums[name] = await hash(bytes); }
  for (const dir of ['attachments', 'photos', 'voice-notes']) zip.folder(dir);
  zip.file('manifest.json', JSON.stringify({ schemaVersion: 2, exportId: bundle.exportId, exportedAt: bundle.exportedAt, company: bundle.company, sessionId: bundle.session.id, revision: bundle.session.revision, checksums }));
  return new Uint8Array(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}
/** Reject arbitrary injected keys rather than persisting imported payloads blindly. */
export function validateBundle(value: unknown): FieldBundle {
  if (!value || typeof value !== 'object') throw new Error('Invalid package');
  const b = value as FieldBundle;
  if (b.schemaVersion !== 2 || !b.session?.id || !b.company?.id || !Array.isArray(b.counts) || !Array.isArray(b.catalog) || !Array.isArray(b.locations) || !Array.isArray(b.auditLog)) throw new Error('Unsupported or incomplete package');
  const clean = (i: unknown) => { if (!i || typeof i !== 'object') throw new Error('Invalid item'); const r = i as Record<string, unknown>; return sanitizeCatalog(r, b.company.id, r['kind'] === 'asset' ? 'asset' : 'inventory'); };
  const catalog = b.catalog.map(clean);
  const s = b.session;
  const session: FieldSession = { id: s.id, companyId: b.company.id, name: String(s.name ?? ''), date: String(s.date ?? ''), owner: String(s.owner ?? ''), committee: String(s.committee ?? ''), type: String(s.type ?? 'mixed'), mode: ['quantity', 'continuous', 'individual', 'search'].includes(s.mode) ? s.mode : 'quantity', status: ['draft', 'active', 'paused', 'completed', 'delivered', 'archived'].includes(s.status) ? s.status : 'delivered', locationIds: Array.isArray(s.locationIds) ? s.locationIds.map(String) : [], revision: Number(s.revision) || 1, catalog, catalogVersion: String(s.catalogVersion ?? ''), createdAt: Number(s.createdAt) || 0 };
  const counts: FieldCount[] = b.counts.map(c => {
    const item = clean(c.item);
    if (!c.id || c.sessionId !== s.id || !Number.isFinite(c.qty) || c.qty < 0 || (item.kind === 'asset' && (!Number.isInteger(c.qty) || c.qty > 1))) throw new Error('Invalid count');
    return { id: String(c.id), sessionId: s.id, item, qty: c.qty, locationId: String(c.locationId ?? ''), condition: String(c.condition ?? ''), notes: String(c.notes ?? ''), fieldDescription: String(c.fieldDescription ?? ''), custodian: String(c.custodian ?? ''), unit: String(c.unit ?? ''), at: Number(c.at), by: String(c.by ?? ''), source: ['manual', 'scan', 'image', 'keyboard', 'migration'].includes(c.source) ? c.source : 'manual', recountOf: String(c.recountOf ?? ''), discovered: Boolean(c.discovered), needsReview: Boolean(c.needsReview) };
  });
  if (new Set(counts.map(c => c.id)).size !== counts.length) throw new Error('Duplicate count IDs');
  const photos = validatePhotos(b.photos, new Set(counts.map(c => c.id)));
  return { schemaVersion: 2, photos, exportId: String(b.exportId), exportedAt: String(b.exportedAt), company: { id: String(b.company.id), name: String(b.company.name) }, session, catalog, counts,
    locations: b.locations.map(l => ({ id: String(l.id), companyId: b.company.id, name: String(l.name), type: String(l.type), ...(l.parentId ? {parentId:String(l.parentId)} : {}) })),
    auditLog: b.auditLog.map(l => ({ id: String(l.id), sessionId: s.id, at: Number(l.at), action: String(l.action), detail: String(l.detail ?? '') })) };
}
export async function parsePackage(bytes: ArrayBuffer): Promise<FieldBundle> {
  if (bytes.byteLength > 50 * 1024 * 1024) throw new Error('Package exceeds 50 MB');
  const zip = await JSZip.loadAsync(bytes); const manifestFile = zip.file('manifest.json'); if (!manifestFile) throw new Error('Missing manifest');
  const m = JSON.parse(await manifestFile.async('string')) as { schemaVersion: number; checksums: Record<string, string>; exportId: string; exportedAt: string; company: FieldBundle['company']; sessionId: string; revision: number };
  if (m.schemaVersion !== 2 || !m.checksums) throw new Error('Unsupported schema');
  const required = ['session.json', 'catalog.json', 'counts.json', 'locations.json', 'audit-log.json', 'field-results.xlsx'];
  for (const name of required) {
    const file = zip.file(name); if (!file || !m.checksums[name]) throw new Error(`Missing ${name}`);
    const data = await file.async('uint8array'); if (data.byteLength > 50 * 1024 * 1024 || await hash(new Uint8Array(data)) !== m.checksums[name]) throw new Error(`Checksum mismatch: ${name}`);
  }
  const read = async (name: string): Promise<unknown> => { const f = zip.file(name); if (!f) throw new Error('Missing file'); return JSON.parse(await f.async('string')) as unknown; };
  const photos = [];
  if (zip.file('photos/index.json') || m.checksums['photos/index.json']) {
    const index = zip.file('photos/index.json');
    if (!index || !m.checksums['photos/index.json']) throw new Error('Missing photo index');
    const indexBytes = new Uint8Array(await index.async('uint8array'));
    if (indexBytes.length > 2 * 1024 * 1024 || await hash(indexBytes) !== m.checksums['photos/index.json']) throw new Error('Checksum mismatch: photo index');
    const entries = JSON.parse(new TextDecoder().decode(indexBytes)) as { id: string; countId: string; mime: string; at: number; path: string }[];
    if (!Array.isArray(entries)) throw new Error('Invalid photo index');
    let size = 0;
    for (const p of entries) {
      if (!p || typeof p.path !== 'string' || !/^photos\/[a-zA-Z0-9_-]{1,100}\.(jpg|png|webp)$/.test(p.path)) throw new Error('Invalid photo path');
      const f = zip.file(p.path); if (!f || !m.checksums[p.path]) throw new Error('Missing photo');
      const data = new Uint8Array(await f.async('uint8array')); size += data.length;
      if (data.length > MAX_PHOTO_BYTES || size > MAX_SESSION_PHOTO_BYTES || await hash(data) !== m.checksums[p.path]) throw new Error('Checksum mismatch or photo limit exceeded');
      photos.push({ ...p, data: encodePhoto(data) });
    }
  }
  const bundle = validateBundle({ ...m, photos, session: await read('session.json'), catalog: await read('catalog.json'), counts: await read('counts.json'), locations: await read('locations.json'), auditLog: await read('audit-log.json') });
  if (bundle.session.id !== m.sessionId || bundle.session.revision !== m.revision) throw new Error('Manifest/session mismatch');
  return bundle;
}
export async function exportField(id: string, format: 'xlsx' | 'csv' | 'json' | 'jard') {
  const b = await bundleFor(id); const name = `jard-field-${id}-v${b.session.revision}`;
  if (format === 'xlsx') XLSX.writeFile(fieldWorkbook(b), `${name}.xlsx`);
  if (format === 'json') download(JSON.stringify(b, null, 2), `${name}.json`, 'application/json');
  if (format === 'csv') {
    const rows = resultRows(b).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'string' ? safeText(v) : v])));
    download('\uFEFF' + XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows)), `${name}.csv`, 'text/csv;charset=utf-8');
  }
  if (format === 'jard') { const bytes = await createPackage(b); download(bytes.buffer, `${name}.jard`); }
  await fieldDb.exports.add({ id: b.exportId, sessionId: id, at: Date.now(), revision: b.session.revision });
}

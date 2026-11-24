import Dexie from 'dexie';
import { db } from './db';
import { fieldDb } from './field/db';
import { sanitizeCatalog, type FieldSession, type FieldCount } from './field/model';
const backup = new Dexie('jard-legacy-backup');
backup.version(1).stores({ snapshots: 'id' });
export async function migrateLegacy() {
  if (await fieldDb.meta.get('legacy-v1')) return;
  const [companies, locations, items, sessions, lines, counts, logs, evidence] = await Promise.all([db.companies.toArray(), db.locations.toArray(), db.items.toArray(), db.sessions.toArray(), db.lines.toArray(), db.counts.toArray(), db.auditLog.toArray(), db.evidence.toArray()]);
  // Snapshot first, transaction second. Original database remains untouched.
  await backup.table('snapshots').put({ id: 'pre-phase-02', companies, locations, items, sessions, lines, counts, logs, evidence, at: Date.now() });
  const catalog = items.map(i => sanitizeCatalog({ ...i }, i.companyId, i.kind));
  const newSessions: FieldSession[] = sessions.map(s => ({ id: s.id, companyId: s.companyId, name: s.name, date: s.date, owner: s.owner ?? '', committee: s.committee ?? '', type: s.type, mode: 'quantity', status: ['closed', 'archived', 'approved'].includes(s.status) ? 'delivered' : 'active', revision: 1, locationIds: s.locationIds, catalogVersion: `legacy-${s.id}`, createdAt: s.createdAt,
    catalog: lines.filter(l => l.sessionId === s.id).map(l => catalog.find(i => i.id === l.itemId) ?? sanitizeCatalog({ id: l.itemId ?? l.id, name: l.name, code: l.code, barcode: l.barcode, unit: l.unit }, s.companyId, l.kind)) }));
  const converted: FieldCount[] = [];
  for (const c of [...counts].sort((a, b) => a.at - b.at)) {
    const l = lines.find(l => l.id === c.lineId); const s = newSessions.find(s => s.id === c.sessionId); if (!l || !s) continue;
    const item = s.catalog.find(i => i.id === (l.itemId ?? l.id)); if (!item) continue;
    const prev = converted.filter(e => e.sessionId === s.id && e.item.id === item.id).at(-1);
    converted.push({ id: c.id, sessionId: s.id, item, qty: c.qty, locationId: l.locationId ?? '', condition: l.condition ?? '', notes: l.notes ?? '', fieldDescription: '', custodian: '', unit: l.unit ?? '', at: c.at, by: c.by ?? s.owner, source: 'migration', recountOf: prev?.id ?? '', discovered: !l.itemId, needsReview: !!l.pendingRecount || c.qty < 0 || (item.kind === 'asset' && c.qty !== 0 && c.qty !== 1) });
  }
  await fieldDb.transaction('rw', [fieldDb.companies, fieldDb.locations, fieldDb.catalog, fieldDb.sessions, fieldDb.counts, fieldDb.meta], async () => {
    await fieldDb.companies.bulkPut(companies); await fieldDb.locations.bulkPut(locations); await fieldDb.catalog.bulkPut(catalog);
    await fieldDb.sessions.bulkPut(newSessions); await fieldDb.counts.bulkPut(converted); await fieldDb.meta.put({ id: 'legacy-v1', value: new Date().toISOString() });
  });
}

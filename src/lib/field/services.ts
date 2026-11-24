import { fieldDb, fieldLog, uid } from './db';
import { internalConflict,identifiers,isInternalBarcode } from './barcode';
import {expandScope,scopeOverlap,typeOverlap} from './scope';
import {checkAudio,MAX_AUDIO_PER_COUNT,MAX_SESSION_AUDIO_BYTES} from './audio';
import { checkPhoto, MAX_PHOTOS_PER_COUNT, MAX_SESSION_PHOTO_BYTES } from './photos';
import { activeCounts, sanitizeCatalog, validateCount, type CatalogItem, type FieldSession, type FieldCount, type FieldStatus } from './model';
export async function importCatalog(rows: Record<string, unknown>[], companyId: string, kind: 'inventory' | 'asset') {
  return fieldDb.transaction('rw',fieldDb.catalog,fieldDb.sessions,fieldDb.counts,async()=>{
  const existing = await fieldDb.catalog.where('companyId').equals(companyId).toArray();
  const history=[...(await fieldDb.sessions.where('companyId').equals(companyId).toArray()).flatMap(s=>s.catalog),...(await fieldDb.counts.toArray()).map(c=>c.item).filter(i=>i.companyId===companyId)];
  const accepted: CatalogItem[] = []; const errors: string[] = []; const conflicts: string[] = [];
  const ids=new Set(existing.map(i=>i.id)),codes=new Set(existing.map(i=>i.code).filter(Boolean)),assets=new Set(existing.map(i=>i.assetNumber).filter(Boolean)),barcodes=new Set(existing.flatMap(i=>i.barcodes));
  const reserved=new Map<string,Set<string>>();const reserve=(i:CatalogItem)=>{for(const v of identifiers(i).filter(isInternalBarcode)){const owners=reserved.get(v)??new Set<string>();owners.add(i.id);reserved.set(v,owners);}};for(const i of [...existing,...history])reserve(i);
  for (const [index, row] of rows.entries()) {
    try {
      const item = sanitizeCatalog(row, companyId, kind);
      if(identifiers(item).some(v=>{const owners=reserved.get(v);return !!owners&&(owners.size>1||!owners.has(item.id));})){errors.push(`${index+1}: Internal barcode conflict / تعارض باركود داخلي`);continue;}
      if (ids.has(item.id)||codes.has(item.code)||assets.has(item.assetNumber)) {
        errors.push(`${index + 1}: كود أو رقم أصل مكرر / Duplicate identifier`); continue;
      }
      if (item.barcodes.some(b => barcodes.has(b))) conflicts.push(`${index + 1}: باركود مشترك — يلزم الاختيار عند المسح / Shared barcode`);
      accepted.push(item);ids.add(item.id);if(item.code)codes.add(item.code);if(item.assetNumber)assets.add(item.assetNumber);for(const b of item.barcodes)barcodes.add(b);reserve(item);
    } catch (e) { errors.push(`${index + 1}: ${e instanceof Error ? e.message : 'Invalid record'}`); }
  }
  await fieldDb.catalog.bulkAdd(accepted);
  return { imported: accepted.length, errors, conflicts };
  });
}
export async function createFieldSession(input: Omit<FieldSession, 'id' | 'createdAt' | 'catalog' | 'revision' | 'catalogVersion'>, useCatalog: boolean, teamAssignment=false) {
  const all = useCatalog ? await fieldDb.catalog.where('companyId').equals(input.companyId).toArray() : [];
  const catalog = all.filter(i => input.type === 'mixed' || (input.type === 'inventory' ? i.kind === 'inventory' : i.kind === 'asset'));
  const session: FieldSession = { ...input, id: uid(), createdAt: Date.now(), catalog, catalogVersion: uid(), revision: 1 };
  await fieldDb.transaction('rw', fieldDb.sessions, fieldDb.auditLog, fieldDb.locations, async () => {
    if(teamAssignment){
      if(!session.owner.trim()||!session.locationIds.length||session.status!=='draft')throw new Error('Team assignment requires owner, locations and draft status');
      const locations=await fieldDb.locations.where('companyId').equals(session.companyId).toArray();
      if(session.locationIds.some(id=>!locations.some(l=>l.id===id)))throw new Error('Unknown team location');
      session.locationIds=expandScope(session.locationIds,locations);
      const others=await fieldDb.sessions.where('companyId').equals(session.companyId).toArray();
      if(others.some(s=>s.date===session.date&&s.status!=='archived'&&typeOverlap(s.type,session.type)&&scopeOverlap(s.locationIds,session.locationIds,locations)))throw new Error('Overlapping team scope / نطاق جرد متداخل');
    }
    await fieldDb.sessions.add(session); await fieldLog(session.id, teamAssignment?'team-assigned':'created');
  });
  return session.id;
}
export async function recordCount(sessionId: string, item: CatalogItem, input: Omit<FieldCount, 'id' | 'sessionId' | 'item' | 'at'>, photos: Blob[] = [], audio: Blob[] = []) {
  if (photos.length > MAX_PHOTOS_PER_COUNT) throw new Error('Maximum five photos per count');
  await Promise.all(photos.map(checkPhoto));
  if(audio.length>MAX_AUDIO_PER_COUNT)throw Error('Maximum three recordings per count');await Promise.all(audio.map(checkAudio));
  return fieldDb.transaction('rw', fieldDb.sessions, fieldDb.counts, fieldDb.auditLog, fieldDb.evidence, fieldDb.audio, async () => {
    const session = await fieldDb.sessions.get(sessionId);
    if (!session) throw new Error('الجلسة غير موجودة / Missing session');
    const events = await fieldDb.counts.where('sessionId').equals(sessionId).toArray();
    if(item.companyId!==session.companyId)throw new Error('Cross-company count');
    if(session.locationIds.length&&!session.locationIds.includes(input.locationId))throw new Error('Count outside assigned scope / الموقع خارج نطاق الجرد');
    if(session.type!=='mixed'&&item.kind!==(session.type==='inventory'?'inventory':'asset'))throw new Error('Item outside audit type');
    validateCount(session, item, input.qty, events, input.recountOf);
    if (photos.length) {
      const old = events.length ? await fieldDb.evidence.where('countId').anyOf(events.map(e => e.id)).toArray() : [];
      if ([...old.map(p => p.blob), ...photos].reduce((n,p) => n + p.size,0) > MAX_SESSION_PHOTO_BYTES) throw new Error('Session photo limit: 30 MB');
    }
    if(audio.length){const old=events.length?await fieldDb.audio.where('countId').anyOf(events.map(e=>e.id)).toArray():[];if([...old.map(a=>a.blob),...audio].reduce((n,a)=>n+a.size,0)>MAX_SESSION_AUDIO_BYTES)throw Error('Session audio limit: 10 MB');}
    const count: FieldCount = { ...input, id: uid(), sessionId, item, at: Date.now() };
    await fieldDb.counts.add(count); await fieldLog(sessionId, input.recountOf ? 'recount' : 'count', count.id);
    if (photos.length) {
      await fieldDb.evidence.bulkAdd(photos.map(blob => ({ id: uid(), countId: count.id, blob, at: Date.now() })));
      await fieldLog(sessionId, 'photos-added', count.id + ': ' + photos.length);
    }
    if(audio.length){await fieldDb.audio.bulkAdd(audio.map(blob=>({id:uid(),countId:count.id,blob,at:Date.now()})));await fieldLog(sessionId,'audio-added',count.id+': '+audio.length);}
    if (session.status === 'draft') await fieldDb.sessions.update(sessionId, { status: 'active' });
    return count;
  });
}
const transitions: Record<FieldStatus, FieldStatus[]> = {
  draft: ['active', 'archived'], active: ['paused', 'completed'], paused: ['active', 'completed'],
  completed: ['active', 'delivered'], delivered: ['archived'], archived: [],
};
export async function transitionSession(id: string, status: FieldStatus) {
  await fieldDb.transaction('rw', fieldDb.sessions, fieldDb.auditLog, async () => {
    const s = await fieldDb.sessions.get(id);
    if (!s || !transitions[s.status].includes(status)) throw new Error('انتقال غير مسموح / Invalid transition');
    await fieldDb.sessions.update(id, { status }); await fieldLog(id, status);
  });
}
export async function reopenSession(id: string, reason: string) {
  if (!reason.trim()) throw new Error('سبب إعادة الفتح مطلوب / Reason required');
  const s = await fieldDb.sessions.get(id);
  if (!s || !['delivered', 'archived'].includes(s.status)) throw new Error('الجلسة غير مسلمة / Not delivered');
  const newId = uid(); const counts = await fieldDb.counts.where('sessionId').equals(id).toArray();
  await fieldDb.transaction('rw', fieldDb.sessions, fieldDb.counts, fieldDb.auditLog, fieldDb.evidence, fieldDb.audio, async () => {
    await fieldDb.sessions.add({ ...s, id: newId, revision: s.revision + 1, status: 'active', createdAt: Date.now() });
    const ids = new Map(counts.map(c => [c.id, uid()]));
    await fieldDb.counts.bulkAdd(counts.map(c => ({ ...c, id: ids.get(c.id) ?? uid(), sessionId: newId, recountOf: ids.get(c.recountOf) ?? '' })));
    const photos = counts.length ? await fieldDb.evidence.where('countId').anyOf(counts.map(c => c.id)).toArray() : [];
    if (photos.length) await fieldDb.evidence.bulkAdd(photos.map(p => ({ ...p, id: uid(), countId: ids.get(p.countId)! })));
    const audio=counts.length?await fieldDb.audio.where('countId').anyOf(counts.map(c=>c.id)).toArray():[];if(audio.length)await fieldDb.audio.bulkAdd(audio.map(a=>({...a,id:uid(),countId:ids.get(a.countId)!})));
    await fieldLog(newId, 'reopened', `${id}: ${reason}`);
  });
  return newId;
}
export function lookupItems(session: FieldSession, query: string) {
  const q = query.trim().toLocaleLowerCase();
  return session.catalog.filter(i => [i.name, i.nameEn, i.code, i.assetNumber, i.serial, i.category, ...i.barcodes].some(v => v.toLocaleLowerCase().includes(q)));
}
export async function linkFieldBarcode(sessionId: string, itemId: string, barcode: string) {
  return fieldDb.transaction('rw', fieldDb.sessions, fieldDb.auditLog, fieldDb.catalog, fieldDb.counts, async () => {
    const session = await fieldDb.sessions.get(sessionId);
    if (!session || !['draft', 'active'].includes(session.status)) throw new Error('الجلسة مقفلة أو متوقفة / Session locked or paused');
    const item = session.catalog.find(i => i.id === itemId);
    const value = barcode.trim();
    if (!item || !value) throw new Error('سجل أو باركود غير صالح / Invalid item or barcode');
    const copy = { ...item, barcodes: [...new Set([...item.barcodes, value])] };
    const pool=[...(await fieldDb.catalog.where('companyId').equals(session.companyId).toArray()),...(await fieldDb.sessions.where('companyId').equals(session.companyId).toArray()).flatMap(s=>s.catalog),...(await fieldDb.counts.toArray()).map(c=>c.item).filter(i=>i.companyId===session.companyId)];
    if(internalConflict(copy,pool))throw new Error('Internal barcode conflict / تعارض باركود داخلي');
    await fieldDb.sessions.update(sessionId, { catalog: session.catalog.map(i => i.id === itemId ? copy : i) });
    await fieldLog(sessionId, 'barcode-linked', `${itemId}: ${value}`);
    return copy;
  });
}
export function fieldMetrics(sessions: FieldSession[], counts: FieldCount[]) {
  const effective = activeCounts(counts);
  return { open: sessions.filter(s => ['draft', 'active', 'paused'].includes(s.status)).length,
    counted: effective.length, scans: counts.filter(c => c.source === 'scan' || c.source === 'image').length,
    locations: new Set(effective.map(c => c.locationId).filter(Boolean)).size,
    discovered: new Set(effective.filter(c => c.discovered).map(c => c.item.id)).size,
    review: effective.filter(c => c.needsReview).length };
}

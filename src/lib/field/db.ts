import Dexie, { type Table } from 'dexie';
import type { CatalogItem, FieldSession, FieldCount, FieldLocation, FieldLog, StoredPhoto, StoredAudio } from './model';
export interface FieldCompany { id: string; nameAr: string; nameEn?: string | undefined; crNumber?: string | undefined; taxNumber?: string | undefined; address?: string | undefined; phone?: string | undefined; currency: string; createdAt: number }
class FieldDB extends Dexie {
  companies: Table<FieldCompany, string>; locations: Table<FieldLocation, string>; catalog: Table<CatalogItem, string>;
  sessions: Table<FieldSession, string>; counts: Table<FieldCount, string>; auditLog: Table<FieldLog, string>;
  meta: Table<{ id: string; value: string }, string>;
  exports: Table<{ id: string; sessionId: string; at: number; revision: number }, string>;
  evidence: Table<StoredPhoto, string>; audio:Table<StoredAudio,string>;
  constructor() {
    super('jard-field-v2');
    this.version(1).stores({ companies: 'id,createdAt', locations: 'id,companyId,parentId', catalog: 'id,companyId,code,assetNumber,*barcodes',
      sessions: 'id,companyId,status,createdAt', counts: 'id,sessionId,at', auditLog: 'id,sessionId,at', meta: 'id', exports: 'id,sessionId', evidence: 'id,countId' });
    this.version(2).stores({audio:'id,countId'}); this.audio=this.table('audio');
    this.companies = this.table('companies'); this.locations = this.table('locations'); this.catalog = this.table('catalog');
    this.sessions = this.table('sessions'); this.counts = this.table('counts'); this.auditLog = this.table('auditLog');
    this.meta = this.table('meta'); this.exports = this.table('exports'); this.evidence = this.table('evidence');
  }
}
export const fieldDb = new FieldDB();
export const uid = () => crypto.randomUUID();
export async function fieldLog(sessionId: string, action: string, detail = '') {
  await fieldDb.auditLog.add({ id: uid(), sessionId, at: Date.now(), action, detail });
}

import Dexie, { type Table } from "dexie";

export type ItemKind = "inventory" | "asset";
export type SessionType = "inventory" | "fixed_assets" | "equipment" | "custody" | "mixed";
export type CountMethod = "normal" | "blind" | "full" | "partial" | "recount";
export type SessionStatus = "draft" | "open" | "counting" | "review" | "approved" | "closed" | "archived";

export interface Company { id: string; nameAr: string; nameEn?: string | undefined; crNumber?: string | undefined; taxNumber?: string | undefined; address?: string | undefined; phone?: string | undefined; currency: string; createdAt: number }
export interface Location { id: string; companyId: string; parentId?: string | undefined; name: string; type: string }
export interface Item {
  id: string; companyId: string; kind: ItemKind; code?: string | undefined; barcodes: string[]; name: string;
  category?: string | undefined; unit?: string | undefined; bookQty?: number | undefined; unitCost?: number | undefined; locationId?: string | undefined;
  serial?: string | undefined; manufacturer?: string | undefined; model?: string | undefined; custodian?: string | undefined; condition?: string | undefined;
  notes?: string | undefined; createdAt: number;
}
export interface AuditSession {
  id: string; companyId: string; name: string; type: SessionType; method: CountMethod; status: SessionStatus;
  date: string; owner?: string | undefined; committee?: string | undefined; locationIds: string[]; createdAt: number;
}
/** Book snapshot frozen at session start; never modified by counts. */
export interface AuditLine {
  id: string; sessionId: string; itemId?: string | undefined; code?: string | undefined; barcode?: string | undefined; name: string; unit?: string | undefined;
  locationId?: string | undefined; bookQty: number | null; unitCost?: number | undefined; kind: ItemKind; pendingRecount?: boolean | undefined;
  condition?: string | undefined; notes?: string | undefined;
}
export interface CountEntry { id: string; sessionId: string; lineId: string; qty: number; at: number; source: "manual" | "scan" | "voice"; isRecount?: boolean | undefined; by?: string | undefined }
export interface Evidence { id: string; lineId: string; blob: Blob; at: number }
export interface AuditLogEntry { id: string; at: number; action: string; entity: string; entityId: string; detail?: string | undefined }

class JardDB extends Dexie {
  companies!: Table<Company, string>;
  locations!: Table<Location, string>;
  items!: Table<Item, string>;
  sessions!: Table<AuditSession, string>;
  lines!: Table<AuditLine, string>;
  counts!: Table<CountEntry, string>;
  evidence!: Table<Evidence, string>;
  auditLog!: Table<AuditLogEntry, string>;
  constructor() {
    super("jard");
    this.version(1).stores({
      companies: "id, createdAt",
      locations: "id, companyId, parentId",
      items: "id, companyId, kind, code, *barcodes, name",
      sessions: "id, companyId, status, createdAt",
      lines: "id, sessionId, itemId, barcode, code",
      counts: "id, sessionId, lineId, at",
      evidence: "id, lineId",
      auditLog: "id, at, entityId",
    });
  }
}

export const db = new JardDB();
export const uid = () => crypto.randomUUID();

export async function log(action: string, entity: string, entityId: string, detail?: string) {
  await db.auditLog.add({ id: uid(), at: Date.now(), action, entity, entityId, detail });
}

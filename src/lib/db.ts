import Dexie, { type Table } from "dexie";

export type ItemKind = "inventory" | "asset";
export type SessionType = "inventory" | "fixed_assets" | "equipment" | "custody" | "mixed";
export type CountMethod = "normal" | "blind" | "full" | "partial" | "recount";
export type SessionStatus = "draft" | "open" | "counting" | "review" | "approved" | "closed" | "archived";

export interface Company { id: string; nameAr: string; nameEn?: string; crNumber?: string; taxNumber?: string; address?: string; phone?: string; currency: string; createdAt: number }
export interface Location { id: string; companyId: string; parentId?: string; name: string; type: string }
export interface Item {
  id: string; companyId: string; kind: ItemKind; code?: string; barcodes: string[]; name: string;
  category?: string; unit?: string; bookQty?: number; unitCost?: number; locationId?: string;
  serial?: string; manufacturer?: string; model?: string; custodian?: string; condition?: string;
  notes?: string; createdAt: number;
}
export interface AuditSession {
  id: string; companyId: string; name: string; type: SessionType; method: CountMethod; status: SessionStatus;
  date: string; owner?: string; committee?: string; locationIds: string[]; createdAt: number;
}
/** Book snapshot frozen at session start; never modified by counts. */
export interface AuditLine {
  id: string; sessionId: string; itemId?: string; code?: string; barcode?: string; name: string; unit?: string;
  locationId?: string; bookQty: number | null; unitCost?: number; kind: ItemKind; pendingRecount?: boolean;
  condition?: string; notes?: string;
}
export interface CountEntry { id: string; sessionId: string; lineId: string; qty: number; at: number; source: "manual" | "scan" | "voice"; isRecount?: boolean; by?: string }
export interface Evidence { id: string; lineId: string; blob: Blob; at: number }
export interface AuditLogEntry { id: string; at: number; action: string; entity: string; entityId: string; detail?: string }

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

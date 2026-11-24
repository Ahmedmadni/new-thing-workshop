import { db, uid, log, type AuditSession, type AuditLine, type Item } from "./db";
import { reconcile } from "./reconcile";

/** Create a session and freeze the book snapshot of matching items. */
export async function createSession(s: Omit<AuditSession, "id" | "createdAt">, source: "existing" | "empty") {
  const id = uid();
  await db.transaction("rw", db.sessions, db.lines, db.items, db.auditLog, async () => {
    await db.sessions.add({ ...s, id, createdAt: Date.now() });
    if (source === "existing") {
      let items = await db.items.where("companyId").equals(s.companyId).toArray();
      const kinds = s.type === "inventory" ? ["inventory"] : s.type === "mixed" ? ["inventory", "asset"] : ["asset"];
      items = items.filter((i) => kinds.includes(i.kind));
      if (s.locationIds.length) items = items.filter((i) => i.locationId && s.locationIds.includes(i.locationId));
      await db.lines.bulkAdd(items.map((i) => lineFromItem(id, i)));
    }
    await log("create", "session", id, s.name);
  });
  return id;
}

export function lineFromItem(sessionId: string, i: Item): AuditLine {
  return {
    id: uid(), sessionId, itemId: i.id, code: i.code, barcode: i.barcodes[0], name: i.name, unit: i.unit,
    locationId: i.locationId, bookQty: i.kind === "asset" ? (i.bookQty ?? 1) : (i.bookQty ?? 0),
    unitCost: i.unitCost, kind: i.kind,
  };
}

export async function addCount(sessionId: string, lineId: string, qty: number, source: "manual" | "scan" | "voice", isRecount = false) {
  await db.counts.add({ id: uid(), sessionId, lineId, qty, at: Date.now(), source, isRecount });
  if (isRecount) await db.lines.update(lineId, { pendingRecount: false });
  const s = await db.sessions.get(sessionId);
  if (s && (s.status === "open" || s.status === "draft")) await db.sessions.update(sessionId, { status: "counting" });
  await log("count", "line", lineId, `${qty} (${source})`);
}

/** Find a session line by barcode/code, also checking item barcode aliases. */
export async function findLine(sessionId: string, code: string) {
  const lines = await db.lines.where("sessionId").equals(sessionId).toArray();
  const direct = lines.find((l) => l.barcode === code || l.code === code);
  if (direct) return direct;
  const items = await db.items.where("barcodes").equals(code).toArray();
  return lines.find((l) => items.some((i) => i.id === l.itemId));
}

export async function sessionStats(sessionId: string) {
  const [lines, counts] = await Promise.all([
    db.lines.where("sessionId").equals(sessionId).toArray(),
    db.counts.where("sessionId").equals(sessionId).toArray(),
  ]);
  const byLine = new Map<string, typeof counts>();
  for (const c of counts) byLine.set(c.lineId, [...(byLine.get(c.lineId) ?? []), c]);
  let counted = 0, diffs = 0, diffValue = 0;
  const rows = lines.map((l) => {
    const r = reconcile(l.bookQty, byLine.get(l.id) ?? [], l.unitCost, l.pendingRecount);
    if (r.status !== "not_counted") counted++;
    if (["shortage", "surplus", "discovered"].includes(r.status)) diffs++;
    diffValue += r.diffValue ?? 0;
    return { line: l, counts: byLine.get(l.id) ?? [], ...r };
  });
  const total = lines.length;
  return { total, counted, remaining: total - counted, diffs, diffValue, progress: total ? Math.round((counted / total) * 100) : 0, rows };
}

export type MatchStatus =
  | "not_counted" | "matched" | "shortage" | "surplus" | "discovered" | "pending_recount";

export interface CountLike { qty: number; at: number; isRecount?: boolean | undefined }

/** Effective physical quantity: latest count entry (earlier counts are kept, never replaced). Undefined = not entered. */
export function effectiveQty(counts: CountLike[]): number | undefined {
  if (counts.length === 0) return undefined;
  const sorted = [...counts].sort((a, b) => a.at - b.at);
  return sorted[sorted.length - 1]!.qty;
}

export interface Reconciled {
  physical: number | undefined;
  diffQty: number | undefined;
  diffValue: number | undefined;
  status: MatchStatus;
}

export function reconcile(
  bookQty: number | null,
  counts: CountLike[],
  unitCost?: number | null,
  pendingRecount = false,
): Reconciled {
  const physical = effectiveQty(counts);
  if (pendingRecount) return { physical, diffQty: undefined, diffValue: undefined, status: "pending_recount" };
  if (physical === undefined) return { physical, diffQty: undefined, diffValue: undefined, status: "not_counted" };
  if (bookQty === null) {
    const v = unitCost != null ? physical * unitCost : undefined;
    return { physical, diffQty: physical, diffValue: v, status: "discovered" };
  }
  const diffQty = physical - bookQty;
  const diffValue = unitCost != null ? diffQty * unitCost : undefined;
  const status: MatchStatus = diffQty === 0 ? "matched" : diffQty < 0 ? "shortage" : "surplus";
  return { physical, diffQty, diffValue, status };
}

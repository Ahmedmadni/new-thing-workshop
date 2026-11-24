import type { FieldBundle } from '../field/model';
export interface BookBalance {
  id: string; kind: 'inventory' | 'asset'; name: string; code: string; assetNumber: string; barcode: string; serial: string;
  unit: string; category: string; location: string; custodian: string; balanceDate: string; currency: string;
  bookQty: number; unitCost: number | null; totalValue: number | null; acquisitionCost: number | null; depreciation: number | null; netValue: number | null;
}
export type MatchState = 'exact' | 'suggested' | 'ambiguous' | 'manual' | 'unmatched_field' | 'unmatched_book' | 'duplicate' | 'unit_conflict' | 'location_conflict' | 'pending';
export interface ComparisonBasis {
  factor: number; receipts: number; issues: number; fieldUnit: string; bookUnit: string;
  bookDate: string; countDate: string; reviewer: string; reference: string; at: number;
}
export interface Match { fieldId: string; bookId: string; state: MatchState; reason: string; approved: boolean; fieldIds?: string[]; basis?: ComparisonBasis }
export interface AccountingReview { at: number; action: string; fieldId: string; bookId: string; reason: string }
export interface BookDisposition { bookId: string; decision: 'missing' | 'deferred'; reason: string; reviewer: string; at: number }
export interface AccountingSession {
  id: string; companyId: string; companyName: string; name: string; cutoff: string; scope: string; createdAt: number;
  status: 'review' | 'approved' | 'archived'; fields: FieldBundle[]; snapshots: { id: string; importedAt: number; rows: BookBalance[] }[];
  matches: Match[]; reviews: AccountingReview[]; movementsReviewed: boolean; bookDispositions?: BookDisposition[];
}
export interface VaultData { sessions: AccountingSession[] }

import * as XLSX from 'xlsx';
import { addSheet,downloadWorkbook } from '../field/spreadsheet';
import { accountingRows, accountingMetrics, matchLabels, fieldRows, missingAssetValues, adjustmentProposals } from './engine';
import type { AccountingSession } from './model';
export function accountingWorkbook(session: AccountingSession, lang: 'ar' | 'en' = 'ar') {
  const w = XLSX.utils.book_new(); const original=accountingRows(session);const metrics=accountingMetrics(session,original);
  addSheet(w, 'Session', [{ company: session.companyName, session: session.name, cutoff: session.cutoff, fieldDates: session.fields.map(b => b.session.date).join(', '), scope: session.scope, status: session.status }]);
  const rows = original.map(r => ({ code: r.book?.code || r.field?.item.code || '', assetNumber: r.book?.assetNumber || r.field?.item.assetNumber || '', description: r.book?.name || r.field?.item.name || '', physical: r.field?.qty ?? null, physicalUnit:r.field?.unit??'',physicalInBookUnit:r.physicalConverted,comparisonBookQty:r.comparisonBookQty,movementNet:r.movementNet, confirmedMissing: r.state==='missing', bookQty: r.book?.bookQty ?? null, unit: r.book?.unit || r.field?.unit || '', diff: r.diff, differenceValue: r.value, currency: r.book?.currency ?? '', acquisitionCost: r.book?.acquisitionCost ?? null, accumulatedDepreciation: r.book?.depreciation ?? null, netBookValue: r.book?.netValue ?? null, fieldLocation: r.field?.locationId ?? '', bookLocation: r.book?.location ?? '', condition: r.field?.condition ?? '', fieldCustodian: r.field?.custodian ?? '', bookCustodian: r.book?.custodian ?? '', fieldSerial: r.field?.item.serial ?? '', bookSerial: r.book?.serial ?? '', state: matchLabels[r.state]?.[lang === 'ar' ? 0 : 1] ?? r.state, reviewState: matchLabels[r.match.state]?.[lang === 'ar' ? 0 : 1] ?? r.match.state, reason: r.match.reason }));
  addSheet(w, 'Reconciliation', rows);
  addSheet(w,'Comparison basis',session.matches.filter(m=>m.basis).map(m=>({fieldId:m.fieldId,bookId:m.bookId,...m.basis,at:new Date(m.basis!.at).toISOString()})));
  for (const [state, title] of [['shortage', 'Shortage'], ['surplus', 'Surplus'], ['not_counted', 'Not counted'], ['discovered', 'Discovered'], ['pending', 'Pending'], ['movement_pending','Movement pending'], ['unit_conflict','Unit conflicts']] as const) addSheet(w, title, rows.filter((_, i) => original[i]?.state === state));
  addSheet(w,'Confirmed missing', rows.filter((_,i)=>original[i]?.state==='missing'));
  addSheet(w,'Deferred exceptions',rows.filter((_,i)=>original[i]?.state==='deferred'));
  addSheet(w,'Book review decisions',(session.bookDispositions??[]).map(v=>({...v,at:new Date(v.at).toISOString()})));
  addSheet(w,'Proposed adjustments',adjustmentProposals(session,original));
  const missing=missingAssetValues(session,original);addSheet(w,'Missing asset values',[{missingAssets:missing.count,unknownValue:missing.unknown},...Array.from(missing.totals,([currency,netBookValue])=>({currency,netBookValue}))]);
  addSheet(w, 'Damaged assets', rows.filter(r => r.condition === 'damaged'));
  addSheet(w, 'Location differences', rows.filter(r => r.fieldLocation && r.bookLocation && r.fieldLocation !== r.bookLocation));
  addSheet(w, 'Custody differences', rows.filter(r => r.fieldCustodian && r.bookCustodian && r.fieldCustodian !== r.bookCustodian));
  addSheet(w, 'Serial differences', rows.filter(r => r.fieldSerial && r.bookSerial && r.fieldSerial !== r.bookSerial));
  addSheet(w, 'Manual matches', rows.filter((_, i) => original[i]?.match.state === 'manual'));
  addSheet(w, 'Metrics', [{ bookRecords: metrics.book, fieldRecords: metrics.physical, matched: metrics.matched, shortageCases: metrics.shortage, surplusCases: metrics.surplus, uncounted: metrics.uncounted, pending: metrics.pending, unvaluedDifferences: metrics.unvalued }, ...Array.from(metrics.financial, ([currency, values]) => ({ currency, shortageValue: values.shortage, surplusValue: values.surplus, netDifference: values.surplus - values.shortage }))]);
  addSheet(w, 'Review log', session.reviews.map(r => ({ ...r, at: new Date(r.at).toISOString() })));
  addSheet(w, 'Final minutes', [{ company: session.companyName, session: session.name, status: session.status, committee: session.fields.map(b => b.session.committee).join(' / '), inventoryOwners: session.fields.map(b => b.session.owner).join(' / '), notes: session.reviews.filter(r => r.action === 'approved').map(r => r.reason).join(' / '), signatures: '' }]);
  const audioCounts=new Map<string,number>(),photoCounts=new Map<string,number>();for(const b of session.fields){for(const a of b.audio??[])audioCounts.set(a.countId,(audioCounts.get(a.countId)??0)+1);for(const p of b.photos??[])photoCounts.set(p.countId,(photoCounts.get(p.countId)??0)+1);}
  addSheet(w, 'Field evidence', fieldRows(session).map(f => ({ id: f.id, description: f.item.name, note: f.notes, fieldDescription: f.fieldDescription, audioCount:audioCounts.get(f.id)??0, photoCount:photoCounts.get(f.id)??0 })));
  return w;
}
export function exportAccounting(session: AccountingSession, lang: 'ar' | 'en') { void downloadWorkbook(accountingWorkbook(session, lang), `jard-reconciliation-${session.id}.xlsx`).catch(e=>window.alert(String(e))); }

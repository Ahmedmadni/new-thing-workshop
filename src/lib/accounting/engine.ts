import { activeCounts } from '../field/model';
import {bundleScopesOverlap,sameIndividualAsset} from '../field/scope';
import { comparison,countDate } from './basis';
import type { AccountingSession, BookBalance, Match, BookDisposition } from './model';
import type { FieldCount } from '../field/model';
export function normalizeName(v: string) { return v.normalize('NFKC').toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); }
export function balances(session: AccountingSession) { return session.snapshots.flatMap(s => s.rows); }
export function fieldRows(session: AccountingSession) { return session.fields.flatMap(b => {const locations=new Map(b.locations.map(l=>[l.id,l.name]));return activeCounts(b.counts).map(c=>({...c,locationId:locations.get(c.locationId)??c.locationId}));}); }
// Keep at most two distinct row positions per identifier: enough to detect ambiguity
// without materializing every duplicate candidate for every field record.
function bookIndex(books:BookBalance[]){
 const index=new Map<string,number[]>();
 const key=(kind:string,property:string,value:string)=>JSON.stringify([kind,property,value]);
 const properties=['id','code','assetNumber','barcode','serial','name'] as const;
 books.forEach((b,i)=>{for(const p of properties){const value=p==='name'?normalizeName(b.name):b[p];if(!value&&p!=='name')continue;const k=key(b.kind,p,value),list=index.get(k)??[];if(list.length<2){list.push(i);index.set(k,list);}}});
 return (kind:string,queries:[string,string][])=>{
  const found=new Set<number>();
  for(const [p,value] of queries){if(!value&&p!=='name')continue;for(const i of index.get(key(kind,p,value))??[]){found.add(i);if(found.size===2)return [...found].map(i=>books[i]!);}}
  return [...found].map(i=>books[i]!);
 };
}
export function suggestMatches(fields: FieldCount[], books: BookBalance[]): Match[] {
  const lookup=bookIndex(books);
  const matches = fields.map(f => {
    const i = f.item;
    const rules:[string,[string,string][]][]=[
      ['original ID',[['id',i.id]]],['code/asset number',[['code',i.code],['assetNumber',i.assetNumber]]],
      ['barcode',i.barcodes.map(b=>['barcode',b])],['serial',[['serial',i.serial]]],
    ];
    for (const [reason,queries] of rules) {
      const candidates=lookup(i.kind,queries);
      if (!candidates.length) continue;
      if (candidates.length > 1) return { fieldId: f.id, bookId: '', state: 'ambiguous' as const, reason, approved: false };
      const b = candidates[0]; if (!b) continue;
      if (f.unit && b.unit && f.unit !== b.unit) return { fieldId: f.id, bookId: b.id, state: 'unit_conflict' as const, reason, approved: false };
      if (f.locationId && b.location && normalizeName(f.locationId) !== normalizeName(b.location)) return { fieldId: f.id, bookId: b.id, state: 'location_conflict' as const, reason, approved: false };
      if (f.needsReview) return { fieldId: f.id, bookId: b.id, state: 'pending' as const, reason: 'Field count needs review', approved: false };
      return { fieldId: f.id, bookId: b.id, state: 'exact' as const, reason, approved: true };
    }
    const names=lookup(i.kind,[['name',normalizeName(i.name)]]);
    return { fieldId: f.id, bookId: names.length === 1 ? names[0]?.id ?? '' : '', state: names.length ? 'suggested' as const : 'unmatched_field' as const, reason: names.length ? 'name only — review required' : 'No identifier match', approved: false };
  });
  // Multiple field events to one balance may overlap; never sum silently.
  const used = new Map<string, number>(); for (const m of matches) if (m.bookId) used.set(m.bookId, (used.get(m.bookId) ?? 0) + 1);
  return matches.map(m => m.bookId && (used.get(m.bookId) ?? 0) > 1 ? { ...m, state: 'duplicate', approved: false, reason: 'Multiple field counts target one balance — scope review required' } : m);
}
/** Preserve reviewed decisions, but never approve another count against a reserved balance. */
export function refreshMatches(session: AccountingSession): Match[] {
  const existing = session.matches.filter(m => m.state === 'manual' || (m.approved && m.state === 'unmatched_field'));
  const reviewed = new Set(existing.flatMap(m => m.fieldIds ?? [m.fieldId]));
  const reserved = new Set(existing.filter(m => m.approved && m.bookId).map(m => m.bookId));
  return [...suggestMatches(fieldRows(session), balances(session)).filter(m => !reviewed.has(m.fieldId)).map(m =>
    reserved.has(m.bookId) ? { ...m, state: 'duplicate' as const, approved: false, reason: 'Balance reserved by a reviewed match' } : m), ...existing];
}
/** Validate ownership of each field event and book balance before calculating or approving. */
function conflictingMatches(matches: Match[]): Set<Match> {
  const fields = new Map<string, Match[]>();
  const books = new Map<string, Match[]>();
  const conflicts = new Set<Match>();
  const add = (map: Map<string, Match[]>, id: string, m: Match) => {
    const list = map.get(id) ?? [];
    list.push(m);
    map.set(id, list);
  };
  for (const m of matches) {
    for (const id of m.fieldIds ?? [m.fieldId]) add(fields, id, m);
    if (m.approved && m.bookId) add(books, m.bookId, m);
  }
  for (const list of [...fields.values(), ...books.values()]) if (list.length > 1) for (const m of list) conflicts.add(m);
  return conflicts;
}
export function parseBalances(rows: Record<string, unknown>[]): BookBalance[] {
  const str = (r: Record<string, unknown>, k: string) => String(r[k] ?? '').trim();
  const number = (r: Record<string, unknown>, k: string): number | null => { const s = str(r, k); if (!s) return null; const n = Number(s.replace(/,/g, '')); if (!Number.isFinite(n)) throw new Error(`Invalid number: ${k}`); return n; };
  return rows.map((r, index) => {
    const name = str(r, 'name'); const bookQty = number(r, 'bookQty'); if (!name || bookQty === null || bookQty < 0) throw new Error(`صف ${index + 1}: البيان والرصيد غير السالب مطلوبان / Description and nonnegative book quantity required`);
    return { id: str(r, 'id') || crypto.randomUUID(), kind: str(r, 'kind') === 'asset' || str(r, 'assetNumber') ? 'asset' : 'inventory', name,
      code: str(r, 'code'), assetNumber: str(r, 'assetNumber'), barcode: str(r, 'barcode'), serial: str(r, 'serial'), unit: str(r, 'unit'), category: str(r, 'category'), location: str(r, 'location'), custodian: str(r, 'custodian'), balanceDate: str(r, 'balanceDate'), currency: str(r, 'currency'), bookQty,
      unitCost: number(r, 'unitCost'), totalValue: number(r, 'totalValue'), acquisitionCost: number(r, 'acquisitionCost'), depreciation: number(r, 'depreciation'), netValue: number(r, 'netValue') };
  });
}
export function importField(session: AccountingSession, bundle: AccountingSession['fields'][number]) {
  if(session.status!=='review')throw new Error('Accounting session locked');
  if (bundle.company.id !== session.companyId) throw new Error('الشركة لا تطابق شركة العملية / Company mismatch');
  if (session.fields.some(b => b.session.id === bundle.session.id && b.session.revision === bundle.session.revision)) throw new Error('تم استيراد الجلسة والإصدار بالفعل / Duplicate session/revision');
  if (session.fields.some(b => b.session.id === bundle.session.id || (b.session.catalogVersion === bundle.session.catalogVersion && b.session.catalogVersion))) throw new Error('إصدار بديل أو نطاق متداخل — يلزم استبدال المصدر بعد المراجعة / Overlapping session/version');
  if(!['delivered','archived'].includes(bundle.session.status))throw new Error('Field session must be delivered / يجب تسليم الجرد أولًا');
  const overlap = session.fields.some(b => bundleScopesOverlap(b,bundle));
  if (overlap) throw new Error('نطاق الجرد متداخل أو غير محدد؛ لم يتم دمج النتائج / Overlapping or unspecified scope');
  const importedIds = new Set(session.fields.flatMap(b => b.counts.map(c => c.id)));
  if (bundle.counts.some(c => importedIds.has(c.id))) throw new Error('معرف عد مكرر بين الجلسات / Duplicate count ID across sessions');
  const existing=fieldRows(session);
  if(activeCounts(bundle.counts).some(c=>existing.some(e=>sameIndividualAsset(c,e))))throw new Error('Duplicate individual asset across teams / أصل فردي مكرر بين الفرق');
  if(bundle.session.locationIds.length&&bundle.counts.some(c=>!bundle.session.locationIds.includes(c.locationId)))throw new Error('Field count outside assigned scope');
  return { ...session, fields: [...session.fields, bundle], matches: [], movementsReviewed: false, bookDispositions: [], reviews:[...session.reviews,{at:Date.now(),action:'field-source-imported',fieldId:bundle.session.id,bookId:'',reason:bundle.session.name+' / '+bundle.session.owner+' / v'+bundle.session.revision}] };
}
export function discrepancy(field: FieldCount | undefined, book: BookBalance | undefined, approved: boolean) {
  if (!field) return { state: 'not_counted', diff: null, value: null };
  if (!approved || field.needsReview) return { state: 'pending', diff: null, value: null };
  if (!book) return { state: 'discovered', diff: null, value: null };
  if (field.unit && book.unit && field.unit !== book.unit) return { state: 'unit_conflict', diff: null, value: null };
  const diff = field.qty - book.bookQty;
  return { state: diff === 0 ? 'matched' : book.kind === 'asset' && diff < 0 ? 'asset_absence' : diff < 0 ? 'shortage' : 'surplus', diff, value: book.kind === 'asset' || book.unitCost === null ? null : diff * book.unitCost };
}
export const matchLabels: Record<string, [string, string]> = {
  exact: ['مطابقة دقيقة', 'Exact match'], suggested: ['اقتراح بالاسم', 'Suggested match'], ambiguous: ['مطابقة ملتبسة', 'Ambiguous match'], manual: ['مطابقة يدوية', 'Manual match'],
  unmatched_field: ['سجل ميداني غير مطابق', 'Unmatched field'], unmatched_book: ['سجل دفتري غير مجرد', 'Unmatched book'], duplicate: ['تعارض عد متداخل', 'Duplicate conflict'],
  unit_conflict: ['اختلاف الوحدة', 'Unit conflict'], location_conflict: ['اختلاف الموقع', 'Location conflict'], pending: ['بانتظار المراجعة', 'Pending review'],
  movement_pending: ['حركات الفترة تحتاج تسوية','Movement adjustment required'],
  asset_absence: ['غياب أصل يحتاج مراجعة','Asset absence requires review'], missing: ['أصل مفقود مؤكد','Confirmed missing asset'], deferred: ['مؤجل بمبرر موثق','Deferred with documented reason'],
  not_counted: ['غير مجرد', 'Not counted'], discovered: ['مكتشف', 'Discovered'], matched: ['مطابق', 'Matched'], shortage: ['عجز', 'Shortage'], surplus: ['زيادة', 'Surplus'],
};
export function accountingRows(session: AccountingSession) {
  const fields = fieldRows(session); const books = balances(session);
  const conflicts = conflictingMatches(session.matches);
  const fieldIndex=new Map(fields.map((f,i)=>[f.id,{f,i}]));
  const bookIndex=new Map(books.map(b=>[b.id,b]));
  const duplicateBooks=new Set<string>(),seenBooks=new Set<string>();for(const b of books){if(seenBooks.has(b.id))duplicateBooks.add(b.id);seenBooks.add(b.id);}
  const decisions=new Map((session.bookDispositions??[]).map(v=>[v.bookId,v]));
  const rows = session.matches.map(m => {
    const ids = m.fieldIds ?? [m.fieldId];
    const members = [...new Set(ids)].flatMap(id=>{const v=fieldIndex.get(id);return v?[v]:[];}).sort((a,b)=>a.i-b.i).map(v=>v.f);
    const first = members[0];
    const f = first ? { ...first, qty: members.reduce((sum, c) => sum + c.qty, 0), needsReview: members.some(c => c.needsReview) } : undefined;
    const b = bookIndex.get(m.bookId);
    const valid = !!f && members.length === ids.length && !conflicts.has(m) && !duplicateBooks.has(m.bookId) &&
      (!m.bookId || (!!b && members.every(c => c.item.kind === b.kind) && (b.kind !== 'asset' || members.length === 1)));
    const calc=valid&&b?comparison(members,b,session.cutoff,m.basis,session.status!=='review'&&!m.basis):null;
    const comparable=calc&&!calc.error&&f&&b?discrepancy({...f,qty:calc.physicalConverted!,unit:b.unit},{...b,bookQty:calc.comparisonBookQty!},m.approved):null;
    return { match: m, field: f, book: b, physicalConverted:calc?.physicalConverted??null,comparisonBookQty:calc?.comparisonBookQty??null,movementNet:calc?.movementNet??null,
      ...(valid?(calc?.error?{state:calc.error,diff:null,value:null}:comparable??discrepancy(f,b,m.approved)):{state:'pending',diff:null,value:null}) };
  });
  const matchedBook = new Set(session.matches.filter(m => m.approved && !conflicts.has(m)).map(m => m.bookId));
  for (const b of books) if (!matchedBook.has(b.id)) rows.push({ match: { fieldId: '', bookId: b.id, state: 'unmatched_book', reason: '', approved: false }, field: undefined, book: b, physicalConverted:null,comparisonBookQty:null,movementNet:null, ...discrepancy(undefined, b, false) });
  return rows.map(row=>{
    const decision=decisions.get(row.book?.id??'');
    if(row.book&&duplicateBooks.has(row.book.id))return {...row,state:'pending',diff:null,value:null};
    if(!decision||!['not_counted','asset_absence'].includes(row.state))return row;
    if(decision.decision==='missing'&&row.book?.kind==='asset'&&row.book.bookQty===1)return {...row,state:'missing',diff:-1,value:null,match:{...row.match,reason:decision.reason}};
    if(decision.decision==='deferred')return {...row,state:'deferred',diff:null,value:null,match:{...row.match,reason:decision.reason}};
    return row;
  });
}

/** Document a decision without changing the physical evidence or original balance. */
export function reviewBookDisposition(session:AccountingSession,bookId:string,decision:BookDisposition['decision']|'clear',reason:string,reviewer:string):AccountingSession{
 if(session.status!=='review'||!reason.trim()||!reviewer.trim())throw new Error('Open review, reviewer and reason required');
 const row=accountingRows(session).find(r=>r.book?.id===bookId&&['not_counted','asset_absence','missing','deferred'].includes(r.state));
 if(!row?.book)throw new Error('Book record is not eligible for absence review');
 if(session.matches.some(m=>m.bookId===bookId&&!m.approved))throw new Error('Resolve pending candidate matches first');
 if(decision==='missing'&&(row.book.kind!=='asset'||row.book.bookQty!==1||row.field&&row.field.qty!==0))throw new Error('Only an individual asset with verified absence can be marked missing');
 const entry:BookDisposition={bookId,decision:decision==='clear'?'deferred':decision,reason:reason.trim(),reviewer:reviewer.trim(),at:Date.now()};
 return {...session,bookDispositions:[...(session.bookDispositions??[]).filter(v=>v.bookId!==bookId),...(decision==='clear'?[]:[entry])],reviews:[...session.reviews,{at:entry.at,action:'book-'+decision,fieldId:row.match.fieldId,bookId,reason:entry.reviewer+': '+entry.reason}]};
}
export function missingAssetValues(session:AccountingSession,allRows=accountingRows(session)){
 const rows=allRows.filter(r=>r.state==='missing');const totals=new Map<string,number>();let unknown=0;
 for(const row of rows){const b=row.book!;if(b.netValue===null||!Number.isFinite(b.netValue)||b.netValue<0){unknown++;continue;}const currency=b.currency||'Unspecified';totals.set(currency,(totals.get(currency)??0)+b.netValue);}
 return {count:rows.length,unknown,totals};
}
export function adjustmentProposals(session:AccountingSession,rows=accountingRows(session)){
 return rows.filter(r=>['shortage','surplus','missing','discovered','deferred'].includes(r.state)).map(r=>({
   bookId:r.book?.id??'',fieldId:r.match.fieldId,description:r.book?.name??r.field?.item.name??'',state:r.state,
   action:r.state==='missing'?'review-asset-derecognition':r.state==='discovered'?'investigate-ownership-and-recognition':r.state==='deferred'?'resolve-exception':r.book?.kind==='inventory'?'review-inventory-adjustment':'investigate-asset-quantity',
   quantity:r.diff,inventoryValue:r.book?.kind==='inventory'?r.value:null,assetNetBookValue:r.state==='missing'?r.book?.netValue??null:null,currency:r.book?.currency??'',reason:r.match.reason,reviewStatus:session.status,posting:'not-posted'
 }));
}
export function reviewMovements(session:AccountingSession,reason:string,reviewer:string,confirmed:boolean):AccountingSession{
 if(session.status!=='review'||!reason.trim()||!reviewer.trim())throw new Error('Reviewer and movement review details required');
 return {...session,movementsReviewed:confirmed,reviews:[...session.reviews,{at:Date.now(),action:confirmed?'movement-review':'movement-review-revoked',fieldId:'',bookId:'',reason:reviewer.trim()+': '+reason.trim()}]};
}

/** Explicit per-match conversion and chronological net movements, in book units. */
export function reviewComparisonBasis(session:AccountingSession,fieldId:string,bookId:string,input:{factor:number;receipts:number;issues:number;reviewer:string;reference:string}):AccountingSession{
 if(session.status!=='review'||!input.reference.trim()||!input.reviewer.trim())throw new Error('Reviewer and supporting reference required');
 const prior=session.matches.find(m=>m.fieldId===fieldId);
 const book=balances(session).find(b=>b.id===bookId);
 if(!prior||prior.bookId!==bookId||!book||book.kind!=='inventory')throw new Error('Select an existing inventory match');
 if(session.matches.some(m=>m!==prior&&m.bookId===bookId))throw new Error('Resolve duplicate candidate matches before adjustment');
 const ids=prior.fieldIds??[fieldId];const members=fieldRows(session).filter(f=>ids.includes(f.id));const first=members[0];
 if(!first||members.length!==ids.length||members.some(f=>f.needsReview||f.item.kind!=='inventory'))throw new Error('Invalid count members');
 const basis={...input,fieldUnit:first.unit,bookUnit:book.unit,bookDate:book.balanceDate||session.cutoff,countDate:countDate(first),at:Date.now()};
 const calc=comparison(members,book,session.cutoff,basis);
 if(calc.error)throw new Error('Invalid conversion or movement basis: '+calc.error);
 const match:Match={...prior,basis,state:'manual',approved:true,reason:input.reference.trim()};
 return {...session,matches:session.matches.map(m=>m===prior?match:m),bookDispositions:[],movementsReviewed:false,reviews:[...session.reviews,{at:basis.at,action:'comparison-basis',fieldId,bookId,reason:input.reviewer+': '+input.reference+' | '+basis.fieldUnit+' → '+basis.bookUnit+' × '+basis.factor+' | '+basis.bookDate+' / '+basis.countDate+' | receipts '+basis.receipts+' / issues '+basis.issues}]};
}
export function reviewMatch(session: AccountingSession, fieldId: string, bookId: string, reason: string, action: 'confirm' | 'reject' | 'discovered' = 'confirm'): AccountingSession {
  if (session.status !== 'review' || !reason.trim()) throw new Error('المراجعة تتطلب عملية مفتوحة وسببًا / Open review and reason required');
  const f = fieldRows(session).find(f => f.id === fieldId); const b = balances(session).find(b => b.id === bookId);
  if (!f || (action === 'confirm' && !b)) throw new Error('سجل غير صالح / Invalid record');
  if (action === 'confirm' && b && (b.kind !== f.item.kind || (b.unit && f.unit && b.unit !== f.unit))) throw new Error('اختلاف النوع أو الوحدة؛ لا يمكن الاعتماد / Kind or unit conflict');
  const prior = session.matches.find(m => (m.fieldIds ?? [m.fieldId]).includes(fieldId));
  if (prior?.fieldIds && prior.fieldIds.length > 1) {
    if (action !== 'reject') throw new Error('ألغ التجميع أولًا / Undo consolidation first');
    const split: Match[] = prior.fieldIds.map(id => ({ fieldId: id, bookId: prior.bookId, state: 'duplicate', reason: reason.trim(), approved: false }));
    return { ...session, bookDispositions:[], movementsReviewed:false, matches: [...session.matches.filter(m => m !== prior), ...split], reviews: [...session.reviews, { at: Date.now(), action: 'undo-consolidation', fieldId, bookId: prior.bookId, reason: reason.trim() }] };
  }
  if (action === 'confirm' && session.matches.some(m => !(m.fieldIds ?? [m.fieldId]).includes(fieldId) && m.approved && m.bookId === bookId)) throw new Error('الرصيد مرتبط بعد آخر؛ راجع تجميع نطاق العد أولًا / Balance already matched');
  const match: Match = { fieldId, bookId: action === 'confirm' ? bookId : '', state: action === 'confirm' ? 'manual' : action === 'discovered' ? 'unmatched_field' : 'pending', reason: reason.trim(), approved: action !== 'reject' };
  return { ...session, bookDispositions:[], movementsReviewed:false, matches: [...session.matches.filter(m => m.fieldId !== fieldId), match], reviews: [...session.reviews, { at: Date.now(), action, fieldId, bookId, reason: reason.trim() }] };
}
export function mergeCounts(session: AccountingSession, bookId: string, reason: string): AccountingSession {
  if (session.status !== 'review' || !reason.trim()) throw new Error('سبب مراجعة النطاق مطلوب / Scope review reason required');
  const matches = session.matches.filter(m => m.bookId === bookId); const ids = matches.flatMap(m => m.fieldIds ?? [m.fieldId]);
  const fields = fieldRows(session).filter(f => ids.includes(f.id)); const b = balances(session).find(b => b.id === bookId); const first = fields[0];
  if (!b || !first || fields.length < 2 || new Set(ids).size !== ids.length || fields.length !== ids.length || b.kind === 'asset' || fields.some(f => f.item.kind !== b.kind || f.unit !== b.unit || f.needsReview)) throw new Error('التجميع غير صالح؛ راجع الوحدة والنوع والعد / Invalid count consolidation');
  return { ...session, bookDispositions:[], movementsReviewed:false, matches: [...session.matches.filter(m => m.bookId !== bookId), { fieldId: first.id, fieldIds: ids, bookId, state: 'manual', reason, approved: true }], reviews: [...session.reviews, { at: Date.now(), action: 'scope-consolidation', fieldId: ids.join(','), bookId, reason }] };
}
export function datesDiffer(session: AccountingSession) {
  const books=new Map(balances(session).map(b=>[b.id,b]));const byField=new Map<string,Match>();
  for(const m of session.matches)for(const id of m.fieldIds??[m.fieldId])if(!byField.has(id))byField.set(id,m);
  return fieldRows(session).some(f=>{const b=books.get(byField.get(f.id)?.bookId??'');return !!b&&(b.balanceDate||session.cutoff)!==countDate(f);});
}
export function approveAccounting(session: AccountingSession, reason: string): AccountingSession {
  if (session.status !== 'review' || !reason.trim() || !session.fields.length || !session.snapshots.length) throw new Error('البيانات وسبب الاعتماد مطلوبان / Data and approval reason required');
  const covered = new Set(session.matches.flatMap(m => m.fieldIds ?? [m.fieldId]));
  const books=balances(session);if(new Set(books.map(b=>b.id)).size!==books.length)throw Error('Duplicate book record IDs');
  const rows=accountingRows(session);
  if (conflictingMatches(session.matches).size) throw new Error('توجد مطابقات مكررة / Duplicate matches require review');
  if (fieldRows(session).some(f => !covered.has(f.id)) || session.matches.some(m => !m.approved) || rows.some(r => r.state === 'pending' || r.state === 'unit_conflict')) throw new Error('توجد حالات معلقة يجب مراجعتها / Pending records require review');
  if(rows.some(r=>r.state==='not_counted'||r.state==='asset_absence'))throw new Error('Unreviewed book records: document missing or deferred status');
  if(rows.some(r=>r.state==='movement_pending'))throw new Error('Review intervening movements for each inventory match');
  if (datesDiffer(session) && !session.movementsReviewed) throw new Error('راجع الحركات بين تاريخ الرصيد والعد / Review intervening movements');
  return { ...session, status: 'approved', reviews: [...session.reviews, { at: Date.now(), action: 'approved', fieldId: '', bookId: '', reason }] };
}
export function accountingMetrics(session: AccountingSession,rows=accountingRows(session)) {
  const fields=fieldRows(session),covered=new Set(session.matches.flatMap(m=>m.fieldIds??[m.fieldId])); const shortage = rows.filter(r => r.state === 'shortage'); const surplus = rows.filter(r => r.state === 'surplus');
  const financial = new Map<string, { shortage: number; surplus: number }>();
  for (const r of rows) if (r.value !== null && r.book) { const currency = r.book.currency || 'غير محددة / Unspecified'; const prev = financial.get(currency) ?? { shortage: 0, surplus: 0 }; if (r.value < 0) prev.shortage += -r.value; else prev.surplus += r.value; financial.set(currency, prev); }
  return { book: balances(session).length, physical: fields.length, matched: rows.filter(r => r.state === 'matched').length, shortage: shortage.length, surplus: surplus.length, uncounted: rows.filter(r => r.state === 'not_counted').length, pending: rows.filter(r=>['pending','unit_conflict','movement_pending','not_counted','asset_absence'].includes(r.state)).length + fields.filter(f=>!covered.has(f.id)).length, missing:rows.filter(r=>r.state==='missing').length,deferred:rows.filter(r=>r.state==='deferred').length, unvalued: [...shortage, ...surplus].filter(r => r.value === null).length, damaged: fields.filter(f => f.condition === 'damaged').length, financial };
}

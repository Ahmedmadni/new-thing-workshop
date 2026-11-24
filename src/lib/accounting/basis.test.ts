// @vitest-environment node
import {describe,it,expect} from 'vitest';
import {accountingRows,approveAccounting,reviewComparisonBasis,reviewMovements,parseBalances,refreshMatches} from './engine';
import type {AccountingSession} from './model';
import {sanitizeCatalog,type FieldBundle,type FieldCount} from '../field/model';
const item=sanitizeCatalog({id:'i',name:'Item',unit:'box'},'c');
const c:FieldCount={id:'count',sessionId:'s',item,qty:2,locationId:'',condition:'',notes:'',fieldDescription:'',custodian:'',unit:'box',at:Date.parse('2026-11-24'),by:'A',source:'manual',recountOf:'',discovered:false,needsReview:false};
const field:FieldBundle={schemaVersion:2,exportId:'e',exportedAt:'',company:{id:'c',name:'C'},session:{id:'s',companyId:'c',name:'Field',date:'2026-11-24',owner:'A',committee:'',type:'mixed',mode:'quantity',status:'delivered',locationIds:[],revision:1,catalog:[item],createdAt:1,catalogVersion:'v'},catalog:[item],counts:[c],locations:[],auditLog:[]};
const rec=(date='2026-11-22'):AccountingSession=>({id:'r',companyId:'c',companyName:'C',name:'R',cutoff:date,scope:'',createdAt:1,status:'review',fields:[field],snapshots:[{id:'b',importedAt:1,rows:parseBalances([{id:'i',name:'Item',unit:'piece',bookQty:20,unitCost:3,balanceDate:date,currency:'SAR'}])}],matches:[{fieldId:'count',bookId:'i',state:'unit_conflict',approved:false,reason:'id'}],reviews:[],movementsReviewed:false});
const input={factor:12,receipts:10,issues:3,reviewer:'R',reference:'Ledger movement report 1; conversion verified'};
describe('Reviewed comparison basis',()=>{
 it('converts physical units and rolls book forward without changing source',()=>{const s=rec();const n=reviewComparisonBasis(s,'count','i',input);expect(accountingRows(n)[0]).toMatchObject({physicalConverted:24,comparisonBookQty:27,movementNet:7,diff:-3,value:-9});expect(n.fields).toBe(s.fields);expect(n.snapshots).toBe(s.snapshots);expect(refreshMatches(n)[0]?.basis).toEqual(n.matches[0]?.basis);expect(()=>approveAccounting(n,'review')).toThrow(/intervening/);expect(approveAccounting(reviewMovements(n,'verified','R',true),'approved').status).toBe('approved');});
 it('rolls book backwards when count precedes balance',()=>{const n=reviewComparisonBasis(rec('2026-11-26'),'count','i',input);expect(accountingRows(n)[0]).toMatchObject({comparisonBookQty:13,diff:11,value:33});});
 it('rejects invalid conversion, negative movement and negative adjusted balance',()=>{for(const v of [{factor:0},{receipts:-1},{issues:100},{reference:''}])expect(()=>reviewComparisonBasis(rec(),'count','i',{...input,...v})).toThrow();});
 it('requires explicit per-match movement basis even after global review',()=>{const s=rec();const same={...s,fields:[{...field,counts:[{...c,unit:'piece'}]}],matches:[{...s.matches[0]!,state:'exact' as const,approved:true}],movementsReviewed:true};expect(accountingRows(same)[0]).toMatchObject({state:'movement_pending',diff:null,value:null});expect(()=>approveAccounting(same,'review')).toThrow(/intervening/);});
 it('rejects incompatible same-day movements and permits explicit zero',()=>{expect(()=>reviewComparisonBasis(rec('2026-11-24'),'count','i',input)).toThrow();const n=reviewComparisonBasis(rec('2026-11-24'),'count','i',{...input,receipts:0,issues:0});expect(accountingRows(n)[0]?.diff).toBe(4);});
});

// @vitest-environment node
import { describe,it,expect } from 'vitest';
import { fieldPrintReport } from './field/print-report';
import { accountingPrintReport } from './accounting/print-report';
import { sanitizeCatalog,type FieldBundle,type FieldCount } from './field/model';
import type { AccountingSession } from './accounting/model';
import { parseBalances } from './accounting/engine';
import { displayCell } from './print-model';
const item=sanitizeCatalog({id:'i',name:'مضخة',code:'0001',barcode:'001'},'c');
const count:FieldCount={id:'count',sessionId:'s',item,qty:0,locationId:'',condition:'damaged',notes:'test',fieldDescription:'',custodian:'',unit:'piece',at:Date.parse('2026-11-24'),by:'tester',source:'manual',recountOf:'',discovered:false,needsReview:false};
const bundle:FieldBundle={schemaVersion:2,exportId:'e',exportedAt:'2026-11-24',company:{id:'c',name:'Test'},session:{id:'s',companyId:'c',name:'Audit',date:'2026-11-24',owner:'tester',committee:'',type:'mixed',mode:'quantity',status:'active',locationIds:[],revision:1,catalog:[item],createdAt:1,catalogVersion:'v'},catalog:[item],counts:[count],locations:[],auditLog:[],photos:[{id:'p',countId:'count',mime:'image/png',at:1,data:'test'}]};
const accounting:AccountingSession={id:'a',companyId:'c',companyName:'Test',name:'Accounting',cutoff:'2026-11-24',scope:'',createdAt:1,status:'review',fields:[bundle],snapshots:[{id:'snap',importedAt:1,rows:parseBalances([{name:'مضخة',code:'0001',bookQty:10,unitCost:3,currency:'SAR',unit:'piece'}])}],matches:[],reviews:[],movementsReviewed:false};
describe('Print report models',()=>{
 it('preserves explicit zero and excludes financial fields from field reports',()=>{const r=fieldPrintReport(bundle,'en');expect(r.final).toBe(false);expect(r.tables[0]?.rows[0]).toContain(0);expect(r.photos[0]?.photos[0]?.id).toBe('p');expect(JSON.stringify(r)).not.toMatch(/bookQty|unitCost|Financial differences/);expect(displayCell(0)).toBe('0');expect(displayCell(null)).toBe('—');});
 it('marks delivered field sessions and retains historical evidence',()=>{const b={...bundle,session:{...bundle.session,status:'delivered' as const},counts:[count,{...count,id:'new',qty:2,recountOf:'count'}]};const r=fieldPrintReport(b,'en');expect(r.final).toBe(true);expect(r.tables[0]?.rows).toHaveLength(1);expect(r.photos[0]?.details).toContain('Historical count');});
 it('includes unmatched physical records in preliminary accounting report',()=>{const r=accountingPrintReport(accounting,'en');expect(r.final).toBe(false);expect(r.tables[1]?.rows.some(row=>row.includes('Matching not started'))).toBe(true);expect(r.tables[0]?.rows).toHaveLength(0);});
 it('calculates financial differences separately and preserves currency',()=>{const b=accounting.snapshots[0]!.rows[0]!;const r=accountingPrintReport({...accounting,matches:[{fieldId:'count',bookId:b.id,approved:true,state:'manual',reason:'confirmed'}]},'en');expect(r.tables[0]?.rows[0]).toEqual(['SAR',30,0,-30]);expect(r.tables[1]?.rows[0]).toContain(-10);});
});

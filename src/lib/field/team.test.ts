// @vitest-environment node
import 'fake-indexeddb/auto';
import {beforeEach,describe,it,expect} from 'vitest';
import {fieldDb} from './db';
import {createFieldSession,recordCount} from './services';
import {createTeamAssignment,parseTeamAssignment,importTeamAssignment} from './team';
import {sanitizeCatalog,type FieldBundle,type FieldCount} from './model';
import {bundleScopesOverlap,sameIndividualAsset} from './scope';
import {importField} from '../accounting/engine';
import type {AccountingSession} from '../accounting/model';
const company={id:'c',nameAr:'Company',currency:'SAR',createdAt:1};
const locs=[{id:'parent',companyId:'c',name:'Warehouse',type:'warehouse'},{id:'child',companyId:'c',parentId:'parent',name:'Shelf',type:'shelf'},{id:'other',companyId:'c',name:'Other',type:'warehouse'}];
const item=sanitizeCatalog({id:'i',name:'Asset',assetNumber:'0001'},'c','asset');
const draft={companyId:'c',name:'Team A',date:'2026-11-24',owner:'A',committee:'',type:'mixed',mode:'quantity' as const,status:'draft' as const,locationIds:['parent']};
const input={qty:1,locationId:'child',condition:'',notes:'',fieldDescription:'',custodian:'',unit:'',by:'A',source:'manual' as const,recountOf:'',discovered:false,needsReview:false};
beforeEach(async()=>{await Promise.all(fieldDb.tables.map(t=>t.clear()));await fieldDb.companies.add(company);await fieldDb.locations.bulkAdd(locs);await fieldDb.catalog.add(item);});
describe('Team assignments',()=>{
 it('expands parent scope, rejects overlap and counts outside scope',async()=>{const id=await createFieldSession(draft,true,true);expect((await fieldDb.sessions.get(id))?.locationIds).toEqual(['parent','child']);await expect(createFieldSession({...draft,locationIds:['child']},true,true)).rejects.toThrow(/Overlapping/);await expect(recordCount(id,item,{...input,locationId:'other'})).rejects.toThrow(/outside/);expect((await recordCount(id,item,input)).qty).toBe(1);});
 it('transfers empty draft and catalog to another device without duplicate imports',async()=>{const id=await createFieldSession(draft,true,true);const text=await createTeamAssignment(id);const b=await parseTeamAssignment(text);expect(b.counts).toEqual([]);expect(b.locations.map(l=>l.id).sort()).toEqual(['child','parent']);expect(text).not.toMatch(/bookQty|unitCost/);await Promise.all(fieldDb.tables.map(t=>t.clear()));expect(await importTeamAssignment(b)).toBe(id);expect(await fieldDb.catalog.count()).toBe(1);await expect(importTeamAssignment(b)).rejects.toThrow(/already imported/);});
 it('rejects export after counting',async()=>{const id=await createFieldSession(draft,true,true);await recordCount(id,item,input);await expect(createTeamAssignment(id)).rejects.toThrow(/empty draft/);});
 it('detects ancestor scope and duplicate assets across distinct dates and devices',async()=>{const id=await createFieldSession(draft,true,true);const s=(await fieldDb.sessions.get(id))!;const c:FieldCount={...input,id:'count',sessionId:id,item,at:1};const a:FieldBundle={schemaVersion:2,exportId:'a',exportedAt:'',company:{id:'c',name:'Company'},session:{...s,status:'delivered'},catalog:[item],counts:[c],locations:locs,auditLog:[]};const b:FieldBundle={...a,exportId:'b',session:{...a.session,id:'b',catalogVersion:'b',date:'2026-11-25',locationIds:['child']},counts:[{...c,id:'c2',sessionId:'b'}]};expect(bundleScopesOverlap(a,b)).toBe(true);const rec:AccountingSession={id:'r',companyId:'c',companyName:'Company',name:'R',cutoff:'2026-11-25',scope:'',createdAt:1,status:'review',fields:[a],snapshots:[],matches:[],reviews:[],movementsReviewed:false};expect(()=>importField(rec,b)).toThrow(/Overlapping/);const disjoint={...b,session:{...b.session,locationIds:['other']},counts:[{...b.counts[0]!,locationId:'other'}]};expect(sameIndividualAsset(c,disjoint.counts[0]!)).toBe(true);expect(()=>importField(rec,disjoint)).toThrow(/Duplicate individual asset/);expect(()=>importField({...rec,fields:[]},{...b,session:{...b.session,status:'draft'}})).toThrow(/delivered/);});
});
